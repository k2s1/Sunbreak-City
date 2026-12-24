import test from 'node:test'
import assert from 'node:assert/strict'
import { Game, STEP, impact } from '../src/drive.js'
import { Crowd, PLAYER } from '../src/crowd.js'
import { Island, START, DESTINATIONS } from '../src/island.js'
import { dist2 } from '../src/math.js'
import { Conversation, intent, nameOf } from '../src/conversation.js'
import { Sound } from '../src/audio.js'

function beach() {
  const g=new Game(new Island())
  g.crowd=new Crowd(g)
  return g
}

test('the starting car and a player on foot can speak to the adult beach cast',()=>{
  const g=beach()
  const contacts=g.crowd.contacts(g.player)
  assert.equal(nameOf(contacts[0]),'Maya')
  assert.equal(contacts.length,9)
  assert.equal(new Set(contacts.map(nameOf)).size,9)
  const chats=contacts.map(p=>new Conversation(p,{}))
  assert.ok(chats.every(c=>c.profile.age>=18))
  assert.equal(new Set(chats.map(c=>c.greeting)).size,9)
  assert.equal(new Set(chats.map(c=>c.reply('story',g).line)).size,9)
  assert.ok(g.crowd.people.every(p=>p.style!==PLAYER))
  g.player.speed=12
  assert.equal(g.crowd.contacts(g.player).length,0)
  g.player.speed=0
  g.toggleFoot()
  g.player.speed=4.2
  assert.equal(g.crowd.contacts(g.player)[0],contacts[0])
  for (const flag of ['swimming','tumble','panic','recover']) {
    contacts[0][flag]=1
    assert.ok(!g.crowd.contacts(g.player).includes(contacts[0]))
    contacts[0][flag]=0
  }
  g.player.swimming=true
  assert.equal(g.crowd.contacts(g.player).length,0)
  g.player.swimming=false
  g.jump()
  assert.equal(g.crowd.contacts(g.player).length,0)
})

test('typed conversation responds to the current person, weather and real map',()=>{
  const g=beach(), [person]=g.crowd.contacts(g.player)
  const c=new Conversation(person,{})
  const reply=s=>c.reply(intent(s),g).line
  assert.match(reply('Hello!'),/Kai/)
  assert.match(reply('I have'),/noise/)
  assert.match(reply('What do you do for work?'),/surfing/)
  assert.match(reply('Tell me about yourself'),/teach surfing/)
  assert.match(reply('Where are we?'),/Ocean Drive/)
  g.rain=.86
  assert.match(reply('How’s the weather?'),/showers/)
  g.rain=0
  g.hour=22
  assert.match(reply('What’s the weather?'),/night/)
  assert.match(reply('Favorite place?'),/Riptide Pier/)
  assert.match(reply('Pin it'),/Riptide Pier/)
  assert.equal(g.waypoint,DESTINATIONS.find(d=>d.name==='Riptide Pier'))
  assert.match(reply('zzxy'),/not sure/)
  assert.match(reply('zzxy'),/Try asking/)
})

test('a kiss needs a real exchange, mutual interest and a fresh explicit confirmation',()=>{
  const g=beach(), memory={}
  const c=new Conversation(g.crowd.people[0],memory)
  const say=s=>c.reply(intent(s),g)
  assert.equal(say('Kiss me').action,undefined)
  assert.equal(c.offered,false)
  say('You’re cute')
  assert.ok(!memory.mutual)
  assert.match(say('No, I’ve never tried surfing').line,/first lesson/)
  assert.equal(memory.talked,true)
  say('Can we kiss?')
  assert.equal(c.offered,false)
  say('I like you')
  assert.equal(memory.mutual,true)
  assert.equal(say('Can I kiss you?').action,undefined)
  assert.equal(c.offered,true)
  assert.equal(c.reply('decline',g).action,undefined)
  assert.equal(memory.mutual,false)
  assert.equal(c.reply('confirm',g).action,undefined)
  say('You are beautiful')
  say('Kiss?')
  const reopened=new Conversation(g.crowd.people[0],memory)
  assert.equal(reopened.offered,false)
  assert.equal(reopened.reply('confirm',g).action,undefined)
  reopened.reply('ask',g)
  assert.equal(reopened.reply('confirm',g).action,'kiss')
  assert.equal(reopened.offered,false)
  assert.equal(reopened.reply('confirm',g).action,undefined)
  assert.equal(intent("Don't kiss me"),'friends')
  assert.equal(intent('No kissing please'),'friends')
  assert.equal(intent('No, thanks'),'friends')
  assert.equal(say('Just friends').action,undefined)
  assert.equal(memory.mutual,false)
  assert.equal(say('Let’s dance').action,'dance')
  assert.equal(say('Walk with me').action,'walk')
  assert.equal(say('Bye!').action,'leave')
})

test('a companion walks alongside the player, waves and can be met again after travel',()=>{
  const g=beach()
  const [person]=g.crowd.contacts(g.player), car=g.player
  assert.ok(g.crowd.walkWith(g,person))
  assert.equal(g.parked,car)
  assert.equal(g.player.id,-1)
  assert.equal(g.crowd.companion,person)
  const start=person.z
  for(let i=0;i<270;i++)g.step(STEP,{go:1,turn:0,view:0})
  assert.ok(person.z<start-8)
  assert.ok(dist2(person,g.player)<3**2)
  g.crowd.wave(g)
  assert.ok(person.waveUntil>g.time && g.player.waveUntil>g.time)
  assert.equal(person.call.text,'Hey!')
  g.travel(START)
  assert.equal(g.crowd.companion,null)
  assert.equal(impact(g.player,g.parked),null)
  assert.equal(g.nearestRide(),car)
  g.toggleFoot()
  assert.equal(g.player,car)
  g.travel(DESTINATIONS.find(d=>d.name==='Southport Yard'))
  assert.ok(!g.crowd.people.includes(person))
  g.travel(START)
  const home=g.crowd.contacts(g.player)
  assert.equal(nameOf(home[0]),'Maya')
  assert.equal(home.filter(p=>p.resident).length,9)
  g.crowd.walkWith(g,home[0])
  g.change(1)
  g.step(STEP)
  assert.equal(g.crowd.companion,null)
})

test('reaction cues are general, throttled and respect sound being off',()=>{
  const g=beach(), calls=[]
  const audio=new Sound()
  audio.ctx={}
  audio.call=(text,seed)=>calls.push([text,seed])
  g.effects=(type,p,info)=>{if(type==='voice') audio.play(type,p,info)}
  const a=g.crowd.people[0], b=g.crowd.people.find(p=>p.style===11)
  Object.assign(g.player,{x:a.x,z:a.z+6,speed:10,vz:-10})
  g.crowd.react(g,a,g.player)
  assert.equal(a.call.text,'Whoa!')
  g.crowd.call(g,b,'Hey!')
  assert.equal(calls.length,1)
  g.time+=1
  Object.assign(g.player,{x:b.x,z:b.z+.3})
  g.crowd.react(g,b,g.player)
  assert.equal(b.call.text,'Ouch!')
  assert.ok(b.tumble)
  assert.deepEqual(calls,[['Whoa!',a.serial],['Ouch!',b.serial]])
  audio.enabled=false
  g.time++
  g.crowd.call(g,a,'Hey!')
  assert.equal(calls.length,2)
})
