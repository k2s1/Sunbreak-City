import * as T from 'three'
import { Instances, pose, span } from './geometry.js'
import { softDot, texture } from './art.js'
import { RIDES } from './drive.js'
import { pierAt, roadX } from './island.js'
import { TAU, clamp, mix, random } from './math.js'
import { isWater } from './trace.js'
import { share, sheer } from './light.js'

const fragments = {
  umbrella:[0xc7a782,0xffffff],trash:[0x294857,0xd0dde7],hydrant:[0xe5381c,0xd8c8b2],
  cone:[0xff6c22,0xefe8e1],barricade:[0xff4e14,0xffedca],barrel:[0xe84825,0xffecca],
  box:[0xc4854b,0xdd9e59],bench:[0xb5743b,0x734332],pot:[0xb47136,0x578b27]
}
const sparks = [0xffb720,0xffecae,0xfc600f], embers = [0xff9a24,0xff6a12,0xffc04a], rubble = [0x2a2624,0x4d443c,0x8a7a66,0x1c1a1c]
const LIMIT = 760

// Lumpy smoke, lit from above. Fire uses the same shape and gives off its own light.
function puff() {
  const rng = random(7741)
  return texture(256,256,g=>{
    for (let i=0;i<86;i++) {
      // Lumps in the middle are painted last and overlap the ones around the edge.
      const a = rng()*TAU, d = Math.sqrt(1-i/86)*rng.range(38,80), r = rng.range(19,44)*(1-d/200)
      const x = 128+Math.cos(a)*d, y = 128+Math.sin(a)*d
      const lit = clamp(.62-(y-128)/190+rng.range(-.16,.16))
      const blob = g.createRadialGradient(x-r*.16,y-r*.34,r*.08,x,y,r)
      for (const [at,shade,alpha] of [[0,1,.5],[.5,.72,.4],[.78,.36,.2],[1,.2,0]]) {
        const tone = Math.round(mix(104,255,lit*shade+.2*shade))
        blob.addColorStop(at,`rgba(${tone},${tone},${tone},${alpha})`)
      }
      g.fillStyle = blob
      g.fillRect(x-r,y-r,r*2,r*2)
    }
  },false)
}
function hole() {
  const rng = random(913)
  return texture(64,64,g=>{
    g.fillStyle = '#efe6d8a0'
    g.beginPath()
    for (let i=0;i<13;i++) {
      const a = i/13*TAU, r = rng.range(17,30)
      g.lineTo(32+Math.cos(a)*r,32+Math.sin(a)*r)
    }
    g.fill()
    const pit = g.createRadialGradient(32,32,0,32,32,16)
    for (const [at,c] of [[0,'#09080a'],[.62,'#15131a'],[.8,'#3b3436d0'],[1,'#5a504a00']]) pit.addColorStop(at,c)
    g.fillStyle = pit
    g.fillRect(0,0,64,64)
  },false)
}
function scorch() {
  const rng = random(5127)
  return texture(256,256,g=>{
    for (let i=0;i<90;i++) {
      const a = rng()*TAU, d = rng()**.8*74, r = rng.range(14,48)*(1-d/150)
      const x = 128+Math.cos(a)*d, y = 128+Math.sin(a)*d
      const blot = g.createRadialGradient(x,y,0,x,y,r)
      blot.addColorStop(0,'#0e0c0f52')
      blot.addColorStop(1,'#0e0c0f00')
      g.fillStyle = blot
      g.fillRect(x-r,y-r,r*2,r*2)
    }
    g.lineCap = 'round'
    for (let i=0;i<34;i++) {
      const a = rng()*TAU, near = rng.range(30,64), far = rng.range(80,122)
      g.strokeStyle = '#100e1234'
      g.lineWidth = rng.range(2,7)
      g.beginPath()
      g.moveTo(128+Math.cos(a)*near,128+Math.sin(a)*near)
      g.lineTo(128+Math.cos(a+.05)*far,128+Math.sin(a+.05)*far)
      g.stroke()
    }
  },false)
}
function wave() {
  return texture(128,128,g=>{
    const ring = g.createRadialGradient(64,64,30,64,64,63)
    for (const [at,c] of [[0,'#fff0'],[.72,'#ffffff30'],[.9,'#ffffffc8'],[1,'#fff0']]) ring.addColorStop(at,c)
    g.fillStyle = ring
    g.fillRect(0,0,128,128)
  },false)
}
// Instances carry no opacity, so each particle's fade travels in an unused corner of its matrix.
function fading(options) {
  const {burning,...rest} = options
  const material = sheer(new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,...rest}))
  // Three.js would otherwise share one program between fire and smoke, because the function below reads the same for both.
  material.customProgramCacheKey = ()=>burning ? 'fire' : 'fading'
  material.onBeforeCompile = shader=>{
    share(shader)
    shader.vertexShader = 'varying float vFade;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      mat4 place = instanceMatrix;
      vFade = 1.-place[0][3];
      place[0][3] = 0.;
      vec4 mvPosition = modelViewMatrix*place*vec4(transformed,1.);
      gl_Position = projectionMatrix*mvPosition;`)
    shader.fragmentShader = 'varying float vFade;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      diffuseColor.a *= vFade;
      #include <opaque_fragment>`)
    // Purely additive fire turns white in front of a bright sky, so flames also cover most of what is behind them.
    if (burning) shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>',
      'gl_FragColor = vec4(gl_FragColor.rgb*gl_FragColor.a,gl_FragColor.a*.8);')
  }
  return material
}

