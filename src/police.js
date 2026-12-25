import { angle, clamp, damp, dist2, heading, mix, random } from './math.js'
import { END, WEST, avenueAt, contact, crossAt, onRoad, roadX } from './island.js'
import { RIDES, hull } from './drive.js'
import { trace } from './trace.js'
import { STEPS, curbside, doorway, zoneAt } from './bank.js'

// Character styles from here on wear the uniform.
export const OFFICER = 12
const teams = [[13,12],[15,14],[13,14],[15,12]]
const RUN = 6.3, LANE = 9.45
// Officers wade in up to the hips and climb slopes, but nothing steeper than a curb or a ramp.
const DEEP = -1.35, RISE = .5
// Where officers get in and out: metres to the side of the car's middle, and behind it, clear of the open door.
const SEAT = .46, OUT = 2.2, BACK = .15, DOOR = .62
const eye = {x:0,y:0,z:0}, ray = {x:0,y:0,z:0}

export class Police {
  constructor(crowd) {
    this.crowd = crowd
    this.island = crowd.island
    this.rng = random(46109)
    // Everyone who has left their beat, and those of them who are after the player.
    this.officers = []
    this.active = []
    this.vehicles = []
    this.folk = []
    this.nearby = []
    this.stamp = 0
    this.rest = 0
    this.hush = 0
    this.held = false
    this.closest = Infinity
    this.marching = 0
    this.arrived = false
  }
  enlist(person) {
    const {x,z} = person, col = avenueAt(x,z)
    person.duty = {state:'beat',car:null,seat:null,side:1,back:BACK,beat:{col,side:x<roadX(col,z) ? -1 : 1,dir:1},partner:null,lead:null,
      age:0,think:0,turn:0,dir:person.a,lost:0,blind:0,look:0,shout:0,pause:0,change:this.rng.range(9,24),
      grip:false,inside:false,stamp:this.stamp}
  }
  officer(x,z,a,style) {
    const person = this.crowd.person(x,z,a,'walk',style,this.rng)
    person.scale = this.rng.range(.985,1.055)
    return person
  }
  // Two officers walking the same stretch of sidewalk together.
  pair(col,side,z,dir,x=roadX(col,z)+side*LANE) {
    const [a,b] = this.rng.pick(teams).map((style,i)=>this.officer(x+side*i*.98,z,dir>0 ? Math.PI : 0,style))
    for (const o of [a,b]) o.duty.beat = {col,side,dir}
    a.duty.partner = b
    b.duty.partner = b.duty.lead = a
    return [a,b]
  }
  staff(game) {
    const {crowd,rng,island,arrived} = this, p = game.player
    this.arrived = false
    if (game.heat>0) return
    if (arrived) this.greet(game)
    let near = 0
    for (const o of crowd.people) if (o.duty && !o.down && dist2(o,p)<130**2) near++
    for (let i=0;i<40 && near<4;i++) {
      const z = p.z+rng.range(-112,112), col = avenueAt(p.x+rng.range(-75,75),z), side = rng.pick([-1,1])
      const at = {x:roadX(col,z)+side*(LANE+.5),z}, d = dist2(at,p)
      if (d<46**2 || d>122**2 || Math.abs(z-crossAt(z))<15 || Math.abs(z)>END-20) continue
      if (!island.free(at.x,z,.95) || crowd.people.some(o=>dist2(o,at)<3.4)) continue
      this.pair(col,side,z,rng.pick([-1,1]))
      near += 2
    }
  }
  // The street is new after an arrest or a trip across the map, so two officers can already be standing in view.
  greet(game) {
    const {crowd,rng,island} = this, p = game.player
    if (crowd.people.some(o=>o.duty && !o.down && this.shown(game,o))) return
    this.folk.length = 0
    for (let i=0;i<160;i++) {
      // The sidewalk comes first. Without one ahead they keep watch in the open.
      const walk = i<40, wider = walk ? i/2 : (i-40)/6
      // Off to one side, out of the player's way, and as near as there is room.
      const a = p.a+rng.pick([-1,1])*rng.range(.18,.46), far = rng.range(18,23+wider)
      const z = p.z-Math.cos(a)*far, wide = p.x+Math.sin(a)*far
      const col = avenueAt(wide,z), road = roadX(col,z), side = wide<road ? -1 : 1
      const x = walk ? road+side*LANE : wide, y = island.ground(x,z)
      if (Math.abs(y-p.y)>.3 || onRoad(x,z) || !island.free(x+side*.5,z,.95) || !this.shown(game,{x,y,z})) continue
      if (!this.room(x,z,y) || !this.room(x+side*.98,z,y) || crowd.people.some(o=>dist2(o,{x,z})<3.4)) continue
      this.pair(col,side,z,rng.pick([-1,1]),x)[0].duty.pause = walk ? rng.range(5,10) : 90
      return
    }
  }
  // Whether someone standing here is in plain sight, seen from behind the player.
  shown(game,{x,y,z}) {
    const p = game.player, d = Math.hypot(x-p.x,z-p.z)
    if (d<17 || d>45 || Math.abs(angle(heading(x-p.x,z-p.z)-p.a))>.5) return false
    eye.x = p.x-Math.sin(p.a)*4
    eye.y = p.y+2
    eye.z = p.z+Math.cos(p.a)*4
    const dx = x-eye.x, dy = y+.7-eye.y, dz = z-eye.z, length = Math.hypot(dx,dy,dz)
    ray.x = dx/length
    ray.y = dy/length
    ray.z = dz/length
    return !trace(game,eye,ray,length-.7,{skip:p})
  }
  // Sends two officers on foot once empty patrol cars already fill the street.
  reinforce(game) {
    const {crowd,rng,island} = this, p = game.player, ray = game.arsenal?.ray
    if (crowd.people.filter(o=>o.duty && !o.down && dist2(o,p)<70**2).length>game.stars*2+3) return false
    this.folk.length = 0
    for (let i=0;i<40;i++) {
      const a = rng.range(-Math.PI,Math.PI), far = rng.range(30,49), z = p.z-Math.cos(a)*far
      const wide = p.x+Math.sin(a)*far, col = avenueAt(wide,z), road = roadX(col,z), side = wide<road ? -1 : 1
      const at = {x:!col && wide>road+LANE ? wide : road+side*LANE,z}, d = Math.sqrt(dist2(at,p))
      if (d<28 || d>50 || Math.abs(z)>END || !island.free(at.x+side*.5,z,.95)) continue
      at.y = island.ground(at.x,z)
      if (!this.room(at.x,z,at.y) || !this.room(at.x+side*.98,z,at.y)) continue
      // They come from behind or around a corner, never out of thin air.
      const ahead = ray ? ((at.x-p.x)*ray.x+(z-p.z)*ray.z)/(d*Math.hypot(ray.x,ray.z)||1) : 0
      if (ahead>.4 && this.sees(game,at)) continue
      for (const o of this.pair(col,side,z,1,at.x)) {
        o.a = heading(p.x-o.x,p.z-o.z)
        // A head start on losing track of the player, who is still a long way off.
        Object.assign(o.duty,{state:'chase',foot:true,lost:-7,blind:-7,shout:rng.range(1.5,4)})
      }
      return true
    }
    return false
  }

