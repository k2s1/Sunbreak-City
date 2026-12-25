import { damp, dist2, heading } from './math.js'

// Harbor Trust stands on Sunrise Boulevard, downtown. The door looks east, and the vault is straight ahead at the back.
// The numbers from `wings` to `rear` are x positions from the street inward. The others are half widths around `z` and heights.
export const BANK = {
  name:'Harbor Trust', x:-629.5, z:-48, w:31, d:44,
  wings:-614, front:-616.5, lobby:-617.1, back:-634, safe:-635, end:-644.4, rear:-645,
  door:2.4, gap:1.15, hall:14.6, strong:5.5, ceiling:8, low:3.6, lintel:4.4
}
const {z:Z} = BANK
// Half the length and the middle of both counters, and how far they stand from the axis.
export const COUNTER = {x:-626,long:6,off:11,deep:.8,h:1.3}
export const COLUMNS = {front:[2.6,7.8,13].flatMap(v=>[-v,v]).map(v=>[-613.9,Z+v]),hall:[-621.2,-626,-630.8].flatMap(x=>[[x,Z-6.5],[x,Z+6.5]])}
export const POSTS = [-7.7,-6.3,-4.9,-3.5,-2.1,-.7,.7,2.1,3.5,4.9,6.3,7.7].map(v=>[-611.2,Z+v])
// What the vault holds: middle, size on the floor, and worth.
export const STACKS = [
  {kind:'cash',x:-639.6,z:Z-4.35,w:2.7,d:1.05,value:64000},
  {kind:'cash',x:-639.6,z:Z+4.35,w:2.7,d:1.05,value:58500},
  {kind:'pallet',x:-642.7,z:Z-1.85,w:1.5,d:1.5,value:92000},
  {kind:'gold',x:-642.7,z:Z+1.85,w:1.5,d:1.1,value:71000}
]
// Who is in the lobby: behind the counters, in front of them, and around the hall.
const posts = [
  [-622.6,12.7,0,'pose',11],[-628.8,12.7,0,'pose',10],[-622.6,-12.7,Math.PI,'pose',11],[-628.8,-12.7,Math.PI,'pose',10],
  [-622.6,9.7,Math.PI,'chat',10],[-628.6,-9.7,0,'chat',11],[-619.4,3.9,2.3,'chat',10],[-620.3,4.9,-.85,'chat',11],[-619,-4.4,1.9,'pose',10]
]

// 0 is the street, 1 the lobby and 2 the vault.
export function zoneAt(x,z) {
  const side = Math.abs(z-Z)
  if (x>BANK.front || x<BANK.end || side>BANK.hall) return 0
  return x>BANK.back-.5 ? 1 : side<BANK.strong ? 2 : 0
}
export const ceilingAt = (x,z)=>[Infinity,BANK.ceiling,BANK.low][zoneAt(x,z)]
const spot = x=>({x,z:Z})
// The next point on the way through the doors, or nothing when both places are in the same room.
export function doorway(from,to) {
  const a = zoneAt(from.x,from.z), b = zoneAt(to.x,to.z), side = Math.abs(from.z-Z)
  if (a===b) return null
  if (!a) return spot(side<1.5 && from.x<-606 ? BANK.lobby-2.4 : from.x<-613.2 ? BANK.front+1.6 : BANK.front+5.9)
  if (a===1) return b===2 ? spot(side<.75 ? BANK.safe-2.6 : BANK.back+2) : spot(side<1.5 ? BANK.front+5.9 : BANK.lobby-2.4)
  return spot(side<.75 ? BANK.back+2 : BANK.safe-2.2)
}
// The pavement right outside the front door.
export const STEPS = {x:BANK.front+5,z:Z,y:.08,a:-Math.PI/2,vx:0,vz:0,speed:0,id:-1}
// Drivers get no closer than the front door to someone who went inside.
export const curbside = p=>zoneAt(p.x,p.z) ? STEPS : p
// How far the vault door swings, in radians.
export const HUNG = 2.02

// Clears the plot and puts up everything that people, cars, bullets and the camera can run into.
export function raise(island) {
  const {solid,scenery,overhead} = island
  const lot = island.houses.filter(o=>Math.abs(o.x-BANK.x)<(o.w+BANK.w)/2 && Math.abs(o.z-Z)<(o.d+BANK.d)/2)
  island.houses = island.houses.filter(o=>!lot.includes(o))
  for (const o of lot) solid.remove(o)
  for (const item of scenery.near(-609.5,Z,9)) {
    if (item.x<-606.6 && Math.abs(item.z-Z)<9) {
      scenery.remove(item)
      solid.remove(item.obj)
    }
  }
  const box = (x0,x1,v0,v1,h=12,kind='wall')=>{
    const o = {kind,x:(x0+x1)/2,z:Z+(v0+v1)/2,w:x1-x0,d:v1-v0,h}
    return solid.add(o,o.w/2,o.d/2)
  }
  const above = (x0,x1,v0,v1,base,h=12)=>overhead.push({kind:'wall',x:(x0+x1)/2,z:Z+(v0+v1)/2,w:x1-x0,d:v1-v0,base,h})
  const round = (kind,x,z,radius,h)=>solid.add({kind,x,z,y:.08,radius,h},radius,radius)
  const {wings,front,lobby,back,safe,end,rear,door,gap,hall,strong,ceiling,low,lintel} = BANK
  for (const s of [-1,1]) {
    const side = (x0,x1,v0,v1,h,kind)=>box(x0,x1,Math.min(v0*s,v1*s),Math.max(v0*s,v1*s),h,kind)
    side(rear,wings,hall,22)
    side(lobby,front,door,hall)
    side(safe,back,gap,hall)
    side(rear,safe,strong,hall)
    side(COUNTER.x-COUNTER.long,COUNTER.x+COUNTER.long,COUNTER.off-COUNTER.deep/2,COUNTER.off+COUNTER.deep/2,COUNTER.h,'counter')
  }
  box(rear,end,-strong,strong)
  above(lobby,front,-door,door,lintel)
  above(safe,back,-gap,gap,low-.4)
  above(back,lobby,-hall,hall,ceiling)
  above(rear,safe,-strong,strong,low)
  above(front,-613.1,-16.5,16.5,9.6)
  for (const [x,z] of COLUMNS.front) round('column',x,z,.66,9.6)
  for (const [x,z] of COLUMNS.hall) round('column',x,z,.56,8)
  for (const [x,z] of POSTS) round('post',x,z,.14,.98)
  for (const o of STACKS) solid.add({kind:'table',x:o.x,z:o.z,w:o.w,d:o.d,h:o.kind==='pallet' ? 1.2 : 1},o.w/2,o.d/2)
  // The round door fills its opening until it is blown. Then the open leaf stands in the lobby instead.
  const vault = box(back-.4,back+.42,-gap-.35,gap+.35,3.2,'vault')
  const leaf = [.5,1.3,2.1,3].map(r=>Object.assign(round('column',back+.53+Math.sin(HUNG)*r,Z-1.9+Math.cos(HUNG)*r,.3,3),{broken:true}))
  island.bank = {vault,leaf}
}

