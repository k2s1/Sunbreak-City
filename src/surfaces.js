import * as T from 'three'
import { baked, patterns, relief } from './bake.js'
import { share, sheer } from './light.js'

// Each picture keeps its height in alpha, from which the relief is made. Colors are linear.
const sheets = {
  asphalt:{size:1024,meters:2.4,bump:.85,code:`
void main() {
  vec3 big = cells(st,92.), small = cells(st+.37,188.);
  float stone = smoothstep(.62,.16,big.x), grit = smoothstep(.60,.18,small.x), broad = fbm(st,8.,5);
  float h = max(stone*(.35+.65*big.z),grit*(.30+.5*small.z))*.7+value(st,240.)*.3;
  vec3 c = mix(vec3(.150,.147,.150),mix(vec3(.19,.186,.182),vec3(.36,.345,.325),big.z*big.z*big.z),stone*.62);
  c *= mix(1.,.74+.62*small.z,grit*.55)*(.84+.32*broad);
  gl_FragColor = vec4(c,h);
}`},
  // Red: cracks. Green: sealed joints. Blue: stains.
  wear:{size:1024,meters:15,data:true,code:`
void main() {
  vec2 bend = vec2(fbm(st,14.,5),fbm(st+.41,14.,5))-.5;
  vec3 a = cells(st+bend*.085,6.), b = cells(st+.23+bend*.05,13.);
  float where = smoothstep(.50,.66,fbm(st+.63,4.,4)), web = smoothstep(.55,.68,fbm(st+.18,5.,4));
  float crack = max(smoothstep(.030,.008,a.y-a.x)*where,smoothstep(.034,.010,b.y-b.x)*web*.85);
  vec3 s = cells(st+bend*.02,9.);
  float seal = smoothstep(.022,.012,abs(a.y-a.x-.01))*step(.62,fbm(st+.77,3.,2));
  float stain = smoothstep(.38,.05,s.x)*step(.70,s.z)*(.5+.5*fbm(st,40.,3));
  gl_FragColor = vec4(crack,seal,stain,1.);
}`},
  slabs:{size:1024,meters:5,bump:5,code:`
void main() {
  vec2 g = st*4., id = floor(g), f = fract(g), e = min(f,1.-f);
  float gap = min(e.x,e.y), joint = smoothstep(.006,.013,gap), lip = smoothstep(.010,.045,gap);
  vec3 pit = cells(st,120.), gum = cells(st+.17,17.);
  float tone = rand(id,4.), grain = fbm(st,72.,4), soft = fbm(st+.3,5.,6), hole = smoothstep(.30,.10,pit.x)*step(.70,pit.z);
  vec3 c = mix(vec3(.43,.395,.355),vec3(.53,.495,.45),tone)*(.76+.48*soft)*(.86+.28*grain);
  c *= 1.-.42*smoothstep(.13,.09,gum.x)*step(.84,gum.z);
  c *= 1.-.16*smoothstep(.16,.0,gap)*fbm(st+.6,9.,4);
  c *= mix(.36,1.,joint)*(1.-.30*hole);
  gl_FragColor = vec4(c,joint*.55+lip*.2+grain*.12-hole*.13);
}`},
  sand:{size:1024,meters:6,bump:5,code:`
void main() {
  float warp = fbm(st,4.,5), soft = fbm(st+.2,6.,6), grain = value(st,512.)*.55+value(st+.3,340.)*.45;
  float ripple = sin((st.y*10.+st.x*2.+warp*2.6)*TAU)*smoothstep(.42,.62,fbm(st+.55,3.,3));
  vec3 a = cells(st+warp*.03,11.), b = cells(st+.47,19.);
  float dent = smoothstep(.34,.10,a.x)*step(.34,a.z), rim = smoothstep(.12,.0,abs(a.x-.38))*step(.34,a.z), poke = smoothstep(.26,.08,b.x)*step(.55,b.z);
  float h = .42+ripple*.05+(soft-.5)*.5-dent*.30+rim*.10-poke*.16+grain*.05;
  vec3 c = mix(vec3(.55,.445,.32),vec3(.70,.60,.46),soft)*(.86+.28*grain);
  c *= 1.-.16*dent-.10*poke;
  vec3 s = cells(st+.71,60.);
  c = mix(c,mix(vec3(.80,.74,.66),vec3(.36,.27,.21),step(.96,s.z)),smoothstep(.20,.12,s.x)*step(.93,s.z));
  gl_FragColor = vec4(c,h);
}`},
  lawn:{size:1024,meters:4,bump:4.4,code:`
float blades(vec2 p,vec2 n) {
  p *= n;
  vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  vec4 r = vec4(rand(mod(i,n),256.),rand(mod(i+vec2(1.,0.),n),256.),rand(mod(i+vec2(0.,1.),n),256.),rand(mod(i+1.,n),256.));
  return mix(mix(r.x,r.y,u.x),mix(r.z,r.w,u.x),u.y);
}
void main() {
  // Tufts lean every which way, so no direction stands out from afar.
  vec2 q = st+(vec2(fbm(st,18.,3),fbm(st+.5,18.,3))-.5)*.13;
  float a = blades(q,vec2(230.,60.)), b = blades(q.yx+.3,vec2(210.,64.)), c = blades(q+.6,vec2(170.,170.));
  float h = max(a,max(b*.96,c*.9)), soft = fbm(st,5.,6), dry = smoothstep(.55,.78,fbm(st+.4,7.,4));
  vec3 k = mix(vec3(.048,.092,.020),vec3(.155,.245,.055),smoothstep(.40,.98,h))*(.66+.68*soft);
  k = mix(k,k*vec3(1.75,1.25,.9),dry*.55);
  gl_FragColor = vec4(k,h);
}`},
  planks:{size:1024,meters:5.2,bump:4,code:`
void main() {
  float n = 32., x = st.x*n, id = floor(x), f = fract(x), r = rand(vec2(id,3.),n);
  float y = fract(st.y+r), butt = min(y,1.-y);
  vec2 p = vec2(st.x*3.+r,st.y);
  float grain = fbm(vec2(st.x*6.+r*3.,st.y*.0+fbm(vec2(st.y+r,r),8.,3)*.10+st.x*2.),48.,4), knots = smoothstep(.10,.02,cells(vec2(st.x,st.y),9.).x);
  float gap = min(f,1.-f), joint = smoothstep(.03,.085,gap)*smoothstep(.0012,.0028,butt);
  vec3 c = mix(vec3(.27,.175,.115),vec3(.42,.30,.21),r)*(.70+.6*grain);
  c = mix(c,vec3(.40,.375,.34)*(.7+.5*grain),.42);
  c *= (1.-.45*knots)*mix(.14,1.,joint);
  vec2 nail = vec2((f-.5)*.1625,(butt-.012)*5.2);
  c *= 1.-.6*smoothstep(.010,.006,length(vec2(abs(nail.x)-.045,nail.y)));
  gl_FragColor = vec4(c,joint*.7+grain*.22);
}`},
  clay:{size:512,meters:1.8,bump:7,code:`
void main() {
  vec2 g = vec2(st.x*7.,st.y*5.), id = floor(g), f = fract(g);
  float up = abs(f.x-.5)*2., barrel = sqrt(max(0.,1.-up*up)), row = 1.-f.y;
  float tone = rand(id,35.), soot = fbm(st,6.,5), grain = fbm(st+.2,60.,3);
  vec3 c = mix(vec3(.42,.135,.062),vec3(.60,.255,.125),tone)*(.70+.55*soot)*(.88+.24*grain);
  c *= mix(.30,1.,smoothstep(0.,.32,barrel))*mix(.45,1.,smoothstep(0.,.10,f.y));
  gl_FragColor = vec4(c,barrel*.62+row*.38);
}`}
}
const made = new Map()
export function sheet(name) {
  if (!made.has(name)) {
    const {size,bump,data,code,meters} = sheets[name]
    const map = baked(size,patterns+code,{srgb:!data})
    made.set(name,{map,bumps:bump ? relief(map,size,bump) : null,meters})
  }
  return made.get(name)
}

