import test from 'node:test'
import assert from 'node:assert/strict'
import { Island, BLOCK, COLS, roadX } from '../src/island.js'
import { Game, STEP } from '../src/drive.js'
import { Traffic } from '../src/traffic.js'
import { Crowd } from '../src/crowd.js'
import { Arsenal, BOMB, MOST, WEAPONS } from '../src/weapons.js'
import { BANK, Bank, STACKS, zoneAt, ceilingAt } from '../src/bank.js'
import { Heist, DROP, MEET, TOTAL } from '../src/heist.js'
import { route, distance } from '../src/route.js'
import { heading, dist2 } from '../src/math.js'

function city() {
  const g = new Game(new Island())
  g.traffic = new Traffic(g)
  g.crowd = new Crowd(g)
  g.arsenal = new Arsenal(g)
  g.bank = new Bank(g)
  g.job = new Heist(g)
  g.events = []
  g.effects = (type,...info)=>g.events.push({type,time:g.time,info})
  g.notes = []
  g.notice = text=>g.notes.push(text)
  g.toggleFoot()
  return g
}
const still = {go:0,turn:0,hand:false,boost:false,fire:false,aim:false,use:false}
const run = (g,seconds,keys={},each)=>{
  for (let i=0;i<Math.round(seconds/STEP);i++) {
    each?.()
    g.step(STEP,{...still,...keys})
  }
}
function aim(g,target,height=0) {
  const p = g.player, from = {x:p.x,y:p.y+1.55,z:p.z}
  const d = {x:target.x-from.x,y:(target.y??0)+height-from.y,z:target.z-from.z}
  const size = Math.hypot(d.x,d.y,d.z)
  g.arsenal.look(from,{x:d.x/size,y:d.y/size,z:d.z/size},0)
}
function walk(g,to,near=.5,limit=30,use=false) {
  let t = 0
  while (dist2(g.player,to)>near*near && t<limit) {
    const p = g.player
    g.step(STEP,{...still,go:1,view:heading(to.x-p.x,to.z-p.z),use})
    t += STEP
  }
  return t
}
// Stands the player in the lobby, in front of the counters.
const intoBank = g=>{
  g.travel({x:-606,z:-48,a:-Math.PI/2},'')
  run(g,.2)
  walk(g,{x:-619.5,z:-48},.6,8)
}
function quiet(g) {
  g.traffic.cars.length = 0
  g.traffic.manageIn = 999
  g.traffic.populate = ()=>{}
  g.crowd.people.length = 0
  g.crowd.next = 999
  g.crowd.police.staff = ()=>{}
}

test('the bank is a real place: lobby, counters, closed vault, ceilings',()=>{
  const g = city()
  assert.ok(!g.island.houses.some(o=>Math.abs(o.x-BANK.x)<16 && Math.abs(o.z-BANK.z)<22),'plot cleared')
  intoBank(g)
  assert.equal(g.bank.zone(),1)
  assert.equal(zoneAt(g.player.x,g.player.z),1)
  // The counter really blocks, and every room has its ceiling.
  walk(g,{x:-626,z:-59},.8,3)
  assert.ok(g.player.z>-58.5,'counter in the way')
  assert.equal(ceilingAt(g.player.x,g.player.z),BANK.ceiling)
  assert.equal(ceilingAt(-640,-48),BANK.low)
  assert.equal(ceilingAt(-606,-48),Infinity)
  // The closed vault stops anyone from walking in; open, it lets them through.
  walk(g,{x:-640,z:-48},.5,6)
  assert.ok(g.player.x>BANK.back,'vault shut')
  g.bank.setDoor(true)
  walk(g,{x:-640,z:-48},.8,6)
  assert.equal(g.bank.zone(),2)
})