export class Bank {
  constructor(game) {
    this.game = game
    Object.assign(this,game.island.bank)
    this.away = true
    this.reset()
  }
  // Everything back in its place, as on any other morning.
  reset() {
    this.alarm = this.held = false
    this.opened = -Infinity
    this.stacks = STACKS.map(o=>({...o,left:1}))
    this.setDoor(false)
    this.calm = 0
    const {crowd} = this.game
    if (crowd) crowd.people = crowd.people.filter(o=>!o.clerk || !o.down)
    for (const o of this.staff) Object.assign(o,{hostage:false,fright:0,surrender:0,kneel:0})
  }
  get open() { return this.vault.broken===true }
  get staff() { return this.game.crowd?.people.filter(o=>o.clerk) ?? [] }
  zone(p=this.game.player) { return zoneAt(p.x,p.z) }
  // The stack someone standing here can reach, if anything is left of it.
  within(p) {
    const gap = o=>Math.hypot(Math.max(0,Math.abs(p.x-o.x)-o.w/2),Math.max(0,Math.abs(p.z-o.z)-o.d/2))
    return p.id<0 && this.zone(p)===2 ? this.stacks.filter(o=>o.left>0 && gap(o)<.95).sort((a,b)=>gap(a)-gap(b))[0] : undefined
  }
  setDoor(open) {
    if (this.open===open) return
    this.vault.broken = open
    for (const o of this.leaf) o.broken = !open
    this.game.island.revision++
  }
  // Only a charge right at the door is strong enough.
  blast({x,y,z}) {
    if (this.open || x<this.vault.x || Math.hypot(x-BANK.back,y-1.5,z-Z)>4.2) return
    this.setDoor(true)
    this.alarm = true
    this.opened = this.game.time
    this.game.effects('vault',{x:BANK.back,y:1.5,z:Z,a:Math.PI/2})
    this.game.job?.breached()
  }
  people() {
    const {crowd} = this.game
    if (this.staff.length) return
    for (const [x,v,a,mode,style] of posts) crowd.person(x,Z+v,a,mode,style).clerk = true
  }
  update(dt) {
    const {game} = this, p = game.player, d = Math.sqrt(dist2(p,BANK))
    // Bikes would fit between the bollards.
    if (p.id>=0 && p.x<BANK.front+1.4 && p.x>BANK.lobby-1 && Math.abs(p.z-Z)<BANK.door+.6) {
      p.x = BANK.front+1.4
      p.vx = Math.max(0,p.vx)
    }
    if (d>112) this.away = true
    else if (this.away && game.crowd) {
      this.away = false
      this.people()
    }
    if (d>165 && this.alarm && !game.job?.active) this.reset()
    if (!game.crowd) return
    const inside = this.zone(p)>0, threat = inside && !!game.arsenal?.armed
    // Shots in the lobby ring the alarm as surely as an open vault does.
    if (inside && game.arsenal?.since<.1 && game.arsenal.weapon?.loud) this.alarm = true
    if (threat && !this.held) {
      const [first] = this.staff.filter(o=>!o.down).sort((a,b)=>dist2(a,p)-dist2(b,p))
      if (first) game.crowd.call(game,first,'Don’t shoot!')
    }
    this.held ||= threat || this.alarm
    // Without an alarm everyone relaxes some time after the visitor has left.
    this.calm = this.held && !this.alarm && !threat ? this.calm+dt : 0
    if (this.calm>(inside ? 9 : 5)) this.held = false
    for (const o of this.staff) {
      o.fright = Math.max(0,(o.fright||0)-dt)
      o.hostage = (this.held || o.fright>0) && !o.down && !o.tumble
      o.surrender = damp(o.surrender||0,o.hostage ? 1 : 0,o.hostage ? 7 : 3,dt)
      o.kneel = damp(o.kneel||0,o.hostage && this.alarm ? 1 : 0,4.5,dt)
      if (!o.hostage) continue
      o.flee = o.panic = 0
      if (inside) o.dir = heading(p.x-o.x,p.z-o.z)
    }
  }
}
