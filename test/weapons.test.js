import test from 'node:test'
import assert from 'node:assert/strict'
import { Island, START, DESTINATIONS } from '../src/island.js'
import { Game, STEP } from '../src/drive.js'
import { Traffic } from '../src/traffic.js'
import { Crowd, skeleton } from '../src/crowd.js'
import { Arsenal, WEAPONS } from '../src/weapons.js'
import { trace } from '../src/trace.js'
import { dist2, random } from '../src/math.js'

const [PISTOL,SMG,SHOTGUN,RIFLE,BAZOOKA,BOMB] = [0,1,2,3,4,5]
function city({traffic=true,foot=true}={}) {
  const g = new Game(new Island())
  if (traffic) g.traffic = new Traffic(g)
  g.crowd = new Crowd(g)
  g.arsenal = new Arsenal(g)
  g.events = []
  g.effects = (type,...info)=>g.events.push({type,time:g.time,info})
  g.notes = []
  g.notice = text=>g.notes.push(text)
  if (foot) g.toggleFoot()
  return g
}
function aim(g,target,height=.9) {
  const p = g.player, from = {x:p.x,y:p.y+1.55,z:p.z}
  const d = {x:target.x-from.x,y:(target.y??0)+height-from.y,z:target.z-from.z}
  const size = Math.hypot(d.x,d.y,d.z)
  g.arsenal.look(from,{x:d.x/size,y:d.y/size,z:d.z/size},0)
}
function run(g,seconds,keys={},each) {
  for (let i=0;i<Math.round(seconds/STEP);i++) {
    each?.()
    g.step(STEP,{go:0,turn:0,...keys})
  }
}
const fire = (g,target,seconds=.05,height)=>run(g,seconds,{fire:true},()=>aim(g,target,height))
const wait = (g,target,seconds,height)=>run(g,seconds,{},()=>aim(g,target,height))
const count = (g,type)=>g.events.filter(e=>e.type===type).length
const sky = g=>({x:g.player.x,y:190,z:g.player.z-40})
function park(g,x,z) {
  const car = g.traffic.create({x,z,a:0},0,0xffffff)
  Object.assign(car,{speed:0,vx:0,vz:0,disabled:true})
  return car
}
function quiet(g) {
  g.traffic.cars.length = 0
  g.traffic.manageIn = 999
  g.crowd.people.length = 0
  g.crowd.next = 999
}

test('a shot stops at the first thing in its way',()=>{
  const g = city()
  const {island} = g, house = island.houses.find(h=>h.w && h.h>6 && Math.abs(h.z)<300)
  const wall = trace(g,{x:house.x+house.w/2+3,y:2,z:house.z},{x:-1,y:0,z:0},40)
  assert.equal(wall.kind,'wall')
  assert.ok(Math.abs(wall.t-3)<.01 && wall.nx===1)
  assert.equal(trace(g,{x:house.x+house.w/2+3,y:house.h+1,z:house.z},{x:-1,y:0,z:0},Math.min(6,house.w))?.kind==='wall',false)
  quiet(g)
  g.parked = null
  const ground = trace(g,{x:3,y:1.5,z:57},{x:0,y:-.6,z:-.8},40)
  assert.equal(ground.kind,'ground')
  assert.ok(Math.abs(ground.y)<.03 && ground.ny===1)
  assert.equal(trace(g,{x:140,y:5,z:300},{x:.6,y:-.8,z:0},60).kind,'water')
  assert.equal(trace(g,{x:3,y:1.5,z:57},{x:0,y:1,z:0},300),null)
  const car = park(g,3,40), beyond = g.crowd.person(3,34,0,'pose',1), ahead = g.crowd.person(3,48,0,'pose',2)
  const line = {x:0,y:0,z:-1}, from = {x:3,y:.7,z:57}
  assert.equal(trace(g,from,line,60).obj,ahead)
  ahead.down = true
  const metal = trace(g,from,line,60)
  assert.equal(metal.obj,car)
  assert.ok(Math.abs(metal.z-42.36)<.02 && metal.nz===1)
  assert.equal(trace(g,from,line,60,{skip:car}).obj,beyond)
  assert.equal(trace(g,from,line,20,{solid:true}),null)
})

