import * as T from 'three'
import { clamp } from './math.js'

export const LAMPS = 24
export const CASCADES = 3

// One set of values for the whole scene. Every material receives these objects by reference, so a single write reaches all of them.
export const shared = {
  cityView:{value:new T.Matrix4()},
  cityEye:{value:new T.Vector3()},
  // Lamps in use, wetness, seconds, and whether alpha carries the ambient share of the light.
  cityState:{value:new T.Vector4()},
  cityTop:{value:new T.Vector3()},
  cityMid:{value:new T.Vector3()},
  cityLow:{value:new T.Vector3()},
  cityGlow:{value:new T.Vector3()},
  citySunDir:{value:new T.Vector3(0,1,0)},
  // Haze density and how quickly it thins with height.
  cityHaze:{value:new T.Vector2(.002,.012)},
  cityLampPlace:{value:new Float32Array(LAMPS*4)},
  cityLampTint:{value:new Float32Array(LAMPS*4)},
  cityLampAim:{value:new Float32Array(LAMPS*4)},
  citySunMatrix:{value:Array.from({length:CASCADES},()=>new T.Matrix4())},
  // The world size of one shadow texel in each cascade, then the size of the maps.
  citySunTexel:{value:new T.Vector4(1,1,1,1)},
  citySunDepth0:{value:null},
  citySunDepth1:{value:null},
  citySunDepth2:{value:null},
  cityMirror:{value:null},
  cityMirrorTop:{value:6},
  cityPond:{value:null},
  // Pixel size of the main picture, and 1 when the pond reflection was drawn this frame.
  cityPondSize:{value:new T.Vector3(1,1,0)},
  cityClouds:{value:null},
  cityCloudsNext:{value:null},
  cityCloudMix:{value:0},
  cityNoise:{value:null},
  // Cloud shadow strength and drift.
  cityShade:{value:new T.Vector3()},
  cityRoomLow:{value:new T.Vector3(1,1,1)},
  cityRoomHigh:{value:new T.Vector3(0,0,0)},
  cityRoomLight:{value:new T.Vector3()}
}
export const share = shader=>{ Object.assign(shader.uniforms,shared) }

const chunk = T.ShaderChunk
const replaceAll = {}

replaceAll.common = `${chunk.common}
#define LAMPS ${LAMPS}
uniform highp mat4 cityView;
uniform highp vec3 cityEye;
uniform highp vec4 cityState;
uniform vec3 cityTop, cityMid, cityLow, cityGlow, citySunDir;
uniform vec2 cityHaze;
uniform sampler2D cityNoise;
vec3 cityAir(vec3 d) {
  float y = max(d.y,0.);
  vec3 c = mix(cityLow,cityMid,smoothstep(0.,.26,y));
  c = mix(c,cityTop,smoothstep(.08,.82,y));
  float s = max(dot(d,citySunDir),0.);
  float low = 1.-smoothstep(0.,.42,y);
  return c+cityGlow*(pow(s,3.5)*.2*low+pow(s,14.)*.3+pow(s,90.)*.62);
}`

replaceAll.fog_pars_vertex = `
#ifdef USE_FOG
varying vec3 vFogView;
#endif`
replaceAll.fog_vertex = `
#ifdef USE_FOG
vFogView = mvPosition.xyz;
#endif`
replaceAll.fog_pars_fragment = `
#ifdef USE_FOG
varying vec3 vFogView;
vec4 cityFog(vec3 view) {
  vec3 ray = mat3(cityView)*view;
  float far = length(ray), drop = ray.y*cityHaze.y;
  float air = cityHaze.x*far*exp(-max(cityEye.y,0.)*cityHaze.y)*(abs(drop)<.002 ? 1. : (1.-exp(-drop))/drop);
  vec3 d = ray/far;
  return vec4(cityAir(normalize(vec3(d.x,max(d.y,.012),d.z))),1.-exp(-pow(max(air,0.),1.5)));
}
#endif`
replaceAll.fog_fragment = `
#ifdef USE_FOG
vec4 haze = cityFog(vFogView);
gl_FragColor.rgb = mix(gl_FragColor.rgb,haze.rgb,haze.a);
#endif`

