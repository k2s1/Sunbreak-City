import { Conversation, intent } from './conversation.js'
import { clamp, mod } from './math.js'

const playerLines = {
  flirt:'I like your smile. I’d love to get to know you better.',
  ask:'Can I kiss you?',confirm:'Yes, I’d like that.',decline:'Not now.',dance:'Want to dance?',
  walk:'Want to take a walk together?'
}

export class Social {
  constructor(game,controls,audio) {
    this.game=game
    this.controls=controls
    this.audio=audio
    this.locals=[]
    this.person=null
    this.panel=document.getElementById('social')
    this.input=document.getElementById('say')
    this.log=document.getElementById('messages')
    this.panel.addEventListener('cancel',e=>{e.preventDefault();this.leave()})
    this.panel.addEventListener('click',e=>{
      const button=e.target.closest('[data-chat]')
      if (!button) return
      const id=button.dataset.chat
      if (id==='leave') return this.leave()
      if (id==='previous' || id==='next') return this.select(this.index+(id==='next'?1:-1))
      if (id==='stop') return this.stop()
      this.respond(id,playerLines[id]||button.textContent)
    })
    document.getElementById('reply').addEventListener('submit',e=>{
      e.preventDefault()
      const message=this.input.value.trim()
      if (!message || this.chat.offered || this.action) return
      this.input.value=''
      this.respond(intent(message),message)
    })
  }
  open(serial) {
    const nearby=this.game.crowd.contacts(this.game.player)
    if (!nearby.length) return false
    this.people=nearby
    this.controls.release()
    this.controls.talking=true
    this.panel.showModal()
    this.select(Math.max(0,nearby.findIndex(p=>p.serial===serial)))
    return true
  }
  select(index) {
    this.index=mod(index,this.people.length)
    const person=this.person=this.people[this.index]
    const memory=person.resident ? (this.locals[person.style]??={}) : (person.memory??={})
    const chat=this.chat=new Conversation(person,memory)
    this.time=0
    this.elapsed=0
    this.action=''
    this.input.value=''
    this.log.replaceChildren()
    document.getElementById('who').textContent=`${chat.name}, ${chat.profile.age}`
    document.getElementById('job').textContent=chat.profile.job
    document.getElementById('nearby').textContent=`${this.index+1} / ${this.people.length}`
    this.panel.querySelector('.switch').hidden=this.people.length<=1
    this.message(chat.greeting)
    this.options()
  }
  message(text,mine=false) {
    const p=document.createElement('p')
    p.textContent=text
    if (mine) p.className='mine'
    else {
      this.spoken=this.time
      this.speakUntil=this.time+clamp(text.length*.035,.95,3.4)
      this.audio.play('reply')
    }
    this.log.append(p)
    while (this.log.childElementCount>24) this.log.firstElementChild.remove()
    this.log.scrollTop=this.log.scrollHeight
  }
  options() {
    const {chat,panel}=this
    const active=!!this.action
    document.getElementById('invitation').hidden=!chat.offered
    document.getElementById('chatTools').hidden=active||chat.offered
    const stop=panel.querySelector('[data-chat="stop"]')
    stop.hidden=!active
    panel.querySelector('.switch').hidden=active||this.people.length<=1
    document.getElementById('suggestions').replaceChildren(...chat.choices.map(([id,label])=>{
      const button=document.createElement('button')
      button.dataset.chat=id
      button.textContent=label
      return button
    }))
    panel.querySelector('.gestures').hidden=!!chat.profile.duty
    const romance=document.getElementById('romance')
    romance.dataset.chat=chat.memory.mutual?'ask':'flirt'
    romance.querySelector('span').textContent=chat.memory.mutual?'Ask to kiss':'Flirt'
    panel.querySelector('[data-chat="walk"] span').textContent=this.game.crowd.companion===this.person?'Part ways':'Walk together'
    const next=active ? stop : chat.offered ? panel.querySelector('[data-chat="decline"]') : this.input
    next.focus({preventScroll:true})
    this.log.scrollTop=this.log.scrollHeight
  }
  respond(topic,text) {
    if (this.action) return
    const {chat,game}=this
    this.message(text,true)
    const {line,action}=chat.reply(topic,game)
    if (action==='leave') return this.leave()
    if (action==='walk') {
      if (game.crowd.companion===this.person) {
        game.crowd.partWays()
        return this.leave(`See you, ${chat.name}!`)
      }
      if (game.crowd.walkWith(game,this.person)) return this.leave(`Walking with ${chat.name}`)
      this.message('It’s crowded here. Let’s find some more space before we walk.')
    }
    if (line) this.message(line)
    if (action==='dance' || action==='kiss') {
      this.action=action
      this.elapsed=0
      this.beat=-1
      this.contact=false
      if (action==='kiss') this.speakUntil=this.time
    }
    this.options()
  }
  update(dt) {
    this.time+=dt
    if (!this.action) return
    this.elapsed+=dt
    if (this.action==='dance') {
      const beat=Math.floor(this.elapsed*4)
      if (beat!==this.beat && beat<18) this.audio.beat(beat)
      this.beat=beat
      if (this.elapsed>=4.8) this.stop()
    } else {
      if (this.elapsed>=1.34) this.contact=this.chat.memory.kissed=true
      if (this.elapsed>=3.1) this.stop()
    }
  }
  stop() {
    if (this.action==='kiss') this.message(this.contact?'That was nice. Stay a bit?':'Let’s just talk.')
    else if (this.action==='dance') this.message('Hey, nice moves!')
    this.action=''
    this.options()
  }
  leave(notice) {
    this.action=''
    this.person=null
    this.people=[]
    this.chat=null
    this.panel.close()
    this.input.value=''
    this.log.replaceChildren()
    this.controls.release()
    this.controls.talking=false
    document.activeElement?.blur()
    if (notice) this.game.notice(notice)
  }
}