test('every weapon keeps its own magazine, fire rate and reload',()=>{
  const g = city({traffic:false})
  const expected = [[PISTOL,.15,1],[SMG,.074,8],[SHOTGUN,.7,1],[RIFLE,.106,6],[BAZOOKA,.42,1]]
  for (const [id,rate,burst] of expected) {
    g.arsenal.select(id)
    wait(g,sky(g),.4)
    g.events.length = 0
    fire(g,sky(g),burst>1 ? rate*(burst-.5) : .05)
    const shots = g.events.filter(e=>e.type==='gun' || e.type==='launch')
    assert.ok(Math.abs(shots.length-burst)<=1,`${WEAPONS[id].name}: ${shots.length}`)
    assert.equal(g.arsenal.ammo[id],WEAPONS[id].size-shots.length)
    if (shots.length>1) assert.ok(shots[1].time-shots[0].time>=rate-.001)
  }
  // The empty bazooka reloads on its own. The others keep what was left in them.
  wait(g,sky(g),2.2)
  assert.equal(g.arsenal.ammo[BAZOOKA],1)
  assert.equal(g.arsenal.ammo[SHOTGUN],WEAPONS[SHOTGUN].size-1)
  g.arsenal.select(SHOTGUN)
  g.arsenal.reload()
  assert.ok(g.arsenal.reloading>0)
  fire(g,sky(g),.5)
  assert.equal(g.arsenal.ammo[SHOTGUN],WEAPONS[SHOTGUN].size-1)
  wait(g,sky(g),1.8)
  assert.equal(g.arsenal.ammo[SHOTGUN],WEAPONS[SHOTGUN].size)
  // Changing weapon cancels a reload.
  g.arsenal.ammo[PISTOL] = 3
  g.arsenal.select(PISTOL)
  g.arsenal.reload()
  g.arsenal.select(RIFLE)
  wait(g,sky(g),2)
  assert.equal(g.arsenal.ammo[PISTOL],3)
})

test('drawing, switching and holstering weapons',()=>{
  const g = city(), {arsenal} = g
  assert.equal(arsenal.armed,false)
  run(g,.3,{fire:true,aim:true})
  assert.equal(count(g,'gun'),0)
  arsenal.toggle()
  assert.equal(arsenal.current,PISTOL)
  arsenal.cycle(-1)
  assert.equal(arsenal.current,BOMB)
  arsenal.cycle(-1)
  assert.equal(arsenal.current,BAZOOKA)
  arsenal.cycle(1)
  arsenal.cycle(1)
  assert.equal(arsenal.current,PISTOL)
  arsenal.select(RIFLE)
  arsenal.select(RIFLE)
  assert.equal(arsenal.armed,false)
  arsenal.toggle()
  assert.equal(arsenal.current,RIFLE)
  arsenal.select(9)
  assert.equal(arsenal.current,RIFLE)
  g.change(0)
  assert.equal(arsenal.armed,false)
})

test('two pistol hits put someone down for good; the first one makes them run',()=>{
  const g = city()
  quiet(g)
  const target = g.crowd.person(5,46,0,'pose',1), friend = g.crowd.person(8,46,0,'chat',3), far = g.crowd.person(5,-60,0,'pose',2)
  target.scale = 1
  g.arsenal.select(PISTOL)
  wait(g,target,.4)
  assert.equal(g.arsenal.over,'person')
  assert.equal(g.crowd.contacts(g.player).length,0)
  fire(g,target)
  assert.ok(!target.down && target.flee>0 && target.call.text==='Ouch!')
  assert.equal(g.arsenal.mark.kind,'hit')
  assert.ok(friend.flee>0 && !(far.flee>0))
  assert.equal(g.stars,1)
  wait(g,target,.3)
  fire(g,target)
  assert.ok(target.down)
  assert.equal(g.arsenal.mark.kind,'down')
  assert.equal(g.score,100)
  run(g,6)
  assert.ok(target.tumble && target.tumble.joints.every(p=>p.y<.55),'stays on the ground')
  assert.ok(Math.sqrt(dist2(friend,g.player))>20)
  assert.equal(g.crowd.contacts(g.player).length,0)
  run(g,10)
  assert.ok(!(friend.flee>0) && friend.mode==='walk')
})