// Ambient occlusion is added to the finished picture. Alpha tells it how much of each pixel's light it may darken.
replaceAll.opaque_fragment = `
#ifdef OPAQUE
diffuseColor.a = 1.;
if (cityState.w>.5) {
  #if defined(STANDARD) || defined(LAMBERT) || defined(PHONG)
  const vec3 weigh = vec3(.2126,.7152,.0722);
  diffuseColor.a = clamp(dot(reflectedLight.indirectDiffuse,weigh)/max(dot(outgoingLight,weigh),.0001),0.,1.);
  #else
  diffuseColor.a = 0.;
  #endif
}
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4(outgoingLight,diffuseColor.a);`

// Sun shadows come from up to three nested boxes around the player, each with its own depth map.
replaceAll.shadowmap_pars_vertex = ''
replaceAll.shadowmap_vertex = ''
replaceAll.shadowmap_pars_fragment = `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform highp mat4 citySunMatrix[3];
uniform vec4 citySunTexel;
uniform highp sampler2DShadow citySunDepth0;
#if NUM_DIR_LIGHT_SHADOWS > 1
uniform highp sampler2DShadow citySunDepth1;
#endif
#if NUM_DIR_LIGHT_SHADOWS > 2
uniform highp sampler2DShadow citySunDepth2;
#endif
// A 5 by 5 texel tent from nine hardware-filtered taps.
float citySoft(highp sampler2DShadow map,vec3 c,float size) {
  vec2 uv = c.xy*size, base = floor(uv+.5), f = uv+.5-base;
  base = (base-.5)/size;
  vec3 wx = vec3(4.-3.*f.x,7.,1.+3.*f.x), wy = vec3(4.-3.*f.y,7.,1.+3.*f.y);
  vec3 x = vec3((3.-2.*f.x)/wx.x-2.,(3.+f.x)/wx.y,f.x/wx.z+2.)/size;
  vec3 y = vec3((3.-2.*f.y)/wy.x-2.,(3.+f.y)/wy.y,f.y/wy.z+2.)/size;
  float sum = 0.;
  sum += wx.x*wy.x*texture(map,vec3(base+vec2(x.x,y.x),c.z));
  sum += wx.y*wy.x*texture(map,vec3(base+vec2(x.y,y.x),c.z));
  sum += wx.z*wy.x*texture(map,vec3(base+vec2(x.z,y.x),c.z));
  sum += wx.x*wy.y*texture(map,vec3(base+vec2(x.x,y.y),c.z));
  sum += wx.y*wy.y*texture(map,vec3(base+vec2(x.y,y.y),c.z));
  sum += wx.z*wy.y*texture(map,vec3(base+vec2(x.z,y.y),c.z));
  sum += wx.x*wy.z*texture(map,vec3(base+vec2(x.x,y.z),c.z));
  sum += wx.y*wy.z*texture(map,vec3(base+vec2(x.y,y.z),c.z));
  sum += wx.z*wy.z*texture(map,vec3(base+vec2(x.z,y.z),c.z));
  return sum/144.;
}
vec3 cityShadowAt(int i,vec3 p,vec3 n) {
  float texel = i==0 ? citySunTexel.x : i==1 ? citySunTexel.y : citySunTexel.z;
  return (citySunMatrix[i]*vec4(p+n*texel*1.9,1.)).xyz;
}
float cityEdge(vec3 c) {
  vec2 e = abs(c.xy-.5);
  return smoothstep(.43,.49,max(e.x,e.y));
}
float citySunlight(vec3 p,vec3 n) {
  float size = citySunTexel.w;
  vec3 c = cityShadowAt(0,p,n);
  float out0 = cityEdge(c), lit = out0<1. ? citySoft(citySunDepth0,c,size) : 1.;
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if (out0>0.) {
    c = cityShadowAt(1,p,n);
    float out1 = cityEdge(c), wide = out1<1. ? citySoft(citySunDepth1,c,size) : 1.;
    #if NUM_DIR_LIGHT_SHADOWS > 2
    if (out1>0.) {
      c = cityShadowAt(2,p,n);
      float out2 = cityEdge(c);
      wide = mix(wide,mix(out2<1. ? citySoft(citySunDepth2,c,size) : 1.,1.,out2),out1);
    }
    #else
    wide = mix(wide,1.,out1);
    #endif
    lit = mix(lit,wide,out0);
  }
  #else
  lit = mix(lit,1.,out0);
  #endif
  return lit;
}
#endif`