const head = `
varying vec3 vPlace, vFace;
varying vec2 vDamp;
uniform sampler2D skin, bumps, wear;
float gRough = .9;
vec3 gNormal;
// Where raindrops land, rings widen and fade.
vec2 rings(vec2 p,float t) {
  vec2 sum = vec2(0.);
  for (int i=0;i<2;i++) {
    vec2 q = p*(i==0 ? 2.3 : 3.7)+float(i)*7.3, id = floor(q), f = fract(q);
    vec3 r = fract(sin(vec3(dot(id,vec2(12.9898,78.233)),dot(id,vec2(39.346,11.135)),dot(id,vec2(73.156,52.235))))*43758.5453);
    float age = fract(t*(.9+.6*r.z)+r.x);
    vec2 o = f-.5-(r.xy-.5)*.4;
    float d = length(o), at = age*.34;
    sum += o/max(d,.001)*sin((d-at)*52.)*smoothstep(.07,0.,abs(d-at))*(1.-age);
  }
  return sum;
}
// Rain darkens a surface, smooths it, and gathers in its low places.
void soak(inout vec3 c,float low) {
  float wet = cityState.y;
  if (wet<.01) return;
  float line = 1.02-wet*.44, pool = smoothstep(line,line+.13,low), film = wet*(.80+.20*low);
  c *= mix(1.,.46,film);
  gRough = mix(gRough,mix(.27,.04,pool),film);
  float near = 1.-smoothstep(9.,42.,distance(vPlace,cityEye));
  gNormal = mix(gNormal,vec3(0.,1.,0.),min(film*.72+pool*.5,1.));
  if (near>0.) {
    vec2 r = rings(vPlace.xz,cityState.z)*near*wet;
    gNormal += vec3(r.x,0.,r.y)*(.05+.20*pool);
  }
  gNormal = normalize(gNormal);
  #ifdef CITY_POND
  cityRipple = gNormal.xz*.05;
  #endif
}
float across(float x,float at,float wide,float w) { return clamp((min(x+w,at+wide)-max(x-w,at-wide))/(2.*w),0.,1.); }`

