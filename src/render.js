import * as T from 'three'
import { flatCamera, fullscreen } from './clouds.js'
import { shared } from './light.js'
import { clamp } from './math.js'

// Objects on layer 1 appear in the reflections on cars and glass, objects on layer 2 in wet streets.
export const MIRROR = 1, POND = 2
export const reflected = obj=>{
  obj.layers.enable(MIRROR)
  obj.layers.enable(POND)
  return obj
}
const NEAR = .09, FAR = 1600

const film = `
uniform float exposure, richness;
// A film-like curve: a soft toe, a straight middle and a long shoulder that never clips.
vec3 filmCurve(vec3 x) {
  const float m = .22, a = 1., l0 = .312, C = 1.36;
  float s0 = m+l0, s1 = m+a*l0, k = a/(1.-s1);
  vec3 low = m*pow(max(x,0.)/m,vec3(C)), mid = m+a*(x-m), high = 1.-(1.-s1)*exp(-k*(x-s0));
  vec3 w0 = 1.-smoothstep(0.,m,x), w2 = step(s0,x);
  return low*w0+mid*(1.-w0)*(1.-w2)+high*w2;
}
vec3 develop(vec3 c) {
  c *= exposure;
  float l = dot(c,vec3(.2126,.7152,.0722));
  // Very bright colors lean towards white, the way they do on film.
  c = mix(c,vec3(l),smoothstep(1.2,9.,l)*.45);
  c = filmCurve(c);
  l = dot(c,vec3(.2126,.7152,.0722));
  c = max(mix(vec3(l),c,richness),0.);
  // Cool shadows, warm highlights.
  c *= mix(vec3(.955,.99,1.06),vec3(1.022,1.004,.965),smoothstep(.02,.62,l));
  return min(c,1.);
}
vec3 encode(vec3 c) { return mix(1.055*pow(c,vec3(1./2.4))-.055,c*12.92,step(c,vec3(.0031308))); }`

const lens = `
uniform highp sampler2D depth;
uniform vec4 eye;
float distanceAt(vec2 uv) { return ${(NEAR*FAR).toFixed(3)}/(${FAR.toFixed(3)}-textureLod(depth,uv,0.).r*${(FAR-NEAR).toFixed(3)}); }
vec3 placeAt(vec2 uv) { float d = distanceAt(uv); return vec3(((uv*2.-1.)*eye.xy+eye.zw)*d,-d); }`

// How much of the sky each point sees, measured along two lines through every pixel. A 4 by 4 pattern turns the lines from
// pixel to pixel, and the pass after this one averages exactly that pattern away.
const shade = `
varying vec2 st;
uniform vec2 texel;
uniform float reach, zoom;
${lens}
void main() {
  vec3 p = placeAt(st);
  float d = -p.z;
  // The player's own weapon sits in the first ten centimeters.
  if (d>220. || d<.1) { gl_FragColor = vec4(1.,d,0.,1.); return; }
  vec3 l = p-placeAt(st-vec2(texel.x,0.)), r = placeAt(st+vec2(texel.x,0.))-p;
  vec3 b = p-placeAt(st-vec2(0.,texel.y)), t = placeAt(st+vec2(0.,texel.y))-p;
  vec3 n = normalize(cross(abs(l.z)<abs(r.z) ? l : r,abs(b.z)<abs(t.z) ? b : t));
  vec3 v = normalize(-p);
  p += v*d*.0016;
  float span = min(reach*zoom/d,96.);
  ivec2 cell = ivec2(gl_FragCoord.xy);
  float turn = (float((((cell.x+cell.y)&3)<<2)+(cell.x&3))+.5)/16., slide = float((cell.y-cell.x)&3)*.25+.125;
  float open = 0.;
  for (int i=0;i<2;i++) {
    float a = (float(i)+turn)*1.5707963;
    vec2 dir = vec2(cos(a),sin(a));
    vec3 side = normalize(cross(vec3(dir,0.),v)), flatly = n-side*dot(n,side);
    vec3 along = cross(v,side);
    float size = length(flatly), lean = sign(dot(flatly,along))*acos(clamp(dot(flatly,v)/max(size,.0001),-1.,1.));
    vec2 h = vec2(-1.);
    for (int j=0;j<5;j++) {
      float s = (float(j)+slide)/5.;
      vec2 hop = dir*max(s*s*span,1.3+float(j))*texel;
      vec3 one = placeAt(st+hop)-p, two = placeAt(st-hop)-p;
      vec2 far = vec2(length(one),length(two));
      vec2 rise = vec2(dot(one,v),dot(two,v))/far;
      h = max(h,mix(rise,vec2(-1.),smoothstep(reach*.45,reach,far)));
    }
    vec2 up = acos(clamp(h,-1.,1.));
    float h1 = lean+min(up.x-lean,1.5707963), h2 = lean+max(-up.y-lean,-1.5707963);
    open += size*.25*(-cos(2.*h1-lean)+cos(lean)+2.*h1*sin(lean)-cos(2.*h2-lean)+cos(lean)+2.*h2*sin(lean));
  }
  open = clamp(open*.5,0.,1.);
  gl_FragColor = vec4(mix(pow(open,1.45),1.,smoothstep(120.,220.,d)),d,0.,1.);
}`
const steady = `
varying vec2 st;
uniform sampler2D source;
uniform vec2 texel;
void main() {
  float d = textureLod(source,st,0.).g, sum = 0., weight = 0.;
  for (int y=-2;y<2;y++) for (int x=-2;x<2;x++) {
    vec2 s = textureLod(source,st+(vec2(x,y)+.5)*texel,0.).rg;
    float w = max(.002,1.-abs(s.g-d)/(d*.035+.04));
    sum += s.r*w;
    weight += w;
  }
  gl_FragColor = vec4(sum/weight,d,0.,1.);
}`

