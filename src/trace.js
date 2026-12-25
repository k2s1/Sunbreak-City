import { SEA } from './island.js'

const CELL = 24
// [half width, bottom, top, front, back] in the ride's own frame. Cars get a second box for the cabin.
const shells = [
  [[1.02,.15,.94,-2.34,2.36],[.79,.94,1.38,-.92,1.5]],
  [[1.09,.25,1.17,-2.47,2.47],[.92,1.17,1.93,-1.02,2.4]],
  [[.29,.08,1.12,-1.13,1.12]],
  [[.24,.08,1.06,-.98,.98]],
  [[.32,.08,1.2,-.98,.98]]
]
const o = [0,0,0], d = [0,0,0], lo = [0,0,0], hi = [0,0,0]
const p = [0,0,0], q = [0,0,0]
const nearby = []
let enter = 0, leave = 0, axis = -1, nx = 0, ny = 0, nz = 0

function clip(from,dir) {
  enter = 0
  leave = Infinity
  axis = -1
  for (let i=0;i<3;i++) {
    if (Math.abs(dir[i])<1e-9) {
      if (from[i]<lo[i] || from[i]>hi[i]) return false
      continue
    }
    const a = (lo[i]-from[i])/dir[i], b = (hi[i]-from[i])/dir[i]
    if (Math.min(a,b)>enter) {
      enter = Math.min(a,b)
      axis = i
    }
    leave = Math.min(leave,Math.max(a,b))
    if (enter>leave) return false
  }
  return true
}
function normal(x,y,z) {
  nx = x
  ny = y
  nz = z
}
// A ray that starts inside a solid ignores it, so a shot can always leave the wall it was pressed against.
function box(from,dir) {
  if (!clip(from,dir) || axis<0) return Infinity
  const sign = -Math.sign(dir[axis])
  normal(axis===0?sign:0,axis===1?sign:0,axis===2?sign:0)
  return enter
}
function bounds(x,z,w,d,low,high) {
  lo[0] = x-w/2
  hi[0] = x+w/2
  lo[1] = low
  hi[1] = high
  lo[2] = z-d/2
  hi[2] = z+d/2
}
function wedge(r) {
  bounds(r.x,r.z,r.w,r.d,0,r.h+.08)
  if (!clip(o,d)) return Infinity
  const slope = r.h/r.d
  const above = o[1]-.08-r.h*.5-slope*((o[0]-r.x)*r.sin-(o[2]-r.z)*r.cos)
  const closing = d[1]-slope*(d[0]*r.sin-d[2]*r.cos)
  const cross = -above/closing
  if (closing<0 && cross>enter) {
    enter = cross
    axis = 3
  } else if (closing>0) leave = Math.min(leave,cross)
  else if (closing===0 && above>0) return Infinity
  if (enter>=leave || axis<0) return Infinity
  const sign = -Math.sign(d[axis])
  if (axis===3) {
    const k = 1/Math.hypot(1,slope)
    normal(-slope*r.sin*k,k,slope*r.cos*k)
  } else normal(axis===0?sign:0,axis===1?sign:0,axis===2?sign:0)
  return enter
}
function drum(x,z,r,low,high) {
  const ox = o[0]-x, oz = o[2]-z
  const a = d[0]*d[0]+d[2]*d[2], b = ox*d[0]+oz*d[2], c = ox*ox+oz*oz-r*r
  const root = b*b-a*c
  if (c>0 && (root<0 || b>=0 || a<1e-9)) return Infinity
  if (c>0) {
    const t = (-b-Math.sqrt(root))/a, y = o[1]+d[1]*t
    if (y>=low && y<=high) {
      normal((ox+d[0]*t)/r,0,(oz+d[2]*t)/r)
      return t
    }
  }
  const cap = d[1]<0 ? high : low
  const t = (cap-o[1])/d[1]
  if (!(t>0) || (ox+d[0]*t)**2+(oz+d[2]*t)**2>r*r) return Infinity
  normal(0,-Math.sign(d[1]),0)
  return t
}
function ride(car) {
  const s = Math.sin(car.a), c = Math.cos(car.a)
  const x = o[0]-car.x, z = o[2]-car.z
  p[0] = x*c+z*s
  p[1] = o[1]-car.y
  p[2] = z*c-x*s
  q[0] = d[0]*c+d[2]*s
  q[1] = d[1]
  q[2] = d[2]*c-d[0]*s
  let best = Infinity, bx = 0, by = 0, bz = 0
  for (const [w,low,high,front,back] of shells[car.id]) {
    bounds(0,(front+back)/2,w*2,back-front,low,high)
    const t = box(p,q)
    if (t>=best) continue
    best = t
    bx = nx
    by = ny
    bz = nz
  }
  normal(bx*c-bz*s,by,bx*s+bz*c)
  return best
}
function level(island,x,z) {
  const surface = island.surface(x,z)
  if (surface?.kind==='pool') return .125
  return Math.max(SEA,island.ground(x,z,surface?.kind==='ramp' ? null : surface))
}
export function isWater(island,x,z) {
  const surface = island.surface(x,z)
  return surface ? surface.kind==='pool' : island.ground(x,z,null)<SEA
}
function terrain(island) {
  if (d[1]>-1e-6) return Infinity
  let t = Math.max(0,(.18-o[1])/d[1])
  for (let i=0;i<8;i++) {
    const next = Math.max(0,(level(island,o[0]+d[0]*t,o[2]+d[2]*t)-o[1])/d[1])
    const settled = Math.abs(next-t)<.02
    t = next
    if (settled) break
  }
  normal(0,1,0)
  return t
}

