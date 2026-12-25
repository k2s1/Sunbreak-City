import * as T from 'three'
import { share } from './light.js'

// How dark it is outside. Rooms and shop windows light up with it.
export const evening = {value:0}

// Openings in meters inside one window bay: left, right, bottom, top, then how deep the glass sits in the wall.
// Bays are 3.6 m wide. Floors are 3.4 m high and the shops 4.25 m.
const kinds = [
  {open:[-.98,.98,.92,2.58],deep:.20,floor:3.4,lit:.40,panes:[0],cross:0},
  {open:[-.74,.74,.42,2.66],deep:.24,floor:3.4,lit:.38,panes:[0],cross:2.02},
  {open:[-1.60,1.60,.10,2.64],deep:.14,floor:3.4,lit:.44,panes:[-.53,.53],cross:0},
  {open:[-1.765,1.765,.72,3.36],deep:.05,floor:3.4,lit:.34,panes:[0],cross:0},
  {open:[-1.52,1.52,.42,3.30],deep:.22,floor:4.25,lit:.96,panes:[-.02],cross:2.72}
]
const number = v=>v.toFixed(3)

const head = ({open,deep,floor,lit,panes,cross},type)=>`
#define KIND ${type}
#define FLOOR ${number(floor)}
#define DEEP ${number(deep)}
#define LIT ${number(lit)}
const vec4 OPEN = vec4(${open.map(number).join(',')});
varying vec3 vPlace, vFace, vTrim;
varying vec2 vBay, vSeed;
uniform float evening;
float fRough = .86, fMetal = 0., facadeLit = 1.;
vec3 fNormal, fGlow = vec3(0.);
vec3 roll(vec3 p) {
  p = fract(p*vec3(.1031,.1030,.0973));
  p += dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
// The share of a pixel, 2w wide, that lies between two edges.
float within(float x,float lo,float hi,float w) { return clamp((min(x+w,hi)-max(x-w,lo))/(2.*w),0.,1.); }
float strips(float x,float w) {
  float c = 0.;
  ${panes.map(x=>`c = max(c,within(x,${number(x-.028)},${number(x+.028)},w));`).join('\n  ')}
  return c;
}
float bars(float y,float w) { return ${cross ? `within(y,${number(cross-.03)},${number(cross+.03)},w)` : '0.'}; }
vec3 shop = vec3(0.);
#if KIND == 4
// What stands in the window: a dressed figure on a stand, or goods on a plinth. The fourth number says where there is something.
vec4 display(vec2 p,vec3 k) {
  float x = abs(p.x), y = p.y;
  vec3 cloth = mix(mix(vec3(.72,.16,.13),vec3(.08,.32,.42),step(.34,k.x)),vec3(.80,.62,.22),step(.67,k.x));
  if (k.z<.62) {
    float head = step(length(vec2(p.x*1.25,y-1.63)),.115), neck = step(x,.045)*step(1.42,y)*step(y,1.56);
    float chest = step(x,mix(.13,.215,smoothstep(.98,1.44,y))*(1.-.55*smoothstep(1.42,1.50,y)))*step(.98,y)*step(y,1.50);
    float skirt = step(x,mix(.27,.13,smoothstep(.55,1.,y)))*step(.55,y)*step(y,1.);
    float leg = step(abs(x-.07),.038)*step(.12,y)*step(y,.56), base = step(x,.20)*step(y,.12);
    float arm = step(abs(x-.235+.03*(y-1.2)),.034)*step(.82,y)*step(y,1.44);
    float any = max(max(max(head,neck),max(chest,skirt)),max(max(leg,arm),base));
    vec3 c = max(chest,skirt)>0. ? cloth*(skirt>0. ? mix(.7,1.2,k.y) : 1.) : base>0. ? vec3(.12) : vec3(.66,.60,.54);
    return vec4(c*(.72+.4*smoothstep(-.25,.25,p.x)),any);
  }
  float tall = .45+.5*k.y, plinth = step(x,.27)*step(y,tall), top = y-tall;
  float vase = step(x,.06+.09*sin(clamp(top*7.,0.,3.14)))*step(0.,top)*step(top,.44), bag = step(x,.17)*step(0.,top)*step(top,.27);
  return vec4(plinth>0. ? vec3(.70,.67,.62)*(.8+.3*smoothstep(-.27,.27,p.x)) : cloth,max(plinth,k.x<.5 ? vase : bag));
}
#endif
// What a look through the window meets: the far wall, the sides, the floor, the ceiling or something standing in between.
vec3 inside(vec2 p,vec3 d,vec3 h,vec3 daylight,float lamp,vec3 tint) {
  float depth = KIND==4 ? 4.6 : KIND==3 ? 6. : 3.9;
  vec3 r = vec3(d.x>0. ? 1.8 : -1.8,d.y>0. ? FLOOR-.35 : .06,depth);
  vec3 t = (r-vec3(p,0.))/vec3(abs(d.x)<.0001 ? .0001 : d.x,abs(d.y)<.0001 ? .0001 : d.y,d.z);
  float go = min(t.x,min(t.y,t.z));
  vec3 at = vec3(p,0.)+d*go, c, extra = vec3(0.);
  #if KIND == 4
  // Three bays make one shop with its own colors and goods.
  vec3 paint = shop.x<.25 ? vec3(.10,.23,.25) : shop.x<.5 ? vec3(.34,.13,.10) : shop.x<.75 ? vec3(.40,.33,.23) : vec3(.10,.11,.14);
  if (go==t.y && d.y>0.) {
    vec2 spot = fract(vec2(at.x/1.2+.5,at.z/1.3+.4))-.5;
    c = vec3(.16);
    extra = tint*lamp*7.*smoothstep(.10,.06,length(spot));
  } else if (go==t.y) c = mix(vec3(.20,.13,.085),vec3(.24,.235,.23),step(.5,shop.y))*(.82+.18*step(.03,fract(at.x*2.5))*step(.02,fract(at.z*(shop.y<.5 ? .8 : 2.5))));
  else {
    vec2 g = go==t.z ? vec2((at.x+1.8)*3.4,at.y*1.75) : vec2(at.z*3.4,at.y*1.75), id = floor(g), f = fract(g);
    vec3 k = roll(vec3(id,h.x*31.+(go==t.x ? 7. : 0.)));
    float shelf = step(.35,at.y)*step(at.y,2.75), wide = .30+.16*k.x;
    float item = shelf*step(abs(f.x-.5),wide)*step(.10,f.y)*step(f.y,.32+.5*k.y);
    vec3 goods = mix(mix(vec3(.62,.24,.14),vec3(.10,.34,.40),step(.36,k.z)),mix(vec3(.72,.60,.34),vec3(.68,.66,.62),k.x),step(.68,k.z));
    c = paint*(1.-.3*step(f.y,.10)*shelf);
    c = mix(c,goods*(.7+.5*f.y),item);
    c = mix(c,vec3(.42,.36,.29),step(f.y,.07)*shelf);
    extra = tint*lamp*.55*exp(-pow((f.y-.02)*5.,2.))*shelf*step(.45,shop.z)*c;
    if (go==t.x) c *= .8;
  }
  float tm = .85/d.z;
  if (tm<go) {
    vec2 m = p+d.xy*tm;
    float x = (m.x+1.8)/1.2, id = floor(x);
    vec3 k = roll(vec3(id,h.yz*17.));
    k.z = mix(k.z,shop.z,.7);
    vec4 thing = display(vec2((x-id-.5)*1.2+(k.x-.5)*.3,m.y-.06),k);
    if (thing.a>0.) { c = thing.rgb; at = vec3(m,.85); extra = vec3(0.); }
  }
  // Bright lights shine down on the window display.
  float beam = 1.35*exp(-pow((at.z-.9)*1.1,2.))*(.45+.55*smoothstep(.2,2.4,at.y)), room = .34+.30*smoothstep(0.,2.6,at.y);
  return c*(daylight*exp(-at.z*.75)+tint*lamp*(room+beam))+extra;
  #else
  if (go==t.y) c = d.y>0. ? vec3(.74) : mix(vec3(.30,.19,.12),vec3(.33,.34,.36),step(.5,h.z));
  else {
    c = mix(vec3(.66,.58,.47),vec3(.44,.53,.56),h.y)*(go==t.x ? .82 : 1.);
    if (go==t.z) {
      #if KIND == 3
      c = mix(c,vec3(.18,.2,.23),step(at.y,1.25)*step(.2,fract(at.x*.56+h.x)));
      #else
      vec2 frame = abs(at.xy-vec2((h.x-.5)*1.6,1.75));
      c = mix(c,vec3(.17,.13,.11),step(frame.x,.52)*step(frame.y,.38));
      c = mix(c,mix(vec3(.7,.46,.3),vec3(.3,.46,.5),h.z),step(frame.x,.45)*step(frame.y,.31));
      #endif
    }
  }
  // One thing halfway into the room moves against the back wall as you pass.
  float tm = 1.7/d.z;
  if (tm<go) {
    vec2 m = p+d.xy*tm;
    float sofa = step(abs(m.x-(h.z-.5)*1.7),.85+.3*h.x)*step(m.y,KIND==3 ? 1.12 : .82), stem = step(abs(m.x-(h.x-.5)*2.6),.17)*step(1.25,m.y)*step(m.y,1.58);
    if (sofa>0.) { c = mix(vec3(.26,.22,.2),vec3(.16,.27,.31),h.y); at = vec3(m,1.7); }
    else if (stem>0. && lamp>0.) return vec3(1.,.74,.42)*lamp*1.9;
  }
  vec3 off = at-vec3(0.,FLOOR-.5,depth*.45);
  float near = 1./(1.+dot(off,off)*.34);
  if (go==t.y && d.y>0. && KIND==3) lamp *= 1.+3.*step(abs(fract(at.x*.55+.5)-.5),.10)*step(.25,fract(at.z*.6));
  return c*(daylight*exp(-at.z*.62)+tint*lamp*(.16+1.5*near));
  #endif
}
void facade(inout vec3 wall) {
  vec2 cell = floor(vBay), f = vBay-cell, p = vec2((f.x-.5)*3.6,f.y*FLOOR);
  vec2 w = max(fwidth(vBay)*vec2(3.6,FLOOR)*.55,vec2(.0006));
  vec3 N = normalize(vFace), T = cross(vec3(0.,1.,0.),N), V = normalize(vPlace-cityEye);
  vec3 d = vec3(dot(V,T),V.y,max(-dot(V,N),.03)), sun = vec3(dot(citySunDir,T),citySunDir.y,max(dot(citySunDir,N),.02));
  float far = smoothstep(.22,.9,max(w.x,w.y)), close = 1.-smoothstep(.006,.05,max(w.x,w.y));
  vec2 q = vec2(dot(vPlace,T),vPlace.y);
  vec3 trim = vTrim, h = roll(vec3(cell+vSeed*61.,dot(N,vec3(3.,5.,7.))*11.));

  // Plaster: broad stains, streaks running down, and dirt near the pavement.
  float broad = texture2D(cityNoise,q*.0021).r, streak = texture2D(cityNoise,vec2(q.x*.022,q.y*.0014)).g, fine = texture2D(cityNoise,q*.06).b;
  #if KIND != 3
  wall *= .90+.16*broad;
  wall *= 1.-.17*smoothstep(.52,.80,streak)*smoothstep(.1,2.4,p.y);
  wall *= mix(1.,.93+.14*fine,close);
  wall *= mix(.66,1.,smoothstep(0.,.75,vPlace.y+.12*fine));
  float gx = texture2D(cityNoise,q*.19+vec2(.004,0.)).r-texture2D(cityNoise,q*.19).r, gy = texture2D(cityNoise,q*.19+vec2(0.,.004)).r-texture2D(cityNoise,q*.19).r;
  fNormal = N-(T*gx+vec3(0.,gy,0.))*.22*close;
  #else
  fNormal = N;
  #endif

  vec4 R = OPEN;
  float door = 0.;
  #if KIND == 4
  // Every third bay is the entrance, and its glass reaches the ground.
  float along = cell.x+floor(vSeed.x*3.);
  door = step(mod(along,3.),.5);
  R.z = mix(R.z,.05,door);
  shop = roll(vec3(floor(along/3.),vSeed.y*53.,dot(N,vec3(3.,5.,7.))*11.));
  #endif
  float open = within(p.x,R.x,R.y,w.x)*within(p.y,R.z,R.w,w.y), shade = 1.;

  #if KIND == 0
  // A deep concrete brow over each window, a sill below it, and three grooves along the wall.
  float brow = within(p.x,-1.22,1.22,w.x)*within(p.y,2.68,2.84,w.y), sill = within(p.x,-1.08,1.08,w.x)*within(p.y,.80,.92,w.y);
  float drop = (2.70-p.y)/max(sun.y,.03);
  shade = 1.-step(0.,drop)*step(sun.z*drop,.42)*step(abs(p.x+sun.x*drop),1.22);
  float groove = (within(p.y,.26,.30,w.y)+within(p.y,.40,.44,w.y)+within(p.y,.54,.58,w.y))*close;
  wall = mix(wall,wall*.62,groove);
  wall = mix(wall,mix(vec3(.93,.90,.85),trim,.12),max(brow,sill)*(1.-far));
  wall *= 1.-.32*within(p.x,-1.1,1.1,w.x)*smoothstep(.62,.80,p.y)*step(p.y,.80)-.30*within(p.x,-1.22,1.22,w.x)*smoothstep(2.58,2.68,p.y)*step(p.y,2.68);
  fNormal.y += (within(p.y,2.80,2.86,w.y)*step(abs(p.x),1.22)+within(p.y,.89,.94,w.y)*step(abs(p.x),1.08)-within(p.y,2.66,2.70,w.y)*step(abs(p.x),1.22))*.9*close;
  #elif KIND == 1
  // Shutters on both sides and a slim ledge at each floor.
  float leaf = within(abs(p.x),.80,1.32,w.x)*within(p.y,.42,2.66,w.y), ledge = within(p.y,0.,.13,w.y);
  float slat = fract(p.y*15.);
  vec3 wood = trim*(.70+.30*smoothstep(0.,.5,slat)*(1.-.55*smoothstep(.72,1.,slat)));
  wall = mix(wall,mix(trim*.84,wood,close*within(abs(p.x),.86,1.26,w.x)*within(p.y,.50,2.58,w.y)),leaf*.95);
  wall *= 1.-.28*within(abs(p.x),1.32,1.40,w.x)*within(p.y,.36,2.62,w.y);
  fNormal.y += leaf*close*(slat-.5)*.8;
  wall = mix(wall,vec3(.92,.89,.84),ledge*(1.-far));
  wall *= 1.-.35*smoothstep(3.22,3.40,p.y);
  #elif KIND == 2
  wall *= 1.-.42*smoothstep(2.3,3.3,p.y);
  // The balcony above keeps the sun off the wall behind it.
  shade = 1.-step(sun.z*(3.2-p.y)/max(sun.y,.03),.80);
  #elif KIND == 3
  // Between the floors runs a band of dark glass, with slim fins in front.
  float fin = within(abs(p.x),1.735,1.80,w.x), band = within(p.y,0.,.70,w.y);
  wall = mix(vec3(.10,.13,.16),mix(vec3(.55,.59,.63),trim,.12),max(fin,max(within(p.y,.66,.76,w.y),within(p.y,3.33,3.40,w.y))));
  fRough = .24;
  fMetal = .55;
  #else
  // Stone under the shop windows and a dark band for the signs above.
  wall = mix(wall,vec3(.30,.31,.33)*(.8+.3*broad),within(p.y,0.,.40,w.y)*(1.-door));
  wall = mix(wall,mix(vec3(.10,.12,.15),trim,.35),within(p.y,3.38,4.25,w.y));
  fNormal.y += within(p.y,.38,.43,w.y)*.8*close;
  #endif

  // Follow the line of sight into the opening: first its sides, then the glass.
  vec2 edge = vec2(d.x>0. ? R.y : R.x,d.y>0. ? R.w : R.z), reach = (edge-p)/vec2(abs(d.x)<.0001 ? .0001*sign(d.x+.00001) : d.x,abs(d.y)<.0001 ? .0001*sign(d.y+.00001) : d.y);
  float side = min(reach.x,reach.y), deep = DEEP/d.z;
  float reveal = clamp((deep-side)*length(d.xy)/max(w.x,w.y)*.7+.5,0.,1.)*open*(1.-far);
  vec2 g = p+d.xy*min(deep,side);
  vec2 beam = g+sun.xy*(DEEP/sun.z);
  float lit = within(beam.x,R.x,R.y,.02)*within(beam.y,R.z,R.w,.02);
  vec3 cheek = reach.x<reach.y ? -sign(d.x)*T : vec3(0.,-sign(d.y),0.);
  facadeLit = mix(shade,lit*shade,open);

  #if KIND == 0 || KIND == 2
  float edges = 1.-within(g.x,R.x+.055,R.y-.055,w.x)*within(g.y,R.z+.055,R.w-.055,w.y);
  #else
  float edges = 1.-within(g.x,R.x+.045,R.y-.045,w.x)*within(g.y,R.z+.05,R.w-.045,w.y);
  #endif
  float frame = max(edges,max(strips(g.x,w.x),bars(g.y,w.y)))*(1.-far*.6);
  float glass = open*(1.-reveal)*(1.-frame);
  vec3 metal = KIND==3 ? vec3(.38,.41,.45) : KIND==4 ? vec3(.09,.10,.12) : mix(vec3(.88,.88,.85),vec3(.13,.14,.16),step(.62,vSeed.y));

  // Light in the rooms. Shops stay lit, offices now and then, homes mostly after dark.
  float on = step(h.x,LIT*mix(KIND==4 ? 1. : KIND==3 ? .55 : .10,1.,evening));
  vec3 warm = KIND==3 ? vec3(.86,.94,1.) : KIND==4 ? vec3(1.,.90,.76) : mix(vec3(1.,.66,.34),vec3(1.,.84,.62),h.y);
  float lamp = on*mix(KIND==4 ? .38 : .34,KIND==4 ? .56 : .62,evening);
  vec3 sky = (cityTop+cityMid*1.6+cityLow)*.27, room;
  vec3 ray = normalize(vec3(d.xy,d.z));
  vec3 average = (KIND==4 ? vec3(.30,.25,.20) : vec3(.5,.45,.39))*(sky*.34+warm*lamp*(KIND==4 ? .95 : .62));
  if (glass>.01 && far<.99) {
    room = inside(g,ray,h,sky*1.1,lamp,warm);
    #if KIND != 4
    // Curtains hang just behind the glass on both sides, blinds come down in offices.
    float hang = h.z<.72 ? h.y*.62 : 0.;
    vec2 near = g+ray.xy/ray.z*.10;
    #if KIND == 3
    float cloth = step(.45,h.y)*step(R.w-(h.z*1.7),near.y);
    vec3 fabric = vec3(.62,.62,.60)*(.72+.28*step(.4,fract(near.y*16.)));
    #else
    float cloth = step((R.y-R.x)*.5*(1.-hang),abs(near.x));
    vec3 fabric = mix(vec3(.80,.75,.66),mix(trim,vec3(.7),.5),step(.7,h.x))*(.74+.26*sin(near.x*46.+h.x*9.));
    #endif
    room = mix(room,fabric*(sky*.62+warm*lamp*.42),cloth*(1.-.5*far));
    #else
    // Paper signs stuck to the inside of the glass.
    vec2 sheet = abs(g-vec2((h.y-.5)*1.9,1.45+.2*h.x))-vec2(.27,.38);
    if (h.z>.66 && door<.5 && max(sheet.x,sheet.y)<0.) {
      vec2 q = -sheet/vec2(.54,.76);
      vec3 print = mix(vec3(.80,.24,.18),vec3(.10,.40,.46),step(.5,shop.y));
      float words = step(.12,q.x)*step(fract(g.y*9.),.42)*step(g.y,1.45+.2*h.x);
      room = mix(print,vec3(.88,.85,.78),max(words,step(.45,q.y)*step(.2,q.x)))*(sky*.8+warm*lamp*.5);
    }
    #endif
    room = mix(room,average,far);
  } else room = average;

  // Every pane is set a hair differently, so reflections break from one to the next.
  vec3 tilt = roll(vec3(cell.x*2.+step(0.,g.x),cell.y,vSeed.x*37.))-.5;
  vec3 pane = normalize(N+(T*tilt.x+vec3(0.,tilt.y,0.))*(KIND==3 ? .022 : .014)*(1.-far));
  vec3 mirror = KIND==3 ? mix(vec3(.15,.21,.25),vec3(.13,.23,.24),vSeed.x) : vec3(.075,.085,.09);
  vec3 body = mix(wall,wall*.80,reveal);
  body = mix(body,metal,open*(1.-reveal)*frame);
  body = mix(body,mirror,glass);
  fRough = mix(mix(fRough,.42,open*(1.-reveal)*frame),KIND==3 ? .05 : .035,glass);
  fMetal = mix(mix(fMetal,.1,open*(1.-reveal)),1.,glass);
  fNormal = normalize(mix(mix(fNormal,cheek,reveal),pane,open*(1.-reveal)));
  fGlow = room*glass*.86;
  wall = body;
}`

