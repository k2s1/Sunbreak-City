import * as T from 'three'
import { caliper, cycle, cycleWheel, livery, looks, wheel } from './bodies.js'
import { color, Instances, mesh, pose, Shape } from './geometry.js'
import { flare, softBox, texture } from './art.js'
import { RIDES } from './drive.js'
import { vehicleFrame } from './first-person.js'
import { Cockpit } from './cockpit.js'
import { profiles } from './graphics.js'
import { clamp } from './math.js'
import { copied, finished, lamps, sheer } from './light.js'

const sides = [-1,1]
const black = 0x161923, chrome = 0xcbdbde, dark = 0x292c38
const white = 0xffffff, glass = 0x172c3e
const soot = 0x1b1a1d, ash = 0x37332f, burnt = 0x050505

// What shows through the front doors of a patrol car while they are open.
function cabin() {
  const s = new Shape(), shade = 0x0b0d14, seat = 0x2c303d
  for (const side of sides) {
    const wall = (c,out,points)=>s.face(c,...points.map(([x,y,z])=>[side*(x+out),y,z]))
    wall(shade,0,[[1.114,.37,-.61],[1.114,1.09,-.61],[1.114,1.09,.34],[1.114,.37,.34]])
    wall(shade,0,[[1.114,1.09,-.61],[1.0,1.17,-.6],[1.0,1.17,.34],[1.114,1.09,.34]])
    wall(shade,0,[[1.0,1.17,-.52],[.965,1.79,-.42],[.965,1.79,.34],[1.0,1.17,.34]])
    wall(seat,.004,[[1.114,.56,-.27],[1.114,.75,-.3],[1.114,.75,.18],[1.114,.56,.2]])
    wall(seat,.004,[[1.114,.7,.04],[1.114,1.09,.13],[1.114,1.09,.31],[1.114,.7,.24]])
    wall(seat,.004,[[1.0,1.17,.14],[.972,1.63,.2],[.972,1.63,.32],[1.0,1.17,.32]])
  }
  return s
}
// One front door, with its hinge at the origin.
function leaf(side) {
  const s = new Shape()
  s.box(0x172641,-.026*side,.72,.475,.052,.74,.94)
  s.box(white,.01*side,.771,.475,.027,.526,.93)
  s.box(dark,-.058*side,.72,.475,.02,.6,.84)
  s.box(black,-.085*side,.86,.52,.07,.055,.42)
  s.box(chrome,.03*side,.985,.8,.024,.04,.15)
  const post = [[-.03,1.07,.03],[-.13,1.74,.34],[-.13,1.76,.92],[-.03,1.07,.93]].map(([x,y,z])=>[x*side,y,z])
  for (let i=1;i<4;i++) s.rod(0x172641,post[i-1],post[i],.028,.028,6)
  s.face(glass,...post)
  return s
}
const partNames = ['paint','trim','windows','tail','beam']
const matrix = new T.Matrix4(), world = new T.Matrix4(), chassis = new T.Matrix4()
const glow = new T.Color(), tailGlow = new T.Color(), beamGlow = new T.Color()