replaceAll.lights_pars_begin = `${chunk.lights_pars_begin}
uniform vec4 cityLampPlace[LAMPS], cityLampTint[LAMPS], cityLampAim[LAMPS];
uniform samplerCube cityMirror;
uniform float cityMirrorTop;
uniform vec3 cityShade, cityRoomLow, cityRoomHigh, cityRoomLight;
#ifdef CITY_POND
uniform sampler2D cityPond;
uniform vec3 cityPondSize;
vec2 cityRipple = vec2(0.);
#endif
float cityIndoors(vec3 p) {
  vec3 gap = min(p-cityRoomLow,cityRoomHigh-p);
  return smoothstep(-.02,.06,min(gap.x,min(gap.y,gap.z)));
}
// Light from the surroundings along the mirrored ray: the live cube, or the flat reflection for wet ground and water.
vec3 cityReflect(vec3 viewDir,vec3 normal,float roughness) {
  vec3 ray = reflect(-viewDir,normal);
  ray = normalize(mix(ray,normal,roughness*roughness));
  ray = mat3(cityView)*ray;
  vec3 c = textureLod(cityMirror,ray,pow(roughness,.62)*cityMirrorTop).rgb;
  #ifdef CITY_POND
  if (cityPondSize.z>.5) {
    vec2 uv = gl_FragCoord.xy/cityPondSize.xy;
    vec3 pond = textureLod(cityPond,vec2(1.-uv.x,uv.y)+cityRipple,clamp(roughness*7.,0.,4.)).rgb;
    c = mix(pond,c,smoothstep(.3,.62,roughness));
  }
  #endif
  return c;
}`

replaceAll.envmap_physical_pars_fragment = ''
replaceAll.lights_fragment_maps = `
#if defined(RE_IndirectDiffuse) && defined(USE_LIGHTMAP)
vec4 lightMapTexel = texture2D(lightMap,vLightMapUv);
irradiance += lightMapTexel.rgb*lightMapIntensity;
#endif
#if defined(RE_IndirectSpecular) && defined(STANDARD)
vec3 cityBounce = cityRoomLight*(1.08+.36*cityNormal.y);
radiance += mix(cityReflect(geometryViewDir,geometryNormal,material.roughness),cityBounce,indoors);
#ifdef USE_CLEARCOAT
clearcoatRadiance += mix(cityReflect(geometryViewDir,geometryClearcoatNormal,material.clearcoatRoughness),cityBounce,indoors);
#endif
#endif`

