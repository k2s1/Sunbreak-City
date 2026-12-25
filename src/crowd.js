import * as T from 'three'
import { angle, clamp, damp, dist2, heading, mix, random, smooth, TAU } from './math.js'
import { END, WEST, avenueAt, contact, crossAt, onRoad, roadX, shore } from './island.js'
import { hull, STEP } from './drive.js'
import { reachOut, takeAim } from './hold.js'
import { Police, OFFICER } from './police.js'

const makeJoints = () => Array.from({length:15},()=>new T.Vector3())
const local = new T.Matrix4(), rotation = new T.Euler(), offset = new T.Vector3(), chest = new T.Vector3()
const sides = [-1,1]
export const PLAYER = 9
const street = [3,4,5,8,10,11,10,11], beach = [0,1,2,3,4,5,6,7,8,10,11]
const residents = [
  [0,8.04,47.3,-2.89,'stretch'], [1,9.53,47.8,-2.06,'pose'], [2,10.46,46.6,-1.97,'pose'],
  [3,13.75,51.6,-2.44,'chat'], [4,14.2,50.15,-2.14,'pose'],
  [5,15.4,54.64,1.26,'chat'], [6,17,54,-1.94,'chat'],
  [7,13.9,63.2,-.81,'pose'], [8,14,64.85,-.16,'chat'],
  [10,25,-76,2.81,'chat'], [11,26.3,-75.2,-1.41,'pose']
]
export function skeleton(person, time, joints = makeJoints()) {
  const {x,y,z,a,phase:cycle=0,speed=0,scale=1,style,mode,panic=0,hop=0} = person
  const resting = mode==='rest' && !panic
  const ride = person.ride
  const bicycle = ride?.id===3
  const pedaling = !!ride && bicycle
  const swim = person.swimming
  const pace = clamp(speed*.67), run = clamp((speed-1.6)/3)
  const {dance=0,lean=0,gesture=0,hold,twist=0,strafe=0,flinch=0,halt=0,grab=0,surrender=0,kneel=0} = person
  const backward = Math.abs(strafe)>1.92, phase = backward ? -cycle : cycle
  const step = Math.sin(phase)*pace
  const remaining = (person.waveUntil||0)-time
  const wave = person.wave ?? smooth(0,.22,remaining)*smooth(0,.26,1.5-remaining)
  const sway = Math.sin(time*2.1+style)*.012*(1-lean)
  let body = resting ? 1.46 : swim ? -.86 : run*-.21 + sway - lean*.20 - grab*.08 + dance*.075*Math.sin(phase)
  let hip = .914 + Math.abs(step)*(.043+.038*run)+hop - dance*(.051+.043*Math.cos(phase*2)) - flinch*.055
  let back = 0
  if (flinch) body -= flinch*.34
  if (kneel) hip = mix(hip,.53,kneel)
  if (resting) hip = .152
  if (ride) {
    hip = bicycle ? 1.067 : .965
    back = bicycle ? .206 : ride.id===2 ? .21 : .26
    body = ride.id===2 ? -.692 : bicycle ? -.53 : -.21
  }
  const put = (i,dx,h,dz)=>joints[i].set(dx,h+hip,dz+back)
  const torso = (i,dx,h,dz=0)=>put(i,dx,h*Math.cos(body)-dz*Math.sin(body),h*Math.sin(body)+dz*Math.cos(body))
  put(0,0,0,0)
  torso(1,0,.551)
  torso(2,0,.763,-.018)
  for (const sign of sides) {
    const root = sign===-1 ? 3 : 9
    const swing = step * sign
    const lift = Math.max(0,Math.cos(phase)*sign)*pace
    put(root,sign*.095,-.003,0)
    torso(root+3,sign*.185*Math.cos(twist),.476,sign*.185*Math.sin(twist))
    if (ride) {
      const pedal = pedaling ? ride.spin : 0
      const t = Math.sin(pedal)*sign
      const soleY = bicycle ? .41+Math.cos(pedal)*sign*.154 : ride.id===2 ? .366 : .429
      const soleZ = bicycle ? .02+t*.164 : ride.id===2 ? .184 : -.162
      joints[root+1].set(sign*.208,(soleY+hip)*.5+.13,-.236+t*.041)
      joints[root+2].set(sign*.164,soleY,soleZ)
      joints[root+4].set(sign*.33,1.175,-.231)
      joints[root+5].set(sign*.324,1.059,-(ride.id===2?.518:bicycle?.365:.413))
    } else if (resting) {
      put(root+1,sign*.138,sign>0?.182:-.011,-.426)
      put(root+2,sign*.151,-.061,sign>0?-.811:-.895)
      put(root+4,sign*.35,0,.34)
      put(root+5,sign*.347,-.046,.091)
    } else if (swim) {
      put(root+1,sign*.111,-.16,.42)
      put(root+2,sign*.15,-.18+swing*.144,.816)
      put(root+4,sign*.49,.373,-.4)
      put(root+5,sign*.32,.34+swing*.176,-.805-swing*.2)
    } else {
      const stride = swing*(.27+.228*run)
      const k = .424 - Math.abs(stride)*.112
      put(root+1,sign*.109,-k+lift*.145,-.034-stride*.56-lift*.096)
      put(root+2,sign*.114,-.822+lift*(.127+run*.262)+Math.abs(stride)*.098,-stride+run*lift*.205)
      put(root+4,sign*(.235+run*.038),.22+.022*pace,.027+swing*.162)
      put(root+5,sign*.244,.019+run*.188,-.062+swing*.273-run*.133)
      if (panic>0) {
        put(root+4,sign*.433,.558,.118)
        put(root+5,sign*.546,.779+Math.sin(phase)*.1,.017)
      } else if (person.flee>0 && person.hands && run) {
        put(root+4,sign*.36,.64,-.1)
        put(root+5,sign*.23,.86+.03*Math.sin(phase*2),-.17)
      } else if (mode==='stretch') {
        put(root+4,sign*.426,.683,.051)
        put(root+5,sign*.117,.78,.11)
      } else if (mode==='pose' && sign===1) {
        put(root+4,.391,.265,.037)
        put(root+5,.164,.153,-.05)
      } else if (mode==='chat' && sign===-1 || mode==='pose' && sign===-1 && style===2) {
        put(root+4,sign*.284,.231,0)
        put(root+5,sign*.246,.31+.113*Math.sin(time*3.4+z),-.236)
      }
      if (wave && sign===-1) {
        joints[root+4].lerp(offset.set(-.432,hip+.468,-.046),wave)
        joints[root+5].lerp(offset.set(-.39+.082*Math.sin(15*time),hip+.688,-.115),wave)
      }
      if (gesture && sign===1) {
        joints[root+4].lerp(offset.set(.277,hip+.244,-.053),gesture)
        joints[root+5].lerp(offset.set(.185,hip+.31+.054*Math.cos(time*4),-.239),gesture)
      }
      if (dance) {
        const beat=Math.sin(phase)*sign
        joints[root+1].z-=.145*dance
        joints[root+2].set(sign*(.114+dance*.089),.092+dance*.081*Math.max(0,beat),-.073*dance*beat)
        joints[root+4].lerp(offset.set(sign*.391,hip+.462+.156*beat,-.093),dance)
        joints[root+5].lerp(offset.set(sign*(.332+.095*beat),hip+.561+.251*beat,-.23),dance)
      }
      if (lean) {
        const height=person.style===PLAYER ? .225 : .412
        joints[root+4].lerp(offset.set(sign*.29,hip+height,-.294),lean)
        joints[root+5].lerp(offset.set(sign*.174,hip+height+.025,-.493),lean)
      }
      if (halt) {
        // An open palm toward the suspect, the other hand on the belt.
        joints[root+4].lerp(sign===1 ? offset.set(.265,hip+.365,-.215) : offset.set(-.345,hip+.27,.04),halt)
        joints[root+5].lerp(sign===1 ? offset.set(.285,hip+.505,-.405) : offset.set(-.235,hip+.085,-.06),halt)
      }
      if (grab) {
        joints[root+4].lerp(offset.set(sign*.25,hip+.3,-.2),grab)
        joints[root+5].lerp(offset.set(sign*.13,hip+.4,-.41),grab)
      }
      if (surrender) {
        joints[root+4].lerp(offset.set(sign*.42,hip+.585,-.02),surrender)
        joints[root+5].lerp(offset.set(sign*.395,hip+.825,-.055),surrender)
      }
      if (kneel) {
        joints[root+1].lerp(offset.set(sign*.135,.085,-.05),kneel)
        joints[root+2].lerp(offset.set(sign*.12,.07,.37),kneel)
      }
      if (flinch) {
        joints[root+4].lerp(offset.set(sign*.235,hip+.19,-.17),flinch)
        joints[root+5].lerp(offset.set(sign*.07,hip+.24+sign*.03,-.33),flinch)
      }
    }
  }
  if (strafe) {
    // Hips turn part of the way toward the direction of travel; the feet cover the rest sideways.
    const way = backward ? angle(strafe+Math.PI) : strafe
    const hips = way*.55, sin = Math.sin(way), cos = Math.cos(way)
    for (const i of [3,9]) {
      const {x:side,z:front} = joints[i], hx = Math.cos(hips)*side, hz = Math.sin(hips)*side
      for (let k=i;k<i+3;k++) {
        const reach = joints[k].z-front, wide = joints[k].x-side
        joints[k].x = hx+Math.cos(hips)*wide-sin*reach
        joints[k].z = front+hz+Math.sin(hips)*wide+cos*reach
      }
    }
  }
  if (hold) {
    chest.addVectors(joints[6],joints[12]).multiplyScalar(.5)
    const yaw = angle(hold.yaw-a)
    if (ride) reachOut(joints,hold,yaw)
    else takeAim(joints,hold,chest,clamp(yaw,-1.3,1.3),step)
  }
  local.makeRotationFromEuler(rotation.set(ride?.pitch??0,-a,(ride?.roll??0)-.034*step+.087*dance*Math.sin(phase),'YXZ'))
  local.scale(offset.setScalar(scale))
  local.setPosition(x,y,z)
  for (const point of joints) point.applyMatrix4(local)
  if (hold) {
    hold.matrix.premultiply(local)
    for (const i of [0,1]) {
      hold.elbows[i].copy(joints[i ? 13 : 7])
      hold.wrists[i].copy(joints[i ? 14 : 8])
    }
  }
  return joints
}

