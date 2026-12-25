import * as T from 'three'
import { baked, patterns } from './bake.js'
import { END, SEA, WEST, shore } from './island.js'
import { sheer } from './light.js'

// Slopes of small waves in red and green, their height in blue, and lacy foam in alpha.
const ripples = `${patterns}
void main() {
  vec2 slope = vec2(0.);
  float height = 0.;
  for (int i=0;i<54;i++) {
    float n = float(i);
    vec2 r = rand2(vec2(n,3.),977.)*2.-1.;
    float size = 2.+floor(n*.42);
    vec2 k = floor(normalize(r+vec2(.35,.1))*size+.5);
    float at = TAU*(dot(k,st)+rand(vec2(n,8.),977.)), w = 1./(1.+size*1.25);
    float crest = exp(sin(at)-1.);
    height += crest*w;
    slope += k*cos(at)*crest*w;
  }
  vec3 a = cells(st+vec2(fbm(st,6.,3),fbm(st+.4,6.,3))*.07,14.), b = cells(st,31.);
  float lace = 1.-smoothstep(.02,.24,a.y-a.x);
  lace = max(lace,(1.-smoothstep(.02,.3,b.y-b.x))*.75);
  lace *= .45+.75*fbm(st,9.,4);
  gl_FragColor = vec4(slope*.075+.5,height*.17,lace);
}`

const seaVertex = `
uniform float rough;
attribute float coast;
varying vec3 pos;
varying float reach, crest;
varying vec2 lean;
#include <common>
#include <fog_pars_vertex>
void wave(vec2 k,float speed,float size,inout float h,inout vec2 s) {
  float at = dot(k,position.xz)+cityState.z*speed, c = exp(sin(at)-1.);
  h += (c-.42)*size;
  s += k*cos(at)*c*size;
}
void main() {
  pos = position;
  reach = coast;
  float h = 0.;
  vec2 s = vec2(0.);
  // Waves turn towards the beach and pile up as it gets shallow.
  float open = smoothstep(4.,60.,coast), roll = coast*.36+position.z*.028+cityState.z*1.05;
  wave(vec2(.11,.045),.62,.40*open*rough,h,s);
  wave(vec2(-.07,.16),.8,.24*open*rough,h,s);
  wave(vec2(.31,-.13),1.25,.13*rough*(.3+.7*open),h,s);
  float curl = exp(sin(roll)*1.7-1.7), shoal = smoothstep(-1.,5.,coast)*(1.-smoothstep(16.,46.,coast));
  crest = curl*shoal;
  h += (curl-.3)*.34*shoal;
  s.x += .36*cos(roll)*1.7*curl*.34*shoal;
  pos.y += h;
  lean = s;
  vec4 mvPosition = viewMatrix*vec4(pos,1.);
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`