const before = chunk.lights_fragment_begin
const sunLoop = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/
if (!sunLoop.test(before)) throw new Error('Three.js changed its light loop')
replaceAll.lights_fragment_begin = before.replace('IncidentLight directLight;',`IncidentLight directLight;
vec3 cityPlace = (cityView*vec4(geometryPosition,1.)).xyz;
vec3 cityNormal = mat3(cityView)*geometryNormal;
float indoors = cityIndoors(cityPlace);`)
  .replace(sunLoop,`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	float faceSun;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		#if ( UNROLLED_LOOP_INDEX == 0 ) || ( UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS )
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		faceSun = dot(geometryNormal,directLight.direction);
		#if ( UNROLLED_LOOP_INDEX == 0 ) && defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 )
		if (receiveShadow) {
			#ifdef CITY_LEAF
			directLight.color *= citySunlight(cityPlace,cityNormal*sign(faceSun));
			#else
			if (faceSun>-.35) directLight.color *= citySunlight(cityPlace,cityNormal);
			#endif
		}
		if (cityShade.x>0.) {
			float cover = texture2D(cityNoise,cityPlace.xz*.0011+cityShade.yz).r;
			directLight.color *= 1.-cityShade.x*smoothstep(.46,.66,cover);
		}
		#endif
		#if ( UNROLLED_LOOP_INDEX == 0 ) && defined( CITY_FACADE )
		directLight.color *= facadeLit;
		#endif
		#ifdef CITY_LEAF
		// Sunlight shines through a leaf and leaves on its far side, warmer than it came in.
		reflectedLight.directDiffuse += max(-faceSun,0.)*directLight.color*vec3(.95,1.05,.32)*.78*BRDF_Lambert(diffuseColor.rgb);
		#endif
		#ifdef CITY_SKIN
		// Light bends around skin and reddens where it fades out. Clothes and hair have no such warm tone, so they stay as they are.
		reflectedLight.directDiffuse += smoothstep(.16,.42,(diffuseColor.r-diffuseColor.b)/max(diffuseColor.r,.01))*(saturate((faceSun+.34)/1.34)-saturate(faceSun))*directLight.color*vec3(.95,.34,.2)*BRDF_Lambert(diffuseColor.rgb);
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#endif
	}
	#pragma unroll_loop_end
#endif
#ifdef RE_Direct
// Street lamps, headlights, signs, flashes and rooms. A negative reach marks a lamp that only lights the inside.
for (int k=0;k<LAMPS;k++) {
	if (float(k)>=cityState.x) break;
	float reach = cityLampPlace[k].w;
	if ((reach<0.) != (indoors>.5)) continue;
	vec3 toLamp = cityLampPlace[k].xyz-cityPlace;
	float d2 = dot(toLamp,toLamp), r2 = reach*reach;
	if (d2>=r2) continue;
	vec3 along = toLamp*inversesqrt(max(d2,.0001));
	float edge = cityLampTint[k].w;
	float spread = smoothstep(edge,edge+cityLampAim[k].w,dot(-along,cityLampAim[k].xyz));
	if (spread<=0.) continue;
	float fade = 1.-d2/r2;
	directLight.color = cityLampTint[k].rgb*(spread*fade*fade/(1.+d2*.12));
	directLight.direction = normalize((viewMatrix*vec4(along,0.)).xyz);
	directLight.visible = true;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif`)
  .replace(/#endif\s*#if defined\( RE_IndirectSpecular \)/,`irradiance = mix(irradiance,cityRoomLight*(.72+.28*cityNormal.y),indoors);
#endif
#if defined( RE_IndirectSpecular )`)

Object.assign(chunk,replaceAll)
// Materials with their own hook call share() themselves.
T.Material.prototype.onBeforeCompile = share

// Reads metalness and roughness from the shape itself. Shapes without a finish keep the material's own values.
export function finished(material) {
  material.onBeforeCompile = shader=>{
    share(shader)
    shader.vertexShader = shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFinish = finish;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = vFinish.y>0. ? vFinish.y : roughness;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vFinish.y>0. ? vFinish.x : metalness;')
  }
  return material
}
// clone() leaves the hook behind.
export function copied(material) {
  const twin = material.clone()
  twin.onBeforeCompile = material.onBeforeCompile
  return twin
}

// For see-through things. They cover the ambient share of whatever is behind them, so the shading in corners stays off smoke and glows.
export function sheer(material) {
  const adds = material.blending===T.AdditiveBlending
  material.blending = T.CustomBlending
  material.blendSrc = material.premultipliedAlpha ? T.OneFactor : T.SrcAlphaFactor
  material.blendDst = adds ? T.OneFactor : T.OneMinusSrcAlphaFactor
  material.blendSrcAlpha = T.ZeroFactor
  material.blendDstAlpha = adds ? T.OneFactor : T.OneMinusSrcAlphaFactor
  return material
}

// Every light in reach is offered each frame. The nearest ones win, and the last places fade so nothing pops.
export class Lamps {
  constructor() {
    this.all = []
    this.count = 0
    this.limit = LAMPS
  }
  begin() { this.count = 0 }
  add(x,y,z,reach,r,g,b,cone=-2,soft=1,dx=0,dy=-1,dz=0,indoor=false) {
    const lamp = this.all[this.count++] ??= {}
    Object.assign(lamp,{x,y,z,reach,r,g,b,cone,soft,dx,dy,dz,indoor})
    return lamp
  }
  end(x,y,z) {
    const lit = this.all.slice(0,this.count)
    for (const o of lit) o.far = Math.hypot(o.x-x,o.y-y,o.z-z)-o.reach
    lit.sort((a,b)=>a.far-b.far)
    const cut = lit[this.limit]?.far ?? Infinity, n = Math.min(lit.length,this.limit)
    const place = shared.cityLampPlace.value, tint = shared.cityLampTint.value, aim = shared.cityLampAim.value
    for (let i=0;i<n;i++) {
      const o = lit[i], k = i*4, fade = clamp((cut-o.far)/7)
      place[k] = o.x
      place[k+1] = o.y
      place[k+2] = o.z
      place[k+3] = o.indoor ? -o.reach : o.reach
      tint[k] = o.r*fade
      tint[k+1] = o.g*fade
      tint[k+2] = o.b*fade
      tint[k+3] = o.cone
      aim[k] = o.dx
      aim[k+1] = o.dy
      aim[k+2] = o.dz
      aim[k+3] = o.soft
    }
    shared.cityState.value.x = n
  }
}
export const lamps = new Lamps()
