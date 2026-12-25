import * as T from 'three'
import { noise } from './art.js'
import { Clouds } from './clouds.js'
import { mesh } from './geometry.js'
import { CASCADES, sheer, shared } from './light.js'
import { clamp, mix, random, smooth, TAU } from './math.js'
import { lightWater, sea } from './water.js'

// The look of the sky by the sun's height: overhead, halfway up, at the horizon and around the sun.
// `sun` and `power` are the light on the ground, `cloud` the light on the clouds. `lift` opens the camera up after dark.
const looks = [
  {at:-.30,top:[.0034,.0066,.022],mid:[.0092,.0142,.038],low:[.047,.037,.060],glow:[0,0,0],sun:[.36,.50,.86],power:.30,cloud:[.085,.10,.17],lift:2.5},
  {at:-.12,top:[.014,.025,.092],mid:[.060,.050,.150],low:[.34,.14,.17],glow:[.42,.13,.08],sun:[.40,.42,.62],power:.07,cloud:[.34,.12,.15],lift:2.0},
  {at:.035,top:[.050,.088,.29],mid:[.32,.21,.36],low:[1.05,.43,.25],glow:[2.1,.74,.23],sun:[1,.42,.15],power:2.5,cloud:[2.2,.80,.38],lift:1.24},
  {at:.19,top:[.050,.130,.42],mid:[.27,.35,.60],low:[1.02,.68,.47],glow:[1.7,.94,.40],sun:[1,.64,.33],power:4.1,cloud:[2.7,1.75,1.05],lift:1.02},
  {at:.55,top:[.026,.118,.46],mid:[.105,.34,.80],low:[.46,.70,.90],glow:[.66,.56,.42],sun:[1,.90,.76],power:5.0,cloud:[3.1,2.9,2.6],lift:.90}
]
const storm = {top:[.17,.21,.27],mid:[.24,.29,.35],low:[.36,.41,.46]}
const keys = ['top','mid','low','glow','sun','cloud']
function lookAt(height) {
  let i = 1
  while (i<looks.length-1 && height>looks[i].at) i++
  const a = looks[i-1], b = looks[i], k = smooth(0,1,clamp((height-a.at)/(b.at-a.at)))
  const out = {power:mix(a.power,b.power,k),lift:mix(a.lift,b.lift,k)}
  for (const key of keys) out[key] = a[key].map((v,n)=>mix(v,b[key][n],k))
  return out
}

const skyVertex = `varying vec3 ray;
void main(){
  ray = position;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_Position.z = gl_Position.w;
}`
const skyFragment = `
#include <common>
#include <city_clouds>
uniform float night, rain, flash, plain;
uniform vec3 disc, moonDir;
varying vec3 ray;
float star3(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
void main() {
  vec3 d = normalize(ray);
  vec3 c = cityAir(d);
  if (night>.02 && d.y>0.) {
    vec3 p = d*210., id = floor(p), f = fract(p)-.5;
    float h = star3(id);
    float s = smoothstep(.992,1.,h)*smoothstep(.34,.02,length(f-(vec3(star3(id+3.),star3(id+7.),star3(id+11.))-.5)*.5));
    c += mix(vec3(.55,.7,1.),vec3(1.,.82,.6),star3(id+5.))*s*night*night*.9*smoothstep(.02,.3,d.y)*(1.-rain);
    float m = dot(d,moonDir);
    c += vec3(.62,.72,.95)*night*(1.-rain*.9)*(smoothstep(.99984,.99990,m)*(1.3-.5*texture2D(cityNoise,d.xz*2.6).g)+pow(max(m,0.),900.)*.10+pow(max(m,0.),60.)*.022);
  }
  if (plain<.5) c += disc*smoothstep(.99980,.99993,dot(d,citySunDir))*smoothstep(-.012,.012,d.y);
  vec4 k = cityCloudSoft(d);
  c = c*(1.-k.a)+k.rgb*(1.+flash*3.);
  c += flash*vec3(.35,.4,.55);
  gl_FragColor = vec4(c,0.);
}`

