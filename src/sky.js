import * as T from 'three'
import { noise, reflections } from './art.js'
import { mesh } from './geometry.js'
import { END, WEST, SEA, shore } from './island.js'
import { clamp, mix, random, smooth, TAU } from './math.js'

const skyFragment = `
uniform float time, night, rain, dusk;
uniform sampler2D tex;
uniform vec3 sunDir, haze;
varying vec3 ray;
float cloud(vec2 p) {
  float f = 0.;
  mat2 m = mat2(1.86, .79, -.79, 1.86);
  float k = .54;
  for(int i=0;i<6;i++) {
    f += texture2D(tex,p/256.).r*k;
    k *= .5;
    p = m*p;
  }
  return f;
}
void main() {
  vec3 dir = normalize(ray);
  float y = max(dir.y,0.);
  float l = max(0.,dot(dir, sunDir));
  float m = max(0.,dot(dir, vec3(-sunDir.x, -sunDir.y, sunDir.z)));
  vec3 top = mix(vec3(.105,.53,.92), vec3(.4,.27,.62), dusk);
  top = mix(top, vec3(.023,.047,.135), night);
  vec3 band = mix(vec3(.37,.777,.993), vec3(1.,.52,.42), dusk);
  band = mix(band, vec3(.097,.156,.30), night);
  vec3 sky = mix(haze, band, smoothstep(.0,.22,y));
  sky = mix(sky,top, smoothstep(.055,.73,y));
  sky += (vec3(.95,.48,.17)*dusk+.20)*(pow(l,7.)*.6+pow(l,92.)*.5)*(1.-night);
  sky = mix(sky,mix(vec3(.43,.55,.66),vec3(.08,.135,.22), night),rain*.76);
  if(night>.1){
    vec2 stars = floor((dir.xz/(y+.45))*594.);
    float star = step(.9965,texture2D(tex,(stars+.5)/256.).g);
    sky += (star*.64*smoothstep(.08,.32,y)+pow(m,250.)*.38+smoothstep(.99965,.9998,m))*night;
  }
  sky = mix(sky, vec3(1.,.993,.86),smoothstep(.9973,.9998,l)*(1.-night));
  if (dir.y>.014){
    vec2 p = dir.xz/(y+.085)*3.3 + vec2(43.+time*.027,18.5+time*.004);
    float a = cloud(p);
    float t = smoothstep(.494-rain*.20,.684-rain*.106, a);
    float lighting = clamp((a - cloud(p+sunDir.xz*.34))*2.65+.58,0.,1.);
    vec3 light = mix(vec3(1.,1.,.99), vec3(1.,.83,.63),dusk);
    vec3 shade = mix(vec3(.68,.81,.94), vec3(.825,.445,.5),dusk);
    vec3 c = mix(shade,light,lighting+.22);
    c = mix(c,vec3(.152,.195,.295)*(.59+lighting*.61),night*.97);
    c *= 1.-rain*.41;
    sky = mix(sky,c, t*smoothstep(.016,.135,y)*.975);
  }
  gl_FragColor = vec4(sky,1.);
}`

