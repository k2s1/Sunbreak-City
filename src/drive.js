import { angle, clamp, damp, dist2, heading, mod } from './math.js'
import { END, SEA, START, WEST, avenueAt, contact, crossAt, pierAt, roadSpawn, roadX, shore } from './island.js'
import { zoneAt } from './bank.js'

export const RIDES = [
  { name:'Corsa GT', type:'Sports car', paint:0xff6514, length:4.67, width:2.08, wheel:.363, axle:2.81, max:66, power:12.9, grip:9.2, turn:.51, weight:1 },
  { name:'Ranger X', type:'SUV', paint:0x409e91, length:4.99, width:2.18, wheel:.447, axle:3.02, max:48, power:9.3, grip:7.7, turn:.49, weight:1.72 },
  { name:'Sirocco R', type:'Motorcycle', paint:0xff343c, length:2.28, width:.74, wheel:.345, axle:1.49, max:62, power:14.9, grip:10.3, turn:.4, weight:.52 },
  { name:'Cruiser', type:'Bicycle', paint:0x1cd5bc, length:1.96, width:.6, wheel:.35, axle:1.19, max:14, power:5.3, grip:11.6, turn:.56, weight:.23 },
  { name:'Breeze 90', type:'Scooter', paint:0xffbf59, length:1.95, width:.73, wheel:.275, axle:1.31, max:28, power:7.8, grip:10.7, turn:.49, weight:.39 }
]
export const STEP = 1/90
const STILL = {go:0,turn:0,hand:false,boost:false}
export function makeVehicle(id, where, paint = RIDES[id]?.paint) {
  return {
    x:where.x, z:where.z, y:where.y ?? 0, a:where.a || 0, id, paint,
    vx:0, vz:0, vy:0, speed:0, v:0, turn:0, rpm:0, gear:0, roll:0, pitch:0,
    brake:false, slip:0, drift:false, spin:0, air:0, airtime:0, jumpStart:null, grounded:true,
    boost:false, nitro:1, damage:0, wet:0, swimming:false, submerge:0, walk:0,
    spinOut:0, compression:0, compressionSpeed:0, gas:0, steer:0
  }
}

