import { makeVehicle, impact, RIDES } from './drive.js'
import { angle, clamp, damp, dist2, heading, random } from './math.js'
import { BLOCK, COLS, END, WEST, avenueAt, contact, crossAt, roadX, roadSpawn } from './island.js'
import { curbside } from './bank.js'

const colors = [0xffffef,0xf1433e,0x3d93bd,0xfebb2d,0x58617b,0x242935,0xace3de,0xa6597d,0x2587e6]
const weight = car => RIDES[car.id]?.weight || .14
const lane = 3.08
const north = (col, z, dir=1) => ({x:roadX(col,z)+dir*lane,z,a:dir===1?0:Math.PI,col,dir})
const east = (x,row,dir=1) => ({x,z:row+dir*lane,a:dir*Math.PI/2,row,dir})

function seeStreet(island,car,p,range) {
  if (range>93) return false
  const n = Math.ceil(range/4)
  for (let j=1; j<n; j++) {
    const x = car.x+(p.x-car.x)*(j/n), z = car.z+(p.z-car.z)*(j/n)
    if (island.solid.near(x,z,1).some(o=>o.w && contact(x,z,1.1,o))) return false
  }
  return true
}
function route(car,p) {
  const col = avenueAt(car.x,car.z)
  const row = crossAt(car.z)
  const laneX = roadX(col,car.z)
  const horizontal = Math.abs(car.z-row) < Math.abs(car.x-laneX)
  if (!horizontal && Math.abs(car.z-row)>5) {
    return { x:laneX,z:row + (car.z>row && p.z>car.z ? BLOCK : car.z<row && p.z<car.z ? -BLOCK : 0) }
  }
  const next = laneX+(p.x<laneX?-1:1)*120
  if (Math.abs(p.x-laneX)>58 || Math.abs(car.x-laneX)>7) return { x: Math.abs(car.x-laneX)>7 ? (Math.sign(p.x-car.x)===Math.sign(laneX-car.x)?laneX:next) : next,z:row }
  return { x:laneX,z:row+(p.z<row?-BLOCK:BLOCK) }
}
export class Traffic {
  constructor(game) {
    this.rng = random(421728)
    this.cars = []
    this.cool = 0
    this.manageIn = 0
    this.closest = Infinity
    this.create(north(0,23,-1),1,0x52bac3)
    this.create(north(0,-22),0,0xffcc3a)
    this.create(north(0,-62,-1),0,0xfcf8f3)
    this.create(east(-31,0),1,0xf68d6c)
    this.populate(game)
  }
  create(where,id = this.rng()<.5 ? 0:1, paint = this.rng.pick(colors), police=false) {
    const car = makeVehicle(id,where,paint)
    const cruise = this.rng.range(8.4,15.2)
    Object.assign(car,{ ...where, police,cruise,stun:0,waiting:0,retire:0,cool:0,think:0,back:0 })
    car.speed = police ? 16 : cruise
    // Sports cars and sedans share one set of handling, and so do SUVs and pickups.
    this.made = (this.made ?? 0)+1
    if (!police) car.look = id ? this.made%3===0 ? 6 : 1 : this.made%2 ? 5 : 0
    car.vx = Math.sin(car.a)*car.speed
    car.vz = -Math.cos(car.a)*car.speed
    this.cars.push(car)
    return car
  }
  remove(car) { this.cars = this.cars.filter(c=>c!==car) }
  // Sends a car that was knocked or driven off course back to the nearest lane, if there is one close by.
  rejoin(car) {
    const snap = roadSpawn(car.x,car.z,car.a)
    if (Math.hypot(snap.x-car.x,snap.z-car.z)>7) return car.disabled = true
    const vertical = Math.abs(Math.sin(snap.a))<.5
    car.col = vertical ? avenueAt(car.x,car.z) : undefined
    car.row = vertical ? undefined : crossAt(car.z)
    car.dir = Math.sign(vertical ? Math.cos(snap.a) : Math.sin(snap.a))
  }
  adopt(car) {
    this.cars.push(Object.assign(car,{police:false,cruise:0,stun:0,waiting:0,retire:0,cool:0,think:0,back:0}))
  }
  // Gunfire makes drivers floor it.
  alarm(at,radius) {
    for (const car of this.cars) {
      if (!car.police && dist2(car,at)<radius*radius) car.hurry = this.rng.range(5,8)
    }
  }
  clearSpawn(p) {
    this.cars = this.cars.filter(c=>dist2(c,p)>12**2)
    this.manageIn = 0
  }
  populate(game) {
    const p = game.player, rng = this.rng
    this.cars = this.cars.filter(c=>dist2(c,p)<(c.police?237:205)**2 && c.x>WEST-14 && c.x<roadX(0,c.z)+95 &&
      Math.abs(c.z)<END+11 && (!c.police || game.stars>0 || (c.calm || c.empty) && dist2(c,p)<95**2) && c.retire<12)
    const police = game.crowd?.police
    let patrols = this.cars.filter(c=>c.police && !c.calm && !c.empty).length
    const short = patrols+Math.ceil((police?.marching ?? 0)/2)<game.stars && this.cool<=0
    if (short && police && p.speed<3 && this.cars.filter(c=>c.empty).length>2) {
      if (police.reinforce(game)) this.cool = 4
    } else if (short) {
      const offset = p.speed > 15 ? 51 : 46
      for (let k=0;k<9;k++) {
        const behind = p.a+rng.range(-1.14,1.14) + (k>4 ? Math.PI : 0)
        const start = roadSpawn(p.x-Math.sin(behind)*offset,p.z+Math.cos(behind)*offset,p.a)
        if (dist2(start,p)<26**2 || this.cars.some(c=>dist2(c,start)<8**2)) continue
        start.a = heading(p.x-start.x,p.z-start.z)
        this.create(start,1,0x172641,true)
        this.cool = 2.3
        patrols++
        break
      }
    }
    const count = p.x > -145 ? 21 : 32
    for (let i=0;i<64 && this.cars.length < count+patrols;i++) {
      const dir = rng()>.5?1:-1
      let pos
      if (rng()>.4) {
        const z = clamp(p.z+rng.range(-179,179),-END+7,END-7)
        const col = avenueAt(p.x+rng.range(-139,139),z)
        pos = north(col,z,dir)
      } else {
        const row = crossAt(p.z+rng.range(-169,169))
        const x = clamp(p.x+rng.range(-184,184),WEST+3,roadX(0,row)-9)
        pos = east(x,row,dir)
      }
      const distance = dist2(pos,p)
      if (distance<(game.time===0?55:112)**2 || distance>189**2 || this.cars.some(c=>dist2(c,pos)<13**2)) continue
      this.create(pos)
    }
  }
  laneAI(game,car,dt) {
    const {x,z,dir} = car
    const vertical = car.col!==undefined
    const hurry = car.hurry>0
    if (hurry) car.hurry -= dt
    let target = car.cruise * (1-game.rain*.16) * (hurry ? 1.75 : 1)
    const row = vertical ? crossAt(z) : car.row, col = vertical ? car.col : avenueAt(x,z)
    const rx = roadX(col,row)
    const gap = vertical ? (z-row)*dir : (rx-x)*dir
    if (!hurry && (col+Math.round(row/BLOCK))%2===0 && game.greenLight(rx,row)!==vertical && gap>12 && gap<30) {
      target *= clamp((gap-13)/15)
    }
    let fx = Math.sin(car.a), fz = -Math.cos(car.a)
    const avoid = other=>{
      const dx = other.x-car.x, dz = other.z-car.z
      const ahead = fx*dx+fz*dz
      if (ahead>0 && ahead<21 && Math.abs(dx*fz-dz*fx)<2.47 && other.y<1.75) target = Math.min(target,clamp((ahead-6)/9)*car.cruise)
    }
    for (const other of this.cars) if (other!==car) avoid(other)
    avoid(game.player)
    if (game.parked) avoid(game.parked)
    for (const officer of game.crowd?.police.officers ?? []) avoid(officer)
    car.brake = target<car.speed-.4
    car.speed = damp(car.speed,target,target>car.speed ? 1.3 : 3.5,dt)
    const correct = vertical ? roadX(col,z-dir*6)+lane*dir-x : row+lane*dir-z
    const desired = vertical ? heading(clamp(correct,-3,3),-dir*6) : heading(dir*6,clamp(correct,-3,3))
    car.a += angle(desired-car.a)*(1-Math.exp(-6*dt))
    if (!vertical && gap<.38 && gap>-2 && (col===0 || col===COLS || (!car.turned && this.rng()<.016))) {
      car.col = col
      car.row = undefined
      car.dir = this.rng()>.5?1:-1
      car.turned = true
    }
    if (vertical && Math.abs(z)>END-5) {
      car.dir = col===COLS ? 1 : -1
      car.row = row
      car.col = undefined
    }
  }
  // Nobody is at the wheel until every officer is back in and the doors are shut.
  parked(car,dt) {
    if (!car.crew && !car.empty && !(car.open>.12)) return false
    car.brake = true
    car.speed = damp(car.speed,0,7,dt)
    return true
  }
  chase(game,car,dt,range) {
    const p = curbside(game.player), foot = p.id<0 && !!game.crowd
    if (p!==game.player) range = Math.sqrt(dist2(car,p))
    if ((car.think-=dt)<=0) {
      car.think = .16
      car.direct = seeStreet(game.island,car,p,range)
      car.goal = car.direct ? p : route(car,p)
    }
    const predict = car.direct ? clamp(range/68,0,.64) : 0
    let tx = car.goal.x+p.vx*predict, tz = car.goal.z+p.vz*predict
    let pace = Math.min(31+game.stars*4,Math.max(9,range*.73 + p.speed*.84))
    const running = foot && p.speed>5
    if (running && car.direct && range<45) {
      // Overtake a runner on the car's own side and stop across their path.
      const ux = p.vx/p.speed, uz = p.vz/p.speed, dx = car.x-p.x, dz = car.z-p.z
      const along = dx*ux+dz*uz, side = dz*ux-dx*uz<0 ? -4.3 : 4.3
      if (along>14 && range<24) car.cut = 1.4
      if (along<14) {
        tx = p.x+ux*(along+9)-uz*side
        tz = p.z+uz*(along+9)+ux*side
        pace = p.speed+10
      }
    }
    car.cut = Math.max(0,(car.cut||0)-dt)
    const fx = Math.sin(car.a), fz = -Math.cos(car.a), look = 5+Math.max(0,car.speed)*.3
    let desired = heading(tx-car.x,tz-car.z)
    // Go around patrol cars that were left standing.
    for (const other of this.cars) {
      if (other===car || !other.crew && !other.empty) continue
      const dx = other.x-car.x, dz = other.z-car.z, ahead = dx*fx+dz*fz, across = dz*fx-dx*fz
      if (ahead>0 && ahead<18 && Math.abs(across)<2.9) desired += (across>0 ? -.8 : .8)*(1-ahead/22)
    }
    const diff = angle(desired-car.a)
    if (car.back>0) {
      car.back -= dt
      car.a -= Math.sign(diff)*dt
      car.speed = damp(car.speed,-7,4,dt)
      return
    }
    const wet = foot && game.island.ground(car.x+fx*look,car.z+fz*look)<-.13
    car.search = foot && range<40 && (!car.direct || wet || car.waiting>.5) ? (car.search||0)+dt : 0
    // Pull up a few metres short, at the water's edge or where the car can't get any closer, and let the officers out.
    const halt = foot && !running && range<10.5 || wet || car.cut>0 || car.search>3
    let room = Infinity
    for (const o of game.crowd?.police.officers ?? []) {
      const dx = o.x-car.x, dz = o.z-car.z, ahead = dx*fx+dz*fz
      if (ahead>0 && ahead<16 && Math.abs(dx*fz-dz*fx)<1.75) room = Math.min(room,ahead-4.4)
    }
    const parking = range<12 && p.speed<3
    const speed = halt ? 0 : Math.min(Math.max(0,room*1.4),parking ? Math.max(0,(range-4.54)*1.3) :
      pace*clamp(1.13-Math.abs(diff)*.47,.22,1))
    if (!halt) car.a += clamp(diff,-1.79*dt,1.79*dt)
    car.steer = clamp(diff,-1,1)
    car.speed = damp(car.speed,speed,halt || room<12 ? 5 : parking ? 6 : 1.63,dt)
    car.brake = speed < car.speed
    if (car.waiting>1 && range>5 && !halt) {
      car.back = .87
      car.waiting = 0
    }
  }
  // A destroyed car is thrown up once, then stays as an obstacle until the player has moved on.
  drop(game,car,dt,range) {
    car.retire += dt*(range>38 ? 1 : .27)
    const flying = car.air>0
    const slow = Math.exp(-(flying ? .35 : 3.1)*dt)
    car.vx *= slow
    car.vz *= slow
    car.x += car.vx*dt
    car.z += car.vz*dt
    car.a += car.spinOut*dt
    car.spinOut *= Math.exp(-(flying ? .6 : 4)*dt)
    if (Math.hypot(car.vx,car.vz)>.1) game.obstacles(car)
    car.speed = Math.hypot(car.vx,car.vz)
    const floor = Math.max(-.25,game.island.ground(car.x,car.z))
    if (floor<-.14) car.retire += dt*9
    if (!flying) {
      car.y = floor
      car.roll = damp(car.roll,0,9,dt)
      car.pitch = damp(car.pitch,0,9,dt)
      return
    }
    car.air += dt
    car.vy -= 17.7*dt
    car.y += car.vy*dt
    car.roll = clamp(car.roll+car.rolling*dt,-.75,.75)
    car.pitch = clamp(car.pitch+car.pitching*dt,-.5,.5)
    if (car.y>floor || car.vy>0) return
    car.y = floor
    game.effects('land',car,-car.vy)
    if (car.vy<-3.2) {
      car.vy *= -.2
      car.rolling *= -.5
      car.pitching *= -.5
    } else car.vy = car.air = 0
  }
  move(game,car,dt,range) {
    if (car.wreck) return this.drop(game,car,dt,range)
    if (car.shot && car.damage>55 && (car.fume = (car.fume||0)-dt)<=0) {
      car.fume = .11
      game.effects('engine',car)
    }
    if (car.fuse>0 && !(car.stun>0)) {
      car.brake = true
      car.speed = damp(car.speed,0,1.5,dt)
      car.vx = Math.sin(car.a)*car.speed
      car.vz = -Math.cos(car.a)*car.speed
    } else if (car.stun>0) {
      car.stun-=dt
      car.a += car.spinOut*dt
      car.spinOut *= Math.exp(-1.6*dt)
      car.vx *= Math.exp(-1.74*dt)
      car.vz *= Math.exp(-1.74*dt)
      car.speed = Math.hypot(car.vx,car.vz)
      if (car.stun <= 0 && (!car.police || car.calm)) this.rejoin(car)
    } else if (car.disabled) {
      car.speed = car.vx = car.vz = 0
      if (range>52) car.retire+=dt
    } else {
      if (car.police && this.parked(car,dt)) car.search = 0
      else if (car.police && !car.calm) this.chase(game,car,dt,range)
      else this.laneAI(game,car,dt)
      car.vx = Math.sin(car.a)*car.speed
      car.vz = -Math.cos(car.a)*car.speed
    }
    car.x+=car.vx*dt
    car.z+=car.vz*dt
    car.spin -= car.speed*dt/RIDES[car.id].wheel
    if (car.police || car.stun>0 || car.turned || car.row!==undefined) {
      const speed = car.speed
      game.obstacles(car)
      if (Math.hypot(car.vx,car.vz)<Math.abs(speed)*.83) car.waiting+=dt
      else car.waiting=Math.max(0,car.waiting-dt*.18)
    }
    if (car.waiting>2.8 && !car.police) car.retire+=dt
    car.y = Math.max(-.25,game.island.ground(car.x,car.z))
    if (car.y<-.14) car.retire+=dt*9
  }
  collide(game,a,b) {
    const hit = impact(a,b)
    if (!hit) return
    const {nx,nz,depth,lever} = hit
    const force = (b.vx-a.vx)*nx + (b.vz-a.vz)*nz
    const ratio = weight(b)/(weight(a)+weight(b))
    a.x += nx*depth*ratio
    a.z += nz*depth*ratio
    b.x -= nx*depth*(1-ratio)
    b.z -= nz*depth*(1-ratio)
    if (force<=.1) return
    a.vx += nx*force*1.32*ratio
    a.vz += nz*force*1.32*ratio
    b.vx -= nx*force*1.32*(1-ratio)
    b.vz -= nz*force*1.32*(1-ratio)
    // A traffic car that clips you while you are on foot is a shove, not a crash you caused.
    if (a===game.player && a.id>=0) {
      a.spinOut+=clamp((nx*Math.cos(a.a)+nz*Math.sin(a.a))*lever*force*.066,-2,2)
      game.crash(force*ratio*1.53,hit,b.police && !b.calm ? 'patrol' : b.wreck ? 'wreck' : 'traffic')
      if (force>5 && b.police) game.offense = game.time
    }
    for (const car of [a,b]) {
      if (car===game.player || force<2.1) continue
      car.damage = clamp(car.damage+force*.86,0,100)
      car.stun = car.police ? .52 : 1.54
      car.spinOut = clamp((car===a?-1:1)*(nx*Math.cos(car.a)+nz*Math.sin(car.a))*force*.143,-4.8,4.8)
    }
  }
  update(game,dt) {
    const p=game.player
    this.cool -= dt
    if ((this.manageIn-=dt)<=0) {
      this.populate(game)
      this.manageIn = .72
    }
    this.closest = Infinity
    let blocking = Infinity
    for (let i=0;i<this.cars.length;i++) {
      const car=this.cars[i], range = Math.sqrt(dist2(car,p))
      this.move(game,car,dt,range)
      if (range<6) this.collide(game,p,car)
      if (game.parked) this.collide(game,game.parked,car)
      for (let j=0;j<i;j++) this.collide(game,car,this.cars[j])
      if (!car.police || car.calm || car.empty) continue
      this.closest = Math.min(this.closest,range)
      if (p.id>=0 || !car.crew) blocking = Math.min(blocking,range)
    }
    if (game.heat<=0) return
    const police = game.crowd?.police
    const quiet = game.time-game.offense
    const clear = Math.min(this.closest,police?.closest ?? Infinity)>48, escaping = clear || quiet>18
    game.evading = escaping && quiet>6 ? game.evading+dt : 0
    if (game.evading>1.8) game.heat = Math.max(0,game.heat-dt*(clear?.26:.131))
    const pinned = blocking<4.9 && p.speed<3.1, shooting = game.arsenal?.hot>0
    // An arrest takes longer while shots are being fired.
    const rate = police?.held ? shooting ? .28 : p.id<0 ? .5 : .42 : pinned ? shooting ? .09 : .245 : -.53
    game.pin = clamp(game.pin+rate*dt)
    if (game.pin>=1) {
      game.heat=game.pin=0
      game.arrested=game.time
      this.cars=this.cars.filter(c=>!c.police)
      police?.dismiss()
      game.arsenal?.holster()
      game.arsenal?.refill()
      game.travel(roadSpawn(p.x,p.z,p.a),'Busted  /  Back on the road')
      game.job?.fail('Busted')
    } else if (game.heat===0) {
      game.notice('Pursuit escaped')
      police?.standDown(game)
    }
  }
}