function depthMap(size) {
  const depthTexture = new T.DepthTexture(size,size,T.UnsignedIntType)
  // The graphics card compares and blends four neighbors in every read.
  depthTexture.compareFunction = T.LessEqualCompare
  depthTexture.minFilter = depthTexture.magFilter = T.LinearFilter
  return new T.WebGLRenderTarget(size,size,{format:T.RedFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthTexture})
}
// Half the width of each shadow box in meters, and how many frames pass between redraws.
const boxes = [[13,1],[46,2],[185,4]]
const DISTANCE = 260, DEPTH = 520
const right = new T.Vector3(), up = new T.Vector3(), aim = new T.Vector3(), middle = new T.Vector3(), forward = new T.Vector3()

// Evenly spread directions for measuring how much light the sky sends from each side.
const rays = Array.from({length:96},(_,i)=>{
  const y = 1-(i+.5)/48, r = Math.sqrt(1-y*y), a = i*2.399963
  return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
})
const basis = rays.map(d=>{
  const list = new Array(9)
  T.SphericalHarmonics3.getBasisAt(d,list)
  return list
})

export class Sky {
  constructor(scene,camera) {
    this.scene = scene
    this.camera = camera
    scene.fog = new T.FogExp2(0xb8e3f2,.002)
    // The first light is the sun or moon. The others only add wider shadow maps to it and shine no light.
    this.suns = boxes.map((_,i)=>{
      const light = new T.DirectionalLight(i ? 0x000000 : 0xffffff,i ? 0 : 1)
      light.shadow.autoUpdate = false
      light.layers.enableAll()
      scene.add(light,light.target)
      return light
    })
    this.sun = this.suns[0]
    this.ambient = new T.LightProbe()
    this.ambient.layers.enableAll()
    scene.add(this.ambient)
    this.direction = new T.Vector3(0,1,0)
    this.uniforms = {night:{value:0},rain:{value:0},flash:{value:0},plain:{value:0},disc:{value:new T.Vector3()},moonDir:{value:new T.Vector3()}}
    shared.cityNoise.value = noise()
    this.clouds = new Clouds()
    this.look = {light:new T.Vector3(),tint:new T.Vector3(),wind:new T.Vector3(),cover:.4,dark:0}
    const material = new T.ShaderMaterial({uniforms:this.uniforms,side:T.BackSide,depthWrite:false,vertexShader:skyVertex,fragmentShader:skyFragment})
    this.dome = mesh(scene,new T.SphereGeometry(1200,48,24),material,false,false)
    this.dome.frustumCulled = false
    this.dome.renderOrder = 4
    this.dome.layers.enable(1)
    this.water = sea()
    scene.add(this.water)
    this.exposure = 1
    this.beam = 0
    this.turn = 0
    this.setShadows(2048,CASCADES)
    this.makeRain()
  }
  setShadows(size,count) {
    if (this.shadowSize===size && this.cascades===count) return
    this.shadowSize = size
    this.cascades = size ? count : 0
    this.suns.forEach((light,i)=>{
      const {shadow} = light, on = i<this.cascades
      if (shadow.map) {
        shadow.map.depthTexture.dispose()
        shadow.map.dispose()
        shadow.map = null
      }
      light.visible = !i || on
      light.castShadow = on
      if (on) {
        const reach = boxes[i][0]
        shadow.mapSize.set(size,size)
        shadow.map = depthMap(size)
        Object.assign(shadow.camera,{left:-reach,right:reach,top:reach,bottom:-reach,near:1,far:DEPTH})
        shadow.camera.updateProjectionMatrix()
        shadow.needsUpdate = true
      }
      shared[`citySunDepth${i}`].value = on ? shadow.map.depthTexture : null
      shared.citySunTexel.value.setComponent(i,on ? boxes[i][0]*2/size : 1)
    })
    shared.citySunTexel.value.w = size||1
    this.turn = 0
  }
  makeRain() {
    const rng = random(387543)
    const rain = new Float32Array(1700*6)
    for (let i=0;i<rain.length;i+=6) {
      rain[i] = rng.range(-27,27)
      rain[i+1] = rng.range(-14,20)
      rain[i+2] = rng.range(-27,27)
      rain[i+3] = rain[i]+.12
      rain[i+4] = rain[i+1]+.74
      rain[i+5] = rain[i+2]+.04
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.BufferAttribute(rain,3))
    this.drops = new T.LineSegments(geo,sheer(new T.LineBasicMaterial({color:0xc8e9ff,transparent:true,depthWrite:false,fog:false})))
    this.drops.frustumCulled = false
    this.scene.add(this.drops)
  }
  update(game,dt) {
    const {hour,rain,time} = game
    const turn = (hour-6)/24*TAU, altitude = Math.sin(turn)
    this.night = 1-smooth(-.26,.12,altitude)
    this.dusk = (1-smooth(.08,.51,Math.abs(altitude)))*(1-this.night)
    const {night,dusk} = this, u = this.uniforms
    const sun = shared.citySunDir.value.set(-Math.cos(turn),altitude,.49*altitude-.21*dusk).normalize()
    const moon = u.moonDir.value.set(-sun.x,Math.abs(sun.y)+.05,sun.z).normalize()
    const look = lookAt(altitude), day = clamp(look.power/5), gray = rain*(.12+.88*day)
    // Rain drains the color out of the sky and hides the sun.
    const storms = .06+.94*day*day
    for (const key of ['top','mid','low']) {
      const v = shared[key==='top' ? 'cityTop' : key==='mid' ? 'cityMid' : 'cityLow'].value
      v.fromArray(look[key]).lerp(aim.fromArray(storm[key]).multiplyScalar(storms),rain*.88)
    }
    shared.cityGlow.value.fromArray(look.glow).multiplyScalar(1-rain*.94)
    shared.cityHaze.value.set(.00145+.0016*rain+.0006*dusk+.0004*night,.011-.007*rain)
    shared.cityState.value.y = rain
    shared.cityState.value.z = time
    // The sun hands over to the moon while both are at their dimmest.
    const byMoon = altitude<-.1
    this.direction.copy(byMoon ? moon : sun)
    this.direction.y = Math.max(this.direction.y,.075)
    this.direction.normalize()
    const handover = byMoon ? smooth(.1,.24,-altitude) : smooth(-.09,.03,altitude)
    const power = look.power*handover*(1-.9*rain)
    this.sun.color.setRGB(...look.sun)
    this.sun.intensity = power
    this.uniforms.disc.value.fromArray(look.sun).multiplyScalar(smooth(-.04,.02,altitude)*(1-rain)*mix(34,90,day))
    u.night.value = night
    u.rain.value = rain
    u.flash.value = game.lightning>0 ? game.lightning : 0
    this.exposure = look.lift*(1+gray*.32)
    // How strongly light streams past roofs and trees. A low sun shows it best.
    this.beam = byMoon ? 0 : (1-rain)*handover*mix(.42,.10,smooth(.1,.6,altitude))
    shared.cityShade.value.set(.55*day*(1-rain),time*.0007,time*.0003)
    this.measure(power,game.lightning>0 ? game.lightning : 0)
    this.dome.position.copy(this.camera.position)
    lightWater(this.water.material,this,1+.7*rain)
    const c = this.look
    c.light.copy(altitude<-.16 ? moon : sun)
    c.tint.fromArray(look.cloud).multiplyScalar(1-.78*rain)
    c.wind.set(time*16,time*.0016,time*5)
    c.cover = mix(.36,.84,rain)
    c.dark = rain
    this.jump ||= this.hour===undefined || Math.abs(hour-this.hour)>.09 || Math.abs(rain-this.rain)>.2
    this.hour = hour
    this.rain = rain
    this.step = (this.step||0)+dt
    this.rainfall(rain,dt)
  }
  // Light from the whole sky and what the ground sends back up, as nine numbers per color.
  measure(power,flash) {
    const {ambient,direction} = this, sh = ambient.sh.coefficients
    const [top,mid,low,glow,sun] = ['cityTop','cityMid','cityLow','cityGlow','citySunDir'].map(key=>shared[key].value)
    for (const v of sh) v.set(0,0,0)
    const share = 4*Math.PI/rays.length, {color} = this.sun, veil = this.rain||0
    const add = (n,r,g,b)=>{ for (let k=0;k<9;k++) { sh[k].x += r*basis[n][k]*share; sh[k].y += g*basis[n][k]*share; sh[k].z += b*basis[n][k]*share } }
    const sky = [0,0,0], cloud = this.look.tint
    rays.forEach((d,n)=>{
      if (d.y<=0) return
      const a = smooth(0,.26,d.y), b = smooth(.08,.82,d.y), s = Math.max(0,d.dot(sun)), flat = 1-smooth(0,.42,d.y)
      const near = s**3.5*.2*flat+s**14*.3, white = .13*(1-veil)
      const c = ['x','y','z'].map(k=>(mix(mix(low[k],mid[k],a),top[k],b)+glow[k]*near)*(1-white)+cloud[k]*.42*white+flash*.9)
      for (let k=0;k<3;k++) sky[k] += c[k]*d.y*share
      add(n,...c)
    })
    // Pale streets and sand bounce warm light onto walls and faces.
    const lit = Math.max(0,direction.y)*power
    const back = [[.36,color.r],[.33,color.g],[.28,color.b]].map(([albedo,c],k)=>albedo*(sky[k]+lit*c*.62)/Math.PI)
    rays.forEach((d,n)=>{ if (d.y<=0) add(n,...back) })
    this.skylight = sky
  }
  // Puts the shadow boxes in front of the camera, snapped to whole texels so that still shadows never shimmer.
  shade(camera) {
    camera.getWorldDirection(forward).setY(0).normalize()
    const {direction} = this
    right.set(0,1,0).cross(direction).normalize()
    up.crossVectors(direction,right)
    for (let i=0;i<this.cascades;i++) {
      const light = this.suns[i], {shadow} = light, [reach,every] = boxes[i]
      if (this.turn%every!==(every>1 ? i%every : 0) && this.turn>4) continue
      const texel = reach*2/this.shadowSize
      middle.setFromMatrixPosition(camera.matrixWorld).addScaledVector(forward,reach*.74)
      middle.y = Math.min(middle.y,6)
      const x = Math.round(middle.dot(right)/texel)*texel, y = Math.round(middle.dot(up)/texel)*texel, z = middle.dot(direction)
      light.target.position.set(0,0,0).addScaledVector(right,x).addScaledVector(up,y).addScaledVector(direction,z)
      light.position.copy(light.target.position).addScaledVector(direction,DISTANCE)
      light.updateMatrixWorld()
      light.target.updateMatrixWorld()
      shadow.updateMatrices(light)
      shadow.needsUpdate = true
      const m = shared.citySunMatrix.value[i].copy(shadow.matrix)
      m.elements[14] -= (texel*.8+.012)/DEPTH
    }
    this.turn++
  }
  paint(renderer) {
    this.clouds.update(renderer,this.look,this.step||0,this.jump)
    this.jump = false
    this.step = 0
  }
  rainfall(rain,dt) {
    this.drops.visible = rain>.03
    if (!this.drops.visible) return
    this.drops.position.copy(this.camera.position)
    this.drops.material.opacity = rain*.3
    this.drops.material.color.setRGB(.55,.68,.8).multiplyScalar(.05+.95*clamp(1-this.night)**2)
    const attr = this.drops.geometry.attributes.position
    const count = Math.min(attr.count,this.drops.geometry.drawRange.count)
    for (let i=1;i<count*3;i+=6) {
      attr.array[i] -= 23*dt
      if (attr.array[i]<-14) attr.array[i] += 34
      attr.array[i+3] = attr.array[i]+.74
    }
    attr.needsUpdate = true
  }
}