  update(game,dt) {
    const {player:p} = game, cars = game.traffic?.cars ?? []
    this.stamp++
    this.rest -= dt
    this.hush -= dt
    this.officers.length = this.active.length = this.vehicles.length = this.marching = 0
    this.closest = Infinity
    this.held = false
    for (const car of cars) if (!(car.air>0) && dist2(car,p)<90**2) this.vehicles.push(car)
    if (game.parked) this.vehicles.push(game.parked)
    if (p.id>=0) this.vehicles.push(p)
    for (const o of this.crowd.people) {
      const {duty} = o
      if (!duty) continue
      duty.stamp = this.stamp
      if (o.down) continue
      if (duty.car && (duty.car.wreck || !cars.includes(duty.car))) duty.car = null
      if (o.tumble || o.panic>0 || o.flinch>0) duty.grip = false
      if (o.tumble || o.panic>0) {
        duty.inside = false
        if (duty.state==='exit') duty.state = 'chase'
        if (duty.state==='board') duty.state = 'back'
      }
      if (duty.state!=='beat') this.officers.push(o)
      if (duty.state!=='chase') continue
      this.active.push(o)
      if (duty.foot) this.marching++
      this.closest = Math.min(this.closest,Math.sqrt(dist2(o,p)))
      this.held ||= duty.grip
    }
    for (const car of cars) if (car.police) this.crew(game,car,dt)
    if (p.caught>0) p.caught -= dt
    const yields = this.held && p.id<0 && p.speed<1.2 && !game.arsenal?.armed
    p.surrender = damp(p.surrender||0,yields ? 1 : 0,yields ? 7 : 11,dt)
  }