test('everyone reacts to being shot in the same way',()=>{
  const g = city()
  for (let style=0;style<16;style++) {
    quiet(g)
    const target = g.crowd.person(5,46,0,'pose',style)
    target.scale = 1
    g.arsenal.current = -1
    g.arsenal.ammo.fill(5)
    g.arsenal.select(PISTOL)
    wait(g,target,.4)
    fire(g,target)
    assert.equal(target.health,48)
    assert.equal(target.call.text,'Ouch!')
    wait(g,target,.35)
    fire(g,target)
    assert.ok(target.down)
  }
})

test('fallen residents stay away until the player has left, then return',()=>{
  const g = city(), maya = g.crowd.people.find(p=>p.resident && p.style===1)
  g.crowd.strike(g,maya,200,{vx:0,vz:-3,speed:3,lift:.15,topple:true})
  run(g,46)
  assert.ok(!g.crowd.people.includes(maya))
  assert.ok(!g.crowd.people.some(p=>p.resident && p.style===1))
  g.travel(DESTINATIONS.find(d=>d.name==='Southport Yard'))
  g.travel(START)
  assert.ok(g.crowd.people.some(p=>p.resident && p.style===1 && !p.down))
  assert.ok(g.crowd.contacts(g.player).length>5)
})

test('a companion runs off when a weapon comes out and shots are fired',()=>{
  const g = city()
  const [person] = g.crowd.contacts(g.player)
  g.crowd.walkWith(g,person)
  assert.equal(g.crowd.companion,person)
  g.arsenal.select(PISTOL)
  assert.equal(g.crowd.companion,null)
  wait(g,sky(g),.3)
  fire(g,sky(g))
  assert.ok(person.flee>0)
})

test('a rocket flies, destroys a car and leaves a wreck that is cleared later',()=>{
  const g = city()
  quiet(g)
  const car = park(g,3.2,28), witness = g.crowd.person(4,15,0,'pose',2)
  g.arsenal.select(BAZOOKA)
  wait(g,car,.4,.6)
  assert.equal(g.arsenal.over,'car')
  fire(g,car,.05,.6)
  assert.equal(g.arsenal.rockets.length,1)
  assert.equal(count(g,'explode'),0)
  run(g,2.5)
  assert.equal(g.arsenal.rockets.length,0)
  assert.ok(car.wreck && car.disabled && !car.police)
  assert.ok(count(g,'explode')>=2)
  assert.ok(Math.abs(car.y)<.1 && car.air===0,'lands again')
  assert.ok(witness.flee>0)
  assert.ok(g.stars>=1 && g.score>=300)
  assert.notEqual(g.nearestRide(),car)
  g.traffic.manageIn = 0
  run(g,50)
  assert.ok(!g.traffic.cars.includes(car))
})

test('a rocket bends after a passing car and still hits it',()=>{
  const g = city()
  quiet(g)
  const car = park(g,-12,20)
  car.disabled = false
  Object.assign(car,{row:20,dir:1,cruise:13,a:Math.PI/2,speed:13})
  g.arsenal.select(BAZOOKA)
  wait(g,car,.4,.6)
  fire(g,car,.05,.6)
  run(g,3)
  assert.ok(car.wreck)
})