export function facade(type) {
  const material = new T.MeshStandardMaterial({vertexColors:true})
  Object.assign(material.defines,{CITY_FACADE:type})
  material.onBeforeCompile = shader=>{
    share(shader)
    shader.uniforms.evening = evening
    // `finish` carries a number that differs per building and its trim color as one packed number.
    shader.vertexShader = shader.vertexShader.replace('#include <common>',`#include <common>
attribute vec2 finish;
varying vec3 vPlace, vFace, vTrim;
varying vec2 vBay, vSeed;`).replace('#include <begin_vertex>',`#include <begin_vertex>
vPlace = position;
vFace = normal;
vBay = uv*4.;
vSeed = vec2(finish.x,fract(finish.x*17.13));
vTrim = pow(vec3(floor(finish.y/65536.),mod(floor(finish.y/256.),256.),mod(finish.y,256.))/255.,vec3(2.2));`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_pars_begin>',`#include <lights_pars_begin>
${head(kinds[type],type)}`)
      .replace('#include <color_fragment>','#include <color_fragment>\nfacade(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>','normal = normalize((viewMatrix*vec4(fNormal,0.)).xyz);')
      .replace('#include <emissivemap_fragment>','totalEmissiveRadiance += fGlow;')
  }
  material.customProgramCacheKey = ()=>`facade ${type}`
  return material
}