  // Patrol cars carry two officers. They step out when the player is within reach on foot and return to drive on.
  crew(game,car,dt) {
    car.team ??= this.rng.pick(teams).map(style=>({style}))
    if (car.calm && game.heat>0) car.calm = car.disabled = false
    if (car.crew) {
      for (const o of car.crew) if (o.down) car.team = car.team.filter(seat=>seat!==o.duty.seat)
      car.crew = car.crew.filter(o=>!o.down && o.duty.stamp===this.stamp)
      if (!car.crew.length) {
        car.crew = null
        car.wait = 1.3
        if (!car.team.length) car.empty = car.disabled = true
        else if (car.calm) game.traffic.rejoin(car)
      }
    }
    car.open = damp(car.open||0,car.crew ? 1 : 0,9,dt)
    car.wait = Math.max(0,(car.wait||0)-dt)
    car.still = this.ready(game,car) ? (car.still||0)+dt : 0
    if (car.still>(game.player.id<0 ? .08 : .4)) this.deploy(car)
  }
  ready(game,car) {
    const p = game.player
    if (car.crew || car.calm || car.disabled || car.wait>0 || car.stun>0 || car.fuse>0 || !car.team.length || Math.abs(car.speed)>2.6) return false
    const range = Math.sqrt(dist2(car,curbside(p)))
    return p.id<0 ? range<(car.cut>0 ? 22 : 17) || car.search>3 && range<44 : p.speed<1.4 && range<10
  }
  deploy(car) {
    car.still = car.search = car.cut = 0
    this.folk.length = 0
    const y = this.island.ground(car.x,car.z), crew = []
    for (const [i,seat] of car.team.entries()) {
      const side = i ? 1 : -1, spots = [[side,BACK],[-side,BACK+1.2],[side,BACK+1.2]]
      const spot = spots.find(([s,b])=>{
        const {x,z} = this.door(car,s,b,OUT)
        return this.room(x,z,y,car)
      })
      // Whoever has a wall at the door stays in the car.
      if (!spot) continue
      const [at,back] = spot, o = this.officer(car.x,car.z,car.a,seat.style)
      if (seat.health) o.health = seat.health
      Object.assign(o.duty,{state:'exit',car,seat,side:at,back,inside:true,shout:.5+i*.9})
      crew.push(Object.assign(o,this.door(car,at,back,SEAT)))
    }
    if (crew.length) car.crew = crew
    else car.wait = .6
  }
  door(car,side,back,out) {
    const sin = Math.sin(car.a), cos = Math.cos(car.a)
    return {x:car.x+cos*side*out-sin*back,z:car.z+sin*side*out+cos*back}
  }

  act(game,o,dt) {
    const {duty} = o
    duty.age += dt
    duty.shout -= dt
    o.mode = 'walk'
    if (duty.state==='exit' || duty.state==='board') return this.doorway(game,o,dt)
    if (duty.state==='chase') this.pursue(game,o,dt)
    else if (duty.state==='back') this.retreat(game,o,dt)
    else this.patrol(game,o,dt)
    const chasing = duty.state==='chase'
    o.grab = damp(o.grab||0,chasing && duty.grip ? 1 : 0,9,dt)
    o.halt = damp(o.halt||0,chasing && !duty.grip && o.speed<1 ? 1 : 0,8,dt)
    this.step(o,dt)
  }
  react(duty) {
    this.turnTo(duty,'chase')
    duty.shout = this.rng.range(.3,.9)
  }
  turnTo(duty,state) {
    duty.state = state
    duty.age = duty.lost = duty.blind = duty.look = duty.think = duty.turn = 0
    duty.grip = duty.inside = false
  }
  remove(o) {
    this.crowd.people = this.crowd.people.filter(other=>other!==o)
  }

