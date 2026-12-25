import { BLOCK, COLS, DESTINATIONS, END, PIER, ROAD, WEST, roadX, roadSpawn, shore } from './island.js'
import { BANK } from './bank.js'
import { route } from './route.js'
import { TAU, clamp, dist2 } from './math.js'

export const amber = '#ffb531', mint = '#52f6dd', navy = '#0c1d30'
export function disc(g,x,y,r,c) {
  g.beginPath()
  g.arc(x,y,r,0,TAU)
  g.fillStyle=c
  g.fill()
}
export function line(g,x,y,u,v,width,c) {
  g.beginPath()
  g.moveTo(x,y)
  g.lineTo(u,v)
  g.strokeStyle=c
  g.lineWidth=width
  g.stroke()
}
export function rounded(g,x,y,w,h,r,c) {
  g.beginPath()
  g.roundRect(x,y,w,h,r)
  g.fillStyle=c
  g.fill()
}
export function lettering(g,value,x,y,font,c='#fff',align='left') {
  g.font=font
  g.textAlign=align
  g.textBaseline='middle'
  g.fillStyle=c
  g.fillText(value,x,y)
}
export function pin(g,x,y,r,c=amber) {
  g.fillStyle=c
  g.beginPath()
  g.arc(x,y-r*.28,r,Math.PI*.79,Math.PI*2.21)
  g.lineTo(x,y+r*1.51)
  g.closePath()
  g.fill()
  disc(g,x,y-r*.28,r*.43,navy)
}
function arrow(g,x,y,a,size) {
  g.save()
  g.translate(x,y)
  g.rotate(a)
  g.lineJoin='round'
  g.beginPath()
  g.moveTo(0,-size*1.22)
  g.lineTo(size*.81,size*.88)
  g.lineTo(0,size*.56)
  g.lineTo(-size*.81,size*.88)
  g.closePath()
  g.strokeStyle=navy
  g.lineWidth=size*.29
  g.stroke()
  g.fillStyle='#fff'
  g.fill()
  g.restore()
}
function feature(g,x,y,kind) {
  disc(g,x,y,9.5,navy)
  const c = kind==='wheel'?'#fa6095':kind==='jump'?amber:mint
  disc(g,x,y,8,c)
  if (kind==='wheel') {
    g.beginPath()
    g.arc(x,y-1,4,0,TAU)
    g.strokeStyle=navy
    g.lineWidth=1.28
    g.stroke()
    line(g,x-3,y+5,x,y-1,1.3,navy)
    line(g,x+3,y+5,x,y-1,1.3,navy)
  } else if (kind==='jump') {
    for (const o of [-1,3]) {
      line(g,x-4,y+o,x,y+o-3,1.8,navy)
      line(g,x+4,y+o,x,y+o-3,1.8,navy)
    }
  } else {
    rounded(g,x-4.8,y-1.65,9.6,3.7,1.2,navy)
    rounded(g,x-3.4,y-3.95,6.8,3,1,navy)
    disc(g,x-3,y+2,1.4,navy)
    disc(g,x+3,y+2,1.4,navy)
  }
}

const x0=WEST-113, z0=-END-69, width=-x0+207, height=-z0*2
const ocean = '#157688'
function paintIsland(island) {
  const canvas = document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const g=canvas.getContext('2d')
  g.translate(-x0,-z0)
  g.fillStyle=ocean
  g.fillRect(x0,z0,width,height)
  function region(edge,c) {
    g.beginPath()
    g.moveTo(WEST-17,-END-15)
    for (let z=-END-15;z<=END+15;z+=6) g.lineTo(edge(z),z)
    g.lineTo(WEST-17,END+15)
    g.closePath()
    g.fillStyle=c
    g.fill()
  }
  region(z=>shore(z)+12,'#299b9c')
  region(shore,'#efcf95')
  region(z=>roadX(0,z)+11,'#40546b')
  g.fillStyle='#2b3c54'
  for (const o of island.houses) g.fillRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d)
  g.fillStyle='#3e4c66'
  g.fillRect(BANK.x-BANK.w/2,BANK.z-BANK.d/2,BANK.w,BANK.d)
  g.fillStyle='#5a9976'
  for (const o of island.parks) g.fillRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d)
  g.fillStyle='#28c3ce'
  for (const o of island.pools) g.fillRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d)
  g.fillStyle='#7c7371'
  for (const o of island.yards) g.fillRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d)
  g.fillStyle='#fbdfab'
  g.fillRect(0,PIER-8,121,17)
  g.fillRect(40,PIER-25,58,17)
  g.lineCap='round'
  for (const [size,c] of [[ROAD*2+4,'#27394c'],[ROAD*2-1,'#b2c4c8']]) {
    for (let i=0;i<=COLS;i++) {
      g.beginPath()
      for (let z=-END;z<=END;z+=BLOCK) g.lineTo(roadX(i,z),z)
      g.lineWidth=size
      g.strokeStyle=c
      g.stroke()
    }
    for (let z=-END;z<=END;z+=BLOCK) line(g,WEST,z,roadX(0,z),z,size,c)
  }
  return canvas
}