test('cars bumper to bumper go up in a chain, and each one only once',()=>{
  const g = city()
  quiet(g)
  const line = [32,26.5,21,15.5].map(z=>park(g,3.2,z))
  g.arsenal.select(BAZOOKA)
  wait(g,line[0],.4,.6)
  fire(g,line[0],.05,.6)
  run(g,5)
  assert.ok(line.every(car=>car.wreck))
  assert.equal(count(g,'explode'),5)
})

test('bullets wear a car down until it catches fire and explodes',()=>{
  const g = city()
  quiet(g)
  const car = park(g,3.2,40)
  g.arsenal.select(RIFLE)
  wait(g,car,.4,.6)
  fire(g,car,.6,.6)
  assert.ok(car.damage>30 && car.damage<100 && !car.fuse)
  fire(g,car,.8,.6)
  assert.ok(car.fuse>0)
  assert.equal(count(g,'fire'),1)
  run(g,3)
  assert.ok(car.wreck)
})

test('the player can lose a parked ride, and gets a new one from the menu',()=>{
  const g = city(), mine = g.parked
  g.player.x += 7
  assert.ok(mine)
  g.arsenal.select(BAZOOKA)
  wait(g,mine,.4,.6)
  fire(g,mine,.05,.6)
  run(g,3)
  assert.ok(mine.wreck && g.parked===null)
  assert.ok(g.traffic.cars.includes(mine))
  assert.ok(g.notes.some(n=>n.startsWith('Your ride blew up')))
  g.arsenal.holster()
  g.change(2)
  assert.equal(g.player.id,2)
  run(g,1,{go:1})
  assert.ok(g.player.speed>5)
})

test('buildings shelter people from a blast; open ground does not',()=>{
  const g = city()
  quiet(g)
  const house = g.island.houses.find(h=>h.w && h.h>6 && Math.abs(h.z)<300)
  const side = house.x+house.w/2, z = house.z+house.d/2-1
  const open = g.crowd.person(side+4,z,0,'pose',1), behind = g.crowd.person(side+.8,house.z+house.d/2+1.5,0,'pose',2)
  g.arsenal.explode(side+.6,1,z-3.2)
  assert.ok(open.down || open.tumble)
  const inside = g.crowd.person(side-3,z-3.2,0,'pose',3)
  g.arsenal.explode(side+.6,1,z-3.2)
  assert.ok(!inside.down && !inside.tumble)
  assert.ok(behind)
})

test('a blast throws the player without hurting them',()=>{
  const g = city()
  quiet(g)
  const {x,z} = g.player
  g.arsenal.explode(x+2,.5,z)
  run(g,.2)
  assert.ok(g.player.y>.4 && g.player.x<x)
  run(g,2)
  assert.ok(g.player.grounded && Number.isFinite(g.player.x))
})

test('small weapons work from a vehicle; long ones step out first when it is slow enough',()=>{
  const g = city({foot:false})
  g.arsenal.select(PISTOL)
  assert.ok(g.arsenal.armed && g.player.id===0)
  const mark = {x:g.player.x+20,z:g.player.z-4}
  run(g,1.2,{go:1},()=>aim(g,mark))
  fire(g,mark)
  assert.equal(count(g,'gun'),1)
  g.arsenal.cycle(1)
  assert.equal(g.arsenal.current,SMG)
  // The long guns are skipped in a ride. The sticky bombs are not.
  g.arsenal.cycle(1)
  assert.equal(g.arsenal.current,BOMB)
  g.arsenal.cycle(1)
  assert.equal(g.arsenal.current,PISTOL)
  g.arsenal.holster()
  assert.ok(g.player.speed>9)
  g.arsenal.select(BAZOOKA)
  assert.equal(g.arsenal.armed,false)
  assert.match(g.notes.at(-1),/Slow down/)
  run(g,1.4,{hand:true})
  g.arsenal.select(BAZOOKA)
  assert.equal(g.player.id,-1)
  assert.ok(g.parked && g.arsenal.current===BAZOOKA)
  g.toggleFoot()
  assert.equal(g.arsenal.armed,false)
})