  // Getting in or out through the open door.
  doorway(game,o,dt) {
    const {duty} = o, {car} = duty, leaving = duty.state==='exit'
    if (!car) return this.turnTo(duty,'chase')
    const t = clamp(duty.age/DOOR), out = leaving ? mix(SEAT,OUT,t) : mix(OUT,SEAT,t)
    const {x,z} = this.door(car,duty.side,duty.back,out), k = leaving ? 1 : clamp(duty.age/.2)
    o.x = mix(o.x,x,k)
    o.z = mix(o.z,z,k)
    o.y = this.island.ground(o.x,o.z)
    o.a = car.a+duty.side*Math.PI/2*(leaving ? 1 : -1)
    o.speed = (OUT-SEAT)/DOOR
    o.phase += dt*9.4
    o.grab = o.halt = 0
    duty.inside = out<1.5
    if (t<1) return
    if (leaving) return this.turnTo(duty,game.heat>0 ? 'chase' : 'back')
    duty.seat.health = o.health
    this.remove(o)
  }

  // Arm's length from someone on foot, or the nearer door of a vehicle.
  goal(o,p) {
    if (p.id<0) return {x:p.x,z:p.z,near:.95}
    const sin = Math.sin(p.a), cos = Math.cos(p.a)
    const side = (o.x-p.x)*cos+(o.z-p.z)*sin<0 ? -1 : 1, out = RIDES[p.id].width/2+.62
    return {x:p.x+cos*side*out-sin*.1,z:p.z+sin*side*out+cos*.1,near:.18}
  }
  // Seconds until this officer and a player on the move would meet.
  meet(o,p) {
    const dx = p.x-o.x, dz = p.z-o.z
    const a = p.speed**2-RUN**2, b = dx*p.vx+dz*p.vz, c = dx*dx+dz*dz, root = b*b-a*c
    const t = root>0 && Math.abs(a)>1 ? (-b-Math.sqrt(root))/a : -1
    return t>0 ? Math.min(t,2.5) : clamp(Math.sqrt(c)/12)
  }
  pursue(game,o,dt) {
    const {duty} = o, p = game.player, foot = p.id<0
    if (game.heat<=0) return this.leave(o)
    const goal = this.goal(o,p), d = Math.hypot(goal.x-o.x,goal.z-o.z)
    if (this.lost(game,o,p,d,dt)) return this.leave(o)
    // Someone in another room is out of reach, and the way there leads through a door.
    const via = doorway(o,p)
    const touching = !via && Math.abs(o.y-p.y)<1.4 && !p.swimming && !(o.flinch>0) && (foot ? d<1.5 : this.overlap(o.x,o.z,p,1)>0)
    if (!foot) duty.grip = touching && p.speed<2.6
    else if (!touching) duty.grip = false
    else if (duty.grip) this.hold(p,duty)
    else if (p.speed<5.2 || this.rest<=0) this.seize(game,p,duty)
    // They take turns shouting.
    if (duty.shout<0 && this.hush<0 && d<27) {
      this.crowd.call(game,o,duty.grip ? 'Hands up!' : this.rng.pick(['Stop!','Freeze!','Police!']))
      duty.shout = this.rng.range(2.4,5)
      this.hush = 1.9
    }
    if (via) return this.move(o,via,Math.hypot(via.x-o.x,via.z-o.z)+1,RUN,0,dt)
    // Late arrivals form a ring instead of crowding in.
    let ahead = 0
    for (const other of this.active) if (other!==o && dist2(other,goal)<d*d) ahead++
    const near = ahead>1 ? goal.near+1.3 : goal.near, want = heading(goal.x-o.x,goal.z-o.z)
    const shore = p.swimming && this.island.ground(o.x+Math.sin(want)*1.3,o.z-Math.cos(want)*1.3)<DEEP
    if (d>near+.1 && !shore) {
      const t = foot && p.speed>2.5 ? this.meet(o,p) : 0
      goal.x += p.vx*t
      goal.z += p.vz*t
      return this.move(o,goal,Math.hypot(goal.x-o.x,goal.z-o.z),RUN,t ? 0 : near,dt)
    }
    o.speed = damp(o.speed,0,12,dt)
    o.a += angle(heading(p.x-o.x,p.z-o.z)-o.a)*(1-Math.exp(-10*dt))
  }
  seize(game,p,duty) {
    // A hand on the shoulder slows anyone down for a moment, even at a sprint.
    if (!this.active.some(o=>o.duty.grip)) {
      p.caught = .7
      game.jolt = Math.max(game.jolt,.09)
      if (!this.hinted) game.notice('Hold Shift and run to break free')
      this.hinted = true
    }
    duty.grip = true
  }
  hold(p,duty) {
    if (!p.hurry) p.caught = .7
    if (p.speed<5.2 || p.caught>0) return
    duty.grip = false
    this.rest = 2.2
  }
  lost(game,o,p,d,dt) {
    const {duty} = o
    // The alarm tells everyone where to look.
    const told = !!game.bank?.alarm && zoneAt(p.x,p.z)>0
    const gone = told ? false : p.id<0 ? d>34 || p.speed>6.4 && d>(duty.car ? 6 : 16) : p.speed>4 && d>5
    duty.lost = gone ? duty.lost+dt : Math.max(0,duty.lost-dt*2)
    if ((duty.look-=dt)<=0) {
      duty.look = .4
      duty.blind = told || d<5 || this.sees(game,o) ? 0 : duty.blind+.4
    }
    return d>52 || duty.blind>7 || duty.lost>(duty.car ? .9 : 2.4)
  }
  leave(o) {
    const {duty} = o
    this.turnTo(duty,duty.car ? 'back' : 'beat')
    if (duty.car) return
    const col = avenueAt(o.x,o.z)
    duty.beat = {col,side:o.x<roadX(col,o.z) ? -1 : 1,dir:Math.cos(o.a)<0 ? 1 : -1}
    duty.pause = this.rng.range(1.5,4)
    duty.look = 4
  }
  retreat(game,o,dt) {
    const {duty} = o, {car} = duty, p = game.player, d = Math.sqrt(dist2(o,p))
    if (!car) return this.leave(o)
    const again = p.id<0 ? d<13 && p.speed<5.5 && !p.swimming : d<8 && p.speed<1.2
    if (game.heat>0 && again && duty.age>1) return this.turnTo(duty,'chase')
    const at = this.door(car,duty.side,duty.back,OUT), left = Math.hypot(at.x-o.x,at.z-o.z)
    // Nobody is around to see how the last ones got back.
    if (d>70 || duty.age>13 && d>32) this.remove(o)
    else if (left<.5) this.turnTo(duty,'board')
    else {
      const via = doorway(o,at), pace = game.heat>0 ? 5.7 : 2.1
      if (via) this.move(o,via,Math.hypot(via.x-o.x,via.z-o.z)+1,pace,0,dt)
      else this.move(o,at,left,pace,.1,dt)
    }
  }