export class Charts {
  constructor(island) {
    this.island=island
    this.base=paintIsland(island)
  }
  radar(g,cx,cy,r,game,yaw) {
    const p=game.player
    const scale=r/143
    g.save()
    g.translate(cx,cy)
    disc(g,0,0,r+4,'#0c1d30e6')
    disc(g,0,0,r+1.5,'#f3fbffee')
    disc(g,0,0,r,ocean)
    g.save()
    g.clip()
    g.save()
    g.rotate(-yaw)
    g.scale(scale,scale)
    g.drawImage(this.base,x0-p.x,z0-p.z)
    g.restore()
    const ca=Math.cos(yaw),sa=Math.sin(yaw)
    const xy=(o)=>{
      const x=o.x-p.x,z=o.z-p.z
      return [(x*ca+z*sa)*scale,(-x*sa+z*ca)*scale]
    }
    for (const ramp of this.island.ramps) {
      if (dist2(p,ramp)>146**2) continue
      feature(g,...xy(ramp),'jump')
    }
    const pier=DESTINATIONS[1]
    if (dist2(p,pier)<155**2) feature(g,...xy(pier),'wheel')
    if (game.parked) feature(g,...xy(game.parked),'ride')
    for (const car of game.traffic.cars) {
      if (!car.police || car.calm || car.empty) continue
      const [x,z]=xy(car)
      disc(g,x,z,5,navy)
      disc(g,x,z,3.83,Math.sin(game.time*12)>0?'#ff4444':'#5ba8ff')
    }
    for (const officer of game.crowd?.police.active ?? []) {
      const [x,y]=xy(officer)
      disc(g,x,y,3.4,navy)
      disc(g,x,y,2.4,'#8fc6ff')
    }
    if (game.target) {
      // The way there along the streets.
      const pts=route(p,game.target)
      g.setLineDash([5,3])
      g.beginPath()
      g.moveTo(0,0)
      for (const pt of pts.slice(1)) {
        const [x,y]=xy(pt)
        const d=Math.hypot(x,y)
        if (d<r-4) g.lineTo(x,y)
        else {
          g.lineTo(x/d*(r-4),y/d*(r-4))
          break
        }
      }
      g.strokeStyle=amber
      g.lineWidth=3.2
      g.stroke()
      g.setLineDash([])
      const [x,y]=xy(game.target)
      if (Math.hypot(x,y)<r-8) pin(g,x,y,6.2)
      else {
        const d=Math.hypot(x,y)
        disc(g,x/d*(r-9),y/d*(r-9),5,amber)
      }
    }
    const edge=g.createRadialGradient(0,0,r*.4,0,0,r)
    edge.addColorStop(0,'#08192500')
    edge.addColorStop(1,'#051b345c')
    disc(g,0,0,r,edge)
    arrow(g,0,0,(p.id<0?yaw:p.a)-yaw,12.3)
    g.restore()
    const nx = -Math.sin(yaw)*r, ny = -Math.cos(yaw)*r
    disc(g,nx,ny,10.1,navy)
    lettering(g,'N',nx,ny,'800 12px Barlow','#fff','center')
    g.restore()
  }
  drawFull(canvas,game,selected) {
    const dpr=window.devicePixelRatio||1
    const w=canvas.clientWidth, h=canvas.clientHeight
    canvas.width=w*dpr
    canvas.height=h*dpr
    const g=canvas.getContext('2d')
    g.scale(dpr,dpr)
    const wide=w>h*1.65
    const s=wide?Math.min((w-27)/height,(h-17)/width):Math.min((w-16)/width,(h-23)/height)
    g.fillStyle=ocean
    g.fillRect(0,0,w,h)
    g.save()
    g.translate(w/2,h/2)
    if (wide) g.rotate(Math.PI/2)
    g.scale(s,s)
    g.drawImage(this.base,-width/2,-height/2)
    g.restore()
    const locate=(o)=>{
      const x=(o.x-x0-width/2)*s,z=o.z*s
      return wide?[w/2-z,h/2+x]:[w/2+x,h/2+z]
    }
    this.positions=DESTINATIONS.map(locate)
    this.pick=(mx,my)=>{
      const nearest=this.positions.findIndex(([x,y])=>Math.hypot(x-mx,y-my)<16)
      if (nearest>=0) return DESTINATIONS[nearest]
      const x=(wide?my-h/2:mx-w/2)/s+x0+width/2
      const z=(wide?w/2-mx:my-h/2)/s
      const spot = roadSpawn(clamp(x,WEST,roadX(0,z)),clamp(z,-END,END))
      return {...spot,name:'Custom pin'}
    }
    const pos=locate(game.player)
    for (const [i,[x,y]] of this.positions.entries()) {
      if (selected===DESTINATIONS[i]) continue
      disc(g,x,y,10,navy)
      lettering(g,i+1,x,y,'800 12px Barlow','#fff','center')
    }
    if (selected) {
      const target=locate(selected)
      g.setLineDash([4,3])
      line(g,...pos,...target,2.4,amber)
      g.setLineDash([])
      disc(g,...target,12,navy)
      disc(g,...target,10,amber)
      lettering(g,DESTINATIONS.indexOf(selected)+1 || '•',...target,'800 13px Barlow',navy,'center')
    }
    arrow(g,...pos,(wide ? Math.PI/2 : 0)+game.player.a,10)
    disc(g,23,22,13,navy)
    lettering(g,wide?'N ›':'N',23,22,'800 13px Barlow','#fff','center')
  }
}