// Halving the picture with thirteen overlapping taps keeps small bright lights from flickering.
const shrink = `
varying vec2 st;
uniform sampler2D source;
uniform vec2 texel;
uniform float first;
vec3 tap(float x,float y) { return min(textureLod(source,st+vec2(x,y)*texel,0.).rgb,vec3(60.)); }
float calm(vec3 c) { return 1./(1.+max(c.r,max(c.g,c.b))*.35); }
void main() {
  vec3 a = tap(-2.,2.), b = tap(0.,2.), c = tap(2.,2.), d = tap(-2.,0.), e = tap(0.,0.), f = tap(2.,0.);
  vec3 g = tap(-2.,-2.), h = tap(0.,-2.), i = tap(2.,-2.), j = tap(-1.,1.), k = tap(1.,1.), l = tap(-1.,-1.), m = tap(1.,-1.);
  if (first>.5) {
    vec3 q0 = (j+k+l+m)*.25, q1 = (a+b+d+e)*.25, q2 = (b+c+e+f)*.25, q3 = (d+e+g+h)*.25, q4 = (e+f+h+i)*.25;
    float w0 = calm(q0)*.5, w1 = calm(q1)*.125, w2 = calm(q2)*.125, w3 = calm(q3)*.125, w4 = calm(q4)*.125;
    gl_FragColor = vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.);
    return;
  }
  gl_FragColor = vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.);
}`
const spread = `
varying vec2 st;
uniform sampler2D source;
uniform vec2 texel;
uniform float share;
vec3 tap(float x,float y) { return textureLod(source,st+vec2(x,y)*texel,0.).rgb; }
void main() {
  vec3 c = tap(0.,0.)*4.+(tap(-1.,0.)+tap(1.,0.)+tap(0.,-1.)+tap(0.,1.))*2.+tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
  gl_FragColor = vec4(c/16.*share,1.);
}`

// Light that streams past roofs and palms while the sun is in view.
const rays = `
varying vec2 st;
uniform highp sampler2D depth;
uniform vec2 sun;
uniform float wide;
void main() {
  vec2 hop = (sun-st)/22.*.92;
  float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float sum = 0., weight = 0.;
  for (int i=0;i<22;i++) {
    float k = (float(i)+jitter)/22., w = 1.-k*.55;
    vec2 uv = st+(sun-st)*k*.92;
    float inside = step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
    sum += w*mix(.6,step(.999999,textureLod(depth,uv,0.).r),inside);
    weight += w;
  }
  vec2 away = (sun-st)*vec2(wide,1.);
  gl_FragColor = vec4(vec3(sum/weight*exp(-dot(away,away)*2.6)),1.);
}`

