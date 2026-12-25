import * as T from 'three'
import { flatCamera, fullscreen } from './clouds.js'

const waiting = []

// Tools shared by the baked surfaces. Every pattern repeats, so the textures tile without a seam.
export const patterns = `
precision highp float;
varying vec2 st;
const float TAU = 6.2831853;
float rand(vec2 p,float n) {
  uvec2 q = uvec2(ivec2(mod(p,n)+vec2(n*3.,n*7.)))*uvec2(1597334673U,3812015801U);
  uint h = (q.x^q.y)*1597334673U;
  h ^= h>>16;
  h *= 2246822519U;
  h ^= h>>13;
  return float(h)/4294967295.;
}
vec2 rand2(vec2 p,float n) { return vec2(rand(p,n),rand(p+vec2(37.,91.),n)); }
float value(vec2 p,float n) {
  p *= n;
  vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  return mix(mix(rand(i,n),rand(i+vec2(1.,0.),n),u.x),mix(rand(i+vec2(0.,1.),n),rand(i+vec2(1.),n),u.x),u.y);
}
float fbm(vec2 p,float n,int octaves) {
  float sum = 0., weight = .5, total = 0.;
  for (int i=0;i<octaves;i++) {
    sum += value(p,n)*weight;
    total += weight;
    n *= 2.;
    weight *= .5;
  }
  return sum/total;
}
// Distance to the nearest point, to the second nearest, and that cell's random number.
vec3 cells(vec2 p,float n) {
  p *= n;
  vec2 i = floor(p), f = fract(p);
  vec3 best = vec3(8.,8.,0.);
  for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) {
    vec2 o = vec2(x,y), r = o+rand2(i+o,n)-f;
    float d = dot(r,r);
    if (d<best.x) best = vec3(d,best.x,rand(i+o+vec2(11.,5.),n));
    else if (d<best.y) best.y = d;
  }
  return vec3(sqrt(best.xy),best.z);
}`

// The texture exists right away. Its picture is drawn by bake() once a renderer is available.
export function baked(size,fragment,{srgb=false,height=size,uniforms={},repeat=true,aniso=8,mips=true}={}) {
  const target = new T.WebGLRenderTarget(size,height,{
    depthBuffer:false,generateMipmaps:mips,anisotropy:aniso,
    minFilter:mips ? T.LinearMipmapLinearFilter : T.LinearFilter,magFilter:T.LinearFilter,
    wrapS:repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping,wrapT:repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping,
    colorSpace:srgb ? T.SRGBColorSpace : T.NoColorSpace
  })
  waiting.push({target,fragment,uniforms})
  return target.texture
}
// Turns the height in one channel of a texture into a normal map. The original roughness rides along in blue.
export function relief(height,size,strength,channel='a',options) {
  return baked(size,`
precision highp float;
varying vec2 st;
uniform sampler2D height;
uniform float strength;
void main() {
  vec2 e = vec2(1./${size.toFixed(1)},0.);
  float l = texture2D(height,st-e.xy).${channel}, r = texture2D(height,st+e.xy).${channel};
  float d = texture2D(height,st-e.yx).${channel}, u = texture2D(height,st+e.yx).${channel};
  vec3 n = normalize(vec3((l-r)*strength,(d-u)*strength,1.));
  gl_FragColor = vec4(n*.5+.5,1.);
}`,{uniforms:{height:{value:height},strength:{value:strength}},...options})
}
export function bake(renderer) {
  for (const {target,fragment,uniforms} of waiting.splice(0)) {
    const pass = fullscreen(fragment,uniforms,{blending:T.NoBlending})
    renderer.setRenderTarget(target)
    renderer.render(pass.scene,flatCamera)
    pass.scene.children[0].geometry.dispose()
    pass.material.dispose()
  }
  renderer.setRenderTarget(null)
}