function carPaint() {
  return new T.MeshPhysicalMaterial({vertexColors:true,metalness:.2,roughness:.36,clearcoat:1,clearcoatRoughness:.03,side:T.DoubleSide})
}
export class RideView {
  constructor(scene, sky) {
    this.quality=profiles.High
    const bank = this.bank = new Instances(scene,2)
    const paint = carPaint()
    const trim = finished(new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.1,side:T.DoubleSide}))
    const windows = new T.MeshStandardMaterial({vertexColors:true,metalness:.2,roughness:.03,side:T.DoubleSide})
    const light = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    this.materials = {paint,trim,windows,tail:light,beam:light}
    const define = (key,parts)=>{
      for (const [name,s] of Object.entries(parts)) if (s.indices.length) bank.define(key(name),s,this.materials[name],name!=='tail' && name!=='beam')
    }
    for (const [id,{build}] of Object.entries(looks)) {
      const look = Number(id)
      for (const [far,fine] of [['',true],['~',false]]) {
        define(name=>look+name+far,build(fine))
        bank.define('wheel'+look+far,wheel(look,fine),trim)
      }
      bank.define('caliper'+look,caliper(look),trim,false)
    }
    for (const id of [2,3,4]) {
      define(name=>id+name,cycle(id))
      bank.define('wheel'+id,cycleWheel(id),trim)
    }
    bank.define('bar',new Shape().finish(0,.3).box(0x0b0d12,0,-.03,0,1.30,.05,.30).box(0x10131a,0,.03,0,.20,.08,.26),trim)
    bank.define('flash',new Shape().finish(0,.12).box(white,0,0,0,.53,.105,.27).smooth(),light,false)
    bank.define('door',livery(),paint)
    bank.define('cabin',cabin(),trim)
    for (const side of sides) bank.define('leaf'+side,leaf(side),trim)
    bank.define('aura',new T.PlaneGeometry(1,1),sheer(new T.MeshBasicMaterial({
      map:flare(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide
    })),false,false)
    bank.define('shadow',new T.PlaneGeometry(1,1),sheer(new T.MeshBasicMaterial({map:softBox(),transparent:true,depthWrite:false,color:0x000000,opacity:.82})),false,false)
    const plate = texture(256,96,(g)=>{
      g.fillStyle = '#141b2e'
      g.fillRect(0,0,256,96)
      g.font = '700 21px Condensed, sans-serif'
      g.textAlign = 'center'
      g.fillStyle = '#ffb740'
      g.fillText('S U N B R E A K',128,22)
      g.font = '700 68px Condensed, sans-serif'
      g.fillStyle = '#fffae5'
      g.fillText('C O A S T',128,82,224)
    },false)
    bank.define('plate',new T.PlaneGeometry(.519,.184),new T.MeshStandardMaterial({map:plate,roughness:.35}),false)
    const police = texture(512,128,g=>{
      g.clearRect(0,0,512,128)
      g.fillStyle = '#16233d'
      g.font = '900 italic 92px Barlow, sans-serif'
      g.textAlign = 'center'
      g.fillText('POLICE',256,84,440)
      g.fillStyle = '#e9a32c'
      g.fillRect(36,100,440,9)
    })
    bank.define('police',new T.PlaneGeometry(1.26,.315),new T.MeshStandardMaterial({map:police,transparent:true,alphaTest:.4,roughness:.3}),false)
    this.active = new T.Group()
    scene.add(this.active)
    this.cockpit = new Cockpit(scene,this.materials)
    this.lastId = -1
  }
  setPlayer(p) {
    if (this.lastId !== p.id) {
      this.lastId = p.id
      for (const part of this.active.children) {
        part.geometry.dispose()
        part.material.dispose()
      }
      this.active.clear()
      this.lastDamage = -1
      for (const key of partNames) {
        const type = this.bank.types.get(p.id+key)
        if (!type) continue
        const m = mesh(this.active,type.geometry.clone(),copied(type.material),type.cast)
        m.userData.source = type.geometry.attributes.position
        m.name = key
      }
    }
    this.active.getObjectByName('paint').material.color.copy(color(p.paint))
    if (this.lastDamage !== p.damage) {
      this.lastDamage = p.damage
      for (const item of this.active.children) {
        const pos = item.geometry.attributes.position, src = item.userData.source
        for (let i=0;i<pos.count;i++) {
          const x=src.getX(i),y=src.getY(i),z=src.getZ(i)
          const d = clamp(Math.abs(z)/RIDES[p.id].length*2-.559)*p.damage*.01
          pos.setXYZ(i,x+Math.cos(z*9+y*12)*.17*d,y+Math.sin(x*17+z*11)*.29*d,z-z*.369*d)
        }
        pos.needsUpdate = true
      }
    }
    this.active.matrixAutoUpdate = false
    this.active.matrix.copy(chassis)
    this.active.matrixWorldNeedsUpdate = true
    this.active.getObjectByName('tail')?.material.color.copy(tailGlow)
    this.active.getObjectByName('beam')?.material.color.copy(beamGlow)
  }
  draw(p, sky, time, active = false) {
    const { id, x,y,z,a,spin,steer,wreck } = p
    if (id<0) return
    const ride = RIDES[id], look = active ? id : p.look ?? id, {track} = looks[look] ?? {}
    const {bank} = this, {night} = sky, dim = 1/sky.exposure
    vehicleFrame(world,p)
    chassis.multiplyMatrices(world,pose(0,p.compression,0))
    const away = Math.hypot(x-this.eye.x,z-this.eye.z), far = !active && id<2 && away>this.quality.near*2 ? '~' : ''
    // Lamps are measured against the camera's own exposure, so they glow the same by day and by night.
    tailGlow.setScalar((p.brake ? 6.5 : .35+1.5*night)*dim)
    beamGlow.setRGB(1,.95,.86).multiplyScalar((2.4+7*night)*dim)
    if (active) {
      this.setPlayer(p)
      if (!this.active.visible) return
    } else for (const key of partNames) {
      if (!bank.types.has(look+key+far)) continue
      const tint = key==='paint' ? wreck ? soot : p.paint : key==='tail' ? wreck ? burnt : tailGlow : key==='beam' ? wreck ? burnt : beamGlow : wreck ? ash : white
      bank.put(look+key+far,chassis,tint)
    }
    const local = (...args) => matrix.multiplyMatrices(chassis,pose(...args))
    for (const dir of sides) {
      const turn = dir<0 ? -steer*.39 : 0
      if (id>=2) bank.put('wheel'+id,matrix.multiplyMatrices(world,pose(0,ride.wheel,dir*ride.axle*.5,spin,turn)),white)
      else for (const side of sides) {
        // The left wheels are the right ones turned around, so their outer faces show too.
        const flip = side<0 ? Math.PI : 0, at = [side*track,ride.wheel,dir*ride.axle*.5]
        bank.put('wheel'+look+far,matrix.multiplyMatrices(world,pose(...at,spin*side,turn+flip)),wreck ? ash : white)
        if (!far && !wreck) bank.put('caliper'+look,matrix.multiplyMatrices(world,pose(...at,0,turn+flip)),white)
      }
    }
    if (!p.air) bank.put('shadow',pose(x,y+.03,z,-Math.PI/2,-a,0,ride.width*1.34,ride.length*1.16,1))
    if (id<2 && !wreck) {
      if (active && p.damage < 10) bank.put('plate',local(0,id===0?.537:.662,id===0?2.354:2.494))
      for (const s of sides) {
        if (p.brake || night>.32) bank.put('aura',local(.76*s,look===1?.84:look===5?.85:.743,ride.length*.514,0,0,0,1.15,.6,1),glow.setRGB(1,.05,.015).multiplyScalar((p.brake ? .85 : .22)*dim))
        if (night>.31) bank.put('aura',local(.74*s,look===1||look===6?.817:.573,-ride.length*.52,0,0,0,1.7,1.15,1),glow.setRGB(1,.9,.72).multiplyScalar(.42*night*dim))
        if (p.boost && id===0) bank.put('aura',local(.745*s,.318,2.45,0,0,0,.64,.62,1),glow.setRGB(.02,.6,1).multiplyScalar(2.4*dim))
      }
      this.shine(p,ride,sky,away)
    }
    if (p.police) this.patrol(p,local,time,dim,sky)
  }
  // Headlights and tail lights light up the street around them.
  shine(p,ride,sky,away) {
    const {night} = sky, dx = Math.sin(p.a), dz = -Math.cos(p.a), n = ride.length*.5
    if (away>95) return
    if (night>.09) {
      const power = 26*night
      lamps.add(p.x+dx*n,p.y+.75,p.z+dz*n,42,power,power*.92,power*.76,.84,.13,dx*.985,-.15,dz*.985)
    }
    if (p.brake && away<40) {
      const power = (2.2+4*night)/sky.exposure
      lamps.add(p.x-dx*(n+.35),p.y+.7,p.z-dz*(n+.35),6,power*2.4,power*.10,power*.03,-.1,.6,-dx,-.2,-dz)
    }
  }
  patrol(p,local,time,dim,sky) {
    const {bank} = this, h = 1.99, beat = (time*8|0)%2===0
    bank.put('bar',local(0,h,0))
    bank.put('door',chassis,white)
    for (const s of sides) {
      const flash = !p.calm && beat===s>0
      glow.setRGB(...(s>0 ? [1,.03,.015] : [.02,.16,1])).multiplyScalar((flash ? 14 : .16)*dim)
      bank.put('flash',local(s*.38,h+.035,0),glow)
      if (flash) {
        glow.multiplyScalar(.045)
        bank.put('aura',local(s*.38,h+.12,.2,0,0,0,2.6,1.5,1),glow)
        const power = (1.6+26*sky.night)*dim, side = p.a+s*Math.PI/2
        lamps.add(p.x+Math.sin(side)*.5,p.y+h+.5,p.z-Math.cos(side)*.5,30,s>0 ? power : power*.03,s>0 ? power*.04 : power*.18,s>0 ? power*.02 : power)
      }
      if (p.open>.01) bank.put('leaf'+s,local(s*1.09,0,-.62,0,s*1.18*p.open),white)
      else bank.put('police',local(s*1.068,.80,.20,0,s*Math.PI/2),white)
    }
    if (p.open>.01) bank.put('cabin',chassis,white)
  }
  update(game,sky,firstPerson=false) {
    const { player:p,time,arsenal } = game
    this.eye = p
    this.active.visible = p.id>=0 && (!firstPerson || p.id>=2)
    this.bank.begin()
    this.draw(p,sky,time,true)
    this.cockpit.update(p,this.active.matrix,firstPerson,arsenal?.armed)
    if (game.parked) this.draw(game.parked,sky,time)
    if (game.traffic) for (const car of game.traffic.cars) {
      if (Math.hypot(p.x-car.x,p.z-car.z)<this.quality.cars) this.draw(car,sky,time)
    }
    this.bank.end()
    if (p.id>=0 && (p.id>1 || firstPerson || game.rain>.55) && (sky.night>.09 || game.rain>.55)) {
      const dx = Math.sin(p.a), dz = -Math.cos(p.a), power = 26*sky.night+game.rain*8
      lamps.add(p.x+dx*1.2,p.y+.95,p.z+dz*1.2,46,power,power*.92,power*.76,.80,.16,dx*.985,-.17,dz*.985)
    }
  }
}
