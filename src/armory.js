import * as T from 'three'
import { Instances, mesh, pose, Shape, span } from './geometry.js'
import { texture } from './art.js'
import { armsShapes } from './arms.js'
import { forearm, glove } from './cockpit.js'
import { vehicleFrame } from './first-person.js'
import { grips } from './hold.js'
import { WEAPONS } from './weapons.js'
import { angle, clamp, damp, mix, random, smooth } from './math.js'

// First-person placement of the trigger hand relative to the eye. `line` is the height of the sights,
// `reach` how far away they sit when aiming, and `tip` levels the shotgun's bead with its rear ring.
const views = [
  {hip:[.115,-.158,-.42],line:.1072,reach:.45,flash:.17},
  {hip:[.135,-.186,-.36],line:.1352,reach:.31,flash:.17},
  {hip:[.14,-.186,-.335],line:.1214,reach:.27,flash:.34,tip:.028},
  {hip:[.14,-.192,-.34],line:.1512,reach:.27,flash:.25},
  {hip:[.215,-.215,-.32],line:.228,reach:.27,flash:.5}
]
// The first-person weapon is drawn at half size and half distance. It looks the same, and its muzzle stays out of walls.
const NEAR = .5
// Squeezes depth so that the first-person weapon is always in front of the world and never clipped by the near plane.
const front = {value:0}
function layered(material) {
  material.onBeforeCompile = shader=>{
    shader.uniforms.front = front
    shader.vertexShader = 'uniform float front;\n'+shader.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
      if (front>.5) gl_Position.z = gl_Position.z*.01-gl_Position.w*.9;`)
  }
  return material
}
// Where an arm leaves a closed car, relative to its middle: sideways, up, back.
const windows = [[.9,1.12,.14],[.99,1.5,.1]]

function burst() {
  return texture(256,128,g=>{
    const glow = g.createRadialGradient(64,64,0,64,64,62)
    for (const [at,c] of [[0,'#fff'],[.16,'#fff2c2'],[.36,'#ffb145c8'],[.7,'#ff6a2440'],[1,'#ff5a1e00']]) glow.addColorStop(at,c)
    g.fillStyle = glow
    g.fillRect(0,0,128,128)
    g.fillStyle = '#ffdf96b8'
    for (let i=0;i<7;i++) {
      const a = i*.8976+.2, r = i%2 ? 61 : 45
      g.beginPath()
      g.moveTo(64+Math.cos(a+1.5)*7,64+Math.sin(a+1.5)*7)
      g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r)
      g.lineTo(64+Math.cos(a-1.5)*7,64+Math.sin(a-1.5)*7)
      g.fill()
    }
    const flame = g.createLinearGradient(128,0,256,0)
    for (const [at,c] of [[0,'#fff'],[.2,'#ffe9ae'],[.55,'#ff9f3bb0'],[1,'#ff4f1500']]) flame.addColorStop(at,c)
    g.fillStyle = flame
    for (const [w,l] of [[22,126],[36,74]]) {
      g.beginPath()
      g.moveTo(130,64)
      g.quadraticCurveTo(130+l*.3,64-w,128+l,64)
      g.quadraticCurveTo(130+l*.3,64+w,130,64)
      g.fill()
    }
  },false)
}
function flare() {
  const s = new Shape(), star = [0,0,.5,0,.5,1,0,1], tongue = [.5,0,1,0,1,1,.5,1]
  s.face(0xffffff,[-.5,-.5,0],[.5,-.5,0],[.5,.5,0],[-.5,.5,0],star)
  s.face(0xffffff,[0,-.22,.02],[0,-.22,-1.25],[0,.22,-1.25],[0,.22,.02],tongue)
  s.face(0xffffff,[-.22,0,.02],[-.22,0,-1.25],[.22,0,-1.25],[.22,0,.02],tongue)
  return s
}

const place = new T.Matrix4(), part = new T.Matrix4(), frame = new T.Matrix4(), spare = new T.Matrix4()
const at = new T.Vector3(), elbow = new T.Vector3(), wrist = new T.Vector3(), aim = new T.Vector3(), out = new T.Vector3()
const from = new T.Vector3(), to = new T.Vector3(), one = new T.Vector3(1,1,1)
const turn = new T.Quaternion(), bent = new T.Quaternion(), angles = new T.Euler()

export class Armory {
  constructor(scene,camera,sky) {
    this.camera = camera
    this.sky = sky
    this.rng = random(48151)
    const {weapons,round,missile} = armsShapes()
    this.metal = layered(new T.MeshStandardMaterial({vertexColors:true,envMap:sky.env,envMapIntensity:.55,metalness:.32,roughness:.42}))
    this.skin = layered(new T.MeshPhongMaterial({vertexColors:true,shininess:28,specular:0x232738,side:T.DoubleSide}))
    const lit = layered(new T.MeshBasicMaterial({vertexColors:true}))
    const solid = [], add = (shape,material,cast=true)=>{
      const m = mesh(scene,shape,material,false,false)
      m.matrixAutoUpdate = m.visible = false
      if (cast) solid.push(m)
      return m
    }
    this.solid = solid
    this.weapons = weapons.map(({body,lit:marks})=>({body:add(body,this.metal),marks:marks.indices.length ? add(marks,lit,false) : null}))
    this.round = add(round,this.metal)
    this.gloves = [-1,1].map(side=>add(glove(side),this.skin))
    this.arms = [0,1].map(()=>add(forearm(),this.skin))
    const additive = {vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}
    this.flare = add(flare(),layered(new T.MeshBasicMaterial({...additive,map:burst()})),false)
    this.flare.renderOrder = 3
    this.bank = new Instances(scene)
    this.bank.define('missile',missile,new T.MeshStandardMaterial({vertexColors:true,envMap:sky.env,envMapIntensity:.4,metalness:.3,roughness:.4}))
    this.bank.define('tracer',new T.BoxGeometry(),new T.MeshBasicMaterial({...additive,vertexColors:false}),false,false,3)
    // One permanent lamp serves every flash. Adding lights during play would rebuild every material.
    this.lamp = new T.PointLight(0xffb56b,0,30,2)
    scene.add(this.lamp)
    this.glow = {left:0,time:1,power:0}
    this.flash = {left:0,fresh:false,roll:0,size:1}
    this.tracers = []
    this.muzzle = new T.Vector3()
    this.ejector = new T.Vector3()
    this.sway = [0,0]
    this.seen = [0,0]
    this.low = 0
    this.side = 1
    this.bank.prepare()
  }
  shine(x,y,z,power,range,time) {
    if (power<this.glow.power*(this.glow.left/this.glow.time)) return
    this.lamp.position.set(x,y,z)
    this.lamp.distance = range
    this.glow = {left:time,time,power}
  }
  handle(type,who,info,ends) {
    if (type==='gun') {
      this.flash = {left:.045,fresh:true,roll:this.rng()*6.28,size:views[info].flash*this.rng.range(.82,1.18)}
      for (const end of ends) this.tracers.push({to:new T.Vector3(end.x,end.y,end.z),from:null,gone:this.rng.range(0,5)})
      if (this.tracers.length>70) this.tracers.splice(0,this.tracers.length-70)
    } else if (type==='launch') {
      this.flash = {left:.07,fresh:true,roll:this.rng()*6.28,size:views[4].flash}
    } else if (type==='explode') this.shine(who.x,who.y+1.4,who.z,760,58,.5)
  }
  set(m,matrix) {
    m.visible = true
    m.matrix.copy(matrix)
    m.matrixWorldNeedsUpdate = true
  }
  hand(side,matrix,shift) {
    part.multiplyMatrices(matrix,side ? grips[this.id].right : grips[this.id].left)
    if (shift) {
      part.elements[12] += shift.x
      part.elements[13] += shift.y
      part.elements[14] += shift.z
    }
    this.set(this.gloves[side],part)
  }
  arm(side,a,b,w=1) {
    this.set(this.arms[side],span(a,b,w))
  }
  weapon(matrix,arsenal) {
    const {body,marks} = this.weapons[this.id], weapon = WEAPONS[this.id]
    this.set(body,matrix)
    if (marks) this.set(marks,matrix)
    if (weapon.rocket && (arsenal.ammo[this.id] || arsenal.hold.reload>.62)) {
      this.set(this.round,part.multiplyMatrices(matrix,spare.makeTranslation(0,.137,-.72)))
    }
    this.muzzle.fromArray(weapon.muzzle).applyMatrix4(matrix)
    this.ejector.set(.03,.09,-.03).applyMatrix4(matrix)
  }
  // The pose already placed the weapon and both arms of the visible character.
  carried(arsenal,seated) {
    const {hold} = arsenal
    this.weapon(hold.matrix,arsenal)
    for (const side of seated ? [1] : [0,1]) {
      wrist.copy(grips[this.id].wrists[side]).applyMatrix4(hold.matrix)
      this.hand(side,hold.matrix,at.subVectors(hold.wrists[side],wrist))
      this.arm(side,hold.elbows[side],hold.wrists[side],.82)
    }
  }
  // Drivers lean an arm out of the window that faces the target.
  drive(arsenal,p) {
    const {hold} = arsenal, across = Math.sin(hold.yaw-p.a)
    if (Math.abs(across)>.2) this.side = Math.sign(across)
    const {side} = this, [x,y,z] = windows[p.id]
    vehicleFrame(frame,p)
    out.set(side,0,0).transformDirection(frame)
    at.set(side*x,y+p.compression,z).applyMatrix4(frame)
    turn.setFromEuler(angles.set(hold.pitch+hold.kick*.12,-hold.yaw,0,'YXZ'))
    aim.set(0,0,-1).applyQuaternion(turn)
    from.copy(at).addScaledVector(out,-.2)
    at.addScaledVector(out,.17).addScaledVector(aim,.34*hold.rise-hold.kick*.05)
    elbow.copy(at).addScaledVector(aim,-.2).addScaledVector(out,-.09)
    elbow.y -= .055
    place.compose(at,turn,one)
    this.weapon(place,arsenal)
    this.hand(1,place)
    this.arm(1,elbow,wrist.copy(grips[this.id].wrists[1]).applyMatrix4(place),.82)
    this.arm(0,from,elbow,1.02)
  }
  // The player's own view: weapon and hands in camera space.
  own(game,controls,dt) {
    const {arsenal,player:p} = game, {hold} = arsenal, seated = p.id>=0
    const view = views[this.id], {camera} = this
    const steady = seated ? 0 : controls.aim
    const sprint = !seated && p.speed>6 && arsenal.facing===undefined && p.grounded
    this.low = damp(this.low,sprint ? 1 : 0,9,dt)
    const pace = p.grounded && !seated ? clamp(p.speed/8) : 0
    const bob = pace*(1-steady*.8)
    const busy = Math.sin(Math.PI*clamp(hold.reload)), down = 1-hold.rise
    // Turning quickly leaves the weapon slightly behind.
    const lag = [angle(controls.yaw-this.seen[0]),controls.tilt-this.seen[1]]
    this.seen = [controls.yaw,controls.tilt]
    for (const i of [0,1]) this.sway[i] = damp(clamp(this.sway[i]+lag[i]*.42,-.075,.075),0,11,dt)
    const loose = 1-steady*.75
    const {hip,line,reach,tip=0} = view, eased = smooth(0,1,steady)
    at.set(
      mix(hip[0],0,eased)+Math.cos(p.walk)*.012*bob-this.sway[0]*.5*loose-.05*this.low,
      mix(hip[1],-line,eased)+Math.abs(Math.sin(p.walk))*.013*bob+this.sway[1]*.4*loose-.34*down-.075*busy-.035*this.low
        +Math.sin(game.time*1.7)*.0024*loose,
      mix(hip[2],-reach,eased)+hold.kick*.045+.03*this.low
    )
    // The weapon points at the crosshair. Without mouse lock that can be anywhere on screen, and the hands follow part of the way.
    const [yaw,pitch] = controls.lean, follow = mix(.45,1,eased)
    turn.setFromEuler(angles.set(pitch*(1-follow),-yaw*(1-follow),0,'YXZ'))
    turn.multiply(bent.setFromEuler(angles.set(
      tip*eased+hold.kick*(.075-.035*eased)-this.sway[1]*loose-.8*down+.34*busy-.42*this.low,
      this.sway[0]*loose+.012*(1-eased)+.5*this.low,.5*busy-.16*this.low-this.sway[0]*.6*loose,'YXZ')))
    part.compose(at,turn,one)
    frame.copy(camera.matrixWorld).multiply(spare.makeRotationFromEuler(angles.set(pitch*follow,-yaw*follow,0,'YXZ')))
      .scale(to.setScalar(NEAR))
    place.multiplyMatrices(frame,part)
    this.weapon(place,arsenal)
    for (const side of seated ? [1] : [0,1]) {
      // The support hand drops out of view to fetch a fresh magazine.
      const fetch = !side && busy ? to.set(-.05,-.3,.12).transformDirection(camera.matrixWorld).multiplyScalar(.33*busy*NEAR) : null
      this.hand(side,place,fetch)
      wrist.copy(grips[this.id].wrists[side]).applyMatrix4(place)
      if (fetch) wrist.add(fetch)
      elbow.set(side ? mix(.27,.2,eased) : mix(-.16,-.2,eased),-.44-.1*down,side ? .06 : -.02).applyMatrix4(frame)
      this.arm(side,elbow,wrist,NEAR)
    }
  }
  streaks(dt) {
    const {camera,bank} = this
    this.tracers = this.tracers.filter(t=>{
      t.from ??= this.muzzle.clone()
      const length = t.from.distanceTo(t.to), tail = t.gone-7
      if (tail>=length) return false
      to.copy(t.to).sub(t.from).divideScalar(length||1)
      from.copy(t.from).addScaledVector(to,clamp(tail,0,length))
      to.multiplyScalar(clamp(t.gone,0,length)).add(t.from)
      if (from.distanceToSquared(to)>.01) {
        const w = .009+from.distanceTo(camera.position)*.0013
        bank.put('tracer',span(from,to,w),0xffc36b)
      }
      t.gone += dt*290
      return true
    })
  }
  update(game,controls,dt) {
    const {arsenal,player:p} = game, first = controls.firstPerson
    for (const m of this.solid) {
      m.visible = false
      m.castShadow = !first
    }
    for (const {marks} of this.weapons) if (marks) marks.visible = false
    this.flare.visible = false
    front.value = first ? 1 : 0
    this.metal.envMapIntensity = .62-.45*this.sky.night
    if (arsenal.armed && !p.swimming) {
      this.id = arsenal.current
      if (first) this.own(game,controls,dt)
      else if (!controls.inside) {
        if (p.id===0 || p.id===1) this.drive(arsenal,p)
        else this.carried(arsenal,p.id>=0)
      } else this.muzzle.set(p.x+Math.sin(p.a)*.7,p.y+1.4,p.z-Math.cos(p.a)*.7)
      const shot = this.flash
      if (shot.fresh || shot.left>0) {
        if (shot.fresh) {
          // The first-person weapon is so close that a lamp at its muzzle would wash out the hands.
          const ahead = first ? .8 : 0
          this.shine(this.muzzle.x+Math.sin(arsenal.yaw)*ahead,this.muzzle.y+.25,this.muzzle.z-Math.cos(arsenal.yaw)*ahead,34*Math.min(shot.size,first ? .26 : 1)/.2,15,.07)
        }
        const {body} = this.weapons[this.id]
        if (body.visible) {
          part.copy(body.matrix).multiply(spare.makeTranslation(...WEAPONS[this.id].muzzle)).multiply(spare.makeRotationZ(shot.roll))
          this.set(this.flare,part.scale(to.setScalar(shot.size*(.6+.4*clamp(shot.left/.045)))))
        }
        if (!shot.fresh) shot.left -= dt
        shot.fresh = false
      }
    }
    this.bank.begin()
    this.streaks(dt)
    for (const rocket of arsenal.rockets) {
      const {dir} = rocket
      this.bank.put('missile',pose(rocket.x,rocket.y,rocket.z,Math.asin(clamp(dir.y,-1,1)),-Math.atan2(dir.x,-dir.z),game.time*4,1.25))
    }
    this.bank.end()
    const {glow} = this
    this.lamp.intensity = glow.power*(clamp(glow.left/glow.time)**2)
    glow.left = Math.max(0,glow.left-dt)
  }
}