const links = [[0,1],[1,2],[0,2],[0,3],[0,9],[3,9],[6,12],[6,1],[12,1],[6,0],[12,0],
  [3,6],[9,12],[3,12],[9,6],[2,6],[2,12],[3,4],[4,5],[9,10],[10,11],[6,7],[7,8],[12,13],[13,14]]
const diff = new T.Vector3(), next = new T.Vector3()

class Tumble {
  // `topple` tips a standing person over instead of sweeping their legs away. `stay` keeps them down.
  constructor(person,car,time,rng,{lift=1,topple=false,stay=false}={}) {
    this.age = 0
    this.stay = stay
    const last = person.tumble
    this.joints = last?.joints || skeleton(person,time)
    this.lengths = last?.lengths || links.map(([i,j])=>this.joints[i].distanceTo(this.joints[j]))
    const push = Math.min(.6,13/Math.max(car.speed,.1)), loose = topple ? .3 : 1
    this.prior = this.joints.map((p,i)=>{
      const k = push*(!topple ? 1 : i===0 ? .7 : i<3 || i>5 && i<9 || i>11 ? 1.5 : .1)
      return p.clone().sub(new T.Vector3(
        car.vx*k+rng.range(-2.8,2.8)*loose,(rng.range(3,6)+(i===0 ? 3 : 0))*lift,car.vz*k+rng.range(-3,3)*loose
      ).multiplyScalar(STEP))
    })
  }
  step(island,person,dt) {
    this.age += dt
    const joints = this.joints
    if (this.age < (this.stay ? 2.8 : 2.1)) {
      for (let i=0;i<joints.length;i++) {
        const p = joints[i], prev = this.prior[i]
        next.copy(p)
        p.addScaledVector(diff.subVectors(p,prev),.995)
        p.y-=dt*dt*17
        prev.copy(next)
      }
      for (let pass=0; pass<5;pass++) {
        for (let k=0;k<links.length;k++) {
          const [i,j]=links[k], a=joints[i], b=joints[j]
          diff.subVectors(b,a)
          const f = .5*(1-this.lengths[k]/Math.max(diff.length(),.0001))
          a.addScaledVector(diff,f)
          b.addScaledVector(diff,-f)
        }
        for (let i=0;i<joints.length;i++) {
          const p=joints[i]
          const surface=island.surface(p.x,p.z)
          const level=surface?.kind==='pool' ? -.06 : Math.max(-.52,island.ground(p.x,p.z,surface))
          const floor=level+(i===2?.131:i<3?.15:.081)
          if (p.y<floor) {
            const prev=this.prior[i]
            prev.x+=(p.x-prev.x)*.17
            prev.z+=(p.z-prev.z)*.17
            prev.y=floor-(prev.y-floor)*.18
            p.y=floor
          }
        }
      }
    }
    person.x=joints[0].x
    person.z=joints[0].z
    person.y=island.ground(person.x,person.z)
    if (this.age>3.14 && !this.stay) {
      person.tumble = null
      person.recover = 1.12
      person.mode = 'walk'
      person.panic = person.duty ? 0 : 1.06
      person.vx = Math.sin(person.a)
      person.vz = -Math.cos(person.a)
    }
  }
}

