import * as T from 'three'
import { shared } from './light.js'

const wide = 'varying vec2 st;\nvoid main(){ st = uv; gl_Position = vec4(position.xy,0.,1.); }'
export function fullscreen(fragmentShader,uniforms,options) {
  const triangle = new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  triangle.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2))
  const mesh = new T.Mesh(triangle,new T.ShaderMaterial({vertexShader:wide,fragmentShader,uniforms,depthTest:false,depthWrite:false,...options}))
  mesh.frustumCulled = false
  const scene = new T.Scene()
  scene.add(mesh)
  scene.matrixAutoUpdate = false
  return {scene,uniforms:mesh.material.uniforms,material:mesh.material}
}
export const flatCamera = new T.OrthographicCamera(-1,1,1,-1,0,1)

// Reads the finished panorama. Other shaders use it for reflections of the clouds.
T.ShaderChunk.city_clouds = `
uniform sampler2D cityClouds, cityCloudsNext;
uniform float cityCloudMix;
vec4 cityCloud(vec3 d) {
  vec2 at = vec2(atan(d.z,d.x)*.15915494+.5,sqrt(max(d.y,0.)));
  return mix(texture2D(cityClouds,at),texture2D(cityCloudsNext,at),cityCloudMix);
}
// Four reads between the pixels remove the grain that comes from painting with few steps.
vec4 cityCloudSoft(vec3 d) {
  vec2 at = vec2(atan(d.z,d.x)*.15915494+.5,sqrt(max(d.y,0.))), o = 1./vec2(textureSize(cityClouds,0));
  vec4 a = textureLod(cityClouds,at+o,0.)+textureLod(cityClouds,at-o,0.)+textureLod(cityClouds,at+vec2(o.x,-o.y),0.)+textureLod(cityClouds,at+vec2(-o.x,o.y),0.);
  vec4 b = textureLod(cityCloudsNext,at+o,0.)+textureLod(cityCloudsNext,at-o,0.)+textureLod(cityCloudsNext,at+vec2(o.x,-o.y),0.)+textureLod(cityCloudsNext,at+vec2(-o.x,o.y),0.);
  return mix(a,b,cityCloudMix)*.25;
}`

// A repeating block of cloud shapes: puffs in red, then ever finer cells.
const volume = `
precision highp float;
varying vec2 st;
uniform float slice;
vec3 random3(vec3 p,float n) {
  uvec3 q = uvec3(ivec3(mod(p,n)))*uvec3(1597334673U,3812015801U,2798796415U);
  uint h = q.x^q.y^q.z;
  return vec3(h*uvec3(1597334673U,3812015801U,2798796415U))/4294967295.;
}
float cells(vec3 p,float n) {
  p *= n;
  vec3 id = floor(p), f = fract(p);
  float d = 1.;
  for (int x=-1;x<2;x++) for (int y=-1;y<2;y++) for (int z=-1;z<2;z++) {
    vec3 o = vec3(x,y,z), r = o+random3(id+o,n)-f;
    d = min(d,dot(r,r));
  }
  return 1.-sqrt(d);
}
float waves(vec3 p,float n) {
  p *= n;
  vec3 id = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
  float v[8];
  for (int i=0;i<8;i++) {
    vec3 o = vec3(i&1,(i>>1)&1,(i>>2)&1);
    v[i] = dot(random3(id+o,n)*2.-1.,f-o);
  }
  return mix(mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y),mix(mix(v[4],v[5],u.x),mix(v[6],v[7],u.x),u.y),u.z);
}
void main() {
  vec3 p = vec3(st,slice);
  float soft = .5+.5*(waves(p,4.)*1.1+waves(p,8.)*.55+waves(p,16.)*.28);
  float a = cells(p,4.), b = cells(p,8.), c = cells(p,16.), d = cells(p,32.);
  float puff = a*.625+b*.25+c*.125;
  gl_FragColor = vec4(clamp((soft-(puff-1.))/(2.-puff),0.,1.),puff,b*.625+c*.25+d*.125,c*.7+d*.3);
}`

