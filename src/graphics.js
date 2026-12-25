import { lamps } from './light.js'

// After the distances: the size of the reflections on cars, how many steps the glow has, shading in corners, sun rays,
// reflections in wet streets, and how many lamps light the street at once.
export const profiles = {
  Low:    {pixels:820000,  ratio:1,    shadows:0,    cascades:0, range:174,detail:79, trees:62, actors:4, near:13,crowd:80, cars:98, rain:510,
    samples:4, mirror:64,  bloom:4, shade:false, rays:false, pond:false, lamps:8},
  Medium: {pixels:1540000, ratio:1.33, shadows:1024, cascades:2, range:234,detail:106,trees:93, actors:8, near:17,crowd:103,cars:130,rain:1050,
    samples:4, mirror:128, bloom:5, shade:true,  rays:true,  pond:false, lamps:16},
  High:   {pixels:2510000, ratio:1.75, shadows:2048, cascades:3, range:295,detail:134,trees:123,actors:12,near:22,crowd:122,cars:161,rain:1700,
    samples:4, mirror:128, bloom:6, shade:true,  rays:true,  pond:true,  lamps:24}
}

export function recommend({hardwareConcurrency:cores,deviceMemory:memory},maxTextureSize) {
  if (cores<=4 || memory<=4 || maxTextureSize<=4096) return 'Low'
  if (cores>=8 && maxTextureSize>=16384) return 'High'
  return 'Medium'
}

export class Graphics {
  constructor(recommended,mode) {
    this.recommended=recommended
    this.select(mode)
  }
  get profile() { return profiles[this.level] }
  get label() { return this.mode==='Auto'?`Auto · ${this.level}`:this.level }
  select(mode) {
    this.mode=Object.hasOwn(profiles,mode)?mode:'Auto'
    this.level=this.mode==='Auto'?this.recommended:this.mode
    this.reset()
  }
  reset() {
    this.grace=2
    this.seconds=this.frames=this.slow=0
  }
  sample(dt) {
    if (this.mode!=='Auto' || this.level==='Low' || dt<=0) return false
    if (this.grace>0) {
      this.grace-=dt
      return false
    }
    // Don't switch for a single expensive shader compilation or a brief hitch.
    this.seconds+=dt
    this.frames++
    if (this.seconds<2) return false
    this.slow=this.frames/this.seconds < (this.level==='High'?40:32) ? this.slow+1 : 0
    this.frames=this.seconds=0
    if (this.slow<2) return false
    this.level=this.level==='High'?'Medium':'Low'
    this.reset()
    return true
  }
  size(w,h,dpr) {
    const {ratio,pixels}=this.profile
    const scale=Math.min(dpr,ratio,Math.sqrt(pixels/(w*h)))
    return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))]
  }
  apply(renderer,sky,city,people,rides,picture) {
    const quality=this.profile
    city.quality=people.quality=rides.quality=quality
    city.revision=-1
    lamps.limit=quality.lamps
    renderer.shadowMap.enabled=quality.shadows!==0
    sky.setShadows(quality.shadows,quality.cascades)
    picture.apply(quality)
    sky.drops.geometry.setDrawRange(0,quality.rain*2)
  }
}