test('shots pass the shooter’s own ride, and explosions damage it without destroying it',()=>{
  const g = city({foot:false})
  quiet(g)
  g.arsenal.select(SMG)
  const ground = {x:g.player.x,z:g.player.z-6}
  wait(g,ground,.3,0)
  fire(g,ground,1,0)
  assert.equal(g.player.damage,0)
  g.arsenal.explode(g.player.x+3,.5,g.player.z)
  assert.ok(g.player.damage>0 && !g.player.wreck)
  for (let i=0;i<6;i++) g.arsenal.explode(g.player.x+3,.5,g.player.z)
  run(g,3)
  assert.ok(g.player.damage===100 && !g.player.wreck)
  g.repair()
  assert.equal(g.player.damage,0)
})

test('aiming steadies a weapon, bursts and running loosen it',()=>{
  const g = city()
  g.arsenal.select(RIFLE)
  wait(g,sky(g),.4)
  const hip = g.arsenal.spread
  run(g,.3,{aim:true},()=>aim(g,sky(g)))
  assert.ok(g.arsenal.spread<hip*.6)
  wait(g,sky(g),.1)
  assert.equal(g.arsenal.spread,hip)
  fire(g,sky(g),1)
  assert.ok(g.arsenal.spread>hip*1.3)
  wait(g,sky(g),1)
  assert.equal(g.arsenal.spread,hip)
  run(g,2,{go:1,boost:true,view:0},()=>aim(g,sky(g)))
  assert.ok(g.arsenal.spread>hip*1.5)
})

test('an arrest takes longer while shots are being fired, but still happens',()=>{
  const arrest = shooting=>{
    const g = city()
    quiet(g)
    g.arsenal.select(SMG)
    Object.assign(g.traffic.create({x:g.player.x+4.6,z:g.player.z,a:0},1,0,true),{speed:0,vx:0,vz:0,disabled:true})
    g.report(2)
    let seconds = 0
    while (g.arsenal.armed && seconds<30) {
      run(g,.5,{fire:shooting},()=>aim(g,sky(g)))
      seconds += .5
    }
    return seconds
  }
  const still = arrest(false), shooting = arrest(true)
  assert.ok(still>3 && still<6,`${still}`)
  assert.ok(shooting>still*2 && shooting<20,`${shooting}`)
})

test('weapons are put away in the water and after an arrest',()=>{
  const g = city()
  g.arsenal.select(RIFLE)
  g.travel(DESTINATIONS.find(d=>d.name==='Laguna Pools'))
  assert.equal(g.arsenal.current,RIFLE)
  run(g,2.5,{go:1,view:0})
  assert.ok(g.player.swimming && !g.arsenal.armed)
  g.arsenal.select(PISTOL)
  assert.equal(g.arsenal.armed,false)
  const other = city()
  other.arsenal.select(PISTOL)
  other.arsenal.ammo[PISTOL] = 2
  other.report(1.2)
  run(other,14)
  assert.equal(other.stars,0)
  assert.equal(other.arsenal.armed,false)
  assert.equal(other.arsenal.ammo[PISTOL],WEAPONS[PISTOL].size)
})

test('the body turns to face the target while legs keep their own direction',()=>{
  const g = city()
  quiet(g)
  g.arsenal.select(RIFLE)
  const mark = {x:g.player.x+30,z:g.player.z}
  run(g,1,{go:1,view:0,aim:true},()=>aim(g,mark))
  assert.ok(Math.abs(g.player.a-Math.PI/2)<.2)
  assert.ok(g.player.vz<-2.5 && g.player.speed<3.1)
  run(g,3,{go:1,view:0,boost:true},()=>aim(g,mark))
  assert.ok(Math.abs(g.player.a)<.1 && g.player.speed>8)
})