test('staff put their hands up, never run, and survive a blast at the vault',()=>{
  const g = city()
  intoBank(g)
  run(g,.5)
  assert.equal(g.bank.staff.length,9)
  g.arsenal.select(0)
  run(g,1.2)
  for (const o of g.bank.staff) {
    assert.ok(o.hostage,'hands up')
    assert.ok(!(o.flee>0),'nobody runs')
  }
  assert.ok(g.bank.staff.every(o=>!o.down),'everyone unhurt')
  // A blast right at the door frightens but does not kill, and the door holds.
  g.arsenal.explode(BANK.back-.3,1.5,BANK.z)
  run(g,.2)
  assert.ok(g.bank.staff.filter(o=>!o.down).length>=8)
  assert.equal(g.bank.open,false,'the door was not on the charge')
})

test('sticky bombs fly, stick, ride along, and go off together',()=>{
  const g = city()
  quiet(g)
  g.arsenal.select(BOMB)
  assert.equal(WEAPONS[BOMB].name,'Barnacle')
  const wall = g.island.houses.find(h=>h.w && h.h>5 && Math.abs(h.z)<200 && dist2(h,g.player)<45**2)
  assert.ok(wall,'a wall to throw at')
  const face = {x:wall.x,y:1.4,z:wall.z}
  run(g,.4,{},()=>aim(g,face))
  run(g,.05,{fire:true},()=>aim(g,face))
  assert.equal(g.arsenal.bombs.length,1)
  assert.equal(g.arsenal.ammo[BOMB],WEAPONS[BOMB].size-1)
  run(g,2,{},()=>aim(g,face))
  const [bomb] = g.arsenal.bombs
  assert.ok(bomb?.stuck,'it sticks')
  // Another one onto a passing car.
  const car = g.traffic.create({x:g.player.x+8,z:g.player.z,a:Math.PI/2},0,0xffffff)
  Object.assign(car,{speed:12,vx:12,vz:0,disabled:true})
  run(g,.05,{fire:true},()=>aim(g,{x:car.x,y:.8,z:car.z}))
  run(g,1.2)
  assert.equal(g.arsenal.bombs.length,2)
  const stuck = g.arsenal.bombs.find(b=>b.host===car)
  assert.ok(stuck,'stuck to the car')
  car.x += 30
  run(g,.1)
  assert.ok(Math.abs(stuck.x-car.x)<8,'carried along')
  // K sets them all off, one after the other.
  const before = g.events.filter(e=>e.type==='explode').length
  g.arsenal.detonate()
  run(g,1.5)
  assert.equal(g.arsenal.bombs.length,0)
  assert.ok(g.events.filter(e=>e.type==='explode').length>=before+2,'both went off')
  assert.ok(car.damage>0,'the car took the blast')
  // No more than a handful out at once.
  g.arsenal.ammo[BOMB] = 8
  for (let i=0;i<8;i++) {
    run(g,.05,{fire:true},()=>aim(g,{x:g.player.x+20,y:.2,z:g.player.z}))
    run(g,.6)
  }
  assert.ok(g.arsenal.bombs.length<=MOST)
  assert.ok(g.notes.some(n=>n.includes('bombs are out')))
})

test('a charge on the vault opens it; the alarm rings before the police arrive',()=>{
  const g = city()
  quiet(g)
  intoBank(g)
  g.job.begin()
  run(g,.2)
  assert.equal(g.job.stage,'crack')
  g.arsenal.select(BOMB)
  const door = {x:BANK.back-.4,y:1.4,z:BANK.z}
  run(g,.5,{},()=>aim(g,door))
  run(g,.05,{fire:true},()=>aim(g,door))
  run(g,1.4)
  assert.ok(g.arsenal.bombs[0]?.stuck)
  g.arsenal.detonate()
  run(g,.5)
  assert.ok(g.bank.open,'vault blown')
  assert.ok(g.bank.alarm,'alarm rings')
  assert.equal(g.job.stage,'loot')
  assert.equal(g.heat,0,'grace before the response')
  run(g,13)
  assert.ok(g.heat>=3,'police answered')
})

