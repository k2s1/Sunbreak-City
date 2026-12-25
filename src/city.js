import * as T from 'three'
import { architecture, defineTrim, lightFronts, lightSigns, shopfront, towers } from './buildings.js'
import { Instances, mesh, pose, Shape } from './geometry.js'
import { profiles } from './graphics.js'
import { groundwork } from './ground.js'
import { BankView } from './bankview.js'
import { avenueAt, roadX } from './island.js'
import { copied, finished } from './light.js'
import { leafShade } from './plants.js'
import { POND } from './render.js'
import { Attractions, defineProps } from './scenery.js'
import { lightWater } from './water.js'

const white = 0xffffff
function jumps(scene, island, solid) {
  const pieces = new Shape()
  for (const {x,z,a,w,d,h,sin,cos} of island.ramps) {
    const p = (dx, t, lift = 0) => [x+dx*cos+(t-.5)*d*sin,.09+h*t+lift,z+dx*sin-(t-.5)*d*cos]
    const l = -w/2, r = w/2
    pieces.face(0x383c4c,p(l,0),p(r,0),p(r,1),p(l,1))
    for (const side of [-1,1]) {
      const edge = side*w*.5
      pieces.face(0x2a3947,p(edge,0),p(edge,1),p(edge,1,-h))
      for (let k=0;k<12;k++) {
        const c = k%2 ? 0xffad16 : 0x182a3c
        pieces.face(c,p(edge,k/12,.027),p(edge-side*.68,k/12,.027),p(edge-side*.68,(k+1)/12,.027),p(edge,(k+1)/12,.027))
      }
      for (let k=0; k<3; k++) {
        const t = .12+k*.245
        pieces.face(0xffcf35,p(0,t+.13,.04),p(side*w*.31,t,.04),p(side*w*.31,t+.083,.04),p(0,t+.213,.04))
      }
      for (let k=1;k<=4;k++) pieces.rod(0xff7515,p(edge,k/4,-h*k/4),p(edge,k/4),.13)
    }
    pieces.face(0x374257,p(l,1),p(r,1),p(r,1,-h),p(l,1,-h))
  }
  const mat = copied(solid)
  mat.side = T.DoubleSide
  mesh(scene,pieces,mat)
}

export class City {
  constructor(scene, island) {
    this.island = island
    this.solid = finished(new T.MeshStandardMaterial({vertexColors:true,roughness:.8}))
    this.pool = groundwork(scene,island,this.solid).pool
    this.signs = towers(scene,island,this.solid)
    jumps(scene,island,this.solid)
    this.bank = new Instances(scene,POND)
    defineTrim(this.bank,this.solid)
    this.props = defineProps(this.bank,this.solid)
    this.attractions = new Attractions(scene,this.solid)
    this.bankView = new BankView(scene,this.solid)
    this.last = {x:Infinity,z:Infinity}
    this.quality = profiles.High
    this.revision = -1
  }
  refresh(x,z) {
    const { bank,island,quality } = this
    const {range,detail,trees} = quality
    const lights = [], fronts = []
    bank.begin()
    for (const {obj} of island.scenery.near(x,z,range)) {
      if (obj.broken) continue
      const distance = Math.hypot(obj.x-x,obj.z-z)
      if (distance > range) continue
      const {kind,tint,s,a} = obj
      if (distance > detail && !['palm','tree','guard','tower','kiosk','umbrella','light'].includes(kind)) continue
      const transform = pose(obj.x,obj.y,obj.z,0,-a,0,s)
      if (kind === 'palm' || kind === 'tree') {
        const far = distance > trees ? 'Far' : ''
        bank.put(kind+far,transform)
        bank.put((kind === 'palm' ? 'fronds' : 'leaves')+far,transform,leafShade(obj.x,obj.z))
        if (distance < detail*.6 && Math.abs(obj.x-roadX(avenueAt(obj.x,obj.z),obj.z)) < 10) bank.put('soil',pose(obj.x,.08,obj.z))
      } else {
        bank.put(kind,transform,this.props.tint.has(kind) ? tint : white)
        if (this.props.extra.has(kind)) bank.put(kind+'Detail',transform)
      }
      if (kind === 'light' || kind === 'signal') lights.push(obj)
    }
    for (const o of island.houses) {
      const distance = Math.hypot(o.x-x,o.z-z)
      if (distance < range) architecture(bank,o,distance < detail*.62,distance < detail*1.3)
      if (distance < 95) shopfront(o,fronts)
    }
    bank.end()
    this.last.x = x
    this.last.z = z
    this.lights = lights
    this.fronts = fronts
    this.revision = island.revision
  }
  update(game,sky,turn=0) {
    const { x,z } = game.player
    if (this.revision !== this.island.revision || (x-this.last.x)**2+(z-this.last.z)**2>14**2) this.refresh(x,z)
    const { night } = sky, {pool} = this
    lightSigns(this.signs,night,sky.exposure,game.time)
    lightFronts(this.fronts,night)
    pool.uniforms.ripples.value = sky.water.material.uniforms.ripples.value
    pool.uniforms.night.value = night
    lightWater(pool,sky)
    this.attractions.update(game,sky,this.lights,turn)
    this.bankView.update(game,sky)
  }
}