const finish = `
varying vec2 st;
uniform sampler2D picture, shadeMap, bloom, beams;
uniform vec3 beamTint;
uniform vec4 use;
uniform vec2 size, half2;
uniform float glow, norm, time, vignette, sharp;
${lens}
${film}
vec3 pixel(vec2 uv) { return textureLod(picture,uv,0.).rgb; }
float seen(vec3 c) { return sqrt(clamp(dot(c,vec3(.2126,.7152,.0722))*exposure,0.,4.)); }
void main() {
  vec4 raw = textureLod(picture,st,0.);
  vec3 c = raw.rgb;
  #ifdef CUTOUT
  gl_FragColor = vec4(encode(develop(c/max(raw.a,.001)))*raw.a,raw.a);
  #else
  if (sharp>0.) {
    // Only edges that are not strong already are sharpened, so nothing gets a halo.
    vec2 e = 1./size;
    vec3 n = pixel(st+vec2(0.,e.y)), s = pixel(st-vec2(0.,e.y)), w = pixel(st-vec2(e.x,0.)), q = pixel(st+vec2(e.x,0.));
    float a = seen(n), b = seen(s), g = seen(w), h = seen(q), m = seen(c);
    float low = min(m,min(min(a,b),min(g,h))), top = max(m,max(max(a,b),max(g,h)));
    float gain = sharp*sqrt(clamp(min(low,2.-top)/max(top,.0001),0.,1.));
    c = max(c+(c*4.-n-s-w-q)*gain*.25,min(c,min(min(n,s),min(w,q))));
  }
  if (use.x>.5) {
    // The shading was measured at half size. Neighbors at the same distance count most.
    float d = distanceAt(st), sum = 0., weight = 0.;
    vec2 at = st*half2-.5, f = fract(at);
    at = (floor(at)+.5)/half2;
    for (int i=0;i<4;i++) {
      vec2 o = vec2(i&1,i>>1), s = textureLod(shadeMap,at+o/half2,0.).rg;
      vec2 k = mix(1.-f,f,o);
      float w = (k.x*k.y+.02)/(.004+abs(s.g-d)/d);
      sum += s.r*w;
      weight += w;
    }
    float ao = sum/weight;
    // Light bounces around in corners and picks up a little warmth there.
    c *= mix(vec3(1.),pow(vec3(ao),vec3(.92,1.,1.06)),raw.a);
  }
  if (use.z>.5) c += beamTint*textureLod(beams,st,0.).r;
  if (use.y>.5) c = mix(c,textureLod(bloom,st,0.).rgb*norm,glow);
  c = develop(c);
  vec2 o = st-.5;
  c *= 1.-vignette*smoothstep(.12,.72,dot(o,o)*1.6);
  c = encode(c);
  float noise = fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453);
  gl_FragColor = vec4(c+(noise-.5)/170.,1.);
  #endif
}`

const half = {type:T.HalfFloatType,depthBuffer:false}
const small = {format:T.RGBFormat,type:T.UnsignedInt101111Type,depthBuffer:false}
const swap = new T.Matrix4().makeScale(-1,1,1), flip = new T.Matrix4(), plane = new T.Plane(), clip = new T.Vector4(), corner = new T.Vector4(), place = new T.Vector3()