  patrol(game,o,dt) {
    const {duty} = o, {rng} = this, {beat,lead,partner} = duty, p = game.player
    if (game.heat>0 && (duty.look-=dt)<=0) {
      duty.look = .3+rng()*.2
      const range = p.id<0 ? 46 : p.speed<5 ? 26 : 0
      if (dist2(o,p)<range*range && this.sees(game,o)) return this.react(duty)
    }
    const exit = doorway(o,STEPS)
    if (exit) return this.move(o,exit,Math.hypot(exit.x-o.x,exit.z-o.z)+1,2.1,0,dt)
    if (lead && !lead.down && lead.duty.state==='beat' && dist2(o,lead)<30**2) {
      const at = {x:lead.x+beat.side*.98,z:lead.z}, d = Math.hypot(at.x-o.x,at.z-o.z)
      if (lead.duty.pause>0) {
        // Someone may be standing in this officer's place.
        if (d>.35 && !(duty.dir===null && dist2(o,lead)<2.4**2)) return this.move(o,at,d,Math.min(3.2,1.3+d*.9),.05,dt)
        o.speed = damp(o.speed,0,8,dt)
        o.a += angle(heading(lead.x-o.x,lead.z-o.z)-o.a)*(1-Math.exp(-6*dt))
        o.mode = 'pose'
        return
      }
      // Keep pace beside the lead and look far enough ahead to walk around people.
      const sin = Math.sin(lead.a), cos = Math.cos(lead.a), behind = (at.x-o.x)*sin-(at.z-o.z)*cos
      if (d<4) {
        at.x += sin*1.5
        at.z -= cos*1.5
      }
      return this.move(o,at,Math.hypot(at.x-o.x,at.z-o.z),clamp(lead.speed+behind*1.2,.25,3.2),0,dt)
    }
    if (duty.pause>0) {
      duty.pause -= dt
      o.speed = damp(o.speed,0,7,dt)
      const company = partner && !partner.down && dist2(o,partner)<9
      const face = company ? heading(partner.x-o.x,partner.z-o.z) : -beat.side*Math.PI/2
      o.a += angle(face-o.a)*(1-Math.exp(-5*dt))
      o.mode = company ? 'chat' : 'pose'
      return
    }
    if ((duty.change-=dt)<0) {
      duty.change = rng.range(14,32)
      duty.pause = rng.range(4,9)
    }
    // Stay on this block and turn around before the next crossing.
    const ahead = o.z+beat.dir*9, corner = crossAt(ahead)
    if (Math.abs(ahead-corner)<8 && Math.abs(ahead-corner)<Math.abs(o.z-corner) || Math.abs(ahead)>END-9) beat.dir *= -1
    const at = {x:roadX(beat.col,o.z+beat.dir*3.4)+beat.side*LANE,z:o.z+beat.dir*3.4}
    this.move(o,at,Math.hypot(at.x-o.x,at.z-o.z),1.28,0,dt)
  }

