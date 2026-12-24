import test from 'node:test'
import assert from 'node:assert/strict'
import { Island, DESTINATIONS, contact, roadX, shore } from '../src/island.js'
import { Game, STEP } from '../src/drive.js'
import { Traffic } from '../src/traffic.js'
import { Crowd, skeleton } from '../src/crowd.js'
import { Arsenal } from '../src/weapons.js'
import { OFFICER } from '../src/police.js'
import { Conversation, intent, nameOf } from '../src/conversation.js'
import { dist2 } from '../src/math.js'

function city({foot=true,beat=true,at}={}) {
  const g = new Game(new Island())
  g.traffic = new Traffic(g)
  g.crowd = new Crowd(g)
  g.arsenal = new Arsenal(g)
  g.notes = []
  g.notice = text=>g.notes.push(text)
  if (foot) g.toggleFoot()
  if (at) Object.assign(g.player,at,{y:g.island.ground(at.x,at.z)})
  if (!beat) g.crowd.people = g.crowd.people.filter(o=>!o.duty)
  return g
}
const officers = g=>g.crowd.people.filter(o=>o.duty && !o.down)
const chasing = g=>officers(g).filter(o=>o.duty.state==='chase')
const patrols = g=>g.traffic.cars.filter(c=>c.police)
const busted = g=>g.notes.some(n=>String(n).startsWith('Busted'))
// Steps until `done` returns something and reports how long that took.
function until(g,seconds,keys,done) {
  for (let i=0;i<seconds/STEP;i++) {
    g.step(STEP,{go:0,turn:0,...(typeof keys==='function' ? keys() : keys)})
    if (done()) return (i+1)*STEP
  }
  assert.fail(`nothing happened in ${seconds} s: ${done}`)
}
const run = (g,seconds,keys,each=()=>{})=>{
  for (let i=0;i<seconds/STEP;i++) {
    g.step(STEP,{go:0,turn:0,...(typeof keys==='function' ? keys() : keys)})
    each()
  }
}

test('two officers get out of a patrol car, catch a player on foot and arrest them',()=>{
  const g = city({beat:false})
  g.arsenal.ammo[0] = 3
  g.report(1)
  assert.ok(g.crowd.contacts(g.player).length>0)
  until(g,12,{},()=>chasing(g).length===2)
  run(g,.05,{})
  assert.equal(g.crowd.contacts(g.player).length,0,'no small talk during a chase')
  const [car] = patrols(g), [a,b] = officers(g)
  assert.ok(a.style>=OFFICER && b.style>=OFFICER && a.duty.side!==b.duty.side,'one on each side of the car')
  assert.ok(car.open>.5 && Math.abs(car.speed)<.5,'the car waits with open doors')
  until(g,8,{},()=>g.crowd.police.held)
  until(g,2,{},()=>g.player.surrender>.98)
  const hands = skeleton({...g.player,style:9},g.time)
  assert.ok(hands[8].y>hands[2].y && hands[14].y>hands[2].y,'hands go up')
  until(g,6,{},()=>busted(g))
  assert.equal(g.stars,0)
  assert.equal(g.arrested,g.time)
  assert.equal(g.arsenal.ammo[0],15)
  assert.deepEqual([patrols(g).length,g.crowd.police.officers.length],[0,0])
  run(g,3,{})
  assert.ok(officers(g).every(o=>o.duty.state==='beat'))
})

test('a sprint breaks an officer’s grip, a walk does not',()=>{
  for (const boost of [false,true]) {
    const g = city({beat:false})
    g.report(1)
    until(g,20,{},()=>g.crowd.police.held)
    assert.ok(g.notes.includes('Hold Shift and run to break free'))
    let free = false
    run(g,2.5,{go:1,boost,view:Math.PI},()=>{ free ||= !g.crowd.police.held && !busted(g) && g.player.speed>5.2 })
    assert.equal(free,boost)
  }
})

test('officers who lose the player walk back to the car and drive on',()=>{
  const g = city({beat:false})
  g.report(.9)
  until(g,14,{},()=>chasing(g).length===2)
  const [car] = patrols(g)
  until(g,40,()=>({go:1,boost:true,view:0}),()=>chasing(g).length===0)
  assert.ok(officers(g).some(o=>o.duty.car===car && o.duty.state!=='chase'))
  g.heat = 0
  g.crowd.police.standDown(g)
  Object.assign(g.player,{x:car.x+22,z:car.z,vx:0,vz:0,speed:0})
  g.player.y = g.island.ground(g.player.x,g.player.z)
  until(g,45,{},()=>!car.crew)
  assert.equal(car.team.length,2)
  assert.ok(!officers(g).some(o=>o.duty.car===car))
  run(g,4,{})
  assert.ok(car.calm && !(car.open>.12))
})

test('officers patrol in pairs, ignore a peaceful player and step in after a crime',()=>{
  const g = city()
  const [a,b] = officers(g)
  assert.equal(b.duty.lead,a)
  g.traffic.cars.length = 0
  g.traffic.manageIn = 999
  let walked = 0
  run(g,60,{},()=>{ if (a.speed>.5) walked += a.speed*STEP })
  assert.ok(walked>25,`${walked}`)
  assert.ok(dist2(a,b)<3**2,'side by side')
  assert.ok(officers(g).length>=4 && officers(g).every(o=>o.duty.state==='beat'))
  assert.equal(busted(g),false)
  // They never leave the sidewalk or end up inside something.
  for (const o of officers(g)) {
    assert.ok(Math.abs(Math.abs(o.x-roadX(o.duty.beat.col,o.z))-9.9)<2)
    assert.ok(!g.island.solid.near(o.x,o.z,.3).some(obj=>contact(o.x,o.z,.2,obj)))
  }
  Object.assign(g.player,{x:a.x,z:a.z+12})
  g.report(.5)
  until(g,2,{},()=>a.duty.state==='chase' && b.duty.state==='chase')
  until(g,12,{},()=>busted(g))
})