const asphalt = `
  vec4 fine = texture2D(skin,p/2.4), old = texture2D(wear,p/15.), big = texture2D(cityNoise,p*.0031);
  vec3 b = texture2D(bumps,p/2.4).xyz*2.-1.;
  float broad = texture2D(cityNoise,p*.0009+.2).g;
  c = fine.rgb*mix(vec3(.88,.86,.86),vec3(1.12,1.10,1.06),broad)*(.80+.42*big.r);
  gRough = .93-.16*fine.a;
  gNormal = vec3(b.x,b.z*1.25,b.y);
  float hurt = old.r;
  c *= 1.-.72*hurt;
  c = mix(c,vec3(.028,.028,.031),old.g*.85);
  gRough = mix(gRough,.5,old.g);
  c *= 1.-.42*old.b;
  gRough -= .22*old.b;
  float low = big.r*.55+broad*.35+.12;`
const kinds = {
  road:`${asphalt}
  // The line pattern is drawn by the shader, so it stays sharp up close.
  float x = (vMapUv.x-.5)*13.2, y = vMapUv.y*13.2, w = max(fwidth(x)*.6,.002), v = max(fwidth(y)*.6,.002);
  float lane = abs(abs(x)-3.15), tire = exp(-pow((lane-.82)*3.4,2.)), drip = exp(-lane*lane*7.);
  c *= 1.-.17*tire*(.5+big.g)-.20*drip*(.4+big.b);
  gRough -= .13*tire+.10*drip;
  float chips = smoothstep(.12,.55,fine.a*.62+big.b*.42+(1.-hurt)*.20), paint = mix(.80,1.,chips)*(1.-hurt*.8);
  float yellow = across(abs(x),.13,.055,w), white = across(abs(x),5.34,.065,w);
  c = mix(c,vec3(.70,.38,.045)*(.70+.42*big.r),yellow*paint);
  c = mix(c,vec3(.68,.67,.62)*(.70+.40*big.g),white*paint*.94);
  gRough = mix(gRough,.55,max(yellow,white)*paint);
  // A cat's eye every six meters, a concrete gutter on both sides, and a drain now and then.
  float gutter = across(abs(x),6.40,.21,w), seam = across(abs(fract(y/3.3)-.5)*3.3,0.,.012,v);
  c = mix(c,vec3(.37,.35,.32)*(.72+.44*big.r)*(1.-.5*seam)*(.84+.32*fine.a),gutter);
  gRough = mix(gRough,.88,gutter);
  float drain = across(abs(x),6.34,.20,w)*across(y,6.6,.46,v), slot = step(.5,fract(y*11.));
  c = mix(c,mix(vec3(.008),vec3(.11,.10,.10),slot),drain);
  low += smoothstep(4.9,6.3,abs(x))*.20+tire*.07;
  float eye = across(x,0.,.05,w)*across(mod(y,6.6),3.3,.06,v);
  c = mix(c,vec3(.75,.55,.2),eye);
  soak(c,low);`,
  tar:`${asphalt}
  soak(c,low);`,
  slabs:`
  vec2 q = vMapUv;
  vec4 fine = texture2D(skin,q), big = texture2D(cityNoise,p*.0043);
  vec3 b = texture2D(bumps,q).xyz*2.-1.;
  c *= fine.rgb*(.80+.42*big.r)*mix(vec3(.96,.97,1.),vec3(1.05,1.,.94),big.g);
  gRough = .86-.10*fine.a;
  gNormal = vec3(b.x,b.z*1.1,-b.y);
  soak(c,big.r*.42+big.b*.22+(1.-fine.a)*.34);`,
  planks:`
  vec2 q = vMapUv;
  vec4 fine = texture2D(skin,q), big = texture2D(cityNoise,p*.0063);
  vec3 b = texture2D(bumps,q).xyz*2.-1.;
  c *= fine.rgb*(.78+.44*big.r);
  gRough = .80-.12*fine.a;
  gNormal = vDamp.x>.5 ? vec3(b.y,b.z*1.1,-b.x) : vec3(b.x,b.z*1.1,-b.y);
  soak(c,big.r*.34+.10);`,
  sand:`
  vec4 fine = texture2D(skin,p/6.), big = texture2D(cityNoise,p*.0023), mid = texture2D(cityNoise,p*.017);
  vec3 b = texture2D(bumps,p/6.).xyz*2.-1.;
  c *= fine.rgb*(.84+.32*big.r)*mix(vec3(1.04,1.,.94),vec3(.97,1.,1.04),big.g);
  // Wet sand is darker, smoother and mirrors the sky. The waves reach a different line everywhere.
  float damp = smoothstep(.30,.74,vDamp.x+(mid.r-.5)*.24+(big.b-.5)*.18);
  damp = max(damp,cityState.y*.55);
  c *= mix(vec3(1.),vec3(.44,.42,.42),damp);
  gRough = mix(.96,.17,damp*damp);
  gNormal = normalize(vFace+vec3(b.x,0.,b.y)*mix(.95,.10,damp));`,
  lawn:`
  vec4 fine = texture2D(skin,p/4.), big = texture2D(cityNoise,p*.0031), mid = texture2D(cityNoise,p*.021);
  vec3 b = texture2D(bumps,p/4.).xyz*2.-1.;
  c *= fine.rgb*(.62+.80*big.r)*mix(vec3(1.),vec3(1.22,1.06,.78),smoothstep(.45,.75,mid.g));
  gRough = .90;
  gNormal = vec3(b.x,b.z*1.3,b.y);
  c *= 1.-.25*cityState.y;`
}
const skins = {road:'asphalt',tar:'asphalt',slabs:'slabs',planks:'planks',sand:'sand',lawn:'lawn'}