  sees(game,o) {
    const p = game.player
    eye.x = o.x
    eye.y = o.y+1.6
    eye.z = o.z
    const dx = p.x-o.x, dy = p.y-o.y-.3, dz = p.z-o.z, d = Math.hypot(dx,dy,dz)
    if (d<1) return true
    ray.x = dx/d
    ray.y = dy/d
    ray.z = dz/d
    return !trace(game,eye,ray,d-.3,{solid:true})
  }
  move(o,to,d,pace,near,dt) {
    const {duty} = o
    if ((duty.think-=dt)<=0) {
      duty.think = .09
      duty.dir = this.clear(o,heading(to.x-o.x,to.z-o.z),d) ?? null
    }
    if (duty.dir===null) {
      o.speed = damp(o.speed,0,9,dt)
      return
    }
    o.a += angle(duty.dir-o.a)*(1-Math.exp(-11*dt))
    const want = Math.min(pace,Math.max(0,d-near)*5+.2)*Math.max(.12,Math.cos(duty.dir-o.a))
    o.speed = damp(o.speed,want,pace>2 ? 7 : 5,dt)
  }
  // The heading closest to `want` with room to move. Officers keep to one side of whatever is in the way until they are past it.
  clear(o,want,d) {
    const {duty,serial} = o, reach = clamp(d,.4,1.35)
    this.folk.length = 0
    for (const other of this.crowd.people) {
      const gap = dist2(other,o)
      // Whoever is already too close only blocks the way toward them.
      if (!other.duty && !other.down && gap<2.2**2) this.folk.push({x:other.x,z:other.z,gap:Math.min(.36,gap)})
    }
    if (this.open(o,want,reach)) {
      duty.turn = 0
      return want
    }
    const first = duty.turn || (serial%2 ? 1 : -1)
    for (const side of [first,-first]) for (const off of [.4,.8,1.2,1.6,2.05,2.5]) {
      if (!this.open(o,want+off*side,1.05)) continue
      duty.turn = side
      return want+off*side
    }
  }
  open(o,a,reach) {
    const sin = Math.sin(a), cos = Math.cos(a)
    for (let t=Math.min(.5,reach);;t=Math.min(t+.5,reach)) {
      if (!this.room(o.x+sin*t,o.z-cos*t,o.y)) return false
      if (t===reach) return true
    }
  }
  room(x,z,from,ignore) {
    const y = this.island.ground(x,z)
    if (y<DEEP || Math.abs(y-from)>RISE || Math.abs(z)>END+4 || x<WEST-8) return false
    for (const obj of this.island.solid.near(x,z,.36,this.nearby)) if (contact(x,z,.31,obj) && !this.climbs(obj,x,z,from)) return false
    for (const car of this.vehicles) if (car!==ignore && this.overlap(x,z,car)) return false
    for (const other of this.folk) if ((x-other.x)**2+(z-other.z)**2<other.gap) return false
    return true
  }
  // A ramp is open from its low end and a wall everywhere else.
  climbs(obj,x,z,from) {
    return obj.kind==='ramp' && this.island.ground(x,z,obj)<from+RISE
  }
  // How far a point is inside a vehicle's outline, open doors included.
  overlap(x,z,car,skin=.3) {
    const dx = x-car.x, dz = z-car.z
    if (Math.abs(dx)>4 || Math.abs(dz)>4) return 0
    const sin = Math.sin(car.a), cos = Math.cos(car.a), {r,offset} = hull(car)
    const ahead = dx*sin-dz*cos, side = Math.abs(dx*cos+dz*sin)
    if (car.open>.5 && ahead>.1 && ahead<.92 && side<2.12) return .001
    return Math.max(0,r+skin-Math.hypot(ahead-clamp(ahead,-offset,offset),side))
  }