export class Crowd {
  constructor(game) {
    this.game = game
    this.people = []
    // Residents and pools whose people were taken down. They fill up again once the player has moved on.
    this.away = new Set()
    this.rng = random(5571234)
    this.nearby = []
    this.next = 0
    this.serial = 0
    this.companion = null
    this.lastCall = -2
    this.island = game.island
    this.police = new Police(this)
    this.seedResidents(game.player)
    this.seedBeach()
    // The first two officers stand in full view across the road from the starting car.
    this.police.pair(0,-1,45.6,-1)[0].duty.pause = 9
    this.fill(game)
  }
  person(x,z,a,mode,style = this.rng.pick(beach),rng = this.rng) {
    const base = mode==='run' ? rng.range(2.77,4.2) : mode==='walk' ? rng.range(.87,1.67) : 0
    const p = {x,z,a,style,mode,serial:this.serial++,y:this.island.ground(x,z),scale:rng.range(.937,1.075),base,
      dir:a,speed:base,phase:rng()*TAU,panic:0,recover:0,hop:0,tumble:null,change:rng.range(3,13),waveUntil:0}
    this.people.push(p)
    if (style>=OFFICER) this.police.enlist(p)
    return p
  }
  seedResidents(player) {
    for (const [style,x,z,a,mode] of residents) {
      const d = dist2(player,{x,z})
      if (d>113**2 || d<(this.away.has(style) ? 35**2 : 12) || this.people.some(p=>p.resident && p.style===style)) continue
      this.away.delete(style)
      const p = this.person(x,z,a,mode,style)
      p.resident = true
      p.scale = [.99,.98,1,1.01,.963,1,.987,1.02,.974,1,1.05,1.04][style]
    }
  }
  seedBeach() {
    this.person(9.24,41.3,.13,'walk',11)
    this.person(8.83,30.6,3.1,'run',5)
    this.person(-8.31,41.3,-.01,'walk',10)
    this.person(-9.93,42.5,-.02,'walk',4)
    this.person(-8.13,23.5,3.1,'run',11)
    for (const {obj} of this.island.scenery.near(7,8,132)) {
      if (obj.kind==='towel' && this.rng()>.38) this.person(obj.x,obj.z,obj.a,'rest',this.rng.pick([1,2,3,6,8])).y+=.035
    }
  }
  clearSpawn(p,from=p) {
    this.partWays()
    this.away.clear()
    if (dist2(p,from)>60**2) this.police.arrived = true
    this.people = this.people.filter(o=>!o.resident && !o.down && dist2(o,p)>12 && dist2(o,p)<169**2)
    this.seedResidents(p)
    this.next = 0
  }
  contacts(p) {
    if (this.game.arsenal?.armed || this.police.active.length || !p.grounded || p.swimming || p.wet || (p.id>=0 && p.speed>1.2)) return []
    const near = this.people.filter(person=>!person.clerk && !person.swimming && !person.tumble && person.panic<=0 && !(person.flee>0) &&
      person.recover<=0 && Math.abs(person.y-p.y)<1 && dist2(person,p)<15**2 && (!person.duty || person.duty.state==='beat'))
    const priority = person=>person===this.companion ? 0 : dist2(p,person)
    return near.sort((a,b)=>priority(a)-priority(b))
  }
  walkWith(game,person) {
    const spots = [[-1.2,.3],[1.2,.3],[0,1.3],[0,-1.3],[-1,-1],[1,1]]
    const pos = spots.map(([dx,dz])=>({x:person.x+dx,z:person.z+dz})).find(({x,z})=>
      !onRoad(x,z) && this.island.free(x,z,.4) && !this.people.some(o=>dist2(o,{x,z})<.8))
    if (!pos) return false
    if (game.player.id>=0) game.toggleFoot()
    if (game.player.id!==-1) return false
    this.partWays()
    const p=game.player
    Object.assign(p,pos,{a:0,y:this.island.ground(pos.x,pos.z),speed:0,vx:0,vz:0})
    this.companion=person
    person.mode='walk'
    person.base=0
    person.speed=0
    game.resetView(true)
    return true
  }
  partWays() {
    const person=this.companion
    if (!person) return
    this.companion=null
    if (!person.tumble && person.panic<=0 && !(person.flee>0)) {
      person.mode=person.resident?'pose':'walk'
      person.base=person.resident?0:1.2
    }
  }
  call(game,person,text) {
    if (game.time-this.lastCall<(text==='Ouch!'?.33:1)) return
    this.lastCall=game.time
    person.call={text,at:game.time}
    game.effects('voice',person,text)
  }
  wave(game) {
    const p=game.player
    if (!p.grounded || p.swimming) return
    p.waveUntil=game.time+1.5
    const [person]=this.contacts(p)
    if (!person) return
    person.waveUntil=game.time+1.8
    person.a=heading(p.x-person.x,p.z-person.z)
    if (person.mode==='rest') person.mode='pose'
    this.call(game,person,'Hey!')
  }
  // Returns true when the hit put this person down for good.
  strike(game,person,damage,{vx,vz,speed,lift,topple,blast=false}) {
    if (person.down) return false
    person.health = (person.health ?? 100)-damage
    const fatal = person.health<=0
    if (person===this.companion) this.partWays()
    if (fatal || blast) {
      person.tumble = new Tumble(person,{vx,vz,speed},game.time,this.rng,{lift,topple,stay:fatal})
      person.swimming = false
      person.speed = person.panic = person.recover = person.hop = person.flinch = 0
    } else {
      person.flinch = 1
      if (person.swimming) person.speed = 2.5
    }
    if (fatal) {
      person.down = true
      person.fell = game.time
      person.flee = 0
      person.face = {blink:1}
    } else this.scare(person,{x:person.x-vx,z:person.z-vz},9)
    this.call(game,person,'Ouch!')
    return fatal
  }
  scare(person,{x,z},seconds) {
    const rng = this.rng
    // Officers hold their ground and come after the player instead.
    if (person.swimming || person.duty) return
    // Nobody runs in the bank. They put their hands up where they are.
    if (person.clerk) return void (person.fright = Math.max(person.fright||0,seconds))
    if (!(person.flee>0)) {
      person.delay = person.flinch ? 0 : rng.range(.05,.48)
      person.pace = rng.range(4.5,6.1)
      person.hands = rng()<.6
      person.veer = rng.range(-.55,.55)
      person.side = rng()<.5 ? -1 : 1
      person.detour = 0
      person.mode = 'walk'
      person.waveUntil = 0
    }
    person.threat = {x,z}
    person.flee = Math.max(person.flee||0,seconds*rng.range(.8,1.2))
  }
  // Sends everyone nearby running from `at` and returns how many people noticed.
  alarm(game,at,radius,seconds) {
    let witnesses = 0
    for (const person of this.people) {
      if (person.down || person.swimming || dist2(person,at)>radius*radius) continue
      witnesses++
      this.scare(person,at,seconds)
    }
    this.police.alert(at,radius)
    return witnesses
  }
  escape(person,dt) {
    person.flee -= dt
    if (person.delay>0) {
      person.delay -= dt
      person.speed = damp(person.speed,0,9,dt)
      return
    }
    const {threat} = person
    person.detour = Math.max(0,person.detour-dt)
    if (!person.detour) person.dir = heading(person.x-threat.x,person.z-threat.z)+person.veer
    person.a += angle(person.dir-person.a)*(1-Math.exp(-9*dt))
    person.speed = damp(person.speed,person.pace,4.5,dt)
    if (person.flee>0) return
    person.base = this.rng.range(1.1,1.5)
    person.change = this.rng.range(3,9)
    person.dir = person.a
  }
  // The fallen are cleared once nobody is close enough to watch them go.
  clear(game) {
    const p = game.player
    this.people = this.people.filter(o=>{
      if (!o.down) return dist2(o,p)<167**2
      const since = game.time-o.fell
      if (since<14 || since<42 && dist2(o,p)<30**2) return true
      if (o.resident) this.away.add(o.style)
      if (o.pool) this.away.add(o.pool)
      return false
    })
  }
  fill(game) {
    const p = game.player, rng = this.rng
    this.clear(game)
    this.seedResidents(p)
    this.police.staff(game)
    for (const pool of this.island.pools) {
      const d = dist2(p,pool)
      if (d>93**2 || this.away.has(pool) && d<45**2 || this.people.some(o=>o.pool===pool)) continue
      this.away.delete(pool)
      for (const sign of sides) {
        const swimmer=this.person(pool.x+sign*4,pool.z+sign*4,sign===1?0:Math.PI,'swim',sign===1?7:11)
        Object.assign(swimmer,{swimming:true,pool,y:-.91,speed:1.28})
      }
      if (this.people.some(o=>!o.swimming && dist2(o,{x:pool.x-3.3,z:pool.z+12.8})<4)) continue
      this.person(pool.x-4,pool.z+12.8,Math.PI*.5,'chat',0)
      this.person(pool.x-2.6,pool.z+12.8,-Math.PI*.5,'pose',2)
    }
    const coast = p.x>roadX(0,p.z)-83
    const cap = coast ? 143 : 97
    for (let i=0;i<620 && this.people.length<cap;i++) {
      let x = p.x+rng.range(-147,147), z = p.z+rng.range(-142,142)
      let a = rng()>.5 ? 0 : Math.PI
      let mode = rng.pick(['walk','walk','walk','run','chat','pose'])
      const isShore = coast && rng()<.49
      if (isShore) {
        x = rng.range(roadX(0,z)+12.5,shore(z)-.5)
        if (rng()<.47) { mode = rng.pick(['rest','chat','pose']); a = rng()*TAU }
        else a+=rng.range(-.17,.17)
      } else if (rng()>.3) {
        const col = coast && rng()>.4 ? 0 : avenueAt(x,z)
        x = roadX(col,z) + rng.pick([-1,1])*rng.range(7.41,10.65)
      } else {
        z = crossAt(z)+rng.pick([-1,1])*rng.range(7.42,10.7)
        a+=Math.PI/2
      }
      const d=dist2(p,{x,z})
      if (d>146**2 || d<(game.time<.1?17:43)**2 || Math.abs(z)>END || x<WEST-7 ||
        !this.island.free(x,z,.52) || this.people.some(o=>dist2(o,{x,z})<3.24)) continue
      const who = this.person(x,z,a,mode,rng.pick(isShore?beach:street))
      if (mode==='chat') {
        const dx=x+Math.sin(a)*1.52, dz=z-Math.cos(a)*1.52
        if (this.island.free(dx,dz,.44) && !this.people.some(o=>dist2(o,{x:dx,z:dz})<.7)) this.person(dx,dz,a+Math.PI,'chat')
      }
      if (mode==='pose') who.a += rng.range(-1.21,1.21)
    }
  }
  react(game,person,vehicle) {
    if (vehicle.id<0 || person.recover>0 || vehicle.speed<2.8 || vehicle.y-person.y>1.59) return
    const dx=person.x-vehicle.x, dz=person.z-vehicle.z
    const dirX=Math.sin(vehicle.a), dirZ=-Math.cos(vehicle.a)
    const {r,offset}=hull(vehicle)
    const along=clamp(dx*dirX+dz*dirZ,-offset,offset)
    const d=Math.hypot(dx-dirX*along,dz-dirZ*along)
    if (d < r+.264 && person.hop<.74) {
      person.tumble = new Tumble(person,vehicle,game.time,this.rng)
      person.speed=0
      person.hop=person.panic=0
      if (vehicle===game.player) {
        this.call(game,person,'Ouch!')
        game.award('Tumble!',85,.47)
        game.effects('tumble',vehicle)
        game.jolt = Math.max(game.jolt,.12)
      }
      return
    }
    if (person.panic>0 || d>11.4) return
    const approach = dx*vehicle.vx+dz*vehicle.vz
    const cross = dx*(-vehicle.vz)+dz*vehicle.vx
    if (approach>0 && approach<vehicle.speed**2*.91 && Math.abs(cross)<vehicle.speed*3.16) {
      if (vehicle===game.player) this.call(game,person,'Whoa!')
      const side = Math.sign(cross)||1
      person.panic = 1.27
      person.a = heading(-vehicle.vz*side,vehicle.vx*side)
      person.mode = 'walk'
      person.base = 1.27
    }
  }
  update(game,dt) {
    const p=game.player,rng=this.rng
    const buddy=this.companion
    if (buddy && (p.id>=0 || p.swimming || dist2(p,buddy)>24**2 || buddy.panic>0 || buddy.flee>0 || buddy.tumble)) this.partWays()
    if (game.time>=this.next) {
      this.fill(game)
      this.next = game.time+.95
    }
    this.police.update(game,dt)
    for (const person of this.people) {
      if (person.flinch>0) person.flinch = Math.max(0,person.flinch-dt*2.3)
      if (person.swimming) {
        person.phase+=dt*4.18
        person.z-=Math.cos(person.a)*dt*person.speed
        person.y=-.91+Math.sin(person.phase)*.034
        if (Math.abs(person.z-person.pool.z)>8) person.a=person.z>person.pool.z?0:Math.PI
        continue
      }
      if (person.tumble) {
        person.tumble.step(this.island,person,dt)
        continue
      }
      if (person.duty?.inside) {
        this.police.act(game,person,dt)
        continue
      }
      const d=dist2(person,p)
      if (d<16**2) this.react(game,person,p)
      if (!person.tumble && d<72**2 && game.traffic) {
        for (const car of game.traffic.cars) {
          if (dist2(car,person)<11**2) this.react(game,person,car)
          if (person.tumble) break
        }
      }
      if (person.tumble) continue
      if (person.recover>0) person.recover-=dt
      if (person.panic>0) {
        person.panic -= dt
        const since = 1.27-person.panic
        person.hop = Math.max(0,4.34*since-6.88*since*since)
        person.speed = 4.33
        if (person.panic<=0) person.dir = person.a
      } else if (person.flee>0) {
        this.escape(person,dt)
      } else if (person.waveUntil>game.time && !(person.duty && game.heat>0)) {
        person.speed=0
      } else if (person.duty) {
        this.police.act(game,person,dt)
        continue
      } else if (person===this.companion) {
        const x=p.x+Math.cos(p.a)*1.09-Math.sin(p.a)*.69-person.x
        const z=p.z+Math.sin(p.a)*1.09+Math.cos(p.a)*.69-person.z
        const distance=Math.hypot(x,z)
        person.dir=distance<.42 && p.speed<.3 ? heading(p.x-person.x,p.z-person.z) : heading(x,z)
        person.a+=angle(person.dir-person.a)*(1-Math.exp(-11*dt))
        const pace=clamp((distance-.29)*5,0,9.6)*Math.max(0,Math.cos(person.dir-person.a))
        person.speed=damp(person.speed,pace,10,dt)
      } else {
        person.speed=damp(person.speed,person.base,3,dt)
        person.a+=angle(person.dir-person.a)*dt*5
        if ((person.change-=dt)<0) {
          person.change = rng.range(3.6,17)
          if (person.mode==='walk'||person.mode==='run') {
            if (rng()<.59) person.dir += Math.PI
          } else if (person.mode==='stretch') person.mode = 'pose'
          else if (person.mode==='pose' && person.style===0) person.mode = 'stretch'
        }
      }
      if (person.speed<.02) continue
      person.phase+=dt*(3.4+Math.sqrt(person.speed)*3.7)
      const x = person.x+Math.sin(person.a)*person.speed*dt
      const z = person.z-Math.cos(person.a)*person.speed*dt
      const y = this.island.ground(x,z)
      const obs = this.island.solid.near(x,z,.36,this.nearby)
      let blocked = y<-.41 || y>.52 || Math.abs(z)>END+4 || x<WEST-8
      if (!blocked) for (const o of obs) {
        if (contact(x,z,.28,o)) { blocked=true; break }
      }
      if (blocked && person.flee>0 && person.panic<=0) {
        // Run along the obstacle instead of turning back toward the danger.
        person.detour = .42
        person.a = person.dir = person.a+person.side*rng.range(.5,1.1)
      } else if (blocked) {
        person.a = person.dir = person.a + Math.PI + rng.range(-.6,.6)
        person.x+=Math.sin(person.a)*.039
        person.z-=Math.cos(person.a)*.039
      } else Object.assign(person,{x,y,z})
    }
  }
}