const waterFragment = `
uniform float time, night, rain, dusk;
uniform sampler2D tex;
uniform vec3 sunDir, haze;
varying vec3 pos;
varying float depth;
varying float swell;
void main(){
  vec3 view = normalize(cameraPosition - pos);
  float dist = distance(cameraPosition,pos);
  vec2 p = pos.xz;
  vec2 n = texture2D(tex, (p*vec2(1.95,.68)+time*1.3)/256.).rg;
  vec2 n2 = texture2D(tex,(p*vec2(3.18,9.81)-time*2.)/256.).rg;
  float ripples = n.r*.4 + n2.g*.18 + texture2D(tex,(p*vec2(.58,.31)+time*.28)/256.).b*.42;
  vec3 normal = normalize(vec3((ripples-.49)*.37 + swell*.32, 1., (n.g+n2.r-1.)*.15));
  float shine = max(0.,dot(normal, normalize(sunDir+view)));
  float fresnel = pow(1.-max(0.,dot(normal, view)),3.);
  vec3 base = mix(vec3(.20,.884,.80), vec3(.01,.68,.81),smoothstep(-1.,27.,depth));
  base = mix(base,vec3(.045,.429,.69), smoothstep(21.,150.,depth));
  base += (ripples-.47)*.27;
  vec3 reflection = mix(vec3(.50,.91,1.), vec3(1.,.62,.445),dusk);
  base = mix(base, reflection, fresnel*.46);
  base *= 1.-.43*dusk-.77*night-.21*rain;
  base += vec3(1.,.97,.78)*(pow(shine,245.)*.8+pow(shine,1100.))*(1.-rain)*(1.-night);
  base += vec3(1.,.97,.86)*smoothstep(.75,.91,ripples)*.75*(1.-night);
  float shore = depth + swell * 6. + sin(p.y*.26+time)*.38;
  float foam = 1.-smoothstep(-.1,1.7,shore + (n2.r-.5)*1.9);
  foam += smoothstep(.8,1.,sin(depth*.96+p.y*.125+time*1.65)+ripples*.41)*smoothstep(.43,.83,n.g)*(1.-smoothstep(3.,17.,depth));
  base = mix(base,vec3(.974,1.,.985)* (1.-night*.55),clamp(foam*.88,0.,1.));
  float fog = smoothstep(38.,635.-rain*290.,dist);
  gl_FragColor = vec4(mix(base,haze,fog),1.);
}`

function sea(uniforms) {
  const positions = [], depth = [], indices = []
  const offsets = [-9, -5, -3, -1, 0, 1, 2, 3, 4, 5, 7, 9, 11, 14, 17, 21, 25, 30, 35, 42, 49, 58, 70, 85, 100, 140, 190, 280, 520, 1300]
  function strip(n, at) {
    for (let j = 0; j <= n; j++) {
      const origin = positions.length / 3
      for (let i = 0; i < offsets.length; i++) {
        const [x, z] = at(j, offsets[i])
        positions.push(x, SEA, z)
        depth.push(offsets[i])
        if (i && j) {
          const k = origin + i, l = k - offsets.length
          indices.push(k-1,k,l,l,l-1,k-1)
        }
      }
    }
  }
  strip(END + 80, (j, r) => {
    const z = j * 2 - END - 80
    return [shore(z) + r,z]
  })
  strip(END / 3 + 20, (j, r) => [WEST - 18 - r, j * 6 - END - 60])
  for (const side of [-1,1]) strip(240,(j,r) => [6 * j + WEST - 96,side * (END + 20 + r)])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('distanceToCoast', new T.Float32BufferAttribute(depth, 1))
  geometry.setIndex(indices)
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms,
    vertexShader: `
    uniform float time, rain;
    attribute float distanceToCoast;
    varying vec3 pos;
    varying float swell;
    varying float depth;
    void main(){
      pos = position;
      depth = distanceToCoast;
      swell = sin(depth*.94+pos.z*.13+time*1.65)*.155 + sin(depth*1.76-pos.z*.22+time*2.1)*.066;
      pos.y += swell*(1.+rain)*(.56+.66*smoothstep(1.,20.,depth));
      gl_Position = projectionMatrix*viewMatrix*vec4(pos,1.);
    }`, fragmentShader: waterFragment
  })
  return new T.Mesh(geometry, mat)
}