function thrust(p, ride, keys, dt, sand, rain) {
  const f = Math.sin(p.a), g = -Math.cos(p.a)
  let v = p.vx*f + p.vz*g, side = p.vz*f - p.vx*g
  const abs = Math.abs(v), two = p.id>=2
  p.gas = keys.go
  p.boost = keys.boost && keys.go > 0 && p.nitro > .015 && p.grounded
  p.nitro = clamp(p.nitro + (p.boost ? -.31 : keys.boost ? 0 : .11)*dt)
  const hand = keys.hand && p.grounded
  p.drift = hand && abs > 5.3
  p.steer = damp(p.steer,keys.turn,keys.turn ? 7.2:12,dt)
  const steering = ride.turn / (1 + abs * (two ? .092 : .051) + .00162*abs*abs)
  const traction = (sand ? (p.id===1 ? .91 : .72) : 1) * (1 - .23*rain)
  const yaw = p.steer * Math.sign(v) * Math.min(Math.tan(steering)*abs/ride.axle,
    (two ? 2.42 : 1.71)/(1+abs*.023)) * (p.drift ? 1.57 : 1)
  p.turn = damp(p.turn,yaw,p.drift ? 5.4 : 11,dt)
  const braking = abs > .4 && keys.go*Math.sign(v) < 0
  p.brake = hand || braking || keys.go<0
  let accel = 0
  if (p.grounded) {
    const top = ride.max * (1 - p.damage*.0042) * (sand && p.id!==1 ? .78 : 1)
    accel = (braking ? 23*traction : ride.power*(1 - .36*clamp(abs/top))*traction)*keys.go
    if (p.boost) accel += 11
    if (v < -top*.32 && accel<0 || v > top*(p.boost ? 1.25 : 1) && accel>0) accel = 0
    v += accel * dt
    const drag = .28 + .00148*v*v + (keys.go ? 0 : 1.65) + (sand && p.id!==1 ? 1.34 : 0) + (hand ? 7.3 : 0)
    v -= Math.sign(v)*Math.min(Math.abs(v),drag*dt)
    if (hand && abs < 1.5) v = 0
    const sideGrip = (p.drift ? 1.27 : ride.grip) * traction
    side *= Math.exp(-sideGrip*dt)
    p.vx = v*f - side*g
    p.vz = v*g + side*f
    p.spin -= v*dt/ride.wheel
  }
  p.a = angle(p.a+(p.turn*(p.grounded ? 1 : .22)+p.spinOut)*dt)
  p.spinOut *= Math.exp(-3.7*dt)
  p.v = v
  p.slip = Math.abs(side)
  p.speed = Math.hypot(p.vx,p.vz)
  p.gear = v < -.33 ? -1 : abs<.28 ? 0 : Math.min(6,1+Math.floor(abs/ride.max*5.7))
  p.rpm = damp(p.rpm,clamp(.13 + abs/ride.max*.36 + mod(abs/ride.max*5.7,1)*.33 + (keys.go ? .17 : 0)),11,dt)
  const lean = two ? -.54 : .078
  p.roll = damp(p.roll,lean * clamp(p.turn*v/17,-1,1),6,dt)
  if (p.grounded) p.pitch = damp(p.pitch,clamp(accel*.0024,-.068,.055),8,dt)
  else p.pitch = damp(p.pitch,clamp(p.vy*.018,-.34,.37),3.1,dt)
}
function walk(p,keys,dt,arsenal) {
  const a = keys.view ?? p.a
  const facing = arsenal?.facing
  const mag = Math.hypot(keys.go,keys.turn) || 1
  // An officer who gets hold of the player slows them down. A sprint shakes the grip off.
  const pace = p.caught>0 ? 2.2 : facing===undefined ? (keys.boost ? 8.8 : 4.24) : arsenal.aiming ? 2.9 : 4.24
  p.hurry = !!keys.boost && facing===undefined && (keys.go!==0 || keys.turn!==0)
  const speed = (p.swimming ? 2.72 : pace) / mag
  const x = (Math.sin(a)*keys.go + Math.cos(a)*keys.turn)*speed
  const z = (-Math.cos(a)*keys.go + Math.sin(a)*keys.turn)*speed
  p.vx = damp(p.vx,x,p.grounded || p.swimming ? 12 : 4,dt)
  p.vz = damp(p.vz,z,p.grounded || p.swimming ? 12 : 4,dt)
  if (facing!==undefined) p.a += angle(facing-p.a)*(1-Math.exp(-19*dt))
  else if (x || z) p.a += angle(heading(x,z)-p.a)*(1-Math.exp(-14*dt))
  p.speed = Math.hypot(p.vx,p.vz)
  p.walk += Math.sqrt(p.speed)*dt*6.2
}
export function hull(body) {
  const spec = RIDES[body.id]
  if (!spec) return {r:.325,offset:0}
  return {r:spec.width*.47,offset:(spec.length-spec.width)*.46}
}
export function impact(a,b) {
  if (Math.abs(a.x-b.x)>5.9 || Math.abs(a.z-b.z)>5.9 || Math.abs(a.y-b.y)>1.53) return null
  const {r,offset} = hull(a), other = hull(b)
  let hit = null
  const radius = r + other.r
  const ax = Math.sin(a.a)*offset, az = Math.cos(a.a)*offset
  const bx = Math.sin(b.a)*other.offset, bz = Math.cos(b.a)*other.offset
  for (let i = -1;i<=1;i++) for (let j=-1;j<=1;j++) {
    const dx = a.x + ax*i - b.x - bx*j, dz = a.z - az*i - b.z + bz*j
    const d2 = dx*dx+dz*dz
    if (d2>=radius*radius) continue
    const len = Math.sqrt(d2)
    if (!hit || hit.depth<radius-len) hit = {nx: len ? dx/len : 1, nz: len ? dz/len : 0, depth:radius-len,lever:i}
  }
  return hit
}
export class Game {
  constructor(island) {
    this.island = island
    this.player = makeVehicle(0, START)
    this.parked = null
    this.lastRide = 0
    this.time = 0
    this.hour = 14.63
    this.clock = true
    this.weather = 'Auto'
    this.rain = 0
    this.lightning = 0
    this.score = 0
    this.chain = 0
    this.comboEnd = 0
    this.heat = 0
    this.offense = -100
    this.pin = 0
    this.evading = 0
    this.jolt = 0
    this.hitTimer = 0
    this.recover = []
    this.nearby = []
    this.smokeTime = 0
    this.driftTime = 0
    this.effects = () => {}
    this.notice = () => {}
    this.resetView = () => {}
    this.waypoint = null
    this.arsenal = null
    this.bank = null
    this.job = null
    this.cash = 0
  }
  get stars() { return Math.ceil(this.heat) }
  // Where the route leads: the mission comes before a pin on the map.
  get target() { return this.job?.target ?? this.waypoint }
  get indoors() { return zoneAt(this.player.x,this.player.z)>0 }
  greenLight(x,z) {
    return mod(this.time + avenueAt(x,z)*3 + crossAt(z)/144*5,18) < 10.5
  }
  award(label, value, crime = 0) {
    this.chain = this.time < this.comboEnd ? Math.min(8,this.chain+1) : 1
    this.comboEnd = this.time + 3.4
    this.score += value*this.chain
    this.notice(label, value*this.chain)
    if (crime) this.report(crime)
  }
  report(crime) {
    // Nobody has answered the alarm yet.
    if (this.job?.grace>0) return
    this.heat = Math.min(5,this.heat+crime)
    this.offense = this.time
  }
  change(id, old = this.player) {
    if (this.indoors) return this.notice('Rides stay outside the bank')
    const moving = this.player
    const next = makeVehicle(id,old,old.id === id ? old.paint : RIDES[id]?.paint)
    for (const k of ['vx','vz','vy','grounded','air']) next[k] = moving[k]
    next.speed = moving.speed
    this.player = next
    this.lastRide = id
    this.parked = null
    this.arsenal?.holster()
    this.notice(RIDES[id].name)
    this.effects('swap',next)
    this.resetView(false)
  }
  toggleFoot() {
    const p = this.player
    if (p.id >= 0) {
      if (p.speed>9 || !p.grounded) return this.notice('Slow down to exit')
      const pos = [1,-1,1.6,-1.6].map(s => ({
        x:p.x + Math.cos(p.a)*s*1.9, z:p.z + Math.sin(p.a)*s*1.9, a:p.a
      })).find(q=>this.island.free(q.x,q.z,.34) && !zoneAt(q.x,q.z))
      if (!pos) return this.notice('Need more room')
      this.lastRide = p.id
      this.parked = p
      p.vx = p.vz = p.v = p.speed = p.turn = p.steer = 0
      p.boost = p.brake = false
      this.player = makeVehicle(-1,{ ...pos, y:this.island.ground(pos.x,pos.z) })
      this.notice(this.arsenal ? 'On foot  /  6–0 for weapons' : 'On foot')
    } else {
      const nearby = this.nearestRide()
      if (!nearby) return this.notice('No ride nearby  /  V for vehicles')
      if (nearby !== this.parked) this.traffic.remove(nearby)
      this.player = nearby
      this.parked = null
      this.lastRide = nearby.id
      this.arsenal?.holster()
      this.notice(RIDES[nearby.id].name)
    }
    this.resetView(true)
  }
  nearestRide() {
    if (this.player.id !== -1 || this.indoors) return
    let best = 17, result
    for (const item of [this.parked, ...(this.traffic?.cars || [])]) {
      if (!item || item.police || item.wreck || item.fuse>0 || item.speed>6) continue
      const d = dist2(this.player,item)
      if (d<best) { best = d; result = item }
    }
    return result
  }
  jump() {
    const p = this.player
    if (!p.grounded || p.swimming || p.air>0) return
    p.vy = p.id === -1 ? 6.1 : p.id === 3 ? 5.25 : 4.71
    p.grounded = false
    p.jumpStart = {x:p.x,z:p.z}
    this.effects('jump',p)
  }
  travel(where, text, preserve = false) {
    const p = this.player
    const q = makeVehicle(p.id,where,p.paint)
    if (q.id<0 && this.parked && impact(q,this.parked)) {
      const car=this.parked
      for (const s of [1,-1]) {
        const x=car.x+Math.cos(car.a)*1.9*s, z=car.z+Math.sin(car.a)*1.9*s
        if (!this.island.free(x,z,.34)) continue
        Object.assign(q,{x,z})
        break
      }
    }
    q.y = this.island.ground(q.x,q.z)
    if (preserve) q.damage = p.damage
    this.player = q
    if (!preserve && p.id>=0) this.parked = null
    this.traffic?.clearSpawn(q)
    this.crowd?.clearSpawn(q,p)
    this.pin = this.jolt = this.hitTimer = 0
    this.waypoint = null
    this.resetView(true)
    this.notice(text)
  }
  repair() {
    const p = this.player
    if (this.indoors) return this.notice('The front door is the way out')
    this.travel(roadSpawn(p.x,p.z,p.a),p.id < 0 ? 'Back on the street' : 'Repaired & reset')
  }
  crash(force, normal, what) {
    const p = this.player
    if (force < 2.5 || this.hitTimer>0) return
    this.hitTimer = .2
    this.jolt = clamp(force/28)
    if (p.id>=0) p.damage = clamp(p.damage + Math.max(0,force-3.7)*.97,0,100)
    this.effects('crash',p,force,normal)
    if (p.damage>=100) this.notice('Engine damaged  /  R to repair')
    else if (what === 'traffic' && force>4.2) this.award('Fender bender',150,.62)
  }
  break(obj,p,shot=false) {
    obj.broken = true
    this.recover.push({at:this.time+72,obj})
    this.island.revision++
    if (shot || p===this.player) this.award(obj.kind==='hydrant' ? 'Waterworks' : obj.kind==='ball' ? 'Beach volley' : 'Smash',
      obj.points,obj.kind==='ball' || obj.kind==='cone' ? 0 : .26)
    if (p === this.player) {
      this.jolt = Math.max(.12,this.jolt)
      const k = p.id===1 ? .985 : .952
      p.vx *= k
      p.vz *= k
    }
    this.effects('break',obj,p)
  }
  obstacles(p) {
    const { r,offset } = hull(p)
    const nearby = this.island.solid.near(p.x,p.z,r+offset+.4,this.nearby)
    const drive = p.id >= 0
    const f = Math.sin(p.a)*offset, g = -Math.cos(p.a)*offset
    for (const obj of nearby) {
      if (p.y > (obj.y||0)+obj.h) continue
      // The sloping deck is drivable. Only its exposed back and sides block entry.
      if (obj.kind==='ramp' && this.island.ground(p.x,p.z,obj) <= p.y+.38) continue
      let best = null, end = 0
      for (let j=drive ? -1 : 0; j<=(drive ? 1 : 0); j++) {
        const hit = contact(p.x+j*f,p.z+j*g,r,obj)
        if (hit && (!best || hit.depth>best.depth)) { best=hit; end=j }
      }
      if (!best) continue
      if (drive && obj.points && p.speed > (p.id===3 ? 2.9 : 2.3)) {
        this.break(obj,p)
        continue
      }
      const {nx,nz,depth} = best
      p.x += nx*(depth+.001)
      p.z += nz*(depth+.001)
      const inward = -(p.vx*nx + p.vz*nz)
      if (inward<=0) continue
      const kick = inward*(drive ? 1.28 : 1)
      p.vx += nx*kick
      p.vz += nz*kick
      if (drive && inward > 1.1) {
        p.spinOut += clamp(end*(nx*Math.cos(p.a)+nz*Math.sin(p.a))*inward*.121,-1.9,1.9)
        if (p===this.player) this.crash(inward,best)
      }
    }
  }
  vertical(p,dt) {
    const island = this.island
    const surface = island.surface(p.x,p.z)
    const pool = surface?.kind==='pool'
    const floor = island.ground(p.x,p.z,surface)
    const water = pool ? .125 : SEA
    const submerged = water-floor
    const inWater = submerged>.02 && p.y<water+.29
    const deep = submerged>.92 && p.y<water+.28
    if (inWater && !p.wet) this.effects('splash',p,1.3)
    p.wet = inWater ? submerged : 0
    p.swimming = deep && p.id===-1
    if (deep && p.id>=0) {
      p.submerge += dt
      const factor = Math.exp(-3.7*dt)
      p.vx *= factor
      p.vz *= factor
      if (p.submerge>.91) {
        this.travel(roadSpawn(p.x,p.z,p.a),'Washed ashore',true)
        return
      }
    } else p.submerge = 0
    const target = p.swimming ? water-.73+Math.sin(this.time*3)*.053 : floor
    const groundLast = p.grounded
    if (p.grounded && p.y-target>.21 && !p.swimming) {
      p.grounded = false
      p.jumpStart = {x:p.x,z:p.z}
    }
    if (p.grounded) {
      if (surface?.kind==='ramp') {
        const slope = surface.h/surface.d
        p.vy = (p.vx*surface.sin-p.vz*surface.cos)*slope
        p.pitch = damp(p.pitch,Math.atan(slope)*Math.cos(p.a-surface.a),22,dt)
      } else p.vy = 0
      const rise = target-p.y
      p.y = target
      if (Math.abs(rise)<.14) p.compression -= rise*.42
    } else {
      p.vy -= (p.id<0 ? 16.5 : 17.7)*dt
      p.y += p.vy*dt
      p.air += dt
      if (p.y <= target) {
        const height = -p.vy
        p.grounded = true
        p.y = target
        p.compressionSpeed = -Math.min(3,height*.25)
        if (!groundLast && p.air>.2 && p.id>=0) {
          this.jolt = Math.max(this.jolt,clamp(height/27,0,.66))
          this.effects('land',p,height)
          const distance = p.jumpStart ? Math.sqrt(dist2(p,p.jumpStart)) : 0
          if (distance>=7) this.award(`${Math.round(distance)} m jump`,Math.round(distance*8))
        }
        p.airtime = p.air
        p.air = 0
        p.vy = 0
      }
    }
    p.compressionSpeed += (-p.compression*268 -p.compressionSpeed*18)*dt
    p.compression = clamp(p.compression+p.compressionSpeed*dt,-.13,.14)
  }
  step(dt,keys = STILL) {
    this.time += dt
    if (this.clock) this.hour = mod(this.hour + dt*(this.hour>19 || this.hour<6 ? .055:.024),24)
    const autoWet = clamp((Math.sin(this.time*.023-2)-.55)*2.8)
    this.rain = damp(this.rain,this.weather==='Auto' ? autoWet : this.weather==='Rain' ? 1 : 0, .62,dt)
    this.lightning = Math.max(0,this.lightning-dt*6)
    if (this.rain>.84 && Math.random()<dt*.078) {
      this.lightning = .95
      this.effects('thunder',this.player)
    }
    this.hitTimer -= dt
    this.jolt *= Math.exp(-6.4*dt)
    const p = this.player
    const sand = !pierAt(p.x,p.z) && p.x>roadX(0,p.z)+12
    if (p.id===-1) walk(p,keys,dt,this.arsenal)
    else thrust(p,RIDES[p.id],keys,dt,sand,this.rain)
    p.x = clamp(p.x + p.vx*dt,WEST-95,shore(p.z)+136)
    p.z = clamp(p.z + p.vz*dt,-END-88,END+88)
    this.obstacles(p)
    this.vertical(p,dt)
    if (this.player !== p) return
    if (p.grounded && p.id>=0 && p.speed>3.2) {
      const drifting = (p.drift || p.slip>5) && p.slip>2.55
      if (drifting) {
        this.driftTime += dt
        if (this.driftTime>.73) {
          this.award('Power slide',Math.round(p.slip*7))
          this.driftTime = 0
        }
      } else this.driftTime = 0
      if (p.wet || sand || drifting || p.boost || p.brake && p.speed>12) this.effects('trail',p,{sand,drifting})
    }
    if (p.damage>54 && this.time>this.smokeTime) {
      this.smokeTime = this.time+.086
      this.effects('engine',p)
    }
    while (this.recover[0]?.at <= this.time) {
      const entry = this.recover.shift()
      if (dist2(entry.obj,p)<81) {
        entry.at=this.time+72
        this.recover.push(entry)
      } else {
        entry.obj.broken = false
        this.island.revision++
      }
    }
    this.traffic?.update(this,dt)
    this.crowd?.update(this,dt)
    this.arsenal?.update(dt,keys)
    this.bank?.update(dt)
    this.job?.update(dt,keys)
    if (this.waypoint && dist2(p,this.waypoint)<11*11) {
      this.waypoint = null
      this.notice('Destination reached')
    }
  }
}
