import { BANK, STACKS, STEPS } from './bank.js'
import { PIER, roadSpawn } from './island.js'
import { makeVehicle } from './drive.js'
import { angle, damp, dist2, heading } from './math.js'

// The job: go to Harbor Trust, crack the vault, load the bag, shake off the police and hand the money over.
export const BOSS = 'Marlow'
export const MEET = {x:9.6,z:28,r:2.6}
export const DROP = {x:46,z:PIER,r:4.4}
export const TOTAL = STACKS.reduce((sum,o)=>sum+o.value,0)
// Seconds until the police answer the alarm, and seconds it takes to empty one stack.
const RESPONSE = 12, GRAB = 3.1
const VAULT = {x:BANK.back+.7,z:BANK.z,y:1.5,r:1.6}
const DOOR = {...STEPS,r:2.4}
// The curb in front of the bank, on the lane that passes its door.
const CURB = roadSpawn(BANK.wings+12,BANK.z-14,Math.PI)
const near = (a,b,r)=>dist2(a,b)<r*r

// Goals mark their key words with asterisks. The screen shows those in colour.
export class Heist {
  constructor(game) {
    this.game = game
    this.stage = this.result = this.line = this.prompt = this.target = null
    this.goal = ''
    this.hint = null
    this.take = this.grace = this.best = this.rustle = 0
    this.called = -Infinity
    this.close = this.primed = this.busy = false
  }
  get active() { return this.stage!==null }
  // There is no quick way across town with the money.
  get carrying() { return this.active && this.take>0 }
  say(text) {
    this.line = {text,at:this.game.time}
    this.game.effects('radio',this.game.player)
  }
  enter(stage,text) {
    this.stage = stage
    if (text) this.say(text)
  }
  begin(words = 'Harbor Trust, on Sunrise Boulevard. The vault is full this week. Go and get it.') {
    const {game} = this
    game.bank.reset()
    game.arsenal.bombs = []
    this.clean()
    this.enter('go',words)
  }
  clean() {
    Object.assign(this,{take:0,grace:0,called:-Infinity,result:null,started:this.game.time,close:false,primed:false})
  }
  // Starts over at the bank, with a ride at the curb.
  retry() {
    const {game} = this, foot = game.player.id<0
    this.begin('Everyone gets a second try. Same bank, same plan.')
    game.heat = 0
    if (foot) game.parked = makeVehicle(game.lastRide,CURB)
    game.travel(foot ? {x:BANK.wings+4.6,z:BANK.z-11,a:Math.PI} : CURB,'Harbor Trust  /  Second try')
  }
  quit() {
    this.stage = this.result = this.line = null
    this.take = this.grace = 0
  }
  // Someone pressed the action key. Returns true when that meant something here.
  use() {
    const {prompt,game} = this
    if (!prompt) return false
    if (prompt.action==='start') {
      if (game.heat>0) game.notice('Lose the police first')
      else this.begin()
    } else if (prompt.action==='retry') this.retry()
    return true
  }
  // The vault is open. This also starts the job for whoever got here without being sent.
  breached() {
    if (!this.active) this.clean()
    this.grace = RESPONSE
    this.enter('loot','It’s open! The police will be there any minute. Fill the bag!')
  }
  fail(reason) {
    if (!this.active) return
    this.quit()
    this.result = {passed:false,reason,at:this.game.time}
    this.game.effects('failed',this.game.player)
  }
  pass() {
    const {game} = this, take = Math.round(this.take), time = game.time-this.started
    this.quit()
    this.best = Math.max(this.best,take)
    game.cash += take
    this.result = {passed:true,take,time,full:take>=TOTAL-1,at:game.time}
    game.effects('passed',game.player)
  }
  update(dt,keys={}) {
    const {game,stage} = this, {player:p,bank} = game
    this.prompt = this.target = this.hint = null
    this.goal = ''
    this.busy = false
    if (this.grace>0 && (this.grace-=dt)<=0) this.call()
    if (stage===null) this.offer(p)
    else if (stage==='go') this.go(p,bank.zone(p))
    else if (stage==='crack') this.crack(p,bank.zone(p))
    else if (stage==='loot') this.loot(p,bank.zone(p),dt,keys)
    else if (stage==='escape') this.escape(p,bank.zone(p),dt,keys)
    else this.drop(p,dt)
    p.grab = damp(p.grab||0,this.busy ? 1 : 0,this.busy ? 9 : 12,dt)
  }
  offer(p) {
    const {result,game} = this
    if (result && game.time-result.at>(result.passed ? 9 : 16)) this.result = null
    if (this.result && !this.result.passed) this.prompt = {action:'retry',label:'Try again from the bank'}
    else if (!this.result && near(p,MEET,p.id<0 ? MEET.r : 4.4) && p.speed<6) this.prompt = {action:'start',label:'Start the Harbor Trust job'}
  }
  go(p,zone) {
    if (zone) return this.enter('crack','Everyone will keep still once they see what you brought. Put a bomb on the vault.')
    const here = near(p,STEPS,34)
    this.target = here ? DOOR : {...CURB,z:BANK.z,r:4}
    this.goal = !here ? 'Go to *Harbor Trust* on Sunrise Boulevard' : p.id<0 ? 'Walk into the *bank*' : 'Pull over and walk into the *bank*'
    if (p.id>=0 && here) this.hint = ['F','Get out']
    if (!here || this.close) return
    this.close = true
    this.say('That’s the place, with the columns. Walk in like you own it.')
  }
  crack(p,zone) {
    const {arsenal} = this.game
    const set = arsenal.bombs.some(({stuck,x,y,z})=>stuck && x>VAULT.x-1.4 && Math.hypot(x-VAULT.x,y-VAULT.y,z-VAULT.z)<3.4)
    if (set) {
      if (!this.primed) this.say('Perfect. Now get clear of it.')
      this.primed = true
      this.goal = near(p,VAULT,8) ? 'Step back, then blow the *vault*' : 'Blow the *vault*'
      this.hint = ['K','Set it off']
      this.target = VAULT
      return
    }
    this.target = zone ? VAULT : DOOR
    if (!zone) this.goal = 'Go back into the *bank*'
    else if (arsenal.weapon?.thrown) {
      this.goal = 'Throw a sticky bomb at the *vault door*'
      this.hint = ['CLICK','Throw']
    } else {
      this.goal = 'Take out your *sticky bombs*'
      this.hint = ['–','Sticky bombs']
    }
  }
  // The alarm has been answered.
  call() {
    const {game} = this
    this.grace = 0
    this.called = game.time
    game.report(Math.max(.1,3-game.heat))
    this.say('Sirens! Take what you can carry and get out of there.')
  }
  // Nobody loses interest while the robbery goes on.
  press() {
    const {game,called} = this
    if (called<0) return
    game.offense = game.time
    game.heat = Math.max(game.heat,game.time-called>24 ? 4 : 3)
  }
  loot(p,zone,dt,keys) {
    const {bank} = this.game, left = bank.stacks.filter(o=>o.left>0)
    if (!zone) {
      if (this.take) return this.enter('escape','You’re out! Now lose them. Stay off the main streets until it’s quiet.')
      this.target = DOOR
      this.goal = 'Go back for the *money*'
      return
    }
    this.press()
    this.grab(p,dt,keys)
    this.goal = left.length ? 'Fill the bag with *cash and gold*' : 'The bag is full. *Get out!*'
    this.target = !left.length ? DOOR : bank.zone(p)===2 ? {...left.sort((a,b)=>dist2(a,p)-dist2(b,p))[0],y:1.4,r:.9} : VAULT
    if (this.prompt) this.target = null
  }
  // Emptying a stack takes a few seconds with the key held down.
  grab(p,dt,keys) {
    const {game} = this, stack = game.bank.within(p)
    if (!stack) return
    const gold = stack.kind==='gold'
    this.prompt = {label:gold ? 'Hold to take the gold' : 'Hold to take the cash',part:1-stack.left}
    if (!keys.use) return
    game.arsenal.holster()
    const part = Math.min(stack.left,dt/GRAB)
    stack.left = stack.left-part<1e-6 ? 0 : stack.left-part
    this.take += part*stack.value
    this.busy = true
    p.a += angle(heading(stack.x-p.x,stack.z-p.z)-p.a)*(1-Math.exp(-10*dt))
    if ((this.rustle-=dt)>0) return
    this.rustle = gold ? .42 : .3
    game.effects('cash',{x:stack.x,y:1.1,z:stack.z,a:p.a},stack.kind)
  }
  escape(p,zone,dt,keys) {
    const {game} = this
    if (zone) {
      this.press()
      this.grab(p,dt,keys)
      this.target = this.prompt ? null : DOOR
      this.goal = '*Get out* of the bank'
      return
    }
    this.goal = 'Lose the *police*'
    this.cool(dt)
    if (this.grace<=0 && game.heat<=0) this.enter('drop','They lost you. I’m on Riptide Pier, by the big wheel. Bring me the bag.')
  }
  // The bag is hot, but a clean getaway cools it faster than an ordinary chase.
  cool(dt) {
    const {game} = this
    if (game.heat>0 && game.evading>0) game.heat = Math.max(0,game.heat-dt*.16)
  }
  drop(p,dt) {
    if (this.game.heat>0) {
      this.goal = 'Lose the *police* first'
      this.cool(dt)
      return
    }
    this.target = DROP
    this.goal = 'Take the money to *Riptide Pier*'
    // The pier itself is for pedestrians.
    if (p.id>=0 && near(p,DROP,60)) this.hint = ['F','Get out and walk']
    if (near(p,DROP,DROP.r) && p.speed<4 && p.grounded) this.pass()
  }
}
