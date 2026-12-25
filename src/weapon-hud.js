import { amber, disc, lettering as text, line, mint, navy, rounded } from './charts.js'
import { silhouette } from './arms.js'
import { WEAPONS } from './weapons.js'
import { TAU, clamp, damp } from './math.js'

const white='#fff', panel='rgba(8,21,39,.78)', coral='#ff6a55', pale='#b9d3e2', shadow='#05101fb0'
const keys=[['6','Digit6'],['7','Digit7'],['8','Digit8'],['9','Digit9'],['0','Digit0'],['–','Minus']], SLOT=36, STEP=39, WIDTH=192

// Strokes a shape twice so that it reads on bright sand and on dark streets.
function outlined(g,width,c,trace) {
  for (const [extra,style] of [[2.2,shadow],[0,c]]) {
    g.beginPath()
    trace()
    g.lineWidth=width+extra
    g.strokeStyle=style
    g.stroke()
  }
}

export class WeaponHud {
  constructor(game,controls) {
    this.game=game
    this.controls=controls
    this.icons=new Map()
    this.gap=9
    this.time=0
  }
  // Drawing the silhouettes takes a few milliseconds, so they are made when the window changes size.
  resize(k) {
    if (k===this.k) return
    this.k=k
    for (const c of [white,navy]) WEAPONS.forEach((w,i)=>this.icons.set(i+c,silhouette(i,Math.round(30*k),Math.round(20*k),c)))
  }
  strip(g,right,y,slots,hit) {
    const {game,controls}=this, {arsenal}=game
    let x=right-slots.length*STEP+STEP-SLOT
    if (game.player.swimming) g.globalAlpha=.45
    for (const i of slots) {
      const [label,code]=keys[i], on=arsenal.current===i
      rounded(g,x,y,SLOT,40,8,on ? mint : controls.hover===code ? '#15455c' : panel)
      text(g,label,x+6,y+9.5,'800 11px Barlow',on ? navy : pale)
      g.drawImage(this.icons.get(i+(on ? navy : white)),x+3,y+16,30,20)
      hit(code,`${on ? 'Put away' : 'Draw'} ${WEAPONS[i].name}  [${label}]`,x-1,y-2,STEP-1,44)
      x+=STEP
    }
    g.globalAlpha=1
  }
  ammo(g,x,y,w,h,brief) {
    const {arsenal,player}=this.game, {weapon,current,hold}=arsenal
    const left=arsenal.ammo[current], full=weapon.size, busy=arsenal.reloading>0, low=!busy && left<=full/4
    rounded(g,x,y,w,h,9,panel)
    text(g,weapon.name,x+11,y+(brief ? 13 : 15),`800 ${brief ? 14 : 16}px Barlow`)
    text(g,busy ? 'Reloading' : low && player.id<0 ? 'R to reload' : weapon.type,x+11,y+(brief ? 27 : 31),
      '600 12px Barlow',busy ? amber : low ? '#ff9f8f' : pale)
    let end=x+w-11
    if (!brief) {
      text(g,'/ '+full,end,y+24,'800 13px Barlow',pale,'right')
      end-=g.measureText('/ '+full).width+5
    }
    text(g,String(left),end,y+(brief ? 20 : 21),`italic 800 ${brief ? 27 : 32}px Condensed`,low ? coral : white,'right')
    const part=busy ? hold.reload : left/full
    rounded(g,x+11,y+h-6,w-22,3,1.5,'#ffffff29')
    if (part>0) rounded(g,x+11,y+h-6,(w-22)*clamp(part),3,1.5,busy ? amber : low ? coral : mint)
  }
  // On foot all five slots sit above the ride button. In a ride the two that fit sit above the speedometer.
  panels(g,right,bottom,hit) {
    const {arsenal,player}=this.game, foot=player.id<0
    const slots=WEAPONS.map((w,i)=>i).filter(i=>foot || WEAPONS[i].side)
    this.strip(g,right,bottom-40,slots,hit)
    if (!arsenal.armed) return
    if (foot) this.ammo(g,right-WIDTH,bottom-94,WIDTH,48)
    else {
      const w=WIDTH-slots.length*STEP
      this.ammo(g,right-WIDTH,bottom-40,w,40,true)
    }
  }
  crosshair(g,w,h,scale) {
    const {game,controls}=this, {arsenal}=game, {weapon,hold,mark}=arsenal
    const {reticle,camera,firstPerson,aim}=controls
    const x=reticle.x/scale, y=reticle.y/scale
    const dt=clamp(game.time-this.time,0,.1)
    this.time=game.time
    const spread=weapon.rocket ? 0 : Math.tan(arsenal.spread)/Math.tan(camera.fov*Math.PI/360)*h/2
    this.gap=damp(this.gap,4+spread,24,dt)
    // The cursor takes over while it points at a button.
    if (controls.hover) return
    const {gap}=this, c=arsenal.over==='person' || arsenal.over==='car' ? coral : white
    const sights=firstPerson && aim>.5, busy=arsenal.reloading>0
    g.save()
    g.translate(x,y)
    g.lineCap='round'
    g.globalAlpha=clamp(hold.rise*1.2)*(busy ? .45 : 1)
    if (!sights) outlined(g,2,c,()=>{
      if (weapon.rocket) {
        const s=arsenal.locked ? 15 : 19
        for (const [u,v] of [[1,1],[1,-1],[-1,-1],[-1,1]]) {
          g.moveTo(u*s,v*(s-8))
          g.lineTo(u*s,v*s)
          g.lineTo(u*(s-8),v*s)
        }
      } else if (weapon.pellets) for (let i=0;i<4;i++) {
        const a=i*TAU/4+.36
        g.moveTo(Math.cos(a)*gap,Math.sin(a)*gap)
        g.arc(0,0,gap,a,a+TAU/4-.72)
      } else for (const [u,v] of weapon.type==='Rifle' ? [[1,0],[-1,0],[0,1]] : [[1,0],[-1,0],[0,1],[0,-1]]) {
        const l=gap+(weapon.type==='Pistol' ? 6 : 9)
        g.moveTo(u*gap,v*gap)
        g.lineTo(u*l,v*l)
      }
    })
    disc(g,0,0,sights ? 2.6 : 2.4,shadow)
    disc(g,0,0,1.4,c)
    g.globalAlpha=1
    if (busy) {
      g.lineCap='butt'
      outlined(g,3,'#ffffff3d',()=>g.arc(0,0,27,0,TAU))
      outlined(g,3,amber,()=>g.arc(0,0,27,-TAU/4,-TAU/4+TAU*hold.reload))
    }
    const age=mark ? game.time-mark.at : 9, down=mark?.kind==='down', life=down ? .38 : .19
    if (age<life) {
      const near=(down ? 9 : 7)+age*18, far=near+(down ? 10 : 6)
      g.lineCap='round'
      g.globalAlpha=clamp((life-age)*12)
      outlined(g,down ? 3 : 2.2,down ? '#ff5a45' : white,()=>{
        for (const [u,v] of [[.7,.7],[.7,-.7],[-.7,-.7],[-.7,.7]]) {
          g.moveTo(u*near,v*near)
          g.lineTo(u*far,v*far)
        }
      })
    }
    g.restore()
    if (controls.wanted && !controls.locked && !controls.asking && !controls.cursorOnly) {
      rounded(g,w/2-62,h*.5+62,124,34,17,panel)
      text(g,'Click to aim',w/2,h*.5+80,'800 15px Barlow',white,'center')
    }
  }
}