export class Sky {
  constructor(scene, camera) {
    this.scene = scene
    this.camera = camera
    scene.fog = new T.FogExp2(0xb8e3f2, .00265)
    this.sun = new T.DirectionalLight(0xfff4d5, 2.3)
    this.ambient = new T.HemisphereLight(0xfffeff, 0xffdbbd, 1.8)
    scene.add(this.sun, this.ambient, this.sun.target)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left:-43, right:43, top:43, bottom:-43, near:2, far:310 })
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -.00022
    this.sun.shadow.normalBias = .032
    this.sun.shadow.radius = 2.35
    this.uniforms = {
      time: { value: 0 }, rain: { value: 0 }, night: { value: 0 }, dusk: { value: 0 },
      haze: { value: new T.Color() }, sunDir: { value: new T.Vector3() }, tex: { value: noise() }
    }
    this.env = reflections()
    const sky = new T.ShaderMaterial({ uniforms: this.uniforms,
      side: T.BackSide, depthWrite: false,
      vertexShader: `varying vec3 ray;
        void main(){
          ray = position;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_Position.z = gl_Position.w;
        }`, fragmentShader: skyFragment })
    this.dome = mesh(scene, new T.SphereGeometry(1200, 32, 16), sky, false, false)
    this.dome.frustumCulled = false
    this.dome.renderOrder = 4
    scene.add(sea(this.uniforms))
    this.makeRain()
  }
  makeRain() {
    const rng = random(387543)
    const rain = new Float32Array(1700 * 6)
    for (let i = 0; i < rain.length; i += 6) {
      rain[i] = rng.range(-27, 27)
      rain[i+1] = rng.range(-14, 20)
      rain[i+2] = rng.range(-27, 27)
      rain[i+3] = rain[i] + .12
      rain[i+4] = rain[i+1] + .74
      rain[i+5] = rain[i+2] + .04
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(rain, 3))
    this.drops = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xc8e9ff, transparent:true, depthWrite:false }))
    this.scene.add(this.drops)
  }
  update(game, dt) {
    const { hour, rain, time, player } = game
    const altitude = Math.sin((hour - 6) / 24 * TAU)
    const night = 1 - smooth(-.26, .12, altitude)
    const dusk = (1 - smooth(.08,.51,Math.abs(altitude))) * (1 - night)
    const sun = this.sun
    const dir = this.uniforms.sunDir.value.set(-Math.cos((hour - 6) / 24 * TAU), altitude, .49 * altitude - .21 * dusk).normalize()
    this.dome.position.copy(this.camera.position)
    for (const [key, value] of Object.entries({ rain, time, dusk, night })) this.uniforms[key].value = value
    const haze = this.uniforms.haze.value
    haze.setRGB(.79 + dusk * .21 - night * .67, .91 - dusk * .24 - night * .72, .962 - dusk * .42 - night * .635)
    haze.lerp(new T.Color().setRGB(.59-night*.43,.68-night*.48,.745-night*.48), rain)
    this.scene.fog.color.copy(haze).convertSRGBToLinear()
    this.scene.fog.density = .0028 + .0026 * rain + night * .00072
    const x = Math.round(player.x * 2) / 2, z = Math.round(player.z * 2) / 2
    sun.target.position.set(x,0,z)
    sun.position.set(x + dir.x*115, Math.max(28, Math.abs(dir.y)*115), z + dir.z*115)
    sun.color.setRGB(1 - .63*night, .897 - dusk*.46 - night*.36, .725 - dusk*.51 + night*.27)
    sun.intensity = (2.45 - .42*dusk - night*1.87) * (1 - .83*rain)
    this.ambient.intensity = (1.89 - .37*dusk - 1.25*night) * (1 - rain*.06)
    this.ambient.color.setRGB(.84 - night*.49, .938 - night*.49 - dusk*.18, 1 - dusk*.10)
    this.ambient.groundColor.setRGB(.94 - night*.65, .78 - night*.50, .66 - night*.20)
    if (game.lightning > 0) this.ambient.intensity += game.lightning * 4
    this.night = night
    this.dusk = dusk
    this.drops.visible = rain > .03
    if (this.drops.visible) {
      this.drops.position.copy(this.camera.position)
      this.drops.material.opacity = rain*.36
      const attr = this.drops.geometry.attributes.position
      const count = Math.min(attr.count,this.drops.geometry.drawRange.count)
      for (let i = 1; i < count*3; i += 6) {
        attr.array[i] -= 23 * dt
        if (attr.array[i] < -14) attr.array[i] += 34
        attr.array[i+3] = attr.array[i] + .74
      }
      attr.needsUpdate = true
    }
  }
}