const seaFragment = `
#include <common>
#include <city_clouds>
#include <fog_pars_fragment>
uniform sampler2D ripples, cityPond;
uniform vec3 cityPondSize, beam, beamTint, skylight;
uniform float rough, clear;
varying vec3 pos;
varying float reach, crest;
varying vec2 lean;
float glint(float c,float a) {
  float a2 = a*a, d = c*c*(a2-1.)+1.;
  return a2/(3.1416*d*d);
}
void main() {
  vec3 toEye = cameraPosition-pos;
  float far = length(toEye), t = cityState.z;
  vec3 v = toEye/far;
  vec2 p = pos.xz;
  vec4 a = texture2D(ripples,p*.0137+vec2(t*.0061,t*.0024));
  vec4 b = texture2D(ripples,p.yx*.047+vec2(-t*.013,t*.0088));
  vec4 c = texture2D(ripples,p*.19+vec2(t*.031,-t*.046));
  float calm = mix(.45,1.,smoothstep(-1.,30.,reach))*rough;
  vec2 slope = ((a.rg-.5)*.62+(b.gr-.5)*.95+(c.rg-.5)*.85*(1.-smoothstep(20.,130.,far)))*calm+lean*.9;
  vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
  // Far waves hide their backs, so the visible slopes tilt towards the eye.
  float facing = max(dot(n,v),.02);
  float fresnel = .02+.98*pow(1.-facing,5.)*(1.-.45*smoothstep(30.,500.,far));
  vec3 r = reflect(-v,n);
  r.y = abs(r.y)+.015;
  r = normalize(r);
  vec3 sky = cityAir(r);
  vec4 cloud = cityCloud(r);
  sky = sky*(1.-cloud.a)+cloud.rgb;
  if (cityPondSize.z>.5) {
    vec2 uv = gl_FragCoord.xy/cityPondSize.xy;
    uv = vec2(1.-uv.x,uv.y)+vec2(-slope.x,slope.y)*vec2(.09,.16)/(1.+far*.012);
    sky = textureLod(cityPond,clamp(uv,.002,.998),clamp(far*.012,0.,1.6)).rgb;
  }
  // Shallow water lets the sand through. Deeper water scatters blue and green back.
  float deep = max(0.,reach)*.21+.02, path = deep*(1.+.6/max(v.y,.25));
  vec3 light = (skylight+beamTint*max(beam.y,0.))*.318;
  vec3 body = mix(vec3(.012,.30,.30),vec3(.004,.062,.135),smoothstep(6.,130.,reach))*light;
  body += vec3(.01,.22,.18)*light*max(0.,a.b*1.3+lean.x*1.1-.3)*smoothstep(2.,20.,reach)*.8;
  float through = exp(-path*.52);
  // Sun glitter widens with distance because one pixel covers many waves.
  vec3 h = normalize(beam+v);
  float spread = mix(.035,.2,smoothstep(10.,420.,far));
  vec3 sparkle = beamTint*glint(max(dot(n,h),0.),spread)*(.02+.98*pow(1.-max(dot(v,h),0.),5.))*max(beam.y,0.)*.9;
  // The edge of the water washes up and down the sand and leaves lace behind.
  float wash = reach+sin(p.y*.09+t*.55)*1.2+sin(p.y*.031-t*.34)*1.1+(a.b-.5)*2.4;
  float lace = texture2D(ripples,p*.085+vec2(sin(t*.31)*.02,t*.004)).a, fine = texture2D(ripples,p*.31).a;
  float edge = (1.-smoothstep(-.2,2.6,wash))*.95+smoothstep(.0,.5,wash)*(1.-smoothstep(1.,6.5,wash))*.55;
  float foam = smoothstep(1.05-edge,1.3-edge*.75,lace*.75+fine*.5);
  float breaker = smoothstep(.42,.92,crest)*smoothstep(.25,.75,lace*.7+fine*.6+crest*.3);
  float caps = smoothstep(.60,.80,a.b+b.b*.22)*smoothstep(.35,.7,lace+fine*.4)*smoothstep(30.,90.,reach)*(rough-.55)*.8;
  foam = clamp(foam+breaker*.9+caps,0.,1.);
  vec3 color = sky*fresnel+body*(1.-through)*(1.-fresnel)+sparkle;
  float cover = 1.-through*(1.-fresnel);
  color = mix(color,light*vec3(.86,.9,.92),foam*.9);
  cover = max(cover,foam*.95);
  float shoreline = smoothstep(-3.4,-1.4,wash);
  vec4 haze = cityFog(vFogView);
  color = mix(color,haze.rgb*cover,haze.a);
  gl_FragColor = vec4(color*shoreline,cover*shoreline);
}`

