import * as T from 'three'
import { COLORS, END, PIER, WHEEL, shore } from './island.js'
import { frond, softDot } from './art.js'
import { Instances, mesh, pose, Shape } from './geometry.js'
import { random, TAU } from './math.js'

const white = 0xfff9e9, iron = 0x384353, wood = 0xb6703f, coral = 0xff5845
const sides = [-1,1], rng = random(73104)

function palms(bank, solid) {
  const trunk = new Shape(), leaves = new Shape(), far = new Shape()
  const stem = t => [.83*t*t,8.65*t,.47*Math.sin(t*Math.PI)]
  for (let i=0;i<23;i++) {
    const t = i/23, a = stem(t), b = stem(t+1/23)
    const r = .162 + .145*(1-t)**3 + .077*t**9
    trunk.rod(i%3===1 ? 0x996447 : 0xad7452,a,b,r,r*.89,8)
    trunk.rod(0x634033,a,stem(t+.006),r+.005,r+.007,8)
  }
  far.rod(0x83503a,stem(0),stem(1),.285,.156,6)
  for (let i=0; i<8;i++) {
    const a = i*TAU/8
    trunk.oval(i%2?0x708530:0x846023,.83+.32*Math.sin(a),8.41+rng()*.32,.3*Math.cos(a),.38,.51,.37,0,0,0,6)
  }
  for (let i=0;i<19;i++) {
    const a = i*2.4
    const sx = Math.sin(a), sz = Math.cos(a)
    const length = i<12 ? rng.range(3.5,4.83) : rng.range(1.87,3.16)
    const strength = i<7 ? rng.range(.19,.49) : i<13 ? rng.range(.67,.95) : rng.range(1.33,1.72)
    const curl = rng.range(.58,.88)
    const leaf = (t, s) => {
      const y = 8.6 + (t*strength - t*t*curl)*length - Math.abs(s)*.42*t
      return [.83+sx*t*length-s*sz,y,sz*t*length+s*sx]
    }
    for (let j=0; j<5; j++) {
      const t = j/5, u = (j+1)/5
      for (const side of sides) {
        const w = side * length * .222
        const v = (side + 1)/2
        leaves.face(i<6 ? 0xbee1b1 : 0xffffff,leaf(t,0),leaf(u,0),leaf(u,w),leaf(t,w),
          [t,.5,u,.5,u,v,t,v])
      }
    }
    if (i<14) {
      const c = rng.pick([0x599438,0x7eae45,0x418649])
      far.face(c,leaf(0,0),leaf(.5,-.42),leaf(1,0),leaf(.5,.42))
    }
  }
  bank.define('palm',trunk,solid)
  bank.define('fronds',leaves,new T.MeshLambertMaterial({
    map:frond(),side:T.DoubleSide,alphaTest:.34, vertexColors:true, shadowSide:T.DoubleSide, emissive:0x0b1b04
  }))
  const double = solid.clone()
  double.side = T.DoubleSide
  bank.define('palmFar',far,double,false)
  const tree = new Shape(), distant = new Shape()
  tree.rod(0x684b35,[0,0,0],[0,3.34,0],.43,.2)
  distant.rod(0x62442f,[0,0,0],[0,3.75,0],.4,.24,5)
  for (let i=0;i<7;i++) {
    const a=i*2.4, r = rng.range(1,2.4)
    const x=Math.cos(a)*r,z=Math.sin(a)*r, y=rng.range(3.1,5.8)
    tree.rod(0x78563f,[0,1.5,0],[x,y,z],.17,.056)
    tree.oval(rng.pick([0x5c9d44,0x43814a,0x77ad45]),x,y,z,4,3,4,0,a,0,7)
  }
  tree.oval(0x70a94d,0,6,0,5,4,5)
  distant.oval(0x518845,0,4.25,0,7,6,7,0,0,0,6)
  bank.define('tree',tree,solid)
  bank.define('treeFar',distant,solid,false)
}

