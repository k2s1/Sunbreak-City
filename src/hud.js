import { Vector3 } from 'three'
import { amber, disc, lettering as text, line, mint, navy, pin, rounded } from './charts.js'
import { location } from './island.js'
import { RIDES } from './drive.js'
import { TAU, clamp, dist2, heading } from './math.js'
import { nameOf } from './conversation.js'
import { WeaponHud } from './weapon-hud.js'

const white='#fff', panel='rgba(8,21,39,.78)'
const BLACKOUT=1.7
const point=new Vector3()
const paths = Object.fromEntries(Object.entries({
  volume:'M2 9H6L12 4V20L6 15H2Z M16 8Q20 12 16 16 M19 4Q27 12 19 20',
  mute:'M2 9H6L12 4V20L6 15H2Z M16 9L22 15 M16 15L22 9',
  pause:'M6 4H10V20H6Z M14 4H18V20H14Z',
  view:'M1 12Q12 -4 23 12Q12 28 1 12Z M15.5 12A3.5 3.5 0 1 0 8.5 12A3.5 3.5 0 1 0 15.5 12Z',
  moon:'M21 14A9 9 0 0 1 10 3A9 9 0 1 0 21 14Z',
  sun:'M17 12A5 5 0 1 0 7 12A5 5 0 1 0 17 12 M12 1V4 M12 20V23 M1 12H4 M20 12H23 M4 4L6 6 M18 18L20 20 M20 4L18 6 M4 20L6 18',
  rain:'M5 14C-1 12 2 6 6 7C9 0 17 2 18 8C24 7 24 15 19 15H6 M8 18L7 21 M13 18L12 21 M18 18L17 21',
  bolt:'M11 1H21L14.5 10H20L5 24L9 14H3Z',
  wrench:'M21 3L16 8L13 7L12 4L16 1A7 7 0 0 0 8 10L1 17Q-1 21 4 23L13 14A7 7 0 0 0 21 3Z',
  nav:'M12 2L22 21L12 16L2 21Z'
}).map(([k,p])=>[k,new Path2D(p)]))

function icon(g,name,x,y,size,c=white,fill=false) {
  g.save()
  g.translate(x-size*.5,y-size*.5)
  g.scale(size/24,size/24)
  g.lineWidth=2.4
  g.lineCap=g.lineJoin='round'
  g.strokeStyle=g.fillStyle=c
  if (fill) g.fill(paths[name])
  else g.stroke(paths[name])
  g.restore()
}
function shade(g, amount=1) {
  g.shadowColor=`rgba(4,12,24,${.76*amount})`
  g.shadowBlur=amount*5
  g.shadowOffsetY=amount*2
}
function badge(g,key,x,y,w=22,h=21) {
  rounded(g,x-w/2,y-h/2,w,h,4,'#ffffffed')
  text(g,key,x,y+1,`800 ${h<21?11:12}px Barlow`,navy,'center')
}
function logo(g,x,y,scale=1) {
  g.save()
  g.translate(x,y)
  g.scale(scale,scale)
  const gradient=g.createLinearGradient(0,-27,0,28)
  gradient.addColorStop(0,'#ffdd52')
  gradient.addColorStop(.42,'#ff983e')
  gradient.addColorStop(1,'#ff3473')
  g.save()
  g.beginPath()
  g.arc(0,0,26,0,TAU)
  g.clip()
  g.fillStyle=gradient
  g.fillRect(-27,-27,54,31)
  for (let i=0;i<4;i++) g.fillRect(-27,5+5.5*i,54,4-.31*i)
  g.restore()
  g.fillStyle='#0a1d31'
  g.beginPath()
  g.moveTo(-3,18)
  g.bezierCurveTo(-3,6,1,-1,7,-8)
  g.bezierCurveTo(3,.5,2,7,2,18)
  g.fill()
  g.translate(7,-8)
  for (const [a,l] of [[-3,19],[-2.44,17],[-1.54,11],[-.86,15],[-.09,20],[.65,14],[2.35,14]]) {
    g.save()
    g.rotate(a)
    g.beginPath()
    g.moveTo(0,0)
    g.quadraticCurveTo(l*.5,-8,l,1)
    g.lineTo(l*.57,-.2)
    g.lineTo(l*.48,-2)
    g.lineTo(l*.46,.2)
    g.lineTo(0,1.6)
    g.fill()
    g.restore()
  }
  g.translate(-7,8)
  shade(g)
  text(g,'SUNBREAK',31,-7,'italic 900 30px Barlow')
  text(g,'C I T Y',33,15,'italic 900 15px Barlow',mint)
  for (let j=0;j<3;j++) line(g,88,10+j*4,193-j*13,10+j*4,1.6,mint)
  g.restore()
}
function star(g,x,y,r,active) {
  g.beginPath()
  for (let k=0;k<10;k++) {
    const a=TAU*k/10-Math.PI/2, l=k%2?r*.48:r
    g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l)
  }
  g.closePath()
  g.fillStyle=active ? amber : '#13223c55'
  g.fill()
  g.strokeStyle=active?'#ffcf65':'#ffffffdb'
  g.lineWidth=1.63
  g.lineJoin='round'
  g.stroke()
}