  step(o,dt) {
    const {island} = this, {x,z} = o
    if (o.speed>.02) {
      o.phase += dt*(3.4+Math.sqrt(o.speed)*3.7)
      o.x += Math.sin(o.a)*o.speed*dt
      o.z -= Math.cos(o.a)*o.speed*dt
    }
    for (const obj of island.solid.near(o.x,o.z,.36,this.nearby)) {
      const hit = contact(o.x,o.z,.28,obj)
      if (!hit || this.climbs(obj,o.x,o.z,o.y)) continue
      o.x += hit.nx*hit.depth
      o.z += hit.nz*hit.depth
    }
    for (const car of this.vehicles) {
      const depth = this.overlap(o.x,o.z,car,.24)
      if (depth<.01) continue
      const sin = Math.sin(car.a), cos = Math.cos(car.a), {offset} = hull(car)
      const along = clamp((o.x-car.x)*sin-(o.z-car.z)*cos,-offset,offset)
      const dx = o.x-car.x-sin*along, dz = o.z-car.z+cos*along, d = Math.hypot(dx,dz)||1
      o.x += dx/d*depth
      o.z += dz/d*depth
    }
    if (o.duty.state==='chase') for (const other of this.active) {
      if (other===o) continue
      const d = Math.sqrt(dist2(o,other))
      if (d>.8 || d<.001) continue
      o.x += (o.x-other.x)/d*(.8-d)*Math.min(1,dt*7)
      o.z += (o.z-other.z)/d*(.8-d)*Math.min(1,dt*7)
    }
    const y = island.ground(o.x,o.z)
    if (y<DEEP || Math.abs(y-o.y)>RISE) {
      o.x = x
      o.z = z
      o.speed = 0
    } else o.y = y
  }

  // Officers who hear shots or an explosion head for the player without having seen anything.
  alert(at,radius) {
    if (this.crowd.game.job?.grace>0) return
    for (const o of this.crowd.people) {
      if (o.duty?.state==='beat' && !o.down && !o.tumble && dist2(o,at)<Math.min(64,radius)**2) this.react(o.duty)
    }
  }
  // The player got away: whoever is out walks back to the car, and the cars rejoin traffic.
  standDown(game) {
    for (const car of game.traffic.cars) {
      if (!car.police || car.empty || dist2(car,game.player)>70**2) continue
      car.calm = true
      if (!car.crew) game.traffic.rejoin(car)
    }
  }
  // After an arrest everyone who took part has gone.
  dismiss() {
    this.crowd.people = this.crowd.people.filter(o=>!o.duty || o.down || o.duty.state==='beat')
    this.arrived = true
    this.officers.length = this.active.length = 0
    this.held = false
    this.closest = Infinity
  }
}