export function defineProps(bank, solid) {
  const tint = new Set(), extra = new Set()
  const double = solid.clone()
  double.side = T.DoubleSide
  const define = (key, main, detail) => {
    bank.define(key,main,double)
    if (detail) {
      tint.add(key)
      extra.add(key)
      bank.define(key+'Detail',detail,solid)
    }
  }
  palms(bank,solid)
  const parasol = new Shape(), shade = new Shape().cyl(wood,0,1.17,0,.048,2.31,.03)
  for (let i=0; i<14; i++) {
    const a=i*TAU/14, b=(i+1)*TAU/14
    const p = (t,r,y) => [Math.sin(t)*r,y,Math.cos(t)*r]
    const s = i%2 ? parasol : shade
    s.face(white,p(a,0,2.48),p(a,1,2.29),p(b,1,2.29))
    s.face(white,p(a,1,2.29),p(a,1.55,2),p(b,1.55,2),p(b,1,2.29))
    s.face(white,p(a,1.55,2),p(a,1.55,1.86),p(b,1.55,1.86),p(b,1.55,2))
    shade.rod(0xdaceaa,p(a,0,2.39),p(a,1.54,1.98),.015)
  }
  shade.oval(white,0,2.5,0,.14,.14,.14)
  define('umbrella',parasol,shade)
  const chair = new Shape().box(white,0,.36,-.29,.74,.075,1.46).box(white,0,.64,.7,.74,.075,.93,-.74)
  const frame = new Shape()
  for (const s of sides) {
    frame.box(white,s*.386,.32,-.3,.056,.077,1.51)
    frame.box(white,s*.386,.635,.7,.058,.08,.99,-.74)
    for (const z of [-.81,.29]) frame.box(white,s*.37,.17,z,.052,.35,.061)
    frame.box(white,s*.248,.404,-.29,.026,.01,1.46)
  }
  frame.box(white,0,.864,.82,.666,.11,.29,-.74)
  define('lounger',chair,frame)
  const towel = new Shape().box(white,0,.024,0,.99,.032,1.9)
  const piping = new Shape()
  for (const s of sides) for (const z of [.72,.79]) piping.box(white,0,.043,s*z,.99,.012,.036)
  define('towel',towel,piping)
  const surf = new Shape().oval(white,0,1.03,0,.57,2.26,.14,-.21)
  define('board',surf,new Shape().box(white,0,1,.071,.081,2, .025,-.21))
  define('ball',new Shape().oval(white,0,.25,0,.5,.5,.5),new Shape().torus(white,0,.25,0,.216,.042,.5,.1,0,12))
  const guard = new Shape().box(white,0,2.18,0,2.82,1.42,2.4)
    .box(white,0,3.93,0,3.2,.24,2.94,0,0,-.08)
    .box(white,0,2.12,1.85,4.52,.16,.14).box(white,0,2.08,-1.85,4.52,.16,.14)
  const shack = new Shape().box(0xfffbde,0,1.49,0,4.6,.23,3.85)
    .box(0x2d7893,0,3.33,0,2.77,1.14,2.38).box(coral,0,4.1,0,3.79,.108,3.4,0,0,-.08)
    .cyl(white,-1.5,4.83,-.9,.045,2.8)
    .box(coral,-.88,5.88,-.9,1.27,.63,.041)
  for (const s of sides) for (const t of sides) {
    shack.box(wood,s*1.63,.77,t*1.35,.24,1.66,.24)
    shack.box(white,s*1.36,3.38,t*1.15,.14,1.22,.15)
    shack.box(white,s*2.18,1.93,t*1.84,.11,.89,.12)
    shack.box(white,s*.37,3.37,t*1.2,.077,1.36,.05)
  }
  for (let i=0;i<8;i++) shack.box(white,2.1+i*.3,1.36-i*.18,0,.37,.13,1.37)
  shack.box(coral,0,2.29,1.22,.19,.82,.041).box(coral,0,2.29,1.22,.88,.20,.047)
  define('guard',guard,shack)
  const kiosk = new Shape().box(white,0,.64,0,3.72,1.24,2.42).box(white,0,2.73,0,4.31,.21,3.12)
  const hut = new Shape().box(wood,0,1.31,0,4.02,.13,2.83)
    .box(white,0,2.57,0,4.32,.16,3.13).box(0x527989,0,1.8,-1.13,3.66,1.06,.13)
  for (const s of sides) for (const t of sides) hut.box(white,s*1.72,1.94,t*1.1,.1,1.32,.11)
  define('kiosk',kiosk,hut)
  const table = new Shape().cyl(white,0,.94,0,.75,.12,.75,14)
  const chairs = new Shape().cyl(iron,0,.46,0,.11,.89).cyl(iron,0,.055,0,.38,.11)
  for (const s of sides) {
    chairs.box(wood,0,.49,s*.97,.51,.08,.53).box(wood,0,.82,s*1.22,.51,.62,.074)
    for (const t of sides) chairs.box(iron,t*.19,.24,s*.97,.06,.49,.44)
  }
  define('table',table,chairs)
  const bench = new Shape()
  for (let i=0;i<4;i++) bench.box(wood,-.24+i*.158,.46,0,.131,.093,2.1)
  for (let i=0;i<3;i++) bench.box(wood,-.29,.64+.16*i,0,.098,.13,2.1)
  for (const s of sides) bench.box(iron,0,.19,s*.83,.45,.41,.086).box(iron,-.27,.52,s*.83,.071,.84,.086)
  define('bench',bench)
  define('trash',new Shape().cyl(0x1a6475,0,.49,0,.316,.98,.4,10).cyl(iron,0,.996,0,.426,.14,.404)
    .cyl(0x141c30,0,1.064,0,.25,.02).cyl(white,0,.83,0,.398,.052))
  const pot = new Shape().cyl(white,0,.37,0,.31,.71,.48)
  const plant = new Shape().cyl(0x61483c,0,.74,0,.42,.05)
  for (let i=0;i<10;i++) plant.oval(i%2 ? 0x45954e : 0x94b937,0,1,0,.25,.91,.23,.75,i*2.4,0,6)
  define('pot',pot,plant)
  define('hydrant',new Shape().cyl(0xe23518,0,.44,0,.17,.88).cyl(0xe23518,0,.57,0,.124,.63,.133,9,0,0,Math.PI/2)
    .cyl(0xffb829,0,.9,0,.21,.22,.068).cyl(iron,0,.09,0,.26,.12))
  define('cone',new Shape().box(iron,0,.04,0,.55,.081,.55).cyl(0xff5415,0,.38,0,.23,.68,.048)
    .cyl(white,0,.46,0,.154,.14,.113))
  define('bollard',new Shape().cyl(0x39798c,0,.41,0,.11,.84,.103).cyl(white,0,.61,0,.115,.11)
    .cyl(0x2f555d,0,.08,0,.16,.12))
  const box = new Shape().box(0xac6536,0,.69,0,1.36,1.38,1.36)
  for (const s of sides) {
    box.box(0xe1a765,0,.69,.7*s,1.83,.17,.056,0,0,.76)
    box.box(0xe1a765,.7*s,.69,0,.056,.16,1.83,.76)
    box.box(0xd19451,0,.7+.58*s,0,1.44,.15,1.44)
  }
  define('box',box)
  define('barrel',new Shape().cyl(0xe76326,0,.556,0,.462,1.112,.462,12)
    .cyl(white,0,.85,0,.476,.16,.476,12).cyl(white,0,.37,0,.476,.16,.476,12).cyl(iron,0,1.103,0,.47,.046))
  const barricade = new Shape().box(white,0,.64,0,2,.57,.15)
  for (let i=-2;i<=2;i++) barricade.box(0xf94b0f,i*.392,.64,0,.205,.554,.182,0,0,-.41)
  for (const s of sides) barricade.box(iron,s*.7,.31,0,.096,.6,.12).box(iron,s*.7,.066,0,.25,.133,.84)
  define('barricade',barricade)
  define('rock',new Shape().add(new T.DodecahedronGeometry(.86),0x9a918d,pose(0,.3,0,.5,.2,.3,1,1.3,1)))
  const light = new Shape().cyl(iron,0,3.16,0,.096,6.32,.063).cyl(iron,0,.54,0,.16,1.08,.136)
    .rod(iron,[0,6.12,0],[.58,6.8,0],.067).rod(iron,[.58,6.8,0],[1.85,6.8,0],.066)
    .oval(iron,1.99,6.79,0,.94,.24,.45).oval(white,1.99,6.71,0,.826,.16,.36)
  define('light',light)
  const signal = new Shape().cyl(iron,0,2.77,0,.095,5.55,.072).box(iron,2.4,5.39,0,5,.124,.136)
  for (const s of [2.11,4.63]) {
    signal.box(0xe6ad35,s,5.34,0,.55,1.36,.39)
    signal.box(0x303145,s,5.34,.195,.46,1.25,.04)
  }
  define('signal',signal)
  const tower = new Shape().cyl(white,0,8,0,3.35,16,2.21,16).cyl(iron,0,16,0,3.55,.6,3.55,16)
    .cyl(0xa3e5e6,0,17.3,0,2.12,2.35,2.12,12).cyl(coral,0,19.5,0,2.69,2.4,.31,16)
  for (let i=0; i<3; i++) tower.cyl(coral,0,3+i*5,0,3.34-i*.35,2.5,3.16-i*.35,16)
  define('tower',tower)
  return {tint,extra}
}