function speed(g,x,y,p,k) {
  const spec = RIDES[p.id]
  const velocity = Math.round(p.speed*3.6)
  g.save()
  g.translate(x,y)
  g.scale(k,k)
  const grad=g.createRadialGradient(0,6,8,0,6,130)
  grad.addColorStop(0,'#05152bb8')
  grad.addColorStop(1,'#07172b00')
  disc(g,0,6,130,grad)
  const f = clamp(.07+p.rpm*.74+p.speed/spec.max*.16)
  g.lineCap='butt'
  for (let j=0;j<44;j++) {
    const a=Math.PI*(.887+j/43*1.226)
    const c=j>=38?'#ff554a':j<44*f?mint:'#f1fcff78'
    const u=Math.cos(a),v=Math.sin(a)
    const inner = j%4===0 ? 87 : 92
    line(g,u*inner,v*inner,u*99,v*99,4.64,c)
  }
  g.beginPath()
  g.arc(0,0,103,Math.PI*.878,Math.PI*(.878+1.246*f))
  g.strokeStyle=mint
  g.lineWidth=1.9
  g.stroke()
  shade(g,.87)
  const digits = String(velocity).padStart(3,'0')
  text(g,spec.name.toUpperCase(),0,-57,'italic 900 14px Barlow',white,'center')
  for (let j=0;j<3;j++) text(g,digits[j],(j-1)*40-1,-10,'italic 800 83px Condensed',
    j<2 && velocity<10**(2-j) ? '#ffffff72':white,'center')
  text(g,'KM/H',15,39,'italic 900 17px Barlow',white,'center')
  shade(g,0)
  g.save()
  g.transform(1,0,-.16,1,0,0)
  rounded(g,-38,27,25,23,4,amber)
  g.restore()
  text(g,p.gear===-1?'R':p.gear || 'N',-31,39,'italic 900 16px Barlow',navy,'center')
  for (let index=0;index<2;index++) {
    const x = -91+index*96, y=73
    const strength = index ? 1-p.damage*.01 : p.nitro
    const c=index ? (strength<.36?'#ff5b47':amber) : mint
    icon(g,index?'wrench':'bolt',x+6,y,15,c,true)
    rounded(g,x+20,y-3,65,6,3,'#051020a3')
    if (strength>0) rounded(g,x+20,y-3,65*strength,6,3,c)
    for (let j=1;j<4;j++) line(g,x+20+j*16.25,y-3,x+20+j*16.25,y+3,1,'#1720339a')
  }
  g.restore()
}