// Ground that knows where it is, so patterns never have to repeat in step.
export function ground(kind) {
  const {map,bumps} = sheet(skins[kind]), wet = kind!=='sand' && kind!=='lawn'
  const material = new T.MeshStandardMaterial({map,vertexColors:true})
  if (wet) material.defines.CITY_POND = ''
  material.onBeforeCompile = shader=>{
    share(shader)
    Object.assign(shader.uniforms,{skin:{value:map},bumps:{value:bumps},wear:{value:sheet('wear').map}})
    shader.vertexShader = shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 finish;
varying vec3 vPlace, vFace;
varying vec2 vDamp;`).replace('#include <begin_vertex>','#include <begin_vertex>\nvPlace = position;\nvFace = normal;\nvDamp = finish;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>',`#include <lights_pars_begin>
${head}
void ground(inout vec3 c) {
  vec2 p = vPlace.xz;
  gNormal = vFace;
${kinds[kind]}
}`)
      .replace('#include <map_fragment>','')
      .replace('#include <color_fragment>','#include <color_fragment>\nground(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = clamp(gRough,.03,1.);')
      .replace('#include <normal_fragment_maps>','normal = normalize((viewMatrix*vec4(normalize(gNormal),0.)).xyz);')
  }
  material.customProgramCacheKey = ()=>`ground ${kind}`
  return material
}
// Road paint lies on top of the asphalt and has worn off here and there.
export function paint() {
  const material = new T.MeshStandardMaterial({vertexColors:true,transparent:true,depthWrite:false,roughness:.6,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  material.defines.CITY_POND = ''
  const {map} = sheet('asphalt')
  material.onBeforeCompile = shader=>{
    share(shader)
    Object.assign(shader.uniforms,{skin:{value:map},bumps:{value:null},wear:{value:sheet('wear').map}})
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPlace, vFace;\nvarying vec2 vDamp;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPlace = position;\nvFace = normal;\nvDamp = vec2(0.);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>',`#include <lights_pars_begin>\n${head}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
{
  vec2 p = vPlace.xz;
  vec4 big = texture2D(cityNoise,p*.0031), old = texture2D(wear,p/15.);
  float fine = texture2D(skin,p/2.4).a;
  diffuseColor.rgb *= .74+.36*big.g;
  diffuseColor.a = mix(.62,.96,smoothstep(.10,.55,fine*.6+big.b*.5))*(1.-old.r*.8);
  gNormal = vec3(0.,1.,0.);
  gRough = .6;
  soak(diffuseColor.rgb,big.r*.55+texture2D(cityNoise,p*.0009+.2).g*.35+.12);
}`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = clamp(gRough,.03,1.);')
      .replace('#include <normal_fragment_maps>','normal = normalize((viewMatrix*vec4(normalize(gNormal),0.)).xyz);')
  }
  material.customProgramCacheKey = ()=>'ground paint'
  // The paint leaves the road's own share of ambient light as it is.
  sheer(material).blendDstAlpha = T.OneFactor
  return material
}
// Clay roof tiles. The slope decides which way the rows run, so the relief is turned with it.
export function tiles() {
  const {map,bumps,meters} = sheet('clay')
  const material = new T.MeshStandardMaterial({map,vertexColors:true,roughness:.82})
  material.onBeforeCompile = shader=>{
    share(shader)
    Object.assign(shader.uniforms,{bumps:{value:bumps}})
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFace;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFace = normal;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vFace;\nuniform sampler2D bumps;')
      .replace('#include <map_fragment>',`vec2 clayUv = vMapUv/${meters.toFixed(1)};\ndiffuseColor.rgb *= texture2D(map,clayUv).rgb;`)
      .replace('#include <normal_fragment_maps>',`{
  vec3 b = texture2D(bumps,clayUv).xyz*2.-1., N = normalize(vFace), right = normalize(cross(vec3(0.,1.,0.),N)), up = cross(N,right);
  normal = normalize((viewMatrix*vec4(N*b.z+right*b.x+up*b.y,0.)).xyz);
}`)
  }
  material.customProgramCacheKey = ()=>'clay'
  return material
}
