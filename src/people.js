import * as T from 'three'
import { Shape, Instances, pose, span } from './geometry.js'
import { skeleton, PLAYER } from './crowd.js'
import { OFFICER } from './police.js'
import { CastView } from './cast.js'
import { profiles } from './graphics.js'
import { angle, clamp, smooth, dist2, heading } from './math.js'

const palette = [
  [0xd5946d,0x512c22,0x17418e,0xffca43], [0xac6442,0x2f2023,0x133d45,0xf4824f],
  [0xf1b88e,0x573021,0xff9daa,0xc43e65], [0xf3c49d,0xe3b168,0x19589c,0xefd49c],
  [0xe5ad83,0x4b2e25,0xf24e93,0xffeda7], [0xf6c9a1,0xd8a85d,0x232031,0xddab61],
  [0xd9986e,0x2a1c22,0xdbff5a,0x28d0c3], [0xe3a583,0x39232a,0xfffaf4,0xf1414b],
  [0xf2bf93,0xb77b40,0xc895fb,0xf1dfef], [0xc78057,0x412826,0x159a9b,0xacfff1],
  [0x975537,0x26181b,0xe58528,0xffeabe], [0xeab28b,0x734429,0x245386,0xbdd8fe],
  [0xcd9064,0x2c1b18,0x2b3f6e,0xffcf5e], [0x824e33,0x1e1516,0x2b3f6e,0xffcf5e],
  [0xf0c29f,0xa95c33,0x2b3f6e,0xffcf5e], [0xe9b48f,0x7a5232,0x2b3f6e,0xffcf5e]
]
const trousers = 0x1d2743, leather = 0x17171d
const sides = [-1,1]

// Distant pedestrians share instanced silhouettes instead of full skinned meshes.
function torso(k,far) {
  const [skin,hair,top,trim] = palette[k]
  const shirt = k>=PLAYER, police = k>=OFFICER
  const s = new Shape()
  const n = far ? 6 : 10
  s.loft(shirt?top:skin,[[0,.17,.12],[.187,shirt?.17:.129,.1],
    [.401,shirt?.208:.157,.128],[.477,.185,.093],[.526,.082,.062]],n)
  s.loft(police?trousers:shirt?0x23344c:top,[[-.105,.114,.094],[.005,.188,.138],[.11,.16,.115]],n)
  if (!shirt) {
    s.loft(top,[[.289,.145,.118,-.012],[.377,.17,.145,-.021],[.441,.168,.127,-.011]],n)
    if (!far) {
      s.cyl(trim,0,.297,-.013,.156,.021,.155,10)
      for (const d of sides) s.rod(top,[.1*d,.424,-.106],[.108*d,.52,.009],.011)
    }
  } else for (const d of sides) s.oval(top,d*.18,.43,0,.159,.18,.163,0,0,0,n)
  s.cyl(skin,0,.562,.007,.061,.122,.057,n)
  s.oval(skin,0,.702,-.01,.196,.254,.23,0,0,0,n)
  s.oval(hair,0,.77,.013,.218,.167,.259,0,0,0,n)
  s.oval(hair,0,.715,.067,.209,.2,.15,0,0,0,n)
  if (!shirt) {
    if (k===4) {
      s.oval(0xfff8e7,0,.798,.01,.229,.151,.274)
      s.oval(0xfff8e7,0,.749,-.015,.292,.032,.36)
      for (const d of sides) s.rod(hair,[.088*d,.683,.005],[.159*d,.295,-.14],.026,.014,6)
    } else {
      s.oval(hair,0,.577,.106,.289,k===8?.327:.487,.151,0,0,0,n)
      for (const d of sides) s.rod(hair,[.08*d,.75,-.042],[.14*d,k===8?.457:.336,d<0?.104:-.13],.049,.025,6)
    }
  }
  if (police) {
    const front = far ? 5 : 9
    s.loft(leather,[[.034,.186,.144],[.092,.183,.141]],n)
    s.loft(0x0f1524,[[.742,.122,.143,.008],[.79,.122,.143,.008]],n)
    s.loft(top,[[.788,.122,.143,.008],[.84,.153,.172,.006],[.857,.07,.08,.006],[.86,.003,.003,.006]],n)
    s.oval(0x1b1c26,0,.744,-.135,.225,.026,.155,-.22,0,0,front)
    s.oval(trim,0,.822,-.16,.037,.045,.022,0,0,0,front)
    s.oval(trim,-.083,.43,-.108,.041,.05,.024,0,.44,0,front)
    if (k===12) s.oval(hair,0,.668,.142,.108,.1,.092,0,0,0,n)
    if (k===14) s.rod(hair,[0,.7,.125],[0,.47,.158],.045,.016,6)
    if (k===15) s.oval(hair,0,.645,-.112,.072,.017,.026,0,0,0,6)
  }
  if (!far) {
    for (const d of sides) {
      const specs = k===3 || k===PLAYER || k===15
      s.oval(0x322029,d*.04,.698,-.105,specs?.09:.033,specs?.059:.012,.015,0,d*-.32,0,6)
    }
    s.oval(0x8b393d,0,.635,-.105,.047,.012,.012,0,0,0,6)
  }
  return s
}