export class Hud {
  constructor(canvas,game,controls,charts,audio) {
    this.canvas=canvas
    this.g=canvas.getContext('2d')
    this.charts=charts
    this.audio=audio
    this.controls=controls
    this.game=game
    this.started = null
    this.drawn = null
    this.toast = null
    this.weapons = new WeaponHud(game,controls)
    game.notice=(label,points)=>{
      this.toast = { label,points,at:game.time }
    }
  }
  resize(w,h) {
    const ratio = Math.min(2,window.devicePixelRatio||1)
    this.canvas.width=w*ratio
    this.canvas.height=h*ratio
    this.w=w
    this.h=h
    this.ratio=ratio
    this.weapons.resize(this.scale*ratio)
  }
  get scale() { return clamp(Math.min(this.w/1210,this.h/774),.74,1.41) }
  people(w,h,small,hit) {
    const {game,controls,g}=this
    const {crowd,player:p}=game
    const project=(person,height)=>{
      point.set(person.x,person.y+height,person.z).project(controls.camera)
      point.set((point.x+1)*w*.5,(1-point.y)*h*.5,point.z)
      return point.z<1 && point.z>0 && point.x>0 && point.x<w && point.y>64 && point.y<h
    }
    for (const person of crowd.people) {
      const age=game.time-person.call?.at
      if (!(age<1.32) || !project(person,person.scale*2+.45*age)) continue
      const {x,y}=point
      g.globalAlpha=clamp((1.32-age)*4)
      g.font='italic 900 19px Barlow'
      const half=Math.max(43,g.measureText(person.call.text).width/2+16)
      rounded(g,x-half,y-19,half*2,33,13,white)
      text(g,person.call.text,x,y-2,'italic 900 19px Barlow',navy,'center')
      g.globalAlpha=1
    }
    const nearby=crowd.contacts(p)
    if (!nearby.length) return
    const first=nearby[0]
    const buddy=crowd.companion===first
    // A job prompt sits in the same spot and E does the job first, so the talk pill gives way to it.
    if (!game.job?.prompt) {
      const label=`Talk to ${nameOf(first)}`
      g.font='800 18px Barlow'
      const width=g.measureText(label).width+82
      let x=(w-width)/2
      let y=small ? h>680?h-244:h*.36 : h>550?h-116:h-57
      if (controls.firstPerson) {
        const right=w-(p.id<0?221:200)
        if (!small || right-width>=168) {
          x=Math.min(x,right-width)
          y=h-74
        } else {
          x=w-width-21
          y=h-(p.id<0?176:278)
        }
      }
      const hover=controls.hover==='KeyE'
      rounded(g,x-2,y-2,width+4,48,14,'#071728bf')
      rounded(g,x,y,width,44,12,hover?'#adfff1':mint)
      rounded(g,x+10,y+9,26,26,6,navy)
      text(g,'E',x+23,y+23,'800 16px Barlow',white,'center')
      text(g,label,x+46,y+22,'800 18px Barlow',navy)
      text(g,'›',x+width-17,y+20,'800 26px Barlow',navy,'center')
      if (buddy) {
        shade(g)
        text(g,'WALKING TOGETHER',w/2,y-15,'800 14px Barlow',white,'center')
        shade(g,0)
      }
      hit('KeyE',label,x-2,y-2,width+4,48)
    }
    for (const person of nearby) {
      if (!project(person,(person.mode==='rest'?.61:1.94)*person.scale)) continue
      const {x,y}=point, code='Talk:'+person.serial
      if (x<22 || x>w-22) continue
      const size=clamp(1500/Math.sqrt(dist2(p,person)+34),69,210)
      if ((person===first || controls.hover===code) && (!person.call || game.time-person.call.at>=1.32)) {
        rounded(g,x-20,y-31,40,28,13,navy)
        rounded(g,x-18,y-29,36,24,11,mint)
        for (const d of [-1,0,1]) disc(g,x+d*8,y-17,2.23,navy)
      }
      hit(code,`Talk to ${nameOf(person)}`,x-22,y-33,44,size+31)
    }
  }
  // The current job: what to do, what Marlow says, how much is in the bag, and how it ended.
  job(g,w,h,small,wide,y,hit) {
    const {game,controls}=this, {job}=game
    if (!job) return
    const pad=small?21:32
    shade(g)
    if (job.goal) {
      // Words between asterisks stand out in amber.
      const parts=job.goal.split('*')
      g.font='800 17px Barlow'
      const widths=parts.map(part=>g.measureText(part).width)
      let x=w/2-widths.reduce((a,b)=>a+b,0)/2
      for (const [i,part] of parts.entries()) {
        text(g,part,x,y+34,'800 17px Barlow',i%2 ? amber : white)
        x+=widths[i]
      }
      if (job.hint) {
        const [key,label]=job.hint
        g.font='800 13px Barlow'
        const kw=Math.max(26,g.measureText(key).width+14), lw=(g.font='600 14px Barlow',g.measureText(label).width)
        const x0=w/2-(kw+8+lw)/2
        rounded(g,x0,y+48,kw,24,7,mint)
        text(g,key,x0+kw/2,y+60,'800 13px Barlow',navy,'center')
        text(g,label,x0+kw+8,y+60,'600 14px Barlow',white)
      }
    }
    if (job.line && game.time-job.line.at<6.5) {
      const age=game.time-job.line.at
      g.globalAlpha=clamp(age<6 ? 1 : (6.5-age)*2)
      g.font='600 15px Barlow'
      const said=job.line.text, width=Math.min(w-60,Math.max(260,g.measureText(said).width+34))
      rounded(g,w/2-width/2,h-176,width,58,12,'#071728d9')
      text(g,'MARLOW',w/2-width/2+17,h-158,'italic 900 13px Barlow',amber)
      text(g,said,w/2,h-140,'600 15px Barlow',white,'center')
      g.globalAlpha=1
    }
    if (job.active && job.take>0) {
      const x=pad+3, top=y+86
      text(g,'TAKE',x,top-2,'italic 900 14px Barlow','#7ddc7d')
      text(g,'$ '+Math.round(job.take).toLocaleString('en-US'),x+47,top-3,'italic 800 24px Condensed')
    }
    if (job.prompt) {
      const {label,part}=job.prompt
      g.font='800 15px Barlow'
      const width=Math.max(230,g.measureText(label).width+96)
      const x=w/2-width/2, yy=h-114
      rounded(g,x,yy,width,44,12,'#071728bf')
      rounded(g,x+2,yy+2,width-4,40,11,controls.hover==='KeyE' ? '#adfff1' : mint)
      rounded(g,x+10,yy+9,26,26,6,navy)
      text(g,'E',x+23,yy+23,'800 16px Barlow',white,'center')
      text(g,label,x+46,yy+23,'800 15px Barlow',navy)
      if (part!=null) {
        rounded(g,x+46,yy+33,width-58,4,2,'#0c1d3055')
        if (part>0) rounded(g,x+46,yy+33,(width-58)*clamp(part),4,2,navy)
      }
      hit('KeyE',label,x,yy,width,44)
    }
    const {result}=job
    if (result && game.time-result.at<(result.passed ? 9 : 16)) {
      const age=game.time-result.at, fade=clamp(age*2)
      g.globalAlpha=fade*.82
      g.fillStyle='#040a15'
      g.fillRect(0,0,w,h)
      g.globalAlpha=fade
      text(g,result.passed ? 'JOB PASSED' : 'JOB FAILED',w/2,h*.38,`italic 900 ${small?52:84}px Condensed`,result.passed ? '#7ddc7d' : '#ff6359','center')
      if (result.passed) {
        text(g,'$ '+result.take.toLocaleString('en-US'),w/2,h*.38+62,'italic 800 42px Condensed',amber,'center')
        const m=Math.floor(result.time/60), sec=String(Math.floor(result.time%60)).padStart(2,'0')
        text(g,`${m}:${sec}   ·   best $ ${job.best.toLocaleString('en-US')}`,w/2,h*.38+98,'800 16px Barlow',white,'center')
      } else {
        text(g,result.reason,w/2,h*.38+52,'800 21px Barlow',white,'center')
        text(g,'E  ·  try again from the bank',w/2,h*.38+86,'600 16px Barlow',amber,'center')
      }
      g.globalAlpha=1
    }
    shade(g,0)
  }
  draw() {

    const {g,game,controls,ratio,scale,weapons}=this, {arsenal}=game
    const p=game.player
    const w=this.w/scale,h=this.h/scale,wide=w>=1010,small=w<730
    g.setTransform(scale*ratio,0,0,scale*ratio,0,0)
    g.clearRect(0,0,w,h)
    const targets=controls.targets
    targets.length=0
    const hit = (code,title,x,y,w,h)=>targets.push({code,title,x:x*scale,y:y*scale,w:w*scale,h:h*scale})
    const r=small?70:79, pad=small?21:32, cx=pad+r, cy=h-r-pad
    const dark=g.createLinearGradient(0,0,0,h)
    dark.addColorStop(0,'#07172981')
    dark.addColorStop(.17,'#07172900')
    dark.addColorStop(.665,'#05132700')
    dark.addColorStop(1,'#061429a6')
    g.fillStyle=dark
    g.fillRect(0,0,w,h)
    const y=pad+18
    logo(g,pad+20,y+3,small?(w<500?.64:.78):1)
    const button=(x,code,symbol,title,active=false)=>{
      disc(g,x,y,20,active?mint:controls.hover===code?'#15455c':panel)
      icon(g,symbol,x,y,21,active?navy:white,symbol==='pause')
      hit(code,title,x-22,y-22,44,44)
    }
    button(w-pad-18,'KeyP','pause','Pause & controls  [P]')
    button(w-pad-67,'KeyU',this.audio.enabled?'volume':'mute','Toggle sound  [U]')
    button(w-pad-116,'KeyG','view',controls.firstPerson?'Return to third person  [G]':'First person  [G]',controls.firstPerson)
    const night=game.hour>18.5 || game.hour<6
    const clock=`${String(Math.floor(game.hour)).padStart(2,'0')}:${String(Math.floor(game.hour*60%60)).padStart(2,'0')}`
    if (!small || w>526) {
      shade(g,.8)
      icon(g,game.rain>.32?'rain':night?'moon':'sun',w-pad-225,y,22,night?white:'#ffdf86')
      text(g,clock,w-pad-204,y+1,'800 19px Barlow')
      shade(g,0)
      hit('KeyT','Change time  [T]',w-pad-240,y-20,95,40)
    }
    const starsX = small?w-pad-123:w-pad-386, starsY=small?y+49:y
    shade(g)
    for (let i=0;i<5;i++) star(g,starsX+i*26.7,starsY,11.1,i<game.stars)
    if (!small) line(g,w-pad-256,y-11,w-pad-256,y+11,1.3,'#ffffff80')
    if (game.stars>0) {
      const held=game.crowd.police.held, pinned=game.pin>.035
      text(g,held?'UNDER ARREST':pinned?p.speed<3.1?'BLOCKED':'BREAKING FREE':game.evading>0?'LOSING THEM':'POLICE PURSUIT',
        starsX+54,starsY+25,'800 13px Barlow',held || pinned?'#ff9888':amber,'center')
      if (game.pin>.035) rounded(g,starsX-5,starsY+38,119*game.pin,4,2,'#ff6359')
    }
    shade(g,0)
    if (game.score) {
      const x=pad+3, top=y+58
      shade(g)
      text(g,'CHAOS',x,top-2,'italic 900 14px Barlow',amber)
      text(g,game.score.toLocaleString('en-US'),x+57,top-3,'italic 800 24px Condensed')
      shade(g,0)
    }
    const [road,area]=location(p.x,p.z)
    this.charts.radar(g,cx,cy,r,game,controls.yaw||0)
    hit('KeyM','Island map  [M]',cx-r,cy-r,r*2,r*2)
    const infoX=wide?cx+r+23:pad, infoY=wide?h-pad-36:cy-r-57
    shade(g)
    pin(g,infoX+7,infoY+1,5.9,mint)
    text(g,area.toUpperCase(),infoX+21,infoY+1,'800 13px Barlow',mint)
    text(g,road,infoX,infoY+24,'italic 900 22px Barlow')
    shade(g,0)
    const factor = small?.84:1
    if (p.id>=0) {
      speed(g,w-pad-100*factor,h-pad-79*factor,p,factor)
      hit('KeyV','Choose a vehicle  [V]',w-pad-203*factor,h-pad-186*factor,211*factor,190*factor)
      weapons.panels(g,w-pad,h-pad-186*factor-7,hit)
    } else {
      const car=game.nearestRide()
      const label=car?'Enter '+RIDES[car.id].name:'Choose vehicle'
      rounded(g,w-pad-192,h-pad-51,192,51,11,panel)
      badge(g,car?'F':'V',w-pad-166,h-pad-26)
      text(g,label,w-pad-144,h-pad-26,'800 15px Barlow')
      hit(car?'KeyF':'KeyV',label,w-pad-192,h-pad-51,192,52)
      weapons.panels(g,w-pad,h-pad-59,hit)
    }
    if (p.speed>1.2 && this.started===null) this.started=game.time
    if (arsenal.armed) this.drawn??=game.time
    const lesson = arsenal.armed && game.time-this.drawn<9
    const initial = !controls.firstPerson && (this.started===null || game.time-this.started<6)
    if ((lesson || initial) && !small && h>550) {
      const controlsList = lesson ? [['CLICK','Fire',47],['RIGHT CLICK','Aim',87],...(p.id<0?[['R','Reload',22]]:[]),['Z','Put away',22]] :
        wide ? [['WASD',p.id<0?'Move':'Drive',51],['SPACE',p.id<0?'Jump':'Drift',52],p.id<0?['6–0','Weapons',38]:['F','Exit',22],
          ['V','Vehicles',22],['M','Map',22]] : [['WASD','Move',51],['V','Vehicles',22],['M','Map',22]]
      const widths=controlsList.map(([key,label,size])=>size+label.length*7.4+32)
      const length=widths.reduce((a,b)=>a+b)+15
      let x=(w-length)/2+17
      rounded(g,x-17,h-pad-37,length,42,11,'#0b1b30bb')
      controlsList.forEach(([key,label,size],i)=>{
        badge(g,key,x+size/2,h-pad-16,size,20)
        text(g,label,x+size+8,h-pad-15,'600 14px Barlow')
        if (['V','M','F','R','Z'].includes(key)) hit('Key'+key,label,x-4,h-pad-32,widths[i],35)
        x+=widths[i]
      })
    } else if (small && h>698 && (lesson || initial)) {
      rounded(g,(w-292)*.5,y+93,292,37,9,panel)
      text(g,lesson ? 'CLICK  Fire     R  Reload     Z  Put away' : `WASD  ${p.id<0?'Move':'Drive'}     E  Talk     V  Rides     M  Map`,
        w/2,y+112,'800 14px Barlow',white,'center')
    }
    const waypointY=small ? y+((lesson || initial) && h>698?165:120) : wide ? y : y+68
    if (game.target) {
      const d=Math.sqrt(dist2(p,game.target))
      const ty=waypointY
      rounded(g,w/2-66,ty-19,132,38,19,panel)
      g.save()
      g.translate(w/2-42,ty)
      g.rotate(heading(game.target.x-p.x,game.target.z-p.z)-controls.yaw)
      icon(g,'nav',0,0,16,amber,true)
      g.restore()
      text(g,d>1000?`${(d/1000).toFixed(2)} km`:`${Math.round(d)} m`,w/2+9,ty,'800 16px Barlow',white,'center')
    }
    this.job(g,w,h,small,wide,y,hit)
    if (this.toast && this.toast.label && game.time-this.toast.at<2.35) {
      const {label,points,at}=this.toast
      const elapsed=game.time-at
      const ty=Math.max(small?h*.28:h*.157,game.waypoint?waypointY+54:0)-clamp(elapsed*7)*8
      g.globalAlpha=clamp((2.35-elapsed)*3.5)
      shade(g)
      if (points) {
        text(g,`+${points}  ×${game.chain}`,w/2,ty,'italic 900 32px Barlow',amber,'center')
        text(g,label.toUpperCase(),w/2,ty+32,'italic 900 18px Barlow',white,'center')
      } else {
        g.font='800 16px Barlow'
        const tw=g.measureText(label).width+42
        rounded(g,(w-tw)/2,ty-18,tw,37,10,panel)
        text(g,label,w/2,ty,'800 16px Barlow',white,'center')
      }
      shade(g,0)
      g.globalAlpha=1
    }
    this.people(w,h,small,hit)
    if (arsenal.armed) weapons.crosshair(g,w,h,scale)
    const since=game.time-game.arrested
    if (since<BLACKOUT) {
      // The cut to the nearest road happens behind this.
      g.globalAlpha=clamp((BLACKOUT-since)/.75)
      g.fillStyle='#040a15'
      g.fillRect(0,0,w,h)
      shade(g)
      text(g,'BUSTED',w/2,h/2,`italic 900 ${small?66:98}px Condensed`,white,'center')
      shade(g,0)
      g.globalAlpha=1
    }
  }
}
