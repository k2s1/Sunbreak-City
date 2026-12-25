import * as T from 'three'
import { texture } from './art.js'
import { color, Shape } from './geometry.js'
import { share } from './light.js'
import { mix, random, TAU } from './math.js'

const rng = random(90125)

// One palm frond seen from above: a rib with narrow leaflets that thin out towards the tip.
const frond = ()=>texture(1024,512,g=>{
  const greens = ['#6f8f3c','#5d7f35','#83a24a','#4e6f2f','#93a955','#66883a']
  for (let layer=0;layer<2;layer++) for (const side of [-1,1]) for (let n=0;n<64;n++) {
    const t = (n+layer*.5+rng()*.4)/64, x = 24+900*t, long = (Math.sin(Math.min(1,t*1.12+.10)*Math.PI*.94)**.62)*rng.range(.86,1.04)
    const dx = Math.min(1012-x,70+130*t*long+26*rng()), dy = side*(20+218*long), w = rng.range(7,10.5)*(1-.35*t)
    const shine = g.createLinearGradient(x,256,x+dx,256+dy), tone = rng.pick(greens)
    shine.addColorStop(0,layer ? tone : '#3d5626')
    shine.addColorStop(.75,tone)
    shine.addColorStop(1,rng()<.3 ? '#a99c5a' : tone)
    g.fillStyle = shine
    g.beginPath()
    g.moveTo(x-w*.5,256)
    g.quadraticCurveTo(x+dx*.30-w*.7,256+dy*.62,x+dx,256+dy)
    g.quadraticCurveTo(x+dx*.42+w*.7,256+dy*.52,x+w*.5,256)
    g.fill()
  }
  const rib = g.createLinearGradient(0,0,1024,0)
  rib.addColorStop(0,'#8f8a4b')
  rib.addColorStop(1,'#9fb056')
  g.fillStyle = rib
  g.beginPath()
  g.moveTo(0,246)
  g.lineTo(1010,254)
  g.lineTo(1010,258)
  g.lineTo(0,266)
  g.fill()
},false)
// A bunch of small leaves on thin twigs.
const bunch = ()=>texture(512,512,g=>{
  const greens = ['#5f8a3a','#4d7530','#76a048','#3f6429','#8bb056','#567f36']
  g.lineCap = 'round'
  for (let n=0;n<15;n++) {
    const a = n/15*TAU+rng(), r = rng.range(90,190)
    g.strokeStyle = '#5a4a35'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(256,256)
    g.lineTo(256+Math.cos(a)*r,256+Math.sin(a)*r)
    g.stroke()
  }
  const leaves = Array.from({length:230},()=>{
    const a = rng()*TAU, r = Math.sqrt(rng())*218
    return {x:256+Math.cos(a)*r,y:256+Math.sin(a)*r,a:a+rng.range(-1.1,1.1),r}
  }).sort((a,b)=>b.r-a.r)
  for (const {x,y,a} of leaves) {
    const long = rng.range(25,38), wide = long*rng.range(.24,.34), tone = rng.pick(greens)
    g.save()
    g.translate(x,y)
    g.rotate(a)
    const shine = g.createLinearGradient(0,-wide,0,wide)
    shine.addColorStop(0,tone)
    shine.addColorStop(.5,'#2f4c20')
    shine.addColorStop(.53,tone)
    g.fillStyle = shine
    g.beginPath()
    g.moveTo(-long*.5,0)
    g.quadraticCurveTo(0,-wide*1.5,long*.5,0)
    g.quadraticCurveTo(0,wide*1.5,-long*.5,0)
    g.fill()
    g.restore()
  }
},false)