const heat = [[0,2,1.6,.95],[.12,1.6,.96,.25],[.34,1.25,.4,.045],[.62,.64,.11,.018],[1,.09,.05,.05]]
const tint = new T.Color(), cool = new T.Color(), warm = new T.Color()
function glow(life) {
  let i = 1
  while (i<heat.length-1 && life>heat[i][0]) i++
  const [t0,...a] = heat[i-1], [t1,...b] = heat[i], k = clamp((life-t0)/(t1-t0))
  return tint.setRGB(mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k))
}
const flat = new T.Matrix4(), at = new T.Vector3(), size = new T.Vector3(), end = new T.Vector3()
const facing = new T.Quaternion(), roll = new T.Quaternion(), forward = new T.Vector3(0,0,1)

export class Effects {
  constructor(scene,island) {
    this.island = island
    this.rng = random(213642)
    this.parts = []
    this.tracks = []
    this.jets = []
    this.fires = []
    this.decals = []
    this.shells = []
    this.next = 0
    this.time = 0
    this.light = 1
    this.quality = null
    const bank = this.bank = new Instances(scene)
    bank.define('chunk',new T.BoxGeometry(),new T.MeshLambertMaterial(),true)
    bank.define('casing',new T.CylinderGeometry(.5,.5,1,9),new T.MeshLambertMaterial(),false)
    bank.define('spark',new T.BoxGeometry(),new T.MeshBasicMaterial(),false)
    bank.define('spray',new T.SphereGeometry(.5,5,3),sheer(new T.MeshBasicMaterial({transparent:true,opacity:.69})),false)
    bank.define('mark',new T.PlaneGeometry(),sheer(new T.MeshBasicMaterial({transparent:true,opacity:.56,depthWrite:false})),false)
    const plane = new T.PlaneGeometry()
    bank.define('hole',plane,fading({map:hole(),side:T.FrontSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),false,false)
    bank.define('scorch',plane,fading({map:scorch(),side:T.FrontSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),false,false)
    bank.define('smoke',plane,sheer(new T.MeshBasicMaterial({
      transparent:true,map:softDot(),opacity:.34,depthWrite:false,side:T.DoubleSide
    })),false,true,1)
    const lumps = puff()
    bank.define('cloud',plane,fading({map:lumps}),false,false,1)
    bank.define('wave',plane,fading({map:wave(),blending:T.AdditiveBlending,fog:false}),false,false,2)
    bank.define('fire',plane,fading({
      map:lumps,burning:true,premultipliedAlpha:true,fog:false
    }),false,false,2)
    bank.define('streak',new T.CylinderGeometry(.06,.5,1,5),new T.MeshBasicMaterial({fog:false}),false,false)
    bank.prepare()
  }
  // Fewer particles on the lightest setting.
  get rich() { return this.quality?.shadows===0 ? .5 : 1 }
  spawn(type,x,y,z,vx,vy,vz,color,s,life,more) {
    const rng = this.rng
    if (this.parts.length<LIMIT*this.rich) this.parts.push({type,x,y,z,vx,vy,vz,color,s,born:this.time,life,rot:rng()*6,spin:rng.range(-9,9),...more})
  }
  // Billboards that slow down, rise and change size: `grow` is their final size relative to `s`.
  drift(type,x,y,z,vx,vy,vz,s,life,{grow=2,drag=2,rise=0,dense=.7,from=0xffffff,to=from,wait=0}={}) {
    const {rng} = this
    this.spawn(type,x,y,z,vx,vy,vz,from,s,life,{born:this.time+wait,grow,drag,rise,dense,to,rot:rng.range(-.8,.8)+(type==='fire' ? rng()*TAU : 0),spin:rng.range(-.7,.7)})
  }
  decal(type,{x,y,z,nx=0,ny=1,nz=0},s,life) {
    this.decals.push({type,x:x+nx*.022,y:y+ny*.022,z:z+nz*.022,nx,ny,nz,s,life,born:this.time,rot:this.rng()*TAU})
    if (this.decals.length>120) this.decals.shift()
  }
  handle(type,who,info,hit) {
    const {x,y,z,a} = who, rng = this.rng
    const dx = Math.sin(a), dz = -Math.cos(a)
    if (type==='break') {
      const colors = fragments[who.kind]||[0xfff1d7,0x674a32]
      const b = who.kind==='umbrella' || who.kind==='lounger'
      if (who.kind==='hydrant') this.jets.push({x,y,z,until:this.time+6,next:0})
      for (let i=0; i<14;i++) this.spawn('chunk',x+rng.range(-.48,.48),y+rng()*.96,z+rng.range(-.42,.42),
        info.vx*.3+rng.range(-6,6),rng.range(3,12),info.vz*.3+rng.range(-6,6),
        (b && i%2===0)?who.tint:rng.pick(colors),rng.range(.064,.28),rng.range(1.55,4))
    } else if (type==='crash' || type==='land') {
      const nx = hit?.nx || 0, nz=hit?.nz || 0
      for (let k=0;k<Math.min(46,info*1.9);k++) this.spawn('spark',x-nx*1.15,y+.39,z-nz*1.15,
        rng.range(-6,6),rng.range(.5,7),rng.range(-6,6),rng.pick(sparks),rng.range(.042,.095),rng.range(.13,.6))
    } else if (type==='splash') {
      for (let i=0;i<33;i++) this.spawn('spray',x,y+.15,z,rng.range(-6,6),rng.range(3,9),rng.range(-6,6),0xa8edfc,rng.range(.08,.28),rng.range(.45,1.16))
    } else if (type==='engine') {
      this.spawn('smoke',x+dx*1.2,y+1,z+dz*1.2,rng.range(-.39,.39),1.33,rng.range(-.4,.4),0x302d39,1.3,1.27)
    } else if (type==='throw') {
      for (let i=0;i<3;i++) this.drift('cloud',x,y,z,rng.range(-.6,.6),rng.range(.2,.9),rng.range(-.6,.6),
        .1,rng.range(.2,.4),{grow:3.4,drag:3,dense:.25,from:0xe9e4e2})
    } else if (type==='stick') {
      this.drift('cloud',x,y,z,0,.4,0,.12,.3,{grow:2.6,drag:4,dense:.4,from:0xd8d2c8})
    } else if (type==='cash') {
      for (let i=0;i<5;i++) this.spawn('chunk',x+rng.range(-.3,.3),y+rng()*.4,z+rng.range(-.3,.3),
        rng.range(-1.6,1.6),rng.range(1.4,3.2),rng.range(-1.6,1.6),info==='gold' ? 0xffd95e : 0xa8e0a8,rng.range(.03,.06),rng.range(.5,1),{lump:true})
      this.drift('cloud',x,y+.3,z,0,.8,0,.2,.5,{grow:2.2,drag:2,dense:.3,from:info==='gold' ? 0xf3e2ae : 0xcfe8cf})
    } else if (type==='vault') {
      // Twisted steel and dust where the round door stood.
      for (let i=0;i<14;i++) this.spawn('chunk',x+rng.range(-.4,.4),y+rng.range(-.9,.9),z+rng.range(-.9,.9),
        rng.range(2,7),rng.range(-1,4),rng.range(-5,5),rng.pick([0x2a2d33,0x42464e,0x5a5044]),rng.range(.07,.24),rng.range(1.8,3.6),{lump:true})
      for (let i=0;i<6;i++) this.drift('cloud',x,y+rng.range(-.6,.8),z+rng.range(-.6,.6),rng.range(.5,2),rng.range(.4,1.4),rng.range(-1,1),
        rng.range(.5,.9),rng.range(1,2.2),{grow:2.8,drag:2.6,dense:.6,from:0x8d8578,to:0x5d5750})
    } else if (type==='gun') this.shells.push(info)
    else if (type==='impact') this.impact(who,info)
    else if (type==='launch') this.launch(who)
    else if (type==='explode') this.explode(who,info)
    else if (type==='fire') {
      this.fires = this.fires.filter(fire=>fire.car!==who)
      this.fires.push({car:who,until:this.time+info,next:0,count:0})
    } else if (type==='trail' && this.time>=this.next) {
      this.next = this.time+.025
      const ride = RIDES[who.id]
      for (const side of [-1,1]) {
        const w = who.id<2 ? side*ride.width*.422 : 0
        const xx = x-dx*ride.axle*.49-dz*w, zz = z-dz*ride.axle*.49+dx*w
        if (who.wet) {
          this.spawn('spray',xx,y+.164,zz,rng.range(-4,4),rng.range(2.1,6),rng.range(-4,4),0xc0efff,.216,.93)
        } else if (info.drifting || info.sand || who.brake) {
          this.spawn('smoke',xx,y+.139,zz,rng.range(-.7,.7),rng.range(.16,1.48),rng.range(-.67,.67),info.sand?0xffd496:0xd8deed,1.6,.93)
          const length = clamp(who.speed*.046,.18,2.72)
          this.tracks.push({x:xx,y:y+.021,z:zz,a,width:who.id<2?.231:.107,length,born:this.time,sand:info.sand})
          if (this.tracks.length>258) this.tracks.shift()
        }
        if (who.boost && who.id<3) this.spawn('spark',x-dx*ride.length*.5-dz*w*.84,
          y+.328,z-dz*ride.length*.5+dx*w*.84,-dx*4,.32,-dz*4,0x63edff,.051,.128)
      }
    }
  }
  streaks(count,x,y,z,nx,ny,nz,speed,spread) {
    const {rng} = this
    for (let i=0;i<count*this.rich;i++) {
      const v = speed*rng.range(.4,1.15)
      this.spawn('streak',x,y,z,nx*v+rng.range(-spread,spread),ny*v+rng.range(-spread*.4,spread),nz*v+rng.range(-spread,spread),
        rng.pick(embers),rng.range(.009,.018),rng.range(.12,.42))
    }
  }
  impact(hit,kind) {
    const {rng} = this, {x,y,z,nx,ny,nz,obj} = hit
    const dust = (color,s,life,dense=.5,n=2)=>{
      for (let i=0;i<n;i++) this.drift('cloud',x+nx*.05,y+ny*.05,z+nz*.05,
        nx*rng.range(.6,2)+rng.range(-.4,.4),ny*rng.range(.6,2)+rng.range(.1,.6),nz*rng.range(.6,2)+rng.range(-.4,.4),
        s*rng.range(.8,1.3),life*rng.range(.7,1.2),{grow:3.6,drag:4,dense,from:color})
    }
    const bits = (color,n,lump=true)=>{
      for (let i=0;i<n;i++) this.spawn('chunk',x+nx*.05,y+ny*.05,z+nz*.05,
        nx*rng.range(1,4)+rng.range(-1.6,1.6),ny*rng.range(1,4)+rng.range(0,2.6),nz*rng.range(1,4)+rng.range(-1.6,1.6),
        color,rng.range(.022,.055),rng.range(.4,.9),{lump})
    }
    if (kind==='water') {
      for (let i=0;i<7;i++) this.spawn('spray',x,y+.05,z,rng.range(-1.1,1.1),rng.range(2,5.6),rng.range(-1.1,1.1),0xc4f3fb,rng.range(.06,.15),rng.range(.3,.62))
    } else if (kind==='ground') {
      const sand = !pierAt(x,z) && x>roadX(0,z)+12
      dust(sand ? 0xf3d6a2 : 0xc4bfb8,sand ? .24 : .16,sand ? .7 : .5,sand ? .7 : .5,sand ? 3 : 2)
      bits(sand ? 0xe2bd83 : 0x77736f,sand ? 4 : 2)
      this.decal('hole',hit,sand ? .2 : .13,14)
    } else if (kind==='car') {
      this.streaks(6,x,y,z,nx,ny,nz,5.5,2.6)
      dust(0x8d8a92,.1,.32,.4,1)
    } else if (kind==='person') dust(0xf4ead8,.13,.3,.45,2)
    else {
      const wood = ['palm','tree'].includes(obj?.kind), steel = !wood && !obj?.color
      if (steel) this.streaks(4,x,y,z,nx,ny,nz,4.4,2.2)
      dust(wood ? 0xb99a70 : obj?.color ?? 0xcfc8bd,.17,.55,.55)
      bits(wood ? 0x8e6a42 : 0xd9cfbf,3,!wood)
      if (!wood && obj?.w) this.decal('hole',hit,.13,14)
    }
  }
  // Back-blast from the rear of the tube. It stays short, because the camera looks over the same shoulder.
  launch({x,y,z,a,dir}) {
    const {rng} = this
    const bx = x+Math.cos(a)*.2-dir.x*.68, by = y+.12-dir.y*.68, bz = z+Math.sin(a)*.2-dir.z*.68
    for (let i=0;i<8;i++) {
      const v = rng.range(1.4,4.2)
      this.drift('cloud',bx,by,bz,-dir.x*v+rng.range(-1,1),-dir.y*v+rng.range(-.7,.7),-dir.z*v+rng.range(-1,1),
        rng.range(.16,.3),rng.range(.3,.62),{grow:3,drag:5,dense:.4,from:0xf4e6d4,to:0xc9c3c4})
    }
    for (let i=0;i<4;i++) {
      const v = rng.range(2,5)
      this.drift('fire',bx,by,bz,-dir.x*v,-dir.y*v,-dir.z*v,.24,.12,{grow:1.7,drag:6})
    }
  }
  explode({x,y,z},reach) {
    const {rng,island,rich} = this, k = reach/8.6
    const floor = Math.max(-.5,island.ground(x,z)), low = y-floor<3.2, water = isWater(island,x,z)
    this.drift('fire',x,y+.5,z,0,0,0,7.6*k,.13,{grow:1.2,drag:0})
    this.drift('fire',x,y+.5,z,0,1,0,5.4*k,.36,{grow:1.3,drag:0})
    if (low && !water) this.drift('wave',x,floor+.09,z,0,0,0,3*k,.34,{grow:5.6,drag:0,dense:.5,from:0xffe3bd})
    for (let i=0;i<30*rich;i++) {
      const a = rng()*TAU, up = rng(), v = rng.range(4,12.5)*k, flatly = Math.sqrt(1-up*up*.7)
      this.drift('fire',x+Math.cos(a)*.7,y+.2+up*.8,z+Math.sin(a)*.7,Math.cos(a)*v*flatly,v*(up*.95+.12),Math.sin(a)*v*flatly,
        rng.range(1.7,3.5)*k,rng.range(.42,.98),{grow:1.7,drag:4.6,rise:5,wait:rng()*.06})
    }
    for (let i=0;i<20*rich;i++) {
      const a = rng()*TAU, v = rng.range(1.5,7)*k
      this.drift('cloud',x+Math.cos(a)*.9,y+.6+rng()*1.1,z+Math.sin(a)*.9,Math.cos(a)*v,rng.range(2,8)*k,Math.sin(a)*v,
        rng.range(1.7,2.9)*k,rng.range(1.7,3.9),{grow:2.6,drag:2.4,rise:1.5,dense:.78,from:0x4a322a,to:0x46434a,wait:.05+rng()*.17})
    }
    if (low) for (let i=0;i<18*rich;i++) {
      const a = i/18/rich*TAU+rng()*.3, v = rng.range(9,15)*k
      if (water) this.spawn('spray',x+Math.cos(a),floor+.6,z+Math.sin(a),Math.cos(a)*v*.4,rng.range(5,14),Math.sin(a)*v*.4,0xd3f6fb,rng.range(.2,.5),rng.range(.7,1.4))
      else this.drift('cloud',x+Math.cos(a)*1.3,floor+.35,z+Math.sin(a)*1.3,Math.cos(a)*v,rng.range(.2,1.3),Math.sin(a)*v,
        rng.range(.8,1.4),rng.range(.75,1.35),{grow:2.7,drag:4.2,rise:.4,dense:.5,from:0xd9c6a8,to:0xb8aca0})
    }
    for (let i=0;i<34*rich;i++) {
      const a = rng()*TAU, v = rng.range(6,21)*k
      this.spawn('streak',x,y+.3,z,Math.cos(a)*v,rng.range(3,17)*k,Math.sin(a)*v,rng.pick(embers),rng.range(.016,.036),rng.range(.4,1.25))
    }
    for (let i=0;i<20*rich;i++) this.spawn('chunk',x+rng.range(-.8,.8),y+rng(),z+rng.range(-.8,.8),
      rng.range(-10,10)*k,rng.range(4,14)*k,rng.range(-10,10)*k,rng.pick(rubble),rng.range(.06,.26),rng.range(1.8,4.2),{lump:true})
    if (low && !water) this.decal('scorch',{x,y:floor,z},rng.range(5.6,7)*k,26)
  }
  // Flames and smoke on a damaged or destroyed ride.
  blaze(fire) {
    const {rng} = this, {car} = fire, {length,width} = RIDES[car.id]
    const wane = mix(.45,1,clamp((fire.until-this.time)/5)), big = (car.id<2 ? 1 : .6)*(car.wreck ? 1.15 : .8)*wane
    const lx = rng.range(-.36,.36)*width, lz = car.wreck ? rng.range(-.36,.3)*length : rng.range(-.4,-.24)*length
    const c = Math.cos(car.a), s = Math.sin(car.a)
    const x = car.x+c*lx-s*lz, z = car.z+s*lx+c*lz, y = car.y+(car.wreck ? rng.range(.45,1.2) : .85)*(car.id<2 ? 1 : .8)
    this.drift('fire',x,y,z,car.vx*.6+rng.range(-.4,.4),rng.range(1,2.4),car.vz*.6+rng.range(-.4,.4),
      rng.range(.75,1.45)*big,rng.range(.34,.72),{grow:.5,drag:1.2,rise:3})
    if (fire.count++%3) return
    this.drift('cloud',x,y+.8*big,z,car.vx*.3+rng.range(-.3,.3),rng.range(1.9,3.3),car.vz*.3+rng.range(-.3,.3),
      rng.range(.7,1.2)*big,rng.range(1.5,2.9),{grow:3.3,drag:.5,rise:.4,dense:.6,from:0x2b272a,to:0x514d52})
    if (rng()<.3) this.spawn('streak',x,y+.3,z,rng.range(-1.4,1.4),rng.range(2,5),rng.range(-1.4,1.4),0xffa53a,.016,rng.range(.4,.9))
  }
  wake(rocket) {
    const {rng} = this, {dir} = rocket
    const x = rocket.x-dir.x*.45, y = rocket.y-dir.y*.45, z = rocket.z-dir.z*.45
    const from = rocket.wake ??= {x,y,z}, gap = Math.hypot(x-from.x,y-from.y,z-from.z)
    const n = Math.floor(gap/(.55/this.rich))
    for (let i=1;i<=n;i++) {
      const t = i/n
      this.drift('cloud',mix(from.x,x,t),mix(from.y,y,t),mix(from.z,z,t),-dir.x*1.6+rng.range(-.35,.35),rng.range(-.1,.5),-dir.z*1.6+rng.range(-.35,.35),
        rng.range(.24,.36),rng.range(.7,1.35),{grow:4.2,drag:1.6,rise:.25,dense:.56,from:0xfff3e4,to:0xb9b3b8})
    }
    if (n) Object.assign(from,{x,y,z})
    // The glow builds up once the rocket is clear of whoever fired it.
    const glare = clamp((this.time-rocket.born)*5-.1)
    this.board('fire',x,y,z,rng()*TAU,.95*glare,.95*glare,tint.setRGB(1.5,1,.45),1)
    this.board('fire',x-dir.x*.35,y-dir.y*.35,z-dir.z*.35,rng()*TAU,.65*glare,.65*glare,tint.setRGB(1.3,.5,.1),1)
  }
  // Casings and barrel smoke leave the weapon where it was drawn this frame.
  eject(index,game,{armory,firstPerson}) {
    const {rng} = this, {player:p,arsenal} = game, k = firstPerson ? .5 : 1, shell = index===2
    const {muzzle:m,ejector:e} = armory, a = arsenal.yaw, c = Math.cos(a), s = Math.sin(a)
    const right = rng.range(1.7,2.7)*k, back = rng.range(-.2,.7)*k
    this.spawn('casing',e.x,e.y,e.z,p.vx+c*right-s*back,p.vy*.5+rng.range(1.5,2.5),p.vz+s*right+c*back,shell ? 0xff5946 : 0xf0b13e,
      (shell ? .02 : .0105)*(firstPerson ? .5 : 1.4),1.3,{long:shell ? 3 : 2.3})
    if (!shell && rng()>.4) return
    for (let i=0;i<(shell ? 3 : 1);i++) this.drift('cloud',m.x,m.y,m.z,p.vx+s*rng.range(.6,2.4),rng.range(.1,.6),p.vz-c*rng.range(.6,2.4),
      .12*k,rng.range(.3,.6),{grow:4.5,drag:3,dense:.2,from:0xe9e4e2})
  }
  board(type,x,y,z,turn,w,h,c,fade) {
    flat.compose(at.set(x,y,z),facing.copy(this.view).multiply(roll.setFromAxisAngle(forward,turn)),size.set(w,h,1))
    flat.elements[3] = 1-fade
    this.bank.put(type,flat,c)
  }
  update(game,dt,view) {
    const {rng,bank} = this, {yaw} = view
    this.time = game.time
    this.view = view.camera.quaternion
    this.light = 1-.74*view.night
    bank.begin()
    this.jets = this.jets.filter(o=>this.time<o.until)
    for (const jet of this.jets) {
      if (jet.next<=this.time) {
        jet.next = this.time+.035
        for (let j=0;j<2;j++) this.spawn('spray',jet.x,jet.y,jet.z,rng.range(-1.15,1.15),rng.range(9,13),rng.range(-1.1,1.1),0x95eaff,.174,1.55)
      }
    }
    for (const index of this.shells.splice(0)) this.eject(index,game,view)
    this.fires = this.fires.filter(({car,until})=>this.time<until && (car===game.parked || game.traffic?.cars.includes(car)))
    for (const fire of this.fires) {
      fire.next = Math.max(fire.next,this.time-.1)
      for (;fire.next<=this.time;fire.next+=.042/this.rich) this.blaze(fire)
    }
    for (const rocket of game.arsenal?.rockets || []) this.wake(rocket)
    // Thrown bombs, blinking while they wait for the trigger.
    for (const bomb of game.arsenal?.bombs || []) {
      const blink = Math.sin(this.time*9)>0
      bank.put('chunk',pose(bomb.x,bomb.y,bomb.z,bomb.turn,bomb.turn*.6,0,.07,.045,.07),bomb.fuse>0 ? 0xff4030 : blink ? 0x8f2626 : 0x23262c)
    }
    let left=0
    for (const part of this.parts) {
      const life = (this.time-part.born)/part.life
      if (life>=1) continue
      this.parts[left++] = part
      if (life<0) continue
      const {type,color} = part
      if (part.grow) {
        this.waft(part,life,dt)
        continue
      }
      if (type!=='smoke') part.vy -= 18*dt
      part.x+=part.vx*dt
      part.y+=part.vy*dt
      part.z+=part.vz*dt
      part.rot += part.spin*dt
      if (type==='chunk' || type==='casing') {
        const ground = game.island.ground(part.x,part.z)+.077*Math.min(1,part.s*12)
        if (part.y<ground) {
          part.y = ground
          part.vx *= .54
          part.vz *= .54
          part.vy = Math.abs(part.vy)*.32
          part.spin *= .31
        }
      }
      let s=part.s*clamp((1-life)*3)
      const {x,y,z,rot}=part
      if (type==='smoke') {
        s *= .43+life*1.4
        bank.put(type,pose(x,y,z,0,-yaw,0,s),color)
      } else if (type==='streak') {
        at.set(x,y,z)
        bank.put(type,span(at,end.set(x-part.vx*.028,y-part.vy*.028,z-part.vz*.028),s),color)
      } else if (part.long) bank.put(type,pose(x,y,z,rot,rot*.6,rot*.31,s,s*part.long,s),color)
      else if (part.lump) bank.put(type,pose(x,y,z,rot,rot*.6,rot*.31,s,s*.62,s*.84),color)
      else bank.put(type,pose(x,y,z,rot,rot*.6,rot*.31,s*.66,s*.38,s*(type==='spray'?1.1:2.46)),color)
    }
    this.parts.length=left
    while (this.tracks[0]?.born<this.time-11) this.tracks.shift()
    for (const t of this.tracks) bank.put('mark',pose(t.x,t.y,t.z,-Math.PI/2,-t.a,0,t.width,t.length,1),t.sand?0xaa7846:0x191726)
    this.decals = this.decals.filter(d=>this.time-d.born<d.life)
    for (const d of this.decals) {
      facing.setFromUnitVectors(forward,at.set(d.nx,d.ny,d.nz)).multiply(roll.setFromAxisAngle(forward,d.rot))
      flat.compose(at.set(d.x,d.y,d.z),facing,size.set(d.s,d.s,1))
      flat.elements[3] = 1-clamp((1-(this.time-d.born)/d.life)*4)
      bank.put(d.type,flat,tint.setScalar(d.type==='hole' ? this.light : 1))
    }
    bank.end()
  }
  waft(part,life,dt) {
    const {type,s,grow,dense} = part, slow = Math.exp(-part.drag*dt)
    part.vx *= slow
    part.vz *= slow
    part.vy = part.vy*slow+part.rise*dt
    part.x += part.vx*dt
    part.y += part.vy*dt
    part.z += part.vz*dt
    part.rot += part.spin*dt
    const w = s*mix(1,grow,1-(1-life)**2.2)
    if (type==='fire') return this.board(type,part.x,part.y,part.z,part.rot,w,w,glow(life),clamp((1-life)*2.4))
    const fade = dense*Math.min(1,life*9)*clamp((1-life)*1.6)
    if (type==='wave') {
      flat.copy(pose(part.x,part.y,part.z,-Math.PI/2,0,0,w))
      flat.elements[3] = 1-fade
      return this.bank.put(type,flat,warm.set(part.color))
    }
    // Smoke starts out lit by the fire inside it and takes on the light of the city as it spreads.
    warm.set(part.color).lerp(cool.set(part.to),Math.min(1,life*1.8)).multiplyScalar(this.light)
    this.board(type,part.x,part.y,part.z,part.rot,w,w,warm,fade)
  }
}