test('hands stay on the weapon and arms keep their length in every pose',()=>{
  const g = city(), {hold} = g.arsenal
  for (const [id,weapon] of WEAPONS.entries()) for (const ready of [0,.5,1]) for (const pitch of [-.9,0,.7]) for (const reload of [0,.5]) {
    Object.assign(hold,{id,ready,rise:1,yaw:.4,pitch,kick:.3,reload})
    const joints = skeleton({x:4,y:0,z:9,a:.4,speed:3,phase:1,style:9,hold,twist:weapon.twist*ready},1)
    assert.ok(joints.every(p=>Number.isFinite(p.x+p.y+p.z)))
    for (const [shoulder,elbow,hand] of [[6,7,8],[12,13,14]]) {
      const upper = joints[shoulder].distanceTo(joints[elbow]), lower = joints[elbow].distanceTo(joints[hand])
      assert.ok(upper<.31 && lower<.29 && upper>.2 && lower>.15,`${weapon.name} ready ${ready} pitch ${pitch} reload ${reload}: ${upper.toFixed(3)} ${lower.toFixed(3)}`)
    }
  }
})

test('the game plays as before without an arsenal',()=>{
  const g = new Game(new Island())
  g.traffic = new Traffic(g)
  g.crowd = new Crowd(g)
  const notes = []
  g.notice = text=>notes.push(text)
  for (let i=0;i<200;i++) g.step(STEP,{go:1,turn:0,fire:true,aim:true})
  g.travel(START)
  g.toggleFoot()
  assert.equal(notes.at(-1),'On foot')
  g.step(STEP,{go:1,turn:0,fire:true,aim:true})
  assert.ok(g.crowd.contacts(g.player).length>0)
})

test('ten minutes of random play never produces a broken state',()=>{
  const g = city(), rng = random(77)
  const keys = {go:0,turn:0}
  for (let i=0;i<600/STEP;i++) {
    if (i%40===0) Object.assign(keys,{go:rng.pick([-1,0,1,1]),turn:rng.pick([-1,0,0,1]),boost:rng()<.3,hand:rng()<.1,
      fire:rng()<.6,aim:rng()<.4,view:rng()*6.28})
    if (i%150===0) {
      const near = rng.pick(g.crowd.people) || sky(g)
      g.goal = rng()<.5 ? near : rng.pick(g.traffic.cars) || near
      const act = rng()
      if (act<.35) g.arsenal.select(Math.floor(rng()*6))
      else if (act<.45) g.arsenal.cycle(rng()<.5 ? 1 : -1)
      else if (act<.5) g.arsenal.toggle()
      else if (act<.62) g.toggleFoot()
      else if (act<.68) g.change(Math.floor(rng()*5))
      else if (act<.72) g.repair()
      else if (act<.76) g.travel(rng.pick(DESTINATIONS))
      else if (act<.8) g.jump()
      else if (act<.84) g.arsenal.reload()
      else if (act<.86) g.crowd.wave(g)
      else if (act<.94) g.arsenal.detonate()
    }
    if (i%6===0 && g.goal) aim(g,g.goal,rng.range(-.2,1.4))
    g.step(STEP,keys)
    if (i%30) continue
    const p = g.player
    assert.ok(Number.isFinite(p.x+p.y+p.z+p.vx+p.vy+p.vz+p.a+p.damage),`player at ${i}`)
    assert.ok(g.traffic.cars.every(c=>Number.isFinite(c.x+c.y+c.z+c.a+c.speed+c.roll+c.pitch)),`car at ${i}`)
    assert.ok(g.crowd.people.every(c=>Number.isFinite(c.x+c.y+c.z+c.a+c.speed)),`person at ${i}`)
    assert.ok(g.traffic.cars.length<60 && g.crowd.people.length<190 && g.arsenal.rockets.length<9)
    assert.equal(g.traffic.cars.filter(c=>c===p).length,0)
    assert.ok(g.heat>=0 && g.heat<=5)
  }
  assert.ok(g.score>5000)
})