// Draws a whole frame: reflections, the scene in high dynamic range, soft shading in corners, glow, sun rays and film color.
export class Picture {
  constructor(renderer,sky) {
    this.renderer = renderer
    this.sky = sky
    renderer.autoClear = true
    // Shadow maps are only drawn together with the main picture.
    renderer.shadowMap.autoUpdate = false
    const depthTexture = new T.DepthTexture(1,1,T.UnsignedIntType)
    this.main = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture})
    this.shades = [0,1].map(()=>new T.WebGLRenderTarget(1,1,{...half,format:T.RGFormat}))
    this.levels = Array.from({length:6},()=>new T.WebGLRenderTarget(1,1,small))
    this.beams = new T.WebGLRenderTarget(1,1,half)
    this.pond = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.mirror = new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.probe = new T.CubeCamera(.3,1300,this.mirror)
    this.probe.coordinateSystem = renderer.coordinateSystem
    this.probe.updateCoordinateSystem()
    for (const c of this.probe.children) c.layers.set(MIRROR)
    this.face = 0
    this.below = new T.PerspectiveCamera()
    this.below.layers.set(POND)
    this.below.matrixAutoUpdate = false
    const texel = ()=>({value:new T.Vector2()}), slot = ()=>({value:null}), number = (value=0)=>({value})
    const depth = {value:depthTexture}, eye = this.eye = {value:new T.Vector4()}
    this.shade = fullscreen(shade,{depth,eye,texel:texel(),reach:number(1.5),zoom:number(1)})
    this.steady = fullscreen(steady,{source:slot(),texel:texel()})
    this.shrink = fullscreen(shrink,{source:slot(),texel:texel(),first:number()})
    this.spread = fullscreen(spread,{source:slot(),texel:texel(),share:number(1)},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor})
    this.rays = fullscreen(rays,{depth,sun:texel(),wide:number(1)})
    const last = {
      picture:{value:this.main.texture},shadeMap:{value:this.shades[1].texture},bloom:{value:this.levels[0].texture},beams:{value:this.beams.texture},
      depth,eye,beamTint:{value:new T.Vector3()},use:{value:new T.Vector4()},size:texel(),half2:texel(),
      glow:number(.06),norm:number(1),time:number(),vignette:number(.34),sharp:number(.5),exposure:number(1),richness:number(1.12)
    }
    this.finish = fullscreen(finish,last,{blending:T.NoBlending})
    this.cutout = fullscreen(finish,{...last,picture:slot()},{blending:T.NoBlending,defines:{CUTOUT:''}})
    this.adapt = 1
    this.profile = {}
    shared.cityMirror.value = this.mirror.texture
    shared.cityMirrorTop.value = 6
    shared.cityPond.value = this.pond.texture
  }
  // Every scene that uses the city's light needs to tell its materials which camera is looking.
  follow(scene) {
    scene.onBeforeRender = (_,__,camera)=>{
      shared.cityView.value.copy(camera.matrixWorld)
      shared.cityEye.value.setFromMatrixPosition(camera.matrixWorld)
    }
  }
  apply(profile) {
    this.profile = profile
    if (this.main.samples!==profile.samples) {
      this.main.samples = profile.samples
      this.main.dispose()
    }
    if (this.mirror.width!==profile.mirror) this.mirror.setSize(profile.mirror,profile.mirror)
    shared.cityMirrorTop.value = Math.log2(profile.mirror)-1
  }
  resize(w,h) {
    this.w = w
    this.h = h
    this.main.setSize(w,h)
    const hw = Math.ceil(w/2), hh = Math.ceil(h/2)
    for (const t of this.shades) t.setSize(hw,hh)
    this.levels.forEach((t,i)=>t.setSize(Math.max(2,Math.round(w/2**(i+1))),Math.max(2,Math.round(h/2**(i+1)))))
    this.beams.setSize(Math.ceil(w/4),Math.ceil(h/4))
    this.pond.setSize(hw,hh)
    this.finish.uniforms.size.value.set(w,h)
    this.finish.uniforms.half2.value.set(hw,hh)
  }
  pass(target,{scene}) {
    this.renderer.setRenderTarget(target)
    this.renderer.render(scene,flatCamera)
  }
  // One side of the surroundings is redrawn per frame, seen from the player's height.
  look(scene,at,all=false) {
    const {renderer,sky,probe} = this
    if (!this.profile.mirror) return
    sky.uniforms.plain.value = 1
    probe.position.set(at.x,at.y+1.35,at.z)
    probe.updateMatrixWorld()
    const dome = place.copy(sky.dome.position)
    sky.dome.position.copy(probe.position)
    for (let n=all ? 6 : 1;n--;) {
      this.mirror.texture.generateMipmaps = !n
      renderer.setRenderTarget(this.mirror,this.face)
      renderer.render(scene,probe.children[this.face])
      this.face = (this.face+1)%6
    }
    sky.dome.position.copy(dome)
    sky.uniforms.plain.value = 0
    this.seen = true
  }
  // The city upside down, for wet streets and the sea. The camera is mirrored in the ground, and everything below it is cut away.
  drown(scene,camera,level) {
    const {below,renderer,sky} = this
    flip.makeScale(1,-1,1).setPosition(0,2*level,0)
    // A turned view keeps front faces in front. It only swaps left and right, which the shaders undo.
    below.matrixWorld.multiplyMatrices(flip,camera.matrixWorld).multiply(swap)
    below.matrixWorldAutoUpdate = false
    below.matrixWorldInverse.copy(below.matrixWorld).invert()
    below.projectionMatrix.copy(camera.projectionMatrix)
    below.projectionMatrix.elements[8] *= -1
    plane.set(place.set(0,1,0),-level-.02).applyMatrix4(below.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    const m = below.projectionMatrix.elements
    corner.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14])
    clip.multiplyScalar(2/clip.dot(corner))
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z+1
    m[14] = clip.w
    below.projectionMatrixInverse.copy(below.projectionMatrix).invert()
    sky.uniforms.plain.value = 1
    shared.cityPondSize.value.z = 0
    renderer.setRenderTarget(this.pond)
    renderer.render(scene,below)
    sky.uniforms.plain.value = 0
  }
  // `world` is the city itself. The close-up during a chat uses its own small scene and skips everything but the glow.
  draw(scene,camera,{world=true,pond=false,level=0,target=null,time=0,still=false}={}) {
    const {renderer,sky,main,profile} = this, state = shared.cityState.value
    const {finish} = this, u = finish.uniforms, on = u.use.value.set(0,0,0,0)
    if (world) {
      shared.cityPondSize.value.set(this.w,this.h,0)
      state.w = 0
      camera.updateMatrixWorld()
      if (pond && profile.pond) {
        this.drown(scene,camera,level)
        shared.cityPondSize.value.z = 1
      }
      sky.shade(camera)
      renderer.shadowMap.needsUpdate = true
      state.w = 1
    }
    // The close-up scene has its own place in space, so the city's lamps and cloud shadows must not reach it.
    const lit = state.x, cover = shared.cityShade.value.x
    if (!world) state.x = shared.cityShade.value.x = 0
    renderer.setRenderTarget(main)
    renderer.render(scene,camera)
    state.x = lit
    shared.cityShade.value.x = cover
    state.w = 0
    shared.cityPondSize.value.z = 0
    const p = camera.projectionMatrix.elements
    this.eye.value.set(1/p[0],1/p[5],p[8]/p[0],p[9]/p[5])
    if (world && profile.shade) {
      on.x = 1
      const [rough,smooth] = this.shades, s = this.shade.uniforms
      s.texel.value.set(1/rough.width,1/rough.height)
      s.zoom.value = rough.height*.5*p[5]
      this.pass(rough,this.shade)
      this.steady.uniforms.source.value = rough.texture
      this.steady.uniforms.texel.value.set(1/rough.width,1/rough.height)
      this.pass(smooth,this.steady)
    }
    if (profile.bloom) {
      on.y = 1
      const d = this.shrink.uniforms, s = this.spread.uniforms, n = profile.bloom
      let from = main
      for (let i=0;i<n;i++) {
        d.source.value = from.texture
        d.texel.value.set(1/from.width,1/from.height)
        d.first.value = i ? 0 : 1
        this.pass(this.levels[i],this.shrink)
        from = this.levels[i]
      }
      renderer.autoClear = false
      for (let i=n-1;i>0;i--) {
        const t = this.levels[i]
        s.source.value = t.texture
        s.texel.value.set(1/t.width,1/t.height)
        s.share.value = .92
        this.pass(this.levels[i-1],this.spread)
      }
      renderer.autoClear = true
      // Every level was added to the one above it, so the sum is that many times too bright.
      let sum = 1
      for (let i=1;i<n;i++) sum = 1+sum*.92
      u.norm.value = 1/sum
    }
    if (world && profile.rays) {
      const at = clip.set(...sky.direction.toArray(),0).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
      const power = at.w>0 ? clamp((at.w-.25)*2.2)*sky.beam : 0
      if (power>.004) {
        on.z = 1
        this.rays.uniforms.sun.value.set(at.x/at.w*.5+.5,at.y/at.w*.5+.5)
        this.rays.uniforms.wide.value = this.w/this.h
        this.pass(this.beams,this.rays)
        u.beamTint.value.copy(shared.cityGlow.value).multiplyScalar(power)
      }
    }
    u.exposure.value = sky.exposure*this.adapt
    u.time.value = time
    this.pass(target,finish)
    renderer.setRenderTarget(null)
  }
  // A picture with a clear background at any size, for the menus.
  shot(scene,camera,w,h) {
    const {renderer,cutout} = this, state = shared.cityState.value, {x} = state, shade = shared.cityShade.value.x
    const target = new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4})
    state.x = state.w = shared.cityShade.value.x = 0
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    state.x = x
    shared.cityShade.value.x = shade
    cutout.uniforms.picture.value = target.texture
    cutout.uniforms.exposure.value = 1
    renderer.setSize(w,h,false)
    this.pass(null,cutout)
    const url = renderer.domElement.toDataURL()
    target.dispose()
    renderer.setSize(this.w,this.h,false)
    return url
  }
}