const march = `
#include <common>
precision highp sampler3D;
varying vec2 st;
uniform sampler3D shapes;
uniform vec3 light, lightTint, wind;
uniform float cover, dark, steps;
const float BASE = 1150., THICK = 1500., EARTH = 6360000.;
float remap(float v,float a,float b) { return clamp((v-a)/(b-a),0.,1.); }
float density(vec3 p,bool fine) {
  float h = (length(p+vec3(0.,EARTH,0.))-EARTH-BASE)/THICK;
  if (h<0. || h>1.) return 0.;
  vec3 q = vec3(p.x+wind.x,p.y,p.z+wind.z);
  float land = texture(shapes,vec3(q.xz/26000.,.37)).r;
  float amount = clamp(cover+(land-.62)*1.5*(1.-cover),0.,1.);
  vec4 n = texture(shapes,q/6900.);
  float body = remap(n.r,(n.g*.625+n.b*.25+n.a*.125-1.)*.35,1.);
  float form = smoothstep(0.,.1,h)*(1.-smoothstep(.18+.5*amount,.98,h));
  float d = remap(body*form,1.-amount,1.)*amount;
  if (fine && d>0.) {
    vec4 m = texture(shapes,q/1150.+vec3(0.,wind.y,0.));
    float edge = mix(1.-m.g,m.b,smoothstep(.05,.4,h));
    d = remap(d,edge*.34*(1.-d*.6),1.);
  }
  return d;
}
float enter(vec3 d,float height) {
  // Distance to a shell around the planet.
  float b = d.y*EARTH, c = -(2.*EARTH*height+height*height);
  return -b+sqrt(max(b*b-c,0.));
}
float scatter(float c,float g) { return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)); }
void main() {
  float a = (st.x-.5)*6.2831853, y = st.y*st.y;
  vec3 d = vec3(cos(a)*sqrt(max(0.,1.-y*y)),y,sin(a)*sqrt(max(0.,1.-y*y)));
  if (y<.004) { gl_FragColor = vec4(0.); return; }
  float near = enter(d,BASE), far = min(enter(d,BASE+THICK),near+16000.);
  ivec2 cell = ivec2(gl_FragCoord.xy)&3;
  float jitter = (float(cell.x^(cell.x>>1))+.25*float(cell.y^(cell.y>>1))+.125)*.25;
  float stride = (far-near)/steps, t = near+stride*jitter;
  float facing = dot(d,light);
  float phase = mix(scatter(facing,.76),scatter(facing,-.12),.56)*2.6+.35;
  vec3 above = mix(cityTop,cityMid,.55)*1.25+vec3(.012), below = mix(cityLow,cityMid,.4)*.55;
  vec3 color = vec3(0.);
  float through = 1., reached = 0., weight = 0.;
  for (int i=0;i<96;i++) {
    if (float(i)>=steps || through<.012) break;
    vec3 p = d*t;
    float n = density(p,true);
    if (n>.001) {
      float shade = 0., hop = 70.;
      vec3 q = p;
      for (int k=0;k<5;k++) {
        q += light*hop;
        shade += density(q,k<2)*hop;
        hop *= 1.85;
      }
      float height = clamp((length(p+vec3(0.,EARTH,0.))-EARTH-BASE)/THICK,0.,1.);
      // The second and third terms stand in for light that bounced around inside the cloud.
      float glow = exp(-shade*.0125)+.42*exp(-shade*.0032)+.12*exp(-shade*.0009);
      float powder = 1.-.62*exp(-n*9.);
      vec3 lit = lightTint*(glow*phase*powder)+mix(below,above,height*.75+.25)*(1.-dark*.45);
      float pass = exp(-n*stride*.017);
      color += lit*through*(1.-pass);
      weight += through*(1.-pass);
      reached += t*through*(1.-pass);
      through *= pass;
    }
    t += stride;
  }
  float solid = 1.-through;
  if (weight>.0001) {
    float haze = 1.-exp(-pow(reached/weight/34000.,1.3));
    color = mix(color,cityAir(d)*solid,haze);
  }
  float low = smoothstep(.004,.05,y);
  gl_FragColor = vec4(color*low,solid*low);
}`

// Clouds move slowly, so the panorama is painted a strip at a time and faded in when it is complete.
export class Clouds {
  constructor(width=3584,height=896) {
    this.width = width
    this.height = height
    const options = {type:T.HalfFloatType,depthBuffer:false,wrapS:T.RepeatWrapping,wrapT:T.ClampToEdgeWrapping}
    this.sheets = [0,1,2].map(()=>new T.WebGLRenderTarget(width,height,options))
    this.shapes = new T.WebGL3DRenderTarget(96,96,96,{depthBuffer:false,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
    this.shapes.texture.wrapR = T.RepeatWrapping
    this.pass = fullscreen(march,{
      shapes:{value:this.shapes.texture},light:{value:new T.Vector3()},lightTint:{value:new T.Vector3()},
      wind:{value:new T.Vector3()},cover:{value:.4},dark:{value:0},steps:{value:52}
    })
    this.at = 0
    this.age = 0
    this.ready = false
  }
  prepare(renderer) {
    const {scene,uniforms,material} = fullscreen(volume,{slice:{value:0}})
    for (let i=0;i<this.shapes.depth;i++) {
      uniforms.slice.value = (i+.5)/this.shapes.depth
      renderer.setRenderTarget(this.shapes,i)
      renderer.render(scene,flatCamera)
    }
    renderer.setRenderTarget(null)
    material.dispose()
    scene.children[0].geometry.dispose()
  }
  strip(renderer,from,count) {
    const target = this.sheets[2]
    target.scissorTest = true
    target.scissor.set(from,0,count,this.height)
    renderer.setRenderTarget(target)
    renderer.render(this.pass.scene,flatCamera)
  }
  finish() {
    const [old,now,next] = this.sheets
    this.sheets = [now,next,old]
    shared.cityClouds.value = now.texture
    shared.cityCloudsNext.value = next.texture
    this.at = 0
    this.age = 0
  }
  // `look` sets light, tint, cover and dark. `hurry` repaints everything at once after a jump in time or weather.
  update(renderer,look,dt,hurry) {
    const u = this.pass.uniforms
    const start = ()=>{
      u.light.value.copy(look.light)
      u.lightTint.value.copy(look.tint)
      u.wind.value.copy(look.wind)
      u.cover.value = look.cover
      u.dark.value = look.dark
    }
    if (!this.ready || hurry) {
      if (!this.ready) this.prepare(renderer)
      start()
      this.strip(renderer,0,this.width)
      this.finish()
      start()
      this.strip(renderer,0,this.width)
      this.finish()
      this.ready = true
    } else if (dt>0) {
      if (this.at===0) start()
      const size = Math.ceil(this.width/80)
      if (this.at<this.width) {
        this.strip(renderer,this.at,size)
        this.at += size
      }
      this.age = Math.min(1,this.age+dt/1.3)
      if (this.at>=this.width && this.age>=1) this.finish()
    }
    shared.cityCloudMix.value = this.age
    renderer.setRenderTarget(null)
  }
}