test('the whole job: marker, vault, loot, escape, drop-off, payment',()=>{
  const g = city()
  quiet(g)
  // The marker near the start offers the job.
  g.travel({x:MEET.x,z:MEET.z,a:0},'')
  run(g,.3)
  assert.equal(g.job.prompt?.label,'Start the Harbor Trust job')
  assert.ok(g.job.use())
  run(g,.1)
  assert.equal(g.job.stage,'go')
  assert.ok(g.job.goal.includes('Harbor Trust'))
  // Walking in moves the plan along.
  intoBank(g)
  run(g,.3)
  assert.equal(g.job.stage,'crack')
  // Blow the vault.
  g.arsenal.select(BOMB)
  const door = {x:BANK.back-.4,y:1.4,z:BANK.z}
  run(g,.5,{},()=>aim(g,door))
  run(g,.05,{fire:true},()=>aim(g,door))
  run(g,1.4)
  g.arsenal.detonate()
  run(g,.4)
  assert.equal(g.job.stage,'loot')
  // Fill the bag from every stack: through the doorway, then up close.
  for (const s of STACKS) {
    const spot = s.kind==='cash' ? {x:s.x,z:s.z+(s.z<BANK.z?.95:-.95)} : {x:s.x+1.2,z:s.z}
    walk(g,{x:BANK.back+1.4,z:BANK.z},.5,6)
    walk(g,spot,.25,6)
    let n = 0
    while (g.bank.stacks.find(o=>o.x===s.x&&o.z===s.z).left>0 && n<7) {
      run(g,.1,{use:true})
      n += .1
    }
  }
  assert.ok(g.job.take>TOTAL*.99,'bag full')
  assert.equal(g.bank.stacks.every(o=>o.left===0),true)
  // Leave and the escape starts; heat is held up until the police lose you.
  g.heat = 0
  walk(g,{x:BANK.back+1.4,z:BANK.z},.5,6)
  walk(g,{x:-609,z:-48},1.2,10)
  run(g,.3)
  assert.equal(g.job.stage,'escape')
  g.heat = 0
  run(g,1)
  assert.equal(g.job.stage,'drop')
  assert.ok(g.job.target)
  // Hand it over at the pier.
  g.travel({x:DROP.x,z:DROP.z,a:Math.PI/2},'')
  run(g,.5)
  assert.equal(g.job.stage,null)
  assert.ok(g.job.result?.passed)
  assert.equal(g.cash,Math.round(TOTAL))
  assert.ok(g.events.some(e=>e.type==='passed'))
})

test('getting arrested fails the job, and E starts the retry at the bank',()=>{
  const g = city()
  quiet(g)
  g.job.begin()
  run(g,.2)
  g.job.take = 50000
  g.job.fail('Busted')
  run(g,.05)
  assert.equal(g.job.stage,null)
  assert.equal(g.job.result.reason,'Busted')
  assert.equal(g.job.prompt?.label,'Try again from the bank')
  assert.ok(g.job.use())
  assert.equal(g.job.stage,'go')
  assert.equal(g.job.take,0)
  assert.ok(Math.abs(g.player.x-BANK.wings)<40,'back at the bank')
  assert.equal(g.heat,0)
  // The vault and the stacks are whole again.
  assert.equal(g.bank.open,false)
  assert.ok(g.bank.stacks.every(o=>o.left===1))
})

test('the radar route follows the streets',()=>{
  const a = {x:3,z:57}, b = {x:-603,z:-48}
  const line = route(a,b)
  assert.ok(line.length>3)
  assert.equal(line[0],a)
  assert.equal(line.at(-1),b)
  // Every corner sits on a street: on an avenue, or on a cross street.
  const rows = Array.from({length:40},(_,i)=>(i-20)*BLOCK)
  for (const p of line.slice(1,-1)) {
    const onAvenue = Array.from({length:COLS+1},(_,c)=>c).some(c=>Math.abs(p.x-roadX(c,p.z))<.01)
    const onRow = rows.some(r=>Math.abs(p.z-r)<.01)
    assert.ok(onAvenue || onRow,JSON.stringify(p))
  }
  const crow = Math.hypot(b.x-a.x,b.z-a.z)
  assert.ok(distance(line)>crow*1.1)
  assert.ok(distance(line)<crow*2.2)
})