test('two officers are in plain sight after a trip across the map or an arrest, never after a repair',()=>{
  const g = city(), {police} = g.crowd
  const shown = ()=>officers(g).filter(o=>police.shown(g,o))
  for (const place of DESTINATIONS.slice(1)) {
    g.travel(place,place.name)
    run(g,.1,{})
    const [one] = shown()
    assert.ok(one && dist2(one,g.player)<45**2,place.name)
    // A pair without a sidewalk nearby stays put for a while, then finds one.
    const post = one.duty.lead ?? one
    if (Math.abs(Math.abs(post.x-roadX(post.duty.beat.col,post.z))-9.45)<1) continue
    assert.ok(post.duty.pause>60,place.name)
    if (place.type!=='wheel') continue
    post.duty.pause = 0
    run(g,75,{})
    assert.ok(Math.abs(Math.abs(post.x-roadX(post.duty.beat.col,post.z))-9.45)<2.5,`${post.x}, ${post.z}`)
  }
  g.crowd.people = g.crowd.people.filter(o=>!o.duty)
  g.repair()
  run(g,.1,{})
  assert.equal(shown().length,0)
  g.report(1)
  until(g,30,{},()=>busted(g))
  run(g,.1,{})
  assert.ok(shown().length>0)
})

test('an officer who is hit goes down like anyone else, gets up and carries on',()=>{
  const g = city({beat:false})
  g.traffic.cars.length = 0
  g.traffic.manageIn = 999
  const [o] = g.crowd.police.pair(0,1,g.player.z-14,1), from = {vx:0,vz:-4,speed:4,lift:.15}
  g.crowd.strike(g,o,30,from)
  assert.deepEqual([o.call.text,o.health,o.flinch],['Ouch!',70,1])
  g.crowd.alarm(g,g.player,40,6)
  assert.ok(!(o.flee>0) && o.duty.state==='chase','holds their ground')
  g.crowd.strike(g,o,20,{...from,blast:true})
  assert.ok(o.tumble)
  g.heat = 1
  until(g,8,{},()=>!o.tumble)
  assert.ok(!(o.panic>0) && !o.down)
  until(g,12,{},()=>{
    g.pin = 0
    return o.duty.grip
  })
  g.crowd.strike(g,o,60,from)
  assert.ok(o.down)
  run(g,.1,{})
  assert.ok(!g.crowd.police.officers.includes(o))
})

test('officers stop at deep water, and the player can wait them out',()=>{
  const g = city({at:{x:shore(20)+18,z:20}})
  g.report(.9)
  let deepest = 0
  const time = until(g,60,{},()=>{
    for (const o of officers(g)) if (!o.duty.inside) deepest = Math.min(deepest,o.y)
    return g.stars===0
  })
  assert.ok(time>8 && !busted(g))
  assert.ok(g.player.swimming && deepest>-1.36,`${deepest}`)
  assert.equal(g.notes.at(-1),'Pursuit escaped')
})

test('a stopped driver is arrested at the door; driving off shakes the officers',()=>{
  const g = city({foot:false,beat:false})
  g.report(1)
  until(g,14,{},()=>g.crowd.police.held)
  assert.equal(g.player.id,0)
  until(g,3,{go:-1},()=>g.player.speed>4)
  assert.equal(g.crowd.police.held,false)
  const other = city({foot:false,beat:false})
  other.report(1)
  until(other,14,{},()=>busted(other))
  assert.equal(other.player.id,0)
})

test('empty patrol cars do not pile up; more officers come on foot instead',()=>{
  const g = city({beat:false})
  let most = 0, marched = 0
  const seen = new Set()
  run(g,75,{},()=>{
    g.heat = 4
    g.pin = 0
    most = Math.max(most,g.traffic.cars.filter(c=>c.empty).length)
    for (const o of chasing(g)) {
      if (o.duty.foot && !seen.has(o)) {
        seen.add(o)
        marched++
        assert.ok(dist2(o,g.player)>27**2,'they arrive from a distance')
      }
      // Whoever comes close is taken out of the game at once.
      if (dist2(o,g.player)<9**2) g.crowd.strike(g,o,200,{vx:0,vz:-3,speed:3,lift:.15,topple:true})
    }
  })
  assert.ok(most>=3 && most<=5,`${most}`)
  assert.ok(marched>=6,`${marched}`)
  assert.ok(g.traffic.cars.length<60 && g.crowd.people.length<190)
})

test('an officer on the beat can be talked to and stays professional',()=>{
  const g = city({at:{x:-9.45,z:47}})
  const [officer] = g.crowd.contacts(g.player)
  assert.ok(officer.duty)
  assert.match(nameOf(officer),/^Officer [A-Z]/)
  const memory = {}, c = new Conversation(officer,memory), say = s=>c.reply(intent(s),g)
  assert.ok(c.greeting.includes(nameOf(officer)))
  for (const s of ['You’re cute','Can I kiss you?','Let’s dance','Walk with me']) {
    const answer = say(s)
    assert.ok(answer.line && !answer.action,s)
  }
  assert.ok(!memory.mutual && !c.offered)
  assert.match(say('Any trouble today?').line,/Quiet so far/)
  assert.match(say('Where should I go?').line,/\w/)
  say('Pin it')
  assert.ok(DESTINATIONS.includes(g.waypoint))
  assert.equal(say('Bye').action,'leave')
  g.report(1)
  run(g,1,{})
  assert.ok(!g.crowd.contacts(g.player).some(o=>o.duty),'not while they are after the player')
})