// Leaves let light through, move in the wind, and are lit as one round crown instead of as single flat cards.
function leafy(map,reach) {
  const material = new T.MeshStandardMaterial({map,side:T.DoubleSide,shadowSide:T.DoubleSide,alphaTest:.36,alphaToCoverage:true,vertexColors:true,roughness:.74})
  material.defines.CITY_LEAF = ''
  material.onBeforeCompile = shader=>{
    share(shader)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
{
  vec2 root = instanceMatrix[3].xz;
  float phase = dot(root,vec2(.37,.23)), t = cityState.z, storm = 1.+cityState.y*1.9;
  float away = ${reach};
  float gust = .55+.45*sin(t*.41+phase*.3);
  transformed.x += (sin(t*1.15+phase)*.045+sin(t*2.9+phase*3.+position.z*1.4)*.020)*away*gust*storm;
  transformed.y += sin(t*2.3+phase*2.+position.x*1.6+position.z)*.030*away*gust*storm;
  transformed.z += (cos(t*.97+phase*1.7)*.040+cos(t*3.1+phase+position.x*1.2)*.018)*away*gust*storm;
}`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  material.customProgramCacheKey = ()=>`leaves ${reach}`
  return material
}
// Turns the shading of loose cards towards the outside of the whole plant.
function round(s,x,y,z,share) {
  const {positions:p,normals:n} = s
  for (let i=0;i<p.length;i+=3) {
    const a = p[i]-x, b = p[i+1]-y, c = p[i+2]-z, r = Math.hypot(a,b,c)||1, flip = n[i]*a+n[i+1]*b+n[i+2]*c<0 ? -1 : 1
    const v = [a/r*share+n[i]*flip*(1-share),b/r*share+n[i+1]*flip*(1-share),c/r*share+n[i+2]*flip*(1-share)], k = Math.hypot(...v)||1
    for (let j=0;j<3;j++) n[i+j] = v[j]/k
  }
  return s
}

const stem = t=>[.83*t*t,8.65*t,.47*Math.sin(t*Math.PI)]
function palm() {
  const trunk = new Shape().finish(0,.92), far = new Shape().finish(0,.9), leaves = new Shape(), distant = new Shape()
  const rings = 34, r = t=>.150+.150*(1-t)**5+.028*(1-t)+.05*t**12
  for (let i=0;i<rings;i++) {
    const t = i/rings, u = (i+1)/rings, tone = .82+.3*rng(), wood = color(0x86745f).clone().multiplyScalar(tone)
    // Every ring flares a little over the one below, where an old frond broke off.
    trunk.rod(wood,stem(t),stem(u),r(t)*.97,r(u)*1.05,9)
  }
  far.rod(0x7d6b58,stem(0),stem(1),.26,.16,5)
  for (let i=0;i<9;i++) {
    const a = i*TAU/9
    trunk.oval(i%3 ? 0x5f6f2c : 0x7a5a2c,.83+.27*Math.sin(a),8.36+rng()*.3,.27*Math.cos(a),.30,.40,.30,0,0,0,7)
  }
  for (let i=0;i<8;i++) {
    const a = i*TAU/8+.3
    trunk.rod(0x6d7a3a,[.83,8.5,0],[.83+.55*Math.sin(a),8.95-.1*(i%3),.55*Math.cos(a)],.085,.04,5)
  }
  const count = 27
  for (let i=0;i<count;i++) {
    const a = i*2.4+rng()*.3, sx = Math.sin(a), sz = Math.cos(a), age = i/(count-1)
    // Young fronds stand up in the middle, old ones hang down along the trunk.
    const long = mix(2.7,4.5,Math.min(1,age*2.4))*rng.range(.9,1.06)*(age>.86 ? .82 : 1), lift = mix(1.55,-.55,age**.8)+rng.range(-.1,.1), droop = mix(.42,.78,age)*rng.range(.9,1.15)
    const tint = age>.9 ? 0xc9a066 : age>.75 ? 0xd9d39a : age<.2 ? 0xe2f0b8 : 0xffffff
    const leaf = (t,s)=>{
      const out = long*(t-.16*t*t), y = 8.62+long*(lift*t*.72-droop*t*t)-Math.abs(s)*(.30+.55*t)
      return [.83+sx*out-s*sz,y,sz*out+s*sx]
    }
    const steps = 6
    for (let j=0;j<steps;j++) for (const side of [-1,1]) {
      const t = j/steps, u = (j+1)/steps, w = side*(.62+.06*long), v = (side+1)/2
      leaves.face(tint,leaf(t,0),leaf(u,0),leaf(u,w),leaf(t,w),[t,.5,u,.5,u,v,t,v])
    }
    if (i%2===0) for (const side of [-1,1]) for (const [t,u] of [[0,.45],[.45,1]]) {
      const w = side*(.80+.06*long), v = (side+1)/2
      distant.face(tint,leaf(t,0),leaf(u,0),leaf(u,w),leaf(t,w),[t,.5,u,.5,u,v,t,v])
    }
  }
  return {trunk,far,leaves:round(leaves,.83,7.4,0,.62),distant:round(distant,.83,7.4,0,.62)}
}
function tree() {
  const trunk = new Shape().finish(0,.95), far = new Shape().finish(0,.95), leaves = new Shape(), distant = new Shape()
  trunk.rod(0x6a5a4b,[0,-.1,0],[.05,1.5,.02],.40,.27,9).rod(0x6a5a4b,[.05,1.5,.02],[-.05,3.4,.08],.27,.19,8)
  for (let i=0;i<5;i++) trunk.rod(0x635344,[0,.35,0],[Math.cos(i*1.26)*.55,-.05,Math.sin(i*1.26)*.55],.17,.07,5)
  far.rod(0x64543f,[0,0,0],[0,3.9,0],.33,.2,5)
  const clumps = [[0,5.6,0,2.0]]
  for (let i=0;i<7;i++) {
    const a = i*2.4, r = rng.range(1.35,2.35), x = Math.cos(a)*r, z = Math.sin(a)*r, y = rng.range(3.7,5.5)
    clumps.push([x,y,z,rng.range(1.25,1.7)])
    trunk.rod(0x6a5a4b,[0,1.6+i*.2,0],[x*.8,y-.4,z*.8],.12,.04,5)
  }
  const cards = (s,n,size)=>{
    for (const [cx,cy,cz,r] of clumps) for (let i=0;i<n;i++) {
      const y = 1-(i+.5)/n*1.72, ring = Math.sqrt(Math.max(0,1-y*y)), a = i*2.4+cx*3
      const d = new T.Vector3(Math.cos(a)*ring,y,Math.sin(a)*ring), at = d.clone().multiplyScalar(r*rng.range(.66,.96)).add(new T.Vector3(cx,cy,cz))
      const side = new T.Vector3(rng()-.5,rng()-.5,rng()-.5).cross(d).normalize(), up = d.clone().cross(side).addScaledVector(d,rng.range(-.55,.55)).normalize()
      const w = size*rng.range(.8,1.2), corner = (p,q)=>at.clone().addScaledVector(side,p*w).addScaledVector(up,q*w).toArray()
      const shade = mix(.62,1.42,Math.min(1,Math.max(0,(at.y-2.9)/3.6)))*rng.range(.88,1.12)
      s.face(color(0xffffff).clone().multiplyScalar(shade),corner(-.5,-.5),corner(.5,-.5),corner(.5,.5),corner(-.5,.5))
    }
  }
  cards(leaves,22,1.75)
  cards(distant,7,2.75)
  return {trunk,far,leaves:round(leaves,0,3.9,0,.8),distant:round(distant,0,3.9,0,.8)}
}
const shades = [0xffffff,0xdfeec0,0xc9e2b4,0xf2f0c4,0xb9d6ac,0xe6f2d2].map(c=>new T.Color(c))
export const leafShade = (x,z)=>shades[Math.floor(Math.abs(Math.sin(x*12.9+z*78.2))*shades.length)]
export function plants(bank,solid) {
  const a = palm(), b = tree()
  const fronds = leafy(frond(),'length(position-vec3(.83,8.5,0.))'), leaves = leafy(bunch(),'max(position.y-2.,0.)*.42')
  bank.define('palm',a.trunk,solid)
  bank.define('palmFar',a.far,solid,false)
  bank.define('fronds',a.leaves,fronds)
  bank.define('frondsFar',a.distant,fronds,false)
  bank.define('tree',b.trunk,solid)
  bank.define('treeFar',b.far,solid,false)
  bank.define('leaves',b.leaves,leaves)
  bank.define('leavesFar',b.distant,leaves,false)
  // A square of soil around every trunk on the pavement.
  bank.define('soil',new Shape().finish(0,.95).box(0x3c3027,0,.012,0,1.25,.05,1.25).box(0xb8ae9f,0,.02,.68,1.5,.07,.12).box(0xb8ae9f,0,.02,-.68,1.5,.07,.12)
    .box(0xb8ae9f,.68,.02,0,.12,.07,1.26).box(0xb8ae9f,-.68,.02,0,.12,.07,1.26),solid,false)
}
