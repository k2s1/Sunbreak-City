import test from 'node:test'
import assert from 'node:assert/strict'
import { Island, START, DESTINATIONS, END, onRoad } from '../src/island.js'
import { Game, RIDES, STEP, makeVehicle } from '../src/drive.js'
import { Traffic } from '../src/traffic.js'
import { Crowd, skeleton } from '../src/crowd.js'

const advance = (game, seconds, keys = {}) => {
  const input = { go:0, turn:0, ...keys }
  for (let i=0;i<Math.round(seconds/STEP);i++) game.step(STEP,input)
}
const game = () => new Game(new Island())
const stop = name => DESTINATIONS.find(place=>place.name===name)

test('free roam starts on a clear road; every map stop is accessible without rebuilding the island',()=>{
  const g=game()
  g.traffic=new Traffic(g)
  g.crowd=new Crowd(g)
  const world=g.island
  assert.ok(2*END>=4000 && world.houses.length>1000)
  assert.ok(world.pools.length && world.parks.length && world.yards.length && world.ramps.length)
  assert.ok(g.traffic.cars.length && g.crowd.people.length>100)
  advance(g,5)
  assert.equal(g.player.x,START.x)
  assert.equal(g.player.z,START.z)
  assert.equal(g.stars,0)
  for (const point of DESTINATIONS) {
    assert.ok(world.free(point.x,point.z,2.1),point.name)
    g.travel(point, point.name)
    advance(g,.5)
    assert.equal(g.island,world)
    assert.equal(g.player.damage,0)
    assert.ok(Number.isFinite(g.player.y))
  }
})

test('each vehicle can accelerate, reverse, steer and swap in motion',()=>{
  const g=game()
  assert.deepEqual(RIDES.map(r=>r.type),['Sports car','SUV','Motorcycle','Bicycle','Scooter'])
  for (let id=0;id<5;id++) {
    g.travel(START)
    g.change(id)
    advance(g,1.22,{go:1})
    assert.ok(g.player.speed>4 && g.player.z<START.z)
    advance(g,.25,{go:1,turn:1})
    const before=g.player
    assert.ok(before.a>0)
    if (id>=2) assert.ok(before.roll<0)
    g.change((id+1)%5)
    assert.equal(g.player.x,before.x)
    assert.equal(g.player.vz,before.vz)
    g.travel(START)
    advance(g,1.2,{go:-1})
    assert.ok(g.player.z>START.z && g.player.gear<0)
  }
})

test('boost, lateral slip, handbrake, jump and repair',()=>{
  const g=game()
  advance(g,1.5,{go:1,boost:true})
  assert.ok(g.player.nitro<.8)
  advance(g,.34,{go:1,turn:1,hand:true})
  assert.ok(g.player.drift && g.player.slip>3)
  g.jump()
  advance(g,.18)
  assert.ok(!g.player.grounded && g.player.y>.35)
  g.repair()
  assert.ok(g.player.grounded && onRoad(g.player.x,g.player.z))
  assert.equal(g.player.nitro,1)
})

test('crash course launches from the low side, lands and shatters a barrier',()=>{
  const g=game()
  const events=[]
  g.effects=name=>events.push(name)
  g.travel(stop('Crash Course'))
  advance(g,3.22,{go:1})
  assert.ok(g.player.y>6 && !g.player.grounded)
  advance(g,1.6,{go:1})
  assert.ok(g.player.grounded && events.includes('land') && events.includes('break'))
  assert.ok(g.score>0 && g.stars>0)
  const broken=g.recover[0].obj
  assert.equal(broken.broken,true)
  g.travel(START)
  advance(g,74)
  assert.equal(broken.broken,false)
})

test('the vertical side of a ramp causes damage rather than lifting the car through the deck',()=>{
  const g=game()
  g.travel({x:-53,z:210,a:Math.PI})
  advance(g,1.4,{go:1})
  assert.ok(g.player.y<.3 && g.player.z<216.5)
  assert.ok(g.player.damage>0)
  g.repair()
  assert.equal(g.player.damage,0)
})

test('a parked ride can be re-entered, and the resort pool supports swimming and auto-rescue',()=>{
  const g=game()
  g.change(1)
  g.toggleFoot()
  assert.equal(g.player.id,-1)
  assert.equal(g.nearestRide(),g.parked)
  g.toggleFoot()
  assert.equal(g.player.id,1)
  g.travel(stop('Laguna Pools'))
  g.toggleFoot()
  advance(g,2.5,{go:1,view:0})
  assert.ok(g.player.swimming && g.player.y<0)
  g.change(2)
  advance(g,2)
  assert.ok(onRoad(g.player.x,g.player.z) && !g.player.wet)
})

test('approaching traffic triggers evasion; a close impact tumbles and recovers',()=>{
  const g=game()
  const crowd=g.crowd=new Crowd(g)
  const [a,b,c]=crowd.people
  assert.deepEqual([a.style,b.style,c.style],[0,1,2])
  const car={...g.player,x:a.x,z:a.z+5,vz:-12,speed:12}
  crowd.react(g,a,car)
  assert.ok(a.panic>0)
  car.x=b.x
  car.z=b.z+.5
  crowd.react(g,b,car)
  assert.ok(b.tumble)
  advance(g,.27)
  assert.ok(a.hop>.4)
  assert.ok(b.tumble.joints.every(p=>Number.isFinite(p.x+p.y+p.z)))
  advance(g,3.1)
  assert.equal(b.tumble,null)
  assert.ok(skeleton(b,g.time)[2].y>b.y+1.4)
})

test('traffic collisions start chases, and a stopped player is released after a police stop',()=>{
  const g=game()
  g.traffic=new Traffic(g)
  advance(g,5.7,{go:1})
  assert.ok(g.player.damage>0 && g.stars>0)
  assert.ok(g.traffic.cars.some(car=>car.police))
  const parked=game()
  parked.traffic=new Traffic(parked)
  parked.award('Impact',80,1.3)
  advance(parked,3)
  assert.ok(parked.traffic.cars.some(car=>car.police))
  advance(parked,8)
  assert.equal(parked.stars,0)
  assert.ok(parked.player.speed<1 && parked.player.damage===0)
})

test('a traffic car that clips you on foot is a shove, not a crash you caused',()=>{
  // Walking from the car to the pier, a passing car brushes the player: no heat, no chaos, just pushed.
  const g=game()
  g.traffic=new Traffic(g)
  g.toggleFoot()
  const p=g.player
  const car=makeVehicle(1,{x:p.x+1.5,z:p.z,a:Math.PI/2})
  car.vx=-18
  g.traffic.collide(g,p,car)
  assert.equal(g.heat,0)
  assert.equal(g.score,0)
  assert.ok(p.vx<-4,'the player is still shoved')
  // In a ride, the same knock is a crash and counts as reckless driving.
  const h=game()
  h.traffic=new Traffic(h)
  const ride=h.player, other=makeVehicle(1,{x:ride.x,z:ride.z-1.8,a:0})
  other.vz=18
  h.traffic.collide(h,ride,other)
  assert.ok(h.heat>.5 && h.score>0)
})

test('day rolls into night, the clock can be held and rain fades in and clears',()=>{
  const g=game()
  g.hour=17.98
  advance(g,3)
  assert.ok(g.hour>18)
  g.clock=false
  const hour=g.hour
  g.weather='Rain'
  advance(g,6)
  assert.ok(g.rain>.95)
  g.weather='Clear'
  advance(g,6)
  assert.ok(g.rain<.05)
  assert.equal(g.hour,hour)
})