const bulky = new Set(['guard','kiosk','tower'])
// Nearest thing along a ray. `skip` is the shooter's own ride. `solid` limits the search to what a camera must avoid.
export function trace(game,from,dir,reach,{solid=false,skip=null}={}) {
  o[0] = from.x
  o[1] = from.y
  o[2] = from.z
  d[0] = dir.x
  d[1] = dir.y
  d[2] = dir.z
  const {island} = game
  let best = null, limit = reach
  const keep = (t,kind,obj)=>{
    if (t>=limit) return
    limit = t
    best = {t,kind,obj,x:o[0]+d[0]*t,y:o[1]+d[1]*t,z:o[2]+d[2]*t,nx,ny,nz}
  }
  for (let at=CELL/2;at-CELL/2<limit;at+=CELL) {
    for (const obj of island.solid.near(o[0]+d[0]*at,o[2]+d[2]*at,CELL/2+.1,nearby)) {
      if (obj.kind==='ramp') keep(wedge(obj),'wall',obj)
      else if (obj.w) {
        bounds(obj.x,obj.z,obj.w,obj.d,0,obj.h)
        keep(box(o,d),'wall',obj)
      } else if (!solid || bulky.has(obj.kind)) keep(drum(obj.x,obj.z,obj.radius,obj.y,obj.y+obj.h),'prop',obj)
    }
  }
  for (const obj of island.overhead) {
    bounds(obj.x,obj.z,obj.w,obj.d,obj.base,obj.h)
    keep(box(o,d),'wall',obj)
  }
  if (solid) return best
  keep(terrain(island),'ground',null)
  if (best?.kind==='ground' && isWater(island,best.x,best.z)) best.kind = 'water'
  const passes = (x,z,r)=>{
    const dx = x-o[0], dz = z-o[2]
    const along = dx*d[0]+dz*d[2]
    return along>-r && along<limit+r && dx*dx+dz*dz-along*along<r*r+(dx*dx+dz*dz)*d[1]*d[1]
  }
  for (const car of game.traffic?.cars || []) {
    if (car!==skip && passes(car.x,car.z,3)) keep(ride(car),'car',car)
  }
  for (const car of [game.parked,game.player.id<0 ? null : game.player]) {
    if (car && car!==skip && passes(car.x,car.z,3)) keep(ride(car),'car',car)
  }
  for (const person of game.crowd?.people || []) {
    if (person.down || !passes(person.x,person.z,1)) continue
    // Distant people are a few pixels wide. A slightly wider target keeps them fair to aim at.
    const r = .27+Math.min(.17,Math.hypot(person.x-o[0],person.z-o[2])*.0036)
    const body = person.tumble?.joints[0]
    if (body) keep(drum(body.x,body.z,.43,body.y-.25,body.y+.52),'person',person)
    else if (person.swimming) keep(drum(person.x,person.z,.4,0,.62),'person',person)
    else keep(drum(person.x,person.z,r,person.y+person.hop,person.y+person.hop+(person.mode==='rest' ? .64 : 1.76*person.scale)),'person',person)
  }
  return best
}