function wheel(scene,solid) {
  const base = new T.Group(), turning = new T.Group()
  const { x,z,r } = WHEEL
  scene.add(base)
  base.position.set(x,19.9,z)
  base.rotation.y = -.44
  base.add(turning)
  const structure = new Shape()
  for (const s of sides) {
    for (const t of sides) structure.rod(0xf87462,[0,0,s*2.21],[t*6,-19.73,s*3.1],.36,.56,10)
    structure.rod(0xffead4,[-4,-13,s*2.92],[4,-13,s*2.92],.18)
  }
  structure.cyl(white,0,0,0,1.56,5.71,1.56,18,Math.PI/2)
  structure.cyl(coral,0,0,0,1.17,5.82,1.17,18,Math.PI/2)
  mesh(base,structure,solid)
  const rim = new Shape(), bulbs = new Shape(), gondolas = []
  for (const s of sides) {
    for (const size of [r,r-1.6,r*.44]) rim.torus(white,0,0,1.3*s,size,.114,0,0,0,64)
    bulbs.torus(s<0?0xff4672:0xffce6e,0,0,1.42*s,r-.74,.103,0,0,0,72)
  }
  for (let k=0;k<24;k++) {
    const a = TAU*k/24, dx = Math.cos(a),dy = Math.sin(a)
    const xx = dx*r, yy=dy*r
    rim.rod(white,[xx,yy,-1.4],[xx,yy,1.4],.129)
    for (const s of sides) {
      rim.rod(white,[0,0,1.23*s],[xx,yy,1.32*s],.064,.087,5)
      rim.rod(white,[dx*(r-1.6),dy*(r-1.6),1.28*s],[Math.cos(a+.26)*r,Math.sin(a+.26)*r,1.28*s],.075,.073,5)
      bulbs.rod(k%2 ? 0xff7355 : 0x88fbf6,[dx*2,dy*2,1.36*s],[dx*(r-1.5),dy*(r-1.5),1.36*s],.044,.044,4)
    }
    const c = COLORS[k%6]
    const pod = new Shape().cyl(c,0,-1.68,0,.84,.87,1.24,8)
      .cyl(0xa3dbe0,0,-.85,0,1.171,.94,.98,8).cyl(c,0,-.29,0,1.23,.39,.74,8)
    const obj = mesh(turning,pod,solid)
    obj.position.set(xx,yy,0)
    gondolas.push(obj)
  }
  mesh(turning,rim,solid)
  const lights = mesh(turning,bulbs,new T.MeshBasicMaterial({vertexColors:true}),false,false)
  return (time,night,near) => {
    base.visible = near
    if (!near) return
    lights.visible = night > .1
    turning.rotation.z = time*.082
    gondolas.forEach(g=>{g.rotation.z=-turning.rotation.z})
  }
}

