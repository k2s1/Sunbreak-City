import { clamp } from './math.js'
import { shore } from './island.js'
import { OFFICER } from './police.js'

// Police commands as syllables: start, length, first and second resonance (from, to), and pitch (start, peak, end).
// `hiss` adds the S, F and Z sounds: start, length and brightness.
const orders = {
  'Stop!':{said:[[.075,.19,[690,560],[1090,900],[.98,1.32,.92]]],hiss:[[0,.085,7200]]},
  'Freeze!':{said:[[.08,.3,[340,300],[2050,2380],[.95,1.36,1]]],hiss:[[0,.09,5200],[.36,.1,7600]]},
  'Police!':{said:[[0,.085,[500,450],[950,1050],[.92,1,.98]],[.115,.25,[350,300],[1950,2350],[1.1,1.4,1.04]]],hiss:[[.345,.13,7400]]},
  'Hands up!':{said:[[.03,.2,[790,620],[1650,1500],[.95,1.22,1.05]],[.285,.17,[700,520],[1230,1040],[1.22,1.38,.94]]],hiss:[[0,.05,2600],[.225,.05,6800]]}
}

export class Sound {
  constructor() {
    this.enabled = true
    this.lastGear = 0
    this.volume = .46
    this.ear = {x:0,z:0}
    this.lastImpact = 0
    this.handling = []
  }
  start() {
    if (!this.enabled || !window.AudioContext) return
    if (this.ctx) {
      if (this.ctx.state==='suspended') this.ctx.resume()
      return
    }
    const ctx = this.ctx = new AudioContext()
    this.main = ctx.createGain()
    this.main.gain.value = this.volume
    const limiter = ctx.createDynamicsCompressor()
    this.main.connect(limiter).connect(ctx.destination)
    const buffer = this.noise = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    this.engine = this.loop('sawtooth','lowpass',275)
    this.motor = this.loop('triangle','lowpass',540)
    this.exhaust = this.loop('noise','bandpass',95)
    this.wind = this.loop('noise','lowpass',670)
    this.skid = this.loop('noise','bandpass',1540)
    this.skid.filter.Q.value=5.5
    this.squeal = this.loop('sine','lowpass',2300)
    this.tide = this.loop('noise','bandpass',570)
    this.rain = this.loop('noise','highpass',1350)
    this.siren = this.loop('triangle','lowpass',1510)
    this.engine.filter.Q.value=2.3
    this.exhaust.filter.Q.value=3
  }
  loop(type,band,hz) {
    const ctx = this.ctx
    const source = type==='noise' ? ctx.createBufferSource() : ctx.createOscillator()
    if (type==='noise') {
      source.buffer=this.noise
      source.loop=true
      source.playbackRate.value=.9+Math.random()*.3
    } else source.type=type
    const filter = ctx.createBiquadFilter()
    filter.type=band
    filter.frequency.value=hz
    const gain = ctx.createGain()
    gain.gain.value=0
    source.connect(filter).connect(gain).connect(this.main)
    source.start()
    return {source,filter,gain}
  }
  toggle() {
    this.enabled=!this.enabled
    if (this.enabled) this.start()
    if (this.ctx) this.main.gain.setTargetAtTime(this.enabled ? this.volume : 0,this.ctx.currentTime,.035)
  }
  tone(type,hz,end,duration,volume,delay=0,attack=.008) {
    if (!this.ctx || !this.enabled) return
    const ctx = this.ctx, t=ctx.currentTime+delay
    const {source,filter,gain} = this.loop(type,'lowpass',type==='noise'?hz:2300)
    const pitch = type==='noise' ? filter.frequency : source.frequency
    pitch.setValueAtTime(hz,t)
    pitch.exponentialRampToValueAtTime(end,t+duration)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.linearRampToValueAtTime(volume,t+attack)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    source.stop(t+duration+.04)
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect()}
    return source
  }
  // Two moving resonances give each short, wordless call a different vowel sound.
  vowel([from,peak,to],vowels,length,level=1,delay=0) {
    const ctx=this.ctx, now=ctx.currentTime+delay
    const voice=ctx.createOscillator(), envelope=ctx.createGain()
    voice.type='sawtooth'
    voice.frequency.setValueAtTime(from,now)
    voice.frequency.exponentialRampToValueAtTime(peak,now+.06)
    voice.frequency.exponentialRampToValueAtTime(to,now+length)
    envelope.gain.setValueAtTime(0,now)
    envelope.gain.linearRampToValueAtTime(.36*level,now+.028)
    envelope.gain.linearRampToValueAtTime(.28*level,now+length*.66)
    envelope.gain.linearRampToValueAtTime(0,now+length)
    envelope.connect(this.main)
    for (const [start,end] of vowels) {
      const formant=ctx.createBiquadFilter()
      formant.type='bandpass'
      formant.Q.value=3.4
      formant.frequency.setValueAtTime(start,now)
      formant.frequency.linearRampToValueAtTime(end,now+length*.85)
      voice.connect(formant).connect(envelope)
    }
    voice.start(now)
    voice.stop(now+length)
    voice.onended=()=>{voice.disconnect();envelope.disconnect()}
  }
  call(text,seed,person) {
    if (orders[text]) return this.order(orders[text],person)
    const hey=text==='Hey!', ouch=text==='Ouch!', pitch=1+(seed%6)*.061
    this.vowel([177*pitch,(hey?242:268)*pitch,(hey?198:118)*pitch],
      hey?[[600,310],[1850,2310]]:ouch?[[840,360],[1290,870]]:[[330,580],[720,980]],ouch?.19:.32)
    if (ouch) this.tone('noise',5700,900,.112,.14,.18)
  }
  order({said,hiss},person) {
    const [near,late]=this.far(person,19), base=((person.style-OFFICER)%2 ? 124 : 204)*(1+(person.serial%5)*.024)
    for (const [at,length,low,high,contour] of said) this.vowel(contour.map(k=>k*base),[low,high],length,1.05*near,late+at)
    for (const [at,length,hz] of hiss) this.tone('noise',hz,hz*.8,length,.1*near,late+at,length*.3)
  }
  beat(i) {
    const note=[330,392,494,440,294,370,440,554][i%8]
    this.tone('sine',note,note,.27,.12)
    this.tone('triangle',note/2,note/2,.31,.083)
    if (i%2===0) this.tone('sine',124,44,.23,.26)
    else this.tone('noise',4800,890,.14,.11)
  }
  // How loud something is from where the player stands, and how long its sound takes to arrive.
  far({x,z},range) {
    const d = Math.hypot(x-this.ear.x,z-this.ear.z)
    return [1/(1+(d/range)**1.4),d/340]
  }
  shot(index) {
    const k = .95+Math.random()*.1
    const hit = (type,hz,end,time,volume,delay=0)=>this.tone(type,hz*k,end*k,time,volume,delay,.0012)
    // A crack, a low thump, and the echo between the buildings.
    if (index===0) {
      hit('noise',5200,700,.11,.52)
      hit('sine',190,52,.12,.56)
      hit('noise',900,180,.32,.13,.07)
    } else if (index===1) {
      hit('noise',4300,900,.066,.38)
      hit('sine',165,60,.07,.37)
      hit('noise',820,190,.21,.07,.06)
    } else if (index===2) {
      hit('noise',3100,240,.3,.86)
      hit('sine',118,34,.26,.95)
      hit('noise',720,110,.62,.21,.09)
      this.click(.29,1900,.2)
      this.click(.43,2500,.22)
    } else {
      hit('noise',6400,800,.1,.52)
      hit('sine',150,44,.11,.55)
      hit('noise',1500,160,.42,.13,.06)
    }
  }
  click(delay,hz,volume) {
    this.handling.push(this.tone('noise',hz,hz*.35,.046,volume,delay,.002),this.tone('triangle',hz*.4,hz*.26,.03,volume*.42,delay,.002))
  }
  // Magazines, bolts and shells, spread over the time each reload takes.
  load(index) {
    const steps = [
      [[.14,1500,.18],[.62,1150,.25],[.9,2300,.24],[1,1700,.2]],
      [[.16,1350,.19],[.82,1000,.27],[1.2,2000,.23],[1.3,1500,.2]],
      [...[.34,.62,.9,1.18].map(t=>[t,1250,.2]),[1.66,1850,.24],[1.82,2500,.25]],
      [[.2,1300,.2],[1.04,950,.29],[1.46,1950,.25],[1.58,1450,.22]],
      [[.2,900,.18],[.66,520,.36],[1.14,1300,.28]]
    ][index]
    for (const [t,hz,volume] of steps) this.click(t,hz,volume)
  }
  hush() {
    for (const source of this.handling) source?.stop()
    this.handling = []
  }
  // Bullets landing: metal rings, walls crack, people and sand only thud.
  strike(hit,kind) {
    const now = this.ctx.currentTime
    if (now-this.lastImpact<.03) return
    this.lastImpact = now
    const [near,delay] = this.far(hit,15), k = .84+Math.random()*.32
    if (near<.06) return
    if (kind==='car') {
      this.tone('noise',5200*k,1300,.05,.3*near,delay,.001)
      this.tone('triangle',1780*k,1240*k,.13,.12*near,delay,.001)
    } else if (kind==='person') this.tone('sine',148*k,66,.09,.4*near,delay,.002)
    else if (kind==='water') this.tone('noise',2300,520,.17,.2*near,delay)
    else if (kind==='ground') this.tone('noise',980*k,210,.075,.25*near,delay,.002)
    else this.tone('noise',3300*k,520,.07,.27*near,delay,.001)
  }
  explosion(at) {
    const [near,delay] = this.far(at,30)
    this.tone('noise',5400,320,.13,.6*near*near,delay,.001)
    this.tone('noise',1900,60,2.1,1.5*near,delay,.004)
    this.tone('sine',78,22,1.3,1.35*near,delay,.004)
    this.tone('noise',420,48,4.8,.8*near,delay+.24,.09)
    for (let i=0;i<5;i++) this.tone('noise',2600+Math.random()*1500,700,.05,.12*near,delay+.55+Math.random()*.95,.002)
  }
  play(event,p,value) {
    if (!this.ctx || !this.enabled) return
    switch (event) {
      case 'gun': this.shot(value);break
      case 'launch':
        this.tone('noise',2700,210,.32,.8,0,.002)
        this.tone('sine',95,40,.28,.85,0,.002)
        this.tone('noise',1300,5200,.85,.26,.05,.12)
        break
      case 'explode': this.explosion(p);break
      case 'impact': this.strike(p,value);break
      case 'fire': {
        const [near,delay]=this.far(p,14)
        if (near>.05) this.tone('noise',240,950,.62,.42*near,delay,.16)
        break
      }
      case 'draw':
        this.hush()
        this.tone('noise',1700,620,.12,.13)
        this.click(.12,value===4 ? 760 : 1750,.2)
        break
      case 'holster':
        this.hush()
        this.tone('noise',1250,430,.15,.13)
        break
      case 'reload':
        this.hush()
        this.load(value)
        break
      case 'break':
        this.tone('noise',4600,480,.38,.43)
        this.tone('triangle',245,47,.28,.25)
        this.tone('noise',2800,980,.33,.28,.14)
        break
      case 'crash': case 'land':
        this.tone('noise',event==='land'?510:3900,156,.62,clamp(value/23,.17,.85))
        this.tone('sine',123,31,.38,.66)
        break
      case 'horn':
        if (p.id===3) {
          this.tone('sine',1800,1730,.78,.19)
          this.tone('sine',2200,2100,.7,.13,.08)
        } else {
          this.tone('sawtooth',344,337,.55,.115)
          this.tone('triangle',433,427,.58,.135)
        }
        break
      case 'tumble': this.tone('sine',164,569,.22,.23);break
      case 'voice': this.call(value,p.serial,p);break
      case 'reply':
        this.tone('sine',620,625,.17,.074)
        this.tone('sine',835,840,.24,.069,.063)
        break
      case 'jump': this.tone('noise',580,1900,.21,.22);break
      case 'throw': this.tone('noise',900,2400,.14,.18);break
      case 'stick':
        this.click(0,2100,.25)
        this.tone('sine',220,90,.09,.3)
        break
      case 'trigger':
        this.click(0,2600,.22)
        this.click(.09,2600,.22)
        break
      case 'radio':
        this.tone('sine',980,1240,.05,.12)
        this.tone('sine',1240,980,.06,.1,.06)
        break
      case 'cash': this.tone('noise',3200,1400,.12,.2);break
      case 'vault': {
        this.tone('noise',700,90,1.6,.9)
        this.tone('sine',64,30,1.2,.8)
        // The alarm bell keeps ringing for a while.
        for (let i=0;i<6;i++) this.tone('triangle',1560,1520,.16,.22,.5+i*.42)
        break
      }
      case 'passed':
        for (const [i,hz] of [660,880,990,1320].entries()) this.tone('sine',hz,hz,.21,.16,i*.11)
        break
      case 'failed': this.tone('sawtooth',220,110,.7,.25);break
      case 'splash': this.tone('noise',6000,320,.86,.65);break
      case 'thunder': this.tone('noise',181,58,2.6,1.6,.18);break
      case 'swap': this.tone('triangle',424,824,.21,.15);break
    }
  }
  update(game,paused,talking=false) {
    if (!this.ctx) return
    const {player:p,time,rain} = game
    this.ear.x = p.x
    this.ear.z = p.z
    const t = this.ctx.currentTime
    const level = (node,v)=>node.gain.gain.setTargetAtTime(v,t,.045)
    const freq = (node,v)=>node.source.frequency.setTargetAtTime(v,t,.031)
    const motor = !talking && p.id>=0 && p.id!==3
    const speed = clamp(p.speed/54)
    const revs = p.rpm+.005*Math.sin(time*45)
    const base = [32,27,51,0,46][p.id] || 30
    const hz = base*(1+revs*3.84)
    this.main.gain.setTargetAtTime(this.enabled && !paused ? this.volume:0,t,.04)
    freq(this.engine,hz)
    freq(this.motor,hz*2.015)
    this.engine.filter.frequency.setTargetAtTime(164+revs*524,t,.045)
    this.exhaust.filter.frequency.setTargetAtTime(hz*1.6,t,.037)
    const power = (p.gas ? .14:.081)+.058*revs
    level(this.engine,motor?power:0)
    level(this.motor,motor?power*.57:0)
    level(this.exhaust,motor?power*2.3:0)
    level(this.wind,talking ? 0 : speed*.18+(p.boost?.19:0))
    const slip = p.grounded && p.id>=0 ? clamp((p.slip-3)*.137)+(p.drift?.15:0) : 0
    level(this.skid,slip*.56)
    level(this.squeal,slip*.038)
    freq(this.squeal,702+clamp(p.slip*.04)*340+Math.sin(time*19)*52)
    const coast = clamp(1-Math.abs(p.x-shore(p.z))/137)
    level(this.tide,coast*(.057+.024*Math.sin(time*.77)))
    level(this.rain,rain*.081)
    freq(this.siren,711+Math.sin(time*5.35)*316)
    level(this.siren,game.stars && !talking ? .152*clamp(1-game.traffic.closest/98):0)
    if (motor && this.lastGear!==p.gear && p.gear>1) this.tone('noise',172,50,.14,.37)
    this.lastGear=p.gear
  }
}