export function sea() {
  const positions = [], depth = [], indices = []
  const offsets = [-9,-6,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,9,10.5,12,14,16,18,20.5,23,26,29,32,36,40,45,50,56,63,71,80,92,106,124,150,190,240,320,460,720,1300]
  function strip(n,at) {
    for (let j=0;j<=n;j++) {
      const origin = positions.length/3
      for (let i=0;i<offsets.length;i++) {
        const [x,z] = at(j,offsets[i])
        positions.push(x,SEA,z)
        depth.push(offsets[i])
        if (i && j) {
          const k = origin+i, l = k-offsets.length
          indices.push(k-1,k,l,l,l-1,k-1)
        }
      }
    }
  }
  strip(END+80,(j,r)=>{
    const z = j*2-END-80
    return [shore(z)+r,z]
  })
  strip(END/3+20,(j,r)=>[WEST-18-r,j*6-END-60])
  for (const side of [-1,1]) strip(240,(j,r)=>[6*j+WEST-96,side*(END+20+r)])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('coast',new T.Float32BufferAttribute(depth,1))
  geometry.setIndex(indices)
  const material = new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,premultipliedAlpha:true,fog:true,
    uniforms:{
      ripples:{value:baked(1024,ripples)},rough:{value:1},clear:{value:1},
      beam:{value:new T.Vector3(0,1,0)},beamTint:{value:new T.Vector3()},skylight:{value:new T.Vector3()},
      fogColor:{value:new T.Color()},fogDensity:{value:0},fogNear:{value:0},fogFar:{value:0}
    },
    vertexShader:seaVertex,fragmentShader:seaFragment
  })
  const mesh = new T.Mesh(geometry,sheer(material))
  mesh.renderOrder = -1
  return mesh
}

export function poolWater() {
  return new T.ShaderMaterial({
    fog:true,uniforms:{
      ripples:{value:null},beam:{value:new T.Vector3(0,1,0)},beamTint:{value:new T.Vector3()},skylight:{value:new T.Vector3()},night:{value:0},
      fogColor:{value:new T.Color()},fogDensity:{value:0},fogNear:{value:0},fogFar:{value:0}
    },
    vertexShader:`varying vec3 pos;
#include <common>
#include <fog_pars_vertex>
void main() {
  pos = (modelMatrix*vec4(position,1.)).xyz;
  vec4 mvPosition = viewMatrix*vec4(pos,1.);
  gl_Position = projectionMatrix*mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader:`
#include <common>
#include <city_clouds>
#include <fog_pars_fragment>
uniform sampler2D ripples;
uniform vec3 beam, beamTint, skylight;
uniform float night;
varying vec3 pos;
void main() {
  vec3 toEye = cameraPosition-pos, v = normalize(toEye);
  float t = cityState.z;
  vec2 p = pos.xz;
  vec4 a = texture2D(ripples,p*.05+vec2(t*.011,t*.007)), b = texture2D(ripples,p.yx*.13-vec2(t*.021,t*.013));
  vec2 slope = (a.rg-.5)*.3+(b.gr-.5)*.32;
  vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
  float fresnel = .02+.98*pow(1.-max(dot(n,v),0.),5.);
  vec3 r = reflect(-v,n);
  r.y = abs(r.y);
  vec3 sky = cityAir(r);
  vec4 cloud = cityCloud(r);
  sky = sky*(1.-cloud.a)+cloud.rgb;
  // The tiled floor bends with the ripples, and sunlight gathers on it in bright threads.
  vec2 floorAt = p-v.xz/max(v.y,.3)*1.1+slope*1.3;
  vec2 tile = abs(fract(floorAt*1.7)-.5);
  float grout = smoothstep(.45,.49,max(tile.x,tile.y));
  float threads = pow(clamp(1.-abs(texture2D(ripples,floorAt*.09+t*.012).b-texture2D(ripples,floorAt.yx*.083-t*.014).b)*5.,0.,1.),5.);
  vec3 light = (skylight+beamTint*max(beam.y,0.))*.318;
  vec3 ground = mix(vec3(.10,.62,.70),vec3(.35,.78,.82),grout*.5)*light*(.62+threads*.9);
  ground += vec3(.02,.42,.55)*night*(.75+threads*.6)*.35;
  vec3 h = normalize(beam+v);
  float shine = pow(max(dot(n,h),0.),900.)*24.;
  gl_FragColor = vec4(mix(ground,sky,fresnel)+beamTint*shine*.2,0.);
  #include <fog_fragment>
}`
  })
}
// Both waters take their light from the sky and the sun at once.
export function lightWater(material,sky,rough) {
  const u = material.uniforms
  u.beam.value.copy(sky.direction)
  u.beamTint.value.setFromColor(sky.sun.color).multiplyScalar(sky.sun.intensity)
  u.skylight.value.fromArray(sky.skylight)
  if (u.rough) u.rough.value = rough
}