export class Attractions {
  constructor(scene,solid) {
    this.wheel = wheel(scene,solid)
    const world = new Shape()
    for (let z=-END;z<=END;z+=69) {
      const x = shore(z)+rng.range(51,165), len = rng.range(5,11)
      world.cyl(white,x,.06,z,len*.46,1.18,len*.58,10,0,0,0)
      world.rod(white,[x,0,z],[x,len*1.66,z],.11,.046)
      world.face(rng.pick(COLORS),[x,len*1.61,z],[x,.87,z],[x-.6*len,.89,z])
      world.face(white,[x+.21,len*1.24,z],[x+.54*len,1,z],[x+.21,1,z])
    }
    for (let z=-END-100;z<END+200;z+=480) {
      const x = rng.range(348,456)
      for (let n=0;n<9;n++) {
        const h = rng.range(24,112)
        world.oval(0x52807d,x+rng.range(-52,70),-h*.35,z+rng.range(-90,90),rng.range(104,220),h*1.77,rng.range(80,163),.24,0,.4,8)
      }
    }
    const double = solid.clone()
    double.side = T.DoubleSide
    mesh(scene,world,double,false)
    this.bank = new Instances(scene)
    const bird = new Shape().face(0xffffff,[0,0,0],[.55,.23,.14],[.42,.18,-.06])
      .face(white,[.55,.23,.14],[.91,-.068,.26],[.42,.18,-.06])
    this.bank.define('wing',bird,double,false)
    this.bank.define('green',new Shape().box(0x33ffd0,0,0,0,.29,.275,.14),new T.MeshBasicMaterial({vertexColors:true}),false)
    this.bank.define('red',new Shape().box(0xff4326,0,0,0,.29,.275,.14),new T.MeshBasicMaterial({vertexColors:true}),false)
    this.bank.define('glow',new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:softDot(),transparent:true,
      depthWrite:false,blending:T.AdditiveBlending,opacity:.71,side:T.DoubleSide}),false)
    this.bank.define('lightPool',new T.PlaneGeometry(10,11),new T.MeshBasicMaterial({map:softDot(),transparent:true,
      depthWrite:false,blending:T.AdditiveBlending,opacity:.43}),false)
  }
  update(game,night,lights) {
    const { time,player } = game
    const bank = this.bank
    bank.begin()
    this.wheel(time,night, Math.hypot(player.x-WHEEL.x,player.z-WHEEL.z)<564)
    for (const o of lights) {
      if (o.kind === 'signal') {
        const green = game.greenLight(o.x,o.z)
        for (const d of [2.11,4.63]) {
          const x = o.x+Math.cos(o.a)*d, z = o.z+Math.cos(o.a)*.28
          bank.put(green?'green':'red',pose(x,green?5.03:5.82,z))
        }
      } else if (night>.07) {
        const x=o.x+2*Math.cos(o.a), z=o.z+2*Math.sin(o.a)
        bank.put('lightPool',pose(x,.039,z,-Math.PI/2),0xffb968)
        bank.put('glow',pose(x,6.61,z,0,-player.a,0,2.3),0xffda94)
      }
    }
    if (player.x>-140) for (let i=0;i<12;i++) {
      const a=time*(.093+i*.001)+i*1.8
      const z=Math.round(player.z/110)*110+Math.sin(a)*71+i*2.6-18
      const x=shore(z)+Math.cos(a)*43, y=14+i*1.23+Math.sin(a*2.46)*4
      for (const side of sides) bank.put('wing',pose(x,y,z,0,-a+(side<0?Math.PI:0),Math.sin(time*3.4+i)*.33,.8))
    }
    bank.end()
  }
}