// How the player's body follows the weapon. On a bike or scooter only the upper body turns to the target.
function stance(p,arsenal) {
  const {hold,weapon} = arsenal, foot = p.id<0, off = angle(hold.yaw-p.a)
  const twist = foot ? weapon.twist*hold.ready : clamp(off,-1,1)*.5
  return {
    hold,twist,grip:foot ? 2 : 1,
    strafe:foot && arsenal.facing!==undefined && p.speed>.4 ? angle(heading(p.vx,p.vz)-p.a) : 0,
    face:{turn:twist-clamp(off,-1.2,1.2)*hold.ready,nod:hold.pitch*.65*hold.ready,tilt:foot && weapon.twist ? -.12*hold.ready : 0}
  }
}

const axisX = new T.Vector3(), axisY = new T.Vector3(), axisZ = new T.Vector3()
const mid = new T.Vector3(), body = new T.Matrix4()
export class PeopleView {
  constructor(scene,models) {
    this.quality=profiles.High
    this.cast = new CastView(scene,models)
    this.close = []
    const bank = this.bank = new Instances(scene)
    const mat = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    for (let k=0;k<palette.length;k++) {
      bank.define('body'+k,torso(k,false),mat)
      bank.define('far'+k,torso(k,true),mat,false)
    }
    bank.define('segment',new Shape().loft(0xffffff,[[-.59,.55,.55],[-.49,1,1],[-.14,1.05,1.05],[.42,.76,.76],[.58,.41,.41]],7),mat)
    bank.define('hand',new Shape().oval(0xffffff,0,0,0,.064,.124,.073,0,0,0,6),mat)
    bank.define('shoe',new Shape().oval(0xffffff,0,-.029,-.049,.103,.112,.232,0,0,0,7),mat)
    bank.define('shorts',new Shape().cyl(0xffffff,0,0,0,.107,1,.098,8),mat)
    this.joints = Array.from({length:15},()=>new T.Vector3())
  }
  draw(person,time,level=0,cast=this.cast) {
    const {style,scale,a,tumble} = person
    const joints = skeleton(person,time,this.joints)
    if (tumble) {
      const blend = tumble.stay ? 1 : 1-smooth(2.12,3.14,tumble.age)
      joints.forEach((v,i)=>v.lerp(tumble.joints[i],blend))
    }
    axisX.subVectors(joints[12],joints[6]).normalize()
    axisY.subVectors(joints[1],joints[0]).normalize()
    axisZ.crossVectors(axisX,axisY).normalize()
    axisX.crossVectors(axisY,axisZ)
    body.makeBasis(axisX,axisY,axisZ).scale(mid.setScalar(scale)).setPosition(joints[0])
    if (!level) return cast.draw(person,joints,body,time)
    const bank = this.bank, far = level===2
    const skin = palette[style][0], shirt = style>=PLAYER, police = style>=OFFICER
    bank.put((far?'far':'body')+style,body)
    for (const j of [3,9]) {
      const hip=joints[j], knee=joints[j+1], foot=joints[j+2], elbow=joints[j+4]
      bank.put('segment',span(hip,knee,(police ? .097 : .083)*scale),police ? trousers : skin)
      bank.put('segment',span(knee,foot,(police ? .073 : .055)*scale),police ? trousers : skin)
      bank.put('segment',span(joints[j+3],elbow,.048*scale),skin)
      bank.put('segment',span(elbow,joints[j+5],.036*scale),skin)
      if (police) {
        mid.copy(joints[j+3]).lerp(elbow,.66)
        bank.put('segment',span(joints[j+3],mid,.069*scale),palette[style][2])
      } else if (shirt) {
        mid.copy(hip).lerp(knee,.59)
        bank.put('shorts',span(hip,mid,scale),0x23344c)
      }
      bank.put('shoe',pose(foot.x,foot.y,foot.z,0,-a,0,scale),police ? leather : shirt ? 0xfff8e7 : skin)
      const hand=joints[j+5]
      if (!far) bank.put('hand',pose(hand.x,hand.y,hand.z,0,-a,0,scale),skin)
    }
  }
  update(game,subject=null,hidden=false) {
    this.bank.begin()
    this.cast.begin()
    const {player:p,time,crowd,arsenal} = game
    if (!subject && !hidden && (p.id===-1 || p.id>=2)) {
      this.draw({x:p.x,y:p.y,z:p.z,a:p.a,speed:p.speed,phase:p.walk,scale:1,style:PLAYER,
        swimming:p.swimming,ride:p.id>1?p:null,waveUntil:p.waveUntil,surrender:p.surrender,
        ...(arsenal?.armed && !p.swimming ? stance(p,arsenal) : null)},time)
    }
    this.close.length = 0
    for (const person of crowd.people) {
      if (subject && dist2(subject,person)<3.75**2) continue
      const d = dist2(person,p)
      if (d<this.quality.near**2) this.close.push(person)
      else if (d<this.quality.crowd**2) this.draw(person,time,d>41**2?2:1)
    }
    this.close.sort((a,b)=>dist2(a,p)-dist2(b,p))
    for (const person of this.close) this.draw(person,time,this.cast.count<this.quality.actors?0:1)
    this.bank.end()
    this.cast.end()
  }
}
