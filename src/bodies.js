import { RIDES } from './drive.js'
import { curve, pose, Shape } from './geometry.js'
import { clamp, mix, smooth, TAU } from './math.js'

const sides = [-1,1], white = 0xffffff
const ink = 0x08090c, coal = 0x15171c, steel = 0x8d939c, silver = 0xc9ced6, smoke = 0x0d1820

const minus = (a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const plus = (a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
function unit(v) {
  const l = Math.hypot(...v)
  return l>1e-9 ? [v[0]/l,v[1]/l,v[2]/l] : [0,1,0]
}

// What a face is made of: the part it belongs to, its color, and how metallic and rough it is.
class Brush {
  constructor(shape,c,metal,rough) { Object.assign(this,{shape,c,metal,rough}) }
  get on() { return this.rough===undefined ? this.shape : this.shape.finish(this.metal,this.rough) }
  face(...points) { this.on.face(this.c,...points) }
  box(...at) { this.on.box(this.c,...at) }
  rod(...at) { this.on.rod(this.c,...at) }
  oval(...at) { this.on.oval(this.c,...at) }
  cyl(...at) { this.on.cyl(this.c,...at) }
}
function kit() {
  const parts = Object.fromEntries(['paint','trim','windows','tail','beam'].map(key=>[key,new Shape()]))
  const {paint,trim,windows,tail,beam} = parts
  return {
    parts,
    paint:new Brush(paint,white),
    lacquer:new Brush(trim,ink,0,.14),
    plastic:new Brush(trim,coal,0,.6),
    dark:new Brush(trim,0x040405,0,.95),
    chrome:new Brush(trim,silver,1,.13),
    mirror:new Brush(trim,0x9fb4c4,1,.05),
    alloy:new Brush(trim,steel,1,.34),
    glass:new Brush(windows,smoke),
    red:new Brush(tail,0xff1408),
    light:new Brush(beam,white)
  }
}

// Surfaces run from the sill (0) up the side to the shoulder (1) and over to the middle (2). From 2 to 4 they go down the left side.
const around = surface=>(z,s)=>{
  if (s<=2) return surface(z,s)
  const [x,y,w] = surface(z,4-s)
  return [-x,y,w]
}
const half = s=>s>2 ? 4-s : s
const mirrored = list=>[...list,...list.slice(0,-1).reverse().map(s=>4-s)]
function lifted(surface,u,v,up) {
  const p = surface(u,v)
  if (!up) return p
  const e = .003, n = unit(cross(minus(surface(u+e,v),surface(u-e,v)),minus(surface(u,v+e),surface(u,v-e))))
  return plus(p,n,n[0]*p[0]+n[1]*(p[1]-.5)+n[2]*p[2]*.12<0 ? -up : up)
}
function sheet(surface,us,vs,cell) {
  const rows = us.map(u=>vs.map(v=>surface(u,v)))
  for (let j=1;j<us.length;j++) for (let i=1;i<vs.length;i++) {
    cell((us[j-1]+us[j])/2,(vs[i-1]+vs[i])/2)?.face(rows[j-1][i-1],rows[j-1][i],rows[j][i],rows[j][i-1])
  }
}
// A panel that stands a little off the surface, closed along its edges.
function panel(surface,us,vs,inside,top,edge,up,down=-.006) {
  const high = us.map(u=>vs.map(v=>lifted(surface,u,v,up))), low = us.map(u=>vs.map(v=>lifted(surface,u,v,down)))
  const has = (j,i)=>j>0 && i>0 && j<us.length && i<vs.length && inside((us[j-1]+us[j])/2,(vs[i-1]+vs[i])/2)
  for (let j=1;j<us.length;j++) for (let i=1;i<vs.length;i++) {
    if (!has(j,i)) continue
    top.face(high[j-1][i-1],high[j-1][i],high[j][i],high[j][i-1])
    const wall = (a,b,c,d)=>edge.face(high[a][b],high[c][d],low[c][d],low[a][b])
    if (!has(j-1,i)) wall(j-1,i-1,j-1,i)
    if (!has(j+1,i)) wall(j,i,j,i-1)
    if (!has(j,i-1)) wall(j,i-1,j-1,i-1)
    if (!has(j,i+1)) wall(j-1,i,j,i)
  }
}
// A patch between four corners given in the surface's own coordinates.
function patch(to,surface,[a,b,c,d],up=.003,n=1,m=1) {
  const at = (s,t)=>lifted(surface,mix(mix(a[0],b[0],s),mix(d[0],c[0],s),t),mix(mix(a[1],b[1],s),mix(d[1],c[1],s),t),up)
  for (let i=0;i<n;i++) for (let j=0;j<m;j++) to.face(at(i/n,j/m),at((i+1)/n,j/m),at((i+1)/n,(j+1)/m),at(i/n,(j+1)/m))
}
// A thin line that follows the surface, for the gaps between panels and strips of light.
function line(to,surface,path,width=.009,up=.0025,step=.1) {
  const at = []
  for (let i=1;i<path.length;i++) {
    const [a,b] = [path[i-1],path[i]], n = Math.max(1,Math.ceil(Math.hypot(...minus(surface(...a),surface(...b)))/step))
    for (let k=i>1 ? 1 : 0;k<=n;k++) at.push([mix(a[0],b[0],k/n),mix(a[1],b[1],k/n)])
  }
  const points = at.map(([u,v])=>({p:lifted(surface,u,v,up),q:lifted(surface,u,v,up+.01)}))
  const edges = points.map(({p,q},i)=>{
    const along = minus(points[Math.min(i+1,points.length-1)].p,points[Math.max(i-1,0)].p)
    const across = unit(cross(minus(q,p),along))
    return [plus(p,across,width/2),plus(p,across,-width/2)]
  })
  for (let i=1;i<edges.length;i++) to.face(edges[i-1][0],edges[i-1][1],edges[i][1],edges[i][0])
}

function hull({half,belt,top,low,side,crest,valley=.62,wheel,axle,gap,lip,dent=()=>0}) {
  const round = wheel+gap
  return around((z,s)=>{
    const wide = half(z), b = belt(z), l = low(z)
    if (s>1) {
      const k = s-1
      return [(wide+side(1))*(1-k),b+crest(z)*smooth(0,.13,k)*(1-smooth(.15,.52,k))+(top(z)-b)*smooth(.03,valley,k),z]
    }
    const off = Math.abs(z)-axle, rise = Math.abs(off)<round ? wheel+Math.sqrt(round*round-off*off) : 0
    const y = Math.max(l+(b-l)*s,rise), edge = Math.hypot(off,y-wheel)-round
    return [wide+side(clamp((y-l)/(b-l)))+lip*clamp(1-edge/.08)**2-dent(z,y),y,z]
  })
}
function stations({nose,tail,axle,wheel,gap:open},steps,gap,extra=[]) {
  const list = [nose,tail,...extra], round = wheel+open
  for (const c of [-axle,axle]) {
    for (let i=0;i<=steps;i++) list.push(c-round*Math.cos(Math.PI*i/steps))
    list.push(c-round-.0006,c+round+.0006)
  }
  list.sort((a,b)=>a-b)
  return list.flatMap((z,i)=>{
    const next = list[i+1], n = next===undefined ? 1 : Math.max(1,Math.ceil((next-z)/gap))
    return Array.from({length:n},(_,k)=>k ? mix(z,next,k/n) : z)
  })
}
const across = Array.from({length:17},(_,i)=>1-i/8).map(v=>Math.sign(v)*Math.abs(v)**.8).reverse()
// Closes a body at its front or back.
function cap(surface,z,rows,cell) {
  sheet((t,f)=>{
    const low = surface(z,0)[1]
    return [surface(z,t)[0]*f,low+t*(surface(z,2-Math.abs(f))[1]-low),z]
  },rows,across,cell)
}
function wells(to,body,{axle,wheel,gap},inner) {
  const round = wheel+gap
  for (const c of [-axle,axle]) for (const side of sides) {
    const put = (p,x)=>[side*x,p[1],p[2]]
    const arc = Array.from({length:13},(_,i)=>{
      const a = Math.PI*i/12, z = c-round*Math.cos(a)*.9995
      return [body(z,0)[0]-.004,wheel+round*Math.sin(a),z]
    })
    for (let i=1;i<arc.length;i++) {
      const [a,b] = [arc[i-1],arc[i]]
      to.face(put(a,a[0]),put(b,b[0]),put(b,inner),put(a,inner))
      to.face(put(a,inner),put(b,inner),[side*inner,.12,b[2]],[side*inner,.12,a[2]])
    }
    for (const p of [arc[0],arc[12]]) to.face(put(p,p[0]),put(p,inner),[side*inner,.14,p[2]],[side*(p[0]-.03),.14,p[2]])
  }
}
// The cabin stands on the body and leans in towards the roof.
function canopy({base,rail,height,crown,bulge=.03},body) {
  return around((z,s)=>{
    const wide = base(z), narrow = rail(z), top = height(z), foot = body(z,2-clamp(wide/body(z,1)[0]))[1]-.014
    const edge = Math.max(top-crown(z),foot)
    if (s<=1) return [mix(wide,narrow,s)+Math.sin(s*Math.PI)*bulge*clamp((edge-foot)*4),mix(foot,edge,s),z]
    return [narrow*(2-s),edge+(Math.max(top,edge)-edge)*(1-(2-s)**2),z]
  })
}
// Curves the straight body at its ends and rounds the shading.
function done({parts},bend) {
  for (const [name,shape] of Object.entries(parts)) {
    if (!shape.indices.length) continue
    shape.bend(bend)
    if (name!=='tail' && name!=='beam') shape.smooth(name==='paint' ? .72 : .8)
  }
  return parts
}
// Places on the right (1) or left (-1) side of a body, by height on its flank and by distance from the middle on top.
function finder(body,s) {
  const w = v=>s>0 ? v : 4-v
  return {
    w,
    x:v=>v*s,
    on:(z,y)=>{
      const low = body(z,0)[1], high = body(z,1)[1]
      return [z,w(clamp((y-low)/(high-low)))]
    },
    deck:(z,x)=>[z,w(2-x/body(z,1)[0])]
  }
}
function sideMirror({lacquer,paint,mirror},s,x,y,z,big,fine) {
  lacquer.rod([s*(x-.24*big),y-.085*big,z-.04],[s*(x-.05),y-.03,z],.026,.022,6)
  const at = (k,i)=>{
    const [d,w,h] = [[-.12,.02,.012],[-.085,.075,.036],[-.03,.108,.057],[.03,.118,.064],[.05,.112,.060]][k], a = TAU*i/(fine ? 16 : 8)
    const u = Math.sin(a), v = Math.cos(a), round = c=>Math.sign(c)*Math.abs(c)**.62
    return [s*x+s*.022*(d*8)+round(u)*w*big,y+round(v)*h*big+u*s*.008,z+d+(d>0 ? u*s*.02 : 0)]
  }
  const n = fine ? 16 : 8
  for (let k=1;k<5;k++) for (let i=0;i<n;i++) paint.face(at(k-1,i),at(k-1,i+1),at(k,i+1),at(k,i))
  const ring = Array.from({length:n},(_,i)=>at(4,i)), middle = [0,1,2].map(k=>ring.reduce((sum,p)=>sum+p[k],0)/n)
  for (let i=0;i<n;i++) {
    const [p,q] = [ring[i],ring[(i+1)%n]].map(v=>v.map((c,k)=>mix(middle[k],c,.86)))
    lacquer.face(ring[i],ring[(i+1)%n],q,p)
    mirror.face(p,q,middle)
  }
}
function exhaust({chrome,dark},x,y,z,r,fine) {
  const n = fine ? 20 : 8, ring = new Shape().lathe(white,[[r*.95,-.14],[r,.03],[r*.9,.036],[r*.8,.028],[r*.76,-.12]],n)
  chrome.on.add(ring.geometry(),chrome.c,pose(x,y,z,0,-Math.PI/2))
  dark.cyl(x,y,z-.045,r*.78,.02,r*.78,n,Math.PI/2)
}
const flankRows = [0,.07,.15,.27,.41,.55,.69,.81,.9,.96,1,1.03,1.08,1.15,1.26,1.42,1.62,1.82,2]
const plainRows = [0,.12,.5,.85,1,1.12,1.5,2]

function coupe(fine) {
  const k = kit(), {paint,lacquer,plastic,dark,chrome,glass,red,light} = k
  const {wheel,axle:span} = RIDES[0]
  const size = {wheel,axle:span/2,gap:.045,nose:-2.33,tail:2.33}, {nose,tail} = size
  const belt = curve([[-2.33,.45],[-2.1,.575],[-1.75,.735],[-1.4,.812],[-.85,.80],[-.2,.80],[.4,.838],[1,.93],[1.45,.975],[1.9,.975],[2.33,.93]])
  const body = hull({...size,belt,lip:.014,
    low:curve([[-2.33,.19],[-1.9,.155],[1.9,.155],[2.33,.20]]),
    half:curve([[-2.33,.90],[-2.05,.955],[-1.7,1.0],[-1.4,1.022],[-.95,.985],[-.2,.962],[.4,.985],[1,1.032],[1.45,1.05],[1.9,1.038],[2.33,.985]]),
    top:curve([[-2.33,.475],[-2.1,.575],[-1.7,.70],[-1.25,.805],[-.8,.87],[0,.90],[1,.95],[1.6,.985],[2,.985],[2.33,.95]]),
    side:curve([[0,-.085],[.1,-.036],[.25,-.008],[.45,0],[.66,-.006],[.82,-.026],[.93,-.055],[1,-.092]]),
    crest:curve([[-2.33,.004],[-1.9,.03],[-1.4,.056],[-.8,.02],[.3,.01],[1.2,.03],[1.7,.026],[2.33,.006]]),
    // The door sinks in towards the air intake ahead of the rear wheel.
    dent:(z,y)=>.088*smooth(-.7,.58,z)*(1-smooth(.62,.66,z))*smooth(.27,.41,y)*(1-smooth(.62,.79,y))
  })
  const base = curve([[-1.24,.72],[-.9,.79],[-.3,.825],[.3,.83],[.9,.80],[1.4,.77],[1.86,.74]])
  const rail = curve([[-1.24,.70],[-.62,.655],[-.2,.60],[.2,.585],[.6,.59],[1.1,.615],[1.86,.68]])
  const cabin = canopy({base,rail,
    height:curve([[-1.24,.835],[-.62,1.105],[-.24,1.262],[.08,1.338],[.4,1.346],[.85,1.282],[1.35,1.135],[1.86,.988]]),
    crown:curve([[-1.24,.02],[-.8,.06],[-.3,.055],[.1,.036],[.6,.045],[1.3,.04],[1.86,.012]])
  },body)
  sheet(body,stations(size,fine ? 14 : 5,fine ? .13 : .5,fine ? [.4,.62,.66] : []),mirrored(fine ? flankRows : plainRows),(z,s)=>{
    const r = half(s)
    if (r>1 && z>-1.1 && z<1.7 && body(z,r)[0]<base(z)-.1) return null
    return r<(fine ? .07 : .12) ? plastic : fine && z>.62 && z<.66 && r>.27 && r<.81 ? dark : paint
  })
  cap(body,nose,[0,.17,.34,.5,.67,.84,1],()=>paint)
  cap(body,tail,[0,.09,.18,.3,.42,.51,.6,.67,.74,.8,.86,1],t=>t>.42 && t<.86 ? lacquer : t<.18 ? plastic : paint)
  wells(dark,body,size,.52)
  dark.box(0,.185,0,1.5,.05,4.2)

  const us = fine ? [-1.24,-1.12,-.97,-.81,-.65,-.5,-.36,-.23,-.08,.1,.27,.44,.58,.72,.9,1.1,1.3,1.5,1.68,1.86] : [-1.24,-.65,-.23,.1,.58,.72,1.2,1.68,1.86]
  const vs = mirrored(fine ? [0,.07,.3,.56,.83,.92,1,1.05,1.13,1.3,1.5,1.75,2] : [0,.07,.83,1,1.13,2])
  const shell = (z,s)=>{
    const r = half(s)
    return r>.83 && r<1.13 || r>1 && z>-.23 && z<.58 || z>.72 && r<1.2 && r>.07 || z>1.68
  }
  sheet(cabin,us,vs,(z,s)=>half(s)<.07 || z>.58 && half(s)>1 ? lacquer : shell(z,s) ? null : glass)
  panel(cabin,us,vs,shell,paint,lacquer,.013)

  const F = (x,y)=>[x,y,nose-.006], B = (x,y)=>[x,y,tail+.006], n = fine ? 5 : 1
  for (const s of sides) {
    const {w,x,on,deck} = finder(body,s)
    // Each headlight is a dark lens with bright bars, set into the edge of the hood.
    patch(lacquer,body,[[-2.24,w(1.10)],[-2.19,w(1.44)],[-1.96,w(1.33)],[-1.86,w(1.05)]],.004,n,n)
    patch(light,body,[[-2.205,w(1.13)],[-2.175,w(1.38)],[-2.150,w(1.37)],[-2.175,w(1.12)]],.008,n)
    patch(dark,F,[[x(.38),.215],[x(.86),.235],[x(.875),.385],[x(.52),.40]],.002,n)
    patch(red,B,[[x(.02),.792],[x(.93),.792],[x(.93),.812],[x(.02),.812]],.006,n)
    patch(red,B,[[x(.56),.662],[x(.70),.662],[x(.675),.765],[x(.535),.765]],.006,2)
    patch(red,B,[[x(.725),.662],[x(.90),.662],[x(.915),.765],[x(.70),.765]],.006,2)
    plastic.box(s*.965,.150,0,.10,.075,1.94)
    sideMirror(k,s,1.045,.975,-.60,1,fine)
    exhaust(k,s*.745,.318,2.345,.082,fine)
    lacquer.box(s*.52,1.045,2.03,.022,.22,.16,-.24)
    lacquer.box(s*.955,1.165,2.08,.016,.13,.33,.06)
    plastic.box(s*.90,.165,-2.13,.014,.075,.40)
    if (!fine) continue
    patch(light,body,[[-2.13,w(1.105)],[-2.105,w(1.18)],[-2.045,w(1.17)],[-2.06,w(1.095)]],.008,2)
    patch(light,body,[[-2.095,w(1.205)],[-2.075,w(1.27)],[-2.025,w(1.255)],[-2.04,w(1.19)]],.008,2)
    for (let i=0;i<3;i++) line(lacquer,F,[[x(.43+i*.035),.255+i*.045],[x(.862),.268+i*.041]],.016,.012)
    line(light,F,[[x(.52),.413],[x(.885),.398],[x(.872),.27]],.012,.006,.06)
    patch(dark,body,[deck(-1.62,.50),deck(-1.62,.74),deck(-1.30,.70),deck(-1.30,.52)],.003,2,3)
    for (let i=0;i<5;i++) line(lacquer,body,[deck(-1.58+i*.064,.51),deck(-1.58+i*.064,.735)],.02,.012,.06)
    const run = [-2.24,-2,-1.7,-1.45,-1.22], over = [-.225,-.05,.2,.4,.575]
    for (let i=1;i<run.length;i++) patch(lacquer,body,[deck(run[i-1],.075),deck(run[i-1],.20),deck(run[i],.20),deck(run[i],.075)],.0035,2,3)
    const strip = (z,v)=>[z,w(2-v/rail(z))]
    for (let i=1;i<over.length;i++) patch(lacquer,cabin,[strip(over[i-1],.075),strip(over[i-1],.20),strip(over[i],.20),strip(over[i],.075)],.0165,2)
    line(dark,body,[deck(-2.18,.30),deck(-2.0,.62),deck(-1.86,.86),deck(-1.6,.80),deck(-1.26,.74)],.009)
    line(dark,body,[on(-.93,.80),on(-.90,.66),on(-.83,.40),on(-.80,.245),on(.12,.245),on(.24,.36),on(.36,.62),on(.44,.832)],.011)
    line(dark,body,Array.from({length:17},(_,i)=>on(1.62+Math.cos(i/16*TAU)*.075,.868+Math.sin(i/16*TAU)*.046)),.007,.0025,.2)
    line(dark,body,[on(1.93,.96),on(1.95,.70),on(1.97,.44),on(1.98,.24)])
    line(dark,body,[on(-1.92,.60),on(-1.90,.40),on(-1.88,.2)])
    patch(lacquer,body,[on(.13,.692),on(.33,.71),on(.33,.738),on(.13,.72)],.006,3)
    for (let i=0;i<3;i++) line(lacquer,body,[on(.6,.39+i*.1),on(.665,.40+i*.1)],.022,.05)
    patch(dark,B,[[x(.30),.52],[x(.90),.52],[x(.90),.645],[x(.30),.645]],.004,4)
    for (let i=0;i<4;i++) line(plastic,B,[[x(.31),.537+i*.03],[x(.89),.537+i*.03]],.010,.008,.2)
    patch(red,B,[[x(.42),.305],[x(.56),.305],[x(.56),.325],[x(.42),.325]],.006)
  }
  const wing = [[1.905,1.150],[1.96,1.172],[2.05,1.186],[2.14,1.182],[2.235,1.160],[2.16,1.158],[2.05,1.160],[1.96,1.150],[1.905,1.146]]
  for (let i=1;i<wing.length;i++) {
    const [[a,b],[c,d]] = [wing[i-1],wing[i]]
    lacquer.face([-.95,b,a],[.95,b,a],[.95,d,c],[-.95,d,c])
  }
  patch(dark,F,[[-.33,.205],[.33,.205],[.29,.315],[-.29,.315]],.002,n)
  if (fine) {
    for (let i=0;i<2;i++) line(lacquer,F,[[-.32,.24+i*.036],[.32,.24+i*.036]],.013,.01)
    for (let i=0;i<7;i++) plastic.box(0,cabin(.80+i*.125,1.6)[1]+.012,.80+i*.125,.98-i*.012,.016,.088,.12)
    patch(chrome,body,[[-2.262,1.963],[-2.262,2.037],[-2.205,2.03],[-2.205,1.97]],.005)
    line(dark,B,[[-.93,.44],[.93,.44]],.008,.003,.2)
    for (let i=-3;i<=3;i++) plastic.box(i*.15,.18,2.27,.014,.12,.30,-.16)
  }
  plastic.box(0,.128,-2.12,1.80,.022,.52)
  plastic.box(0,.165,2.10,1.62,.03,.42,-.2)
  lacquer.box(0,.537,2.330,.56,.208,.04)
  return done(k,(x,y,z)=>{
    const f = smooth(-1.84,-2.33,z), r = smooth(1.92,2.33,z), w = Math.min(Math.abs(x),1.1)
    z += f*(.27*w**2.4+.09*smooth(.32,.56,y)+.05*smooth(.30,.15,y))
    z -= r*(.13*w**3+.10*smooth(.46,.16,y)+(w>.33 ? .045*smooth(.47,.56,y)*(1-smooth(.80,.88,y)) : 0))
    return [x,y,z]
  })
}

const tall = {wheel:RIDES[1].wheel,axle:RIDES[1].axle/2,gap:.06,nose:-2.47,tail:2.47}
const tallBody = hull({...tall,lip:.012,valley:.5,
  low:curve([[-2.47,.42],[-2.2,.34],[-1,.30],[1,.30],[2.2,.35],[2.47,.42]]),
  belt:curve([[-2.47,.94],[-2.3,1.02],[-1.8,1.085],[-1,1.115],[0,1.12],[1.5,1.135],[2.2,1.12],[2.47,1.07]]),
  half:curve([[-2.47,.985],[-2.2,1.045],[-1.51,1.072],[-.9,1.062],[.9,1.062],[1.51,1.076],[2.2,1.058],[2.47,1.02]]),
  top:curve([[-2.47,.985],[-2.3,1.075],[-1.9,1.14],[-1.1,1.185],[0,1.19],[2,1.17],[2.47,1.11]]),
  side:curve([[0,-.05],[.1,-.018],[.22,0],[.5,-.004],[.72,-.005],[.86,-.018],[.95,-.04],[1,-.068]]),
  crest:curve([[-2.47,0],[-1.8,.014],[-1,.01],[2.47,.006]]),
  dent:(z,y)=>.016*smooth(.50,.60,y)*(1-smooth(.60,.92,y))*smooth(-1,-.8,z)*(1-smooth(.75,1,z))
})
// The tall body, closed for the SUV or with an open bed for the pickup.
function truck(fine,bed) {
  const k = kit(), {paint,lacquer,plastic,dark,chrome,alloy,glass,red,light} = k
  const size = tall, {wheel,nose,tail,axle} = size, body = tallBody
  const end = bed ? .66 : 2.40, base = curve([[-1.28,.93],[-.9,.965],[0,.975],[1.5,.97],[2.4,.945]])
  const rail = curve([[-1.28,.90],[-.7,.85],[-.3,.825],[1,.82],[2,.80],[2.4,.795]])
  const cabin = canopy({base,rail,bulge:.018,
    height:curve([[-1.28,1.17],[-.74,1.60],[-.42,1.79],[-.1,1.868],[.5,1.898],[1.4,1.888],[2,1.86],[2.4,1.82]]),
    crown:curve([[-1.28,.02],[-.7,.075],[-.2,.05],[1,.045],[2.4,.04]])
  },body)
  sheet(body,stations(size,fine ? 14 : 5,fine ? .2 : .6,bed ? [.80,2.31] : []),mirrored(fine ? flankRows : plainRows),(z,s)=>{
    const r = half(s), [x] = body(z,r)
    if (r>1 && (z>-1.12 && z<end-.06 && x<base(z)-.1 || bed && z>.80 && z<2.31 && x<.93)) return null
    return r<(fine ? .15 : .12) ? plastic : paint
  })
  cap(body,nose,[0,.2,.33,.45,.58,.7,.85,1],t=>t<.2 ? plastic : paint)
  cap(body,tail,[0,.25,.38,.5,.62,.75,.87,1],t=>t<.25 ? plastic : paint)
  wells(dark,body,size,.56)
  dark.box(0,.32,0,1.6,.07,4.6)

  const posts = [[.27,.39],[1.30,1.42]]
  const us = [...(fine ? [-1.28,-1.16,-1.02,-.88,-.74,-.6,-.48,-.38,-.22,0] : [-1.28,-.74,-.38,0]),.27,.39,...(bed ? [.56,.66] : fine ? [.7,1,1.30,1.42,1.75,2.02,2.2,2.40] : [1.30,1.42,2.02,2.40])]
  const vs = mirrored(fine ? [0,.06,.3,.56,.84,.93,1,1.05,1.11,1.3,1.55,1.8,2] : [0,.06,.84,1,1.11,2])
  const shell = (z,s)=>{
    const r = half(s)
    return r>.84 && r<1.11 || r>1 && z>-.38 || r>.06 && (bed ? z>.56 : z>2.02)
  }
  sheet(cabin,us,vs,(z,s)=>{
    const r = half(s)
    return r<.06 || r<1 && posts.some(([a,b])=>z>a && z<b) ? lacquer : shell(z,s) ? null : glass
  })
  panel(cabin,us,vs,shell,paint,lacquer,.014)
  // The back of the cabin, with its window.
  const rear = (f,t)=>{
    const foot = cabin(end,0)[1]
    return [cabin(end,t)[0]*f,foot+t*(cabin(end,2-Math.abs(f))[1]-foot),end]
  }
  sheet((t,f)=>rear(f,t),[0,.12,.5,.86,1],across,()=>paint)
  patch(glass,(f,t)=>rear(f,t),[[-.88,.12],[.88,.12],[.84,.86],[-.84,.86]],.008,fine ? 8 : 1,fine ? 4 : 1)

  const F = (x,y)=>[x,y,nose-.006], B = (x,y)=>[x,y,tail+.006], n = fine ? 5 : 1
  patch(dark,F,[[-.52,.60],[.52,.60],[.56,.905],[-.56,.905]],.004,n*2)
  for (let i=0;i<(fine ? 5 : 2);i++) line(chrome,F,[[-.53,.64+i*(fine ? .058 : .2)],[.53,.64+i*(fine ? .058 : .2)]],.018,.02)
  line(chrome,F,[[-.52,.60],[.52,.60],[.565,.91],[-.565,.91],[-.52,.60]],.022,.014)
  if (fine) alloy.oval(0,.755,nose-.035,.13,.13,.04,0,0,0,14)
  patch(alloy,F,[[-.55,.40],[.55,.40],[.50,.465],[-.50,.465]],.03,n)
  for (const s of sides) {
    const {w,x,on,deck} = finder(body,s)
    patch(lacquer,F,[[x(.60),.735],[x(.965),.745],[x(.965),.905],[x(.60),.915]],.005,n)
    patch(light,F,[[x(.62),.873],[x(.95),.868],[x(.95),.893],[x(.62),.898]],.011,n)
    for (let i=0;i<2;i++) patch(light,F,[[x(.65+i*.145),.765],[x(.755+i*.145),.765],[x(.755+i*.145),.842],[x(.65+i*.145),.842]],.011,2)
    patch(light,F,[[x(.74),.475],[x(.90),.475],[x(.90),.505],[x(.74),.505]],.012,2)
    if (fine) patch(plastic,F,[[x(.62),.43],[x(.96),.45],[x(.96),.57],[x(.62),.55]],.006,n)
    // Lamps at the back stand upright beside the tailgate.
    patch(lacquer,B,[[x(.80),.66],[x(.995),.66],[x(.99),1.03],[x(.83),1.03]],.004,2,2)
    patch(red,B,[[x(.825),.69],[x(.975),.69],[x(.975),.80],[x(.835),.80]],.01,2)
    patch(red,B,[[x(.84),.83],[x(.975),.83],[x(.97),1.0],[x(.85),1.0]],.01,2)
    sideMirror(k,s,1.15,1.235,-.72,1.3,fine)
    plastic.box(s*1.085,.30,0,.16,.045,1.86)
    exhaust(k,s*.66,.40,2.44,.058,fine)
    // Guards around the wheels.
    for (const c of [-axle,axle]) {
      const ring = Array.from({length:fine ? 17 : 7},(_,i)=>{
        const a = Math.PI*i/(fine ? 16 : 6)*.96+.02*Math.PI
        return [0,.062].map(out=>{
          const r = wheel+size.gap+out, y = wheel+r*Math.sin(a), z = c-r*Math.cos(a), [px] = body(...on(z,y))
          return [px+s*.012,y,z]
        })
      })
      for (let i=1;i<ring.length;i++) plastic.face(ring[i-1][0],ring[i-1][1],ring[i][1],ring[i][0])
    }
    if (!bed) {
      const bars = [[-.36,1.90],[-.28,1.955],[1.95,1.93],[2.06,1.87]]
      for (let i=1;i<4;i++) alloy.rod([s*.72,bars[i-1][1],bars[i-1][0]],[s*.72,bars[i][1],bars[i][0]],.022,.022,7)
    }
    if (!fine) continue
    line(dark,body,[on(-.98,1.10),on(-.95,.80),on(-.93,.42)],.011)
    line(dark,body,[on(-.93,.42),on(.92,.42)],.011)
    line(dark,body,[on(.33,1.115),on(.33,.42)],.011)
    if (!bed) line(dark,body,[on(1.34,1.125),on(1.34,1.05),on(1.10,.92),on(.95,.66),on(.92,.42)],.011)
    else line(dark,body,[on(.70,1.12),on(.72,.42)],.011)
    for (const z of bed ? [.08] : [.08,1.06]) patch(chrome,body,[on(z,.985),on(z+.19,.985),on(z+.19,1.017),on(z,1.017)],.016,2)
    line(dark,body,[deck(-2.38,.90),deck(-1.9,.93),deck(-1.24,.90)],.01)
    line(paint,body,[deck(-2.28,.46),deck(-1.8,.52),deck(-1.25,.56)],.03,.01)
    line(dark,B,[[x(.79),.60],[x(.79),1.06]],.01)
    line(dark,body,Array.from({length:13},(_,i)=>on(1.80+Math.cos(i/12*TAU)*.07,.985+Math.sin(i/12*TAU)*.07)),.007,.0025,.2)
    lacquer.rod([s*.42-.12,1.205,-1.21],[s*.42-.30,1.335,-1.09],.008,.006,4)
  }
  if (bed) {
    // The open bed: walls, floor, and a tailgate that stays closed.
    const z0 = .80, z1 = 2.31, floor = .74, rim = z=>body(z,1.02)[1]
    dark.box(0,floor,(z0+z1)/2,1.86,.02,z1-z0)
    for (const s of sides) {
      plastic.face([s*.93,floor,z0],[s*.93,floor,z1],[s*.93,rim(z1)+.012,z1],[s*.93,rim(z0)+.012,z0])
      plastic.box(s*.935,rim(1.5)+.018,(z0+z1)/2,.09,.024,z1-z0+.06)
    }
    for (const z of [z0,z1]) plastic.face([-.93,floor,z],[.93,floor,z],[.93,rim(z)+.02,z],[-.93,rim(z)+.02,z])
    const board = [[-.05,.02],[.12,.17],[.5,.27],[1.05,.30],[1.6,.26],[2,.15],[2.13,.02]]
    for (const [x,c,lean] of [[-.42,0x2fc6c0,.10],[.22,0xffc247,-.06]]) {
      const deckOf = board.map(([z,w])=>[[x-w+lean*z,floor+.10+z*.17+(z/2)**4*.03,z+.62],[x+w+lean*z,floor+.10+z*.17+(z/2)**4*.03,z+.62]])
      const b = new Brush(k.parts.trim,c,0,.22), wax = new Brush(k.parts.trim,0xf5f0e2,0,.3)
      for (let i=1;i<deckOf.length;i++) {
        b.face(deckOf[i-1][0],deckOf[i-1][1],deckOf[i][1],deckOf[i][0])
        const [p,q,r,t] = [deckOf[i-1][0],deckOf[i-1][1],deckOf[i][1],deckOf[i][0]].map(([u,v,o])=>[u,v-.045,o])
        wax.face(p,t,r,q)
        wax.face(deckOf[i-1][0],deckOf[i][0],t,p)
        wax.face(deckOf[i-1][1],q,r,deckOf[i][1])
      }
    }
  } else {
    paint.box(0,1.872,2.36,1.50,.035,.26,.06)
    if (fine) patch(red,(f,t)=>rear(f,t),[[-.2,.89],[.2,.89],[.2,.925],[-.2,.925]],.02,2)
  }
  if (fine) {
    line(dark,B,[[-.79,.60],[.79,.60]],.01)
    patch(chrome,B,[[-.36,.835],[.36,.835],[.36,.865],[-.36,.865]],.014,2)
    lacquer.box(0,1.182,-1.22,1.5,.012,.10,-.35)
  }
  lacquer.box(0,.662,2.475,.56,.208,.03)
  return done(k,(x,y,z)=>{
    const f = smooth(-1.9,-2.47,z), r = smooth(1.95,2.47,z), w = Math.min(Math.abs(x),1.12)
    z += f*(.17*w**2.8+.10*smooth(.90,1.12,y)-.03*smooth(.60,.50,y))
    z -= r*.09*w**3
    if (!bed) z -= smooth(1.5,2.4,z)*.36*clamp((y-1.1)/.78)
    else if (y>1.2) z -= smooth(.3,.66,z)*.05*clamp((y-1.2)/.6)
    return [x,y,z]
  })
}

// The white doors of a patrol car.
export function livery() {
  const s = new Shape(), door = new Brush(s,0xf2f4f6), gap = new Brush(s,ink)
  for (const side of sides) {
    const {on} = finder(tallBody,side)
    patch(door,tallBody,[on(-.94,1.055),on(1.31,1.055),on(.93,.44),on(-.925,.44)],.005,8,5)
    line(gap,tallBody,[on(.33,1.06),on(.33,.435)],.012,.008)
  }
  return s.smooth(.7)
}

function sedan(fine) {
  const k = kit(), {paint,lacquer,plastic,dark,chrome,glass,red,light} = k
  const {wheel,axle:span} = RIDES[0]
  const size = {wheel,axle:span/2,gap:.05,nose:-2.33,tail:2.33}, {nose,tail} = size
  const body = hull({...size,lip:.01,valley:.55,
    low:curve([[-2.33,.24],[-1.9,.20],[1.9,.20],[2.33,.26]]),
    belt:curve([[-2.33,.64],[-2.15,.72],[-1.8,.80],[-1.4,.86],[-.6,.905],[.6,.94],[1.5,.985],[2.1,.985],[2.33,.95]]),
    half:curve([[-2.33,.83],[-2.05,.895],[-1.4,.94],[-.5,.928],[.6,.932],[1.4,.95],[2,.925],[2.33,.865]]),
    top:curve([[-2.33,.665],[-2.1,.765],[-1.6,.90],[-1.05,.975],[0,1.0],[1.4,1.045],[2,1.055],[2.33,1.01]]),
    side:curve([[0,-.06],[.1,-.022],[.25,-.003],[.45,0],[.66,-.004],[.82,-.018],[.93,-.042],[1,-.076]]),
    crest:curve([[-2.33,0],[-1.7,.02],[-1,.012],[2.33,.008]]),
    dent:(z,y)=>.014*smooth(.40,.50,y)*(1-smooth(.50,.74,y))*smooth(-1.05,-.8,z)*(1-smooth(.75,1,z))
  })
  const base = curve([[-1.12,.735],[-.6,.80],[.4,.812],[1.2,.785],[1.8,.72]])
  const rail = curve([[-1.12,.715],[-.5,.645],[0,.59],[.6,.585],[1.1,.605],[1.8,.67]])
  const cabin = canopy({base,rail,
    height:curve([[-1.12,.985],[-.52,1.265],[-.14,1.40],[.25,1.45],[.7,1.44],[1.08,1.35],[1.5,1.165],[1.8,1.055]]),
    crown:curve([[-1.12,.02],[-.7,.055],[-.2,.05],[.2,.036],[.8,.045],[1.3,.045],[1.8,.012]])
  },body)
  sheet(body,stations(size,fine ? 14 : 5,fine ? .2 : .6),mirrored(fine ? flankRows : plainRows),(z,s)=>{
    const r = half(s)
    if (r>1 && z>-1 && z<1.6 && body(z,r)[0]<base(z)-.1) return null
    return r<.07 ? plastic : paint
  })
  cap(body,nose,[0,.17,.34,.5,.67,.84,1],()=>paint)
  cap(body,tail,[0,.2,.35,.5,.65,.8,1],t=>t<.2 ? plastic : paint)
  wells(dark,body,size,.48)
  dark.box(0,.23,0,1.36,.05,4.2)
  const us = fine ? [-1.12,-1,-.86,-.7,-.55,-.4,-.27,-.14,.05,.24,.34,.55,.78,.92,1.06,1.2,1.38,1.55,1.68,1.8] : [-1.12,-.55,-.14,.24,.34,.78,1.06,1.55,1.8]
  const vs = mirrored(fine ? [0,.07,.3,.56,.84,.93,1,1.05,1.12,1.3,1.5,1.75,2] : [0,.07,.84,1,1.12,2])
  const shell = (z,s)=>{
    const r = half(s)
    return r>.84 && r<1.12 || r>1 && z>-.14 && z<.78 || r>.07 && r<1.12 && z>1.06 || z>1.68
  }
  sheet(cabin,us,vs,(z,s)=>half(s)<.07 || half(s)<1 && z>.24 && z<.34 ? lacquer : shell(z,s) ? null : glass)
  panel(cabin,us,vs,shell,paint,lacquer,.012)
  const F = (x,y)=>[x,y,nose-.006], B = (x,y)=>[x,y,tail+.006], n = fine ? 5 : 1
  patch(dark,F,[[-.36,.43],[.36,.43],[.42,.605],[-.42,.605]],.004,n)
  if (fine) for (let i=0;i<4;i++) line(chrome,F,[[-.375,.455+i*.042],[.375,.455+i*.042]],.012,.012)
  patch(dark,F,[[-.62,.27],[.62,.27],[.54,.36],[-.54,.36]],.004,n)
  for (const s of sides) {
    const {x,on,deck} = finder(body,s)
    patch(lacquer,F,[[x(.47),.52],[x(.815),.55],[x(.82),.64],[x(.45),.635]],.005,n)
    patch(light,F,[[x(.50),.60],[x(.80),.612],[x(.80),.632],[x(.49),.622]],.011,n)
    patch(light,F,[[x(.55),.54],[x(.69),.55],[x(.69),.592],[x(.55),.585]],.011,2)
    patch(red,B,[[x(.42),.80],[x(.85),.80],[x(.85),.90],[x(.44),.885]],.008,n)
    sideMirror(k,s,.985,1.03,-.56,.95,fine)
    exhaust(k,s*.60,.31,2.31,.05,fine)
    plastic.box(s*.88,.20,0,.09,.06,1.94)
    if (!fine) continue
    line(dark,body,[on(-.88,.89),on(-.86,.70),on(-.82,.30)],.01)
    line(dark,body,[on(-.82,.30),on(.88,.30)],.01)
    line(dark,body,[on(.29,.925),on(.29,.30)],.01)
    line(dark,body,[on(1.16,.96),on(1.10,.84),on(.95,.62),on(.90,.42),on(.88,.30)],.01)
    for (const z of [.05,.92]) patch(chrome,body,[on(z,.80),on(z+.17,.80),on(z+.17,.826),on(z,.826)],.014,2)
    line(chrome,cabin,[[-.95,s>0 ? .075 : 3.925],[1.04,s>0 ? .075 : 3.925]],.014,.008)
    line(dark,body,[deck(-2.2,.74),deck(-1.7,.79),deck(-1.08,.74)],.009)
    line(dark,body,[deck(1.84,.70),deck(2.3,.66)],.009)
    line(dark,B,[[x(.42),.60],[x(.42),.80]],.009)
  }
  if (fine) {
    line(dark,B,[[-.42,.60],[.42,.60]],.009)
    line(chrome,B,[[-.40,.845],[.40,.845]],.02,.012)
    line(dark,B,[[-.82,.46],[.82,.46]],.008)
  }
  lacquer.box(0,.70,2.335,.56,.17,.03)
  return done(k,(x,y,z)=>{
    const f = smooth(-1.86,-2.33,z), r = smooth(1.92,2.33,z), w = Math.min(Math.abs(x),1.1)
    z += f*(.30*w**2.6+.07*smooth(.50,.72,y)+.03*smooth(.36,.24,y))
    z -= r*(.14*w**3+.04*smooth(.8,1,y)+.05*smooth(.5,.26,y))
    return [x,y,z]
  })
}

// The wheels stand this far from the middle of each car. Traffic also uses the last two bodies.
export const looks = {
  0:{track:.905,build:coupe},
  1:{track:.93,build:fine=>truck(fine,false)},
  5:{track:.80,build:sedan},
  6:{track:.93,build:fine=>truck(fine,true)}
}

// A wheel with its outer face on the right.
export function wheel(look,fine=true) {
  const s = new Shape(), n = fine ? 36 : 14
  const {r,width,spokes,twin,rim,face} = {
    0:{r:RIDES[0].wheel,width:.255,spokes:5,twin:.034,rim:.71,face:0x23262d},
    1:{r:RIDES[1].wheel,width:.27,spokes:6,twin:0,rim:.62,face:0x9aa1ab},
    5:{r:RIDES[0].wheel,width:.215,spokes:10,twin:0,rim:.66,face:0xa9b0ba},
    6:{r:RIDES[1].wheel,width:.27,spokes:8,twin:0,rim:.58,face:0x33363c}
  }[look]
  const h = width/2, tire = new Brush(s,0x131316,0,.9), alloy = new Brush(s,face,1,.3), dark = new Brush(s,0x060708,.2,.7), disc = new Brush(s,0x7d828a,1,.36)
  const turn = (to,profile,m=n)=>to.on.lathe(to.c,profile,m)
  const R = r, q = rim*r
  turn(tire,[[q,-.88*h],[mix(q,R,.32),-h],[mix(q,R,.72),-.98*h],[R*.972,-.86*h],[R*.996,-.6*h],[R,-.2*h],[R,.2*h],[R*.996,.6*h],[R*.972,.86*h],[mix(q,R,.72),.98*h],[mix(q,R,.32),h],[q,.88*h]])
  turn(alloy,[[q,.88*h],[q*.985,.95*h],[q*.945,.93*h],[q*.91,.78*h],[q*.89,.2*h],[q*.89,-.5*h]])
  turn(dark,[[q*.89,-.42*h],[.02,-.42*h]],fine ? 18 : 8)
  if (fine) turn(disc,[[q*.76,.02*h],[q*.76,.10*h],[q*.26,.10*h]],28)
  // Spokes dish in from the rim to the hub.
  const bar = (a,b)=>{
    const point = (angle,at,x)=>[x,Math.cos(angle)*at,Math.sin(angle)*at]
    const from = point(a,q*.17,.52*h), to = point(b,q*.93,.80*h), along = unit(minus(to,from)), side = unit(cross(along,[1,0,0]))
    const wide = look===1 ? .042 : look===6 ? .032 : look===5 ? .017 : .021
    const ring = (p,w)=>[plus(plus(p,side,w),[1,0,0],-.045),plus(p,side,w*.6),plus(p,side,-w*.6),plus(plus(p,side,-w),[1,0,0],-.045)]
    const c = ring(from,wide*1.15), d = ring(to,wide*(look===0 ? .8 : 1.1))
    for (let i=1;i<4;i++) alloy.face(c[i-1],d[i-1],d[i],c[i])
  }
  for (let i=0;i<spokes;i++) {
    const a = TAU*i/spokes
    if (twin) for (const t of [-1,1]) bar(a+t*.13,a+t*.17)
    else bar(a,a)
  }
  turn(alloy,[[q*.21,.40*h],[q*.20,.56*h],[q*.15,.62*h]],fine ? 18 : 8)
  turn(dark,[[q*.15,.62*h],[.001,.60*h]],fine ? 18 : 8)
  return s.smooth(.8)
}
export function caliper(look) {
  const r = RIDES[look===1 || look===6 ? 1 : 0].wheel, s = new Shape().finish(.1,.35), c = look===0 ? 0xffb52e : 0x5a5f67
  for (let i=0;i<4;i++) {
    const a = -1.9+i*.2
    s.box(c,.012,Math.cos(a)*r*.52,Math.sin(a)*r*.52,.058,r*.22,r*.13,a)
  }
  return s
}

// A rounded shell along the length of a cycle, from [z, middle height, half width, height above, depth below].
function pod(to,sections,fine=true) {
  const n = fine ? 20 : 10, bulge = v=>Math.sign(v)*Math.abs(v)**.82
  const ring = ([z,y,w,up,down])=>Array.from({length:n+1},(_,i)=>{
    const a = TAU*(i%n)/n, x = bulge(Math.sin(a))*w, v = bulge(Math.cos(a))
    return [x,y+v*(v>0 ? up : down),z]
  })
  const rows = sections.map(ring)
  to.on.grid(to.c,rows)
  for (const [k,flip] of [[0,1],[rows.length-1,0]]) {
    const [z,y] = sections[k]
    for (let i=1;i<=n;i++) to.face(...(flip ? [[0,y,z],rows[k][i],rows[k][i-1]] : [[0,y,z],rows[k][i-1],rows[k][i]]))
  }
}
function arch(to,z,y,r,w,from,till,thick=.012) {
  const at = (i,x,up)=>{
    const a = mix(from,till,i/12)
    return [x,y+Math.cos(a)*(r+up),z+Math.sin(a)*(r+up)]
  }
  for (let i=1;i<=12;i++) {
    to.face(at(i-1,-w,0),at(i-1,0,thick),at(i,0,thick),at(i,-w,0))
    to.face(at(i-1,0,thick),at(i-1,w,0),at(i,w,0),at(i,0,thick))
  }
}

export function cycle(id) {
  const k = kit(), {paint,lacquer,plastic,chrome,alloy,glass,red,light} = k
  const {wheel:r,axle} = RIDES[id], l = axle/2, bike = id===3
  const rubber = new Brush(k.parts.trim,0x121215,0,.85), gold = new Brush(k.parts.trim,0xc99a45,1,.28)
  const neck = [0,.927,-l+.164], bar = -l+.239
  for (const s of sides) {
    const x = s*(bike ? .046 : .104)
    if (bike) {
      chrome.rod([x,r,-l],[x,.96,-l+.19],.013,.017,10)
      paint.rod([x,r,l],[0,.85,.2],.012,.012,10)
      paint.rod([x,r,l],[s*.03,.325,.02],.013,.013,10)
    } else {
      gold.rod([x,r,-l],[x,.70,-l+.12],.026,.026,12)
      lacquer.rod([x,.62,-l+.095],[x,.985,-l+.213],.034,.034,12)
      alloy.rod([x*1.05,r,l],[x*1.2,r+.09,.12],.036,.046,10)
    }
    rubber.rod([.235*s,1.046,bar],[.395*s,1.046,bar],.021,.021,12)
    chrome.rod([s*.26,1.055,bar-.03],[s*.38,1.05,bar-.065],.006,.005,6)
  }
  chrome.rod([-.25,1.046,bar],[.25,1.046,bar],.015,.015,10)
  if (bike) {
    paint.rod([0,.325,.02],[0,.90,.18],.019,.019,12)
    paint.rod([0,.325,.02],neck,.024,.024,12)
    paint.rod([0,.80,.153],neck,.02,.02,12)
    chrome.rod([0,.90,.18],[0,.95,.194],.013,.013,10)
    chrome.rod(neck,[0,1.047,bar],.016,.016,10)
    pod(rubber,[[.05,.965,.02,.018,.018],[.14,.968,.035,.022,.022],[.27,.975,.085,.026,.022],[.36,.975,.075,.02,.02],[.40,.975,.03,.012,.012]])
    k.chrome.on.torus(silver,.055,.325,.02,.098,.007,0,Math.PI/2,0,28,8)
    for (let i=0;i<5;i++) alloy.box(.055,.325,.02,.006,.19,.012,i*Math.PI/5)
    for (const s of sides) {
      alloy.rod([s*.075,.325,.02],[s*.085,.325+s*.12,.02+s*.10],.011,.009,8)
      plastic.box(s*.135,.325+s*.12,.02+s*.10,.10,.022,.062)
    }
    alloy.rod([.055,.42,.02],[.055,r+.04,l],.004,.004,5)
    alloy.rod([.055,.23,.02],[.055,r-.04,l],.004,.004,5)
    arch(paint,l,r,r+.028,.034,-1.5,1.3)
    arch(paint,-l,r,r+.028,.034,-1.1,1.35)
    // A wire basket up front.
    for (let i=0;i<5;i++) for (const s of sides) chrome.rod([s*.13,.93+i*.035,-l-.02],[s*.13,.93+i*.035,-l-.24],.004,.004,5)
    for (let i=0;i<5;i++) for (const z of [-.02,-.24]) chrome.rod([-.13,.93+i*.035,-l+z],[.13,.93+i*.035,-l+z],.004,.004,5)
    for (let i=-3;i<=3;i++) chrome.rod([i*.043,.925,-l-.02],[i*.043,.925,-l-.24],.004,.004,5)
    light.oval(0,.90,-l-.02,.06,.06,.05,0,0,0,14)
    red.oval(0,.80,.31,.05,.04,.03,0,0,0,12)
  } else if (id===2) {
    pod(plastic,[[-.34,.55,.12,.12,.2],[-.15,.54,.17,.2,.26],[.15,.54,.17,.2,.24],[.34,.5,.11,.14,.16]])
    for (const s of sides) {
      alloy.rod([s*.10,.92,-.46],[s*.20,.80,-.10],.034,.034,8)
      alloy.rod([s*.20,.80,-.10],[s*.17,.50,.22],.034,.030,8)
      for (let i=0;i<4;i++) alloy.box(s*.165,.40+i*.045,-.02,.05,.012,.26)
      alloy.rod([s*.18,.36,.18],[s*.27,.34,.18],.012,.012,8)
      light.oval(s*.095,.925,-.945,.12,.045,.07,0,s*.5,0,14)
      lacquer.rod([s*.17,1.03,-.68],[s*.30,1.13,-.66],.009,.009,6)
      paint.oval(s*.35,1.14,-.65,.15,.075,.055,0,-s*.25,0,14)
      k.mirror.oval(s*.35,1.14,-.632,.125,.058,.03,0,-s*.25,0,12)
    }
    pod(paint,[[-1.0,.915,.03,.02,.02],[-.95,.925,.12,.055,.07],[-.85,.935,.195,.10,.13],[-.70,.925,.235,.14,.17],[-.52,.88,.255,.17,.20],[-.41,.82,.262,.16,.24],[-.345,.72,.258,.21,.40],[-.12,.64,.262,.22,.40],[.12,.54,.235,.20,.30],[.34,.42,.17,.10,.16]])
    pod(paint,[[-.44,.93,.08,.05,.06],[-.36,.965,.15,.09,.12],[-.2,.985,.188,.105,.14],[-.02,.965,.178,.095,.13],[.12,.915,.13,.06,.09],[.2,.885,.09,.03,.05]])
    pod(rubber,[[.14,.885,.09,.02,.04],[.24,.875,.135,.03,.05],[.42,.885,.13,.03,.05],[.54,.92,.10,.05,.05]])
    pod(paint,[[.40,.885,.13,.02,.08],[.52,.93,.135,.055,.09],[.72,.985,.115,.055,.08],[.92,1.03,.075,.04,.045],[1.02,1.045,.035,.018,.02]])
    pod(glass,[[-.88,1.0,.06,.02,.03],[-.80,1.04,.125,.05,.06],[-.66,1.09,.145,.09,.08],[-.55,1.12,.13,.10,.08]])
    arch(paint,-l,r,r+.028,.085,-1.0,1.15,.018)
    arch(plastic,l,r,r+.03,.09,-1.1,.35,.018)
    plastic.box(0,.86,1.02,.17,.012,.26,-.5)
    red.box(0,1.03,1.02,.13,.028,.03)
    alloy.rod([.17,.30,.16],[.20,.42,.42],.032,.036,12)
    lacquer.rod([.20,.42,.42],[.235,.60,.86],.052,.058,16)
    chrome.rod([.235,.60,.86],[.238,.612,.89],.045,.045,16)
  } else {
    pod(paint,[[-.50,.68,.15,.24,.30],[-.46,.68,.225,.29,.345],[-.40,.68,.245,.30,.355],[-.355,.68,.235,.29,.345],[-.335,.68,.19,.25,.31]])
    pod(plastic,[[-.345,.66,.19,.22,.27],[-.30,.66,.17,.20,.25]])
    pod(paint,[[-1.0,.36,.03,.03,.03],[-.92,.46,.085,.06,.12],[-.75,.565,.105,.07,.14],[-.58,.56,.10,.08,.14],[-.44,.50,.075,.08,.12]])
    paint.box(0,.285,-.10,.40,.075,.56)
    rubber.box(0,.327,-.10,.34,.012,.48)
    pod(paint,[[.06,.50,.13,.24,.20],[.13,.535,.205,.27,.25],[.32,.575,.245,.255,.26],[.55,.60,.24,.225,.22],[.76,.63,.185,.17,.16],[.92,.655,.10,.09,.09],[.965,.66,.04,.04,.04]])
    pod(rubber,[[.0,.835,.06,.02,.02],[.07,.85,.125,.045,.05],[.28,.865,.158,.055,.06],[.55,.885,.15,.06,.06],[.76,.88,.11,.045,.05],[.83,.87,.05,.02,.02]])
    pod(paint,[[-.60,1.03,.05,.05,.05],[-.55,1.035,.105,.075,.07],[-.46,1.04,.13,.07,.07],[-.38,1.04,.10,.045,.05]])
    chrome.on.torus(silver,0,1.035,-.592,.066,.010,0,0,0,28,8)
    light.oval(0,1.035,-.585,.12,.12,.055,0,0,0,18)
    red.box(0,.70,.965,.16,.055,.035)
    chrome.rod([-.12,.845,.80],[-.10,.86,.98],.010,.010,8)
    chrome.rod([.12,.845,.80],[.10,.86,.98],.010,.010,8)
    chrome.rod([-.10,.86,.98],[.10,.86,.98],.010,.010,8)
    lacquer.rod([.13,.30,.32],[.17,.32,.80],.045,.052,14)
    chrome.rod([.17,.32,.80],[.171,.322,.84],.034,.034,14)
    for (const s of sides) {
      chrome.rod([s*.27,1.04,-.424],[s*.382,1.284,-.494],.008,.007,8)
      paint.oval(s*.382,1.284,-.494,.15,.135,.055,0,0,0,18)
      k.mirror.oval(s*.382,1.284,-.474,.125,.11,.03,0,0,0,16)
      line(chrome,(u,v)=>[s*(.248+v),.42+u*.01,u],[[.2,0],[.62,0]],.016,.004)
    }
  }
  for (const [name,shape] of Object.entries(k.parts)) if (shape.indices.length && name!=='tail' && name!=='beam') shape.smooth(name==='paint' ? .6 : .78)
  return k.parts
}
export function cycleWheel(id) {
  const s = new Shape(), {wheel:r} = RIDES[id], bike = id===3
  const h = [.082,.022,.06][id-2], q = r*[.70,.90,.66][id-2]
  const rubber = new Brush(s,0x131316,0,.9), alloy = new Brush(s,id===2 ? 0x1c1e24 : 0xb9bfc8,1,bike ? .18 : .34), disc = new Brush(s,0x8b9098,1,.34)
  const turn = (to,profile,n)=>to.on.lathe(to.c,profile,n)
  turn(rubber,[[q,-h*.9],[mix(q,r,.45),-h],[mix(q,r,.8),-h*.78],[r*.995,-h*.32],[r,0],[r*.995,h*.32],[mix(q,r,.8),h*.78],[mix(q,r,.45),h],[q,h*.9]],40)
  turn(alloy,[[q,h*.9],[q*.97,h*.95],[q*.93,h*.5],[q*.93,-h*.5],[q*.97,-h*.95],[q,-h*.9]],40)
  if (bike) for (let i=0;i<28;i++) {
    const a = TAU*i/28, side = i%2 ? 1 : -1
    alloy.rod([side*.026,Math.cos(a+.5*side)*.018,Math.sin(a+.5*side)*.018],[0,Math.cos(a)*q*.94,Math.sin(a)*q*.94],.0016,.0016,3)
  } else {
    for (let i=0;i<(id===2 ? 6 : 5);i++) {
      const a = TAU*i/(id===2 ? 6 : 5)
      alloy.rod([0,Math.cos(a)*.03,Math.sin(a)*.03],[0,Math.cos(a+.16)*q*.95,Math.sin(a+.16)*q*.95],.020,.015,8)
    }
    for (const side of sides) disc.cyl(side*h*.78,0,0,q*.62,.006,q*.62,28,0,0,Math.PI/2)
  }
  alloy.cyl(0,0,0,bike ? .02 : .045,h*2.1,bike ? .02 : .045,16,0,0,Math.PI/2)
  return s.smooth(.78)
}
