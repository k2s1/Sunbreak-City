import * as T from 'three'
import { signage, verticalSign } from './art.js'
import { evening, facade } from './facades.js'
import { color, mesh, pose, Shape } from './geometry.js'
import { lamps, sheer } from './light.js'
import { random, smooth } from './math.js'
import { reflected } from './render.js'
import { tiles } from './surfaces.js'

const white = 0xffffff, plaster = 0xf3eadb, gravel = 0xa8a199, steel = 0x9aa4ab
const neons = [0xff2d78,0x19d8ff,0xa44bff,0xff7a1f,0x2fffb0,0xff43c4]
const bays = size=>Math.max(2,Math.round(size/3.6))
// Buildings on Ocean Drive all have neon, elsewhere only some of them do.
const neonAt = o=>o.x>-67 || o.id%7===2 ? neons[(o.id*5+o.sign)%neons.length] : 0
const pitched = o=>o.type===1 && o.floors<=4 && !(o.x>-67 && o.sign<8)

function wrap(s,o,y,h,v,c) {
  const l = o.x-o.w/2, r = o.x+o.w/2, t = o.z-o.d/2, b = o.z+o.d/2
  const u = bays(o.w)/4, u2 = bays(o.d)/4, top = y+h
  const front = [0,0,u,0,u,v,0,v], side = [0,0,u2,0,u2,v,0,v]
  s.finish((o.id*.618034+.07)%1,o.trim)
    .face(c,[l,y,b],[r,y,b],[r,top,b],[l,top,b],front)
    .face(c,[r,y,t],[l,y,t],[l,top,t],[r,top,t],front)
    .face(c,[r,y,b],[r,y,t],[r,top,t],[r,top,b],side)
    .face(c,[l,y,t],[l,y,b],[l,top,b],[l,top,t],side)
}
// The low wall around a flat roof: outside, inside and its top.
function rim(s,c,cap,{x,z,w,d},y,h,out=.06,thick=.32) {
  const L = [x-w/2-out,x+w/2+out], F = [z-d/2-out,z+d/2+out], l = [L[0]+thick,L[1]-thick], f = [F[0]+thick,F[1]-thick], top = y+h
  s.face(c,[L[0],y,F[1]],[L[1],y,F[1]],[L[1],top,F[1]],[L[0],top,F[1]]).face(c,[L[1],y,F[0]],[L[0],y,F[0]],[L[0],top,F[0]],[L[1],top,F[0]])
    .face(c,[L[1],y,F[1]],[L[1],y,F[0]],[L[1],top,F[0]],[L[1],top,F[1]]).face(c,[L[0],y,F[0]],[L[0],y,F[1]],[L[0],top,F[1]],[L[0],top,F[0]])
    .face(c,[l[1],y,f[1]],[l[0],y,f[1]],[l[0],top,f[1]],[l[1],top,f[1]]).face(c,[l[0],y,f[0]],[l[1],y,f[0]],[l[1],top,f[0]],[l[0],top,f[0]])
    .face(c,[l[1],y,f[0]],[l[1],y,f[1]],[l[1],top,f[1]],[l[1],top,f[0]]).face(c,[l[0],y,f[1]],[l[0],y,f[0]],[l[0],top,f[0]],[l[0],top,f[1]])
    .face(cap,[L[0],top,F[1]],[L[1],top,F[1]],[l[1],top,f[1]],[l[0],top,f[1]]).face(cap,[L[1],top,F[0]],[L[0],top,F[0]],[l[0],top,f[0]],[l[1],top,f[0]])
    .face(cap,[L[1],top,F[1]],[L[1],top,F[0]],[l[1],top,f[0]],[l[1],top,f[1]]).face(cap,[L[0],top,F[0]],[L[0],top,F[1]],[l[0],top,f[1]],[l[0],top,f[0]])
}
// Four clay slopes meeting in a ridge along the longer side.
function hip(s,{x,z,w,d},y) {
  const l = x-w/2-.75, r = x+w/2+.75, t = z-d/2-.75, b = z+d/2+.75, run = Math.min(r-l,b-t)/2, h = y+run*.42, slope = run*1.085
  const [p,q] = r-l>b-t ? [[l+run,h,z],[r-run,h,z]] : [[x,h,t+run],[x,h,b-run]]
  const [n,e,so,we] = [[r,y,t],[r,y,b],[l,y,b],[l,y,t]]
  const wide = (r-l), deep = (b-t)
  if (r-l>b-t) {
    s.face(white,so,e,q,p,[0,0,wide,0,wide-run,slope,run,slope]).face(white,n,we,p,q,[0,0,wide,0,wide-run,slope,run,slope])
      .face(white,e,n,q,null,[0,0,deep,0,deep/2,slope]).face(white,we,so,p,null,[0,0,deep,0,deep/2,slope])
  } else {
    s.face(white,e,n,p,q,[0,0,deep,0,deep-run,slope,run,slope]).face(white,we,so,q,p,[0,0,deep,0,deep-run,slope,run,slope])
      .face(white,so,e,q,null,[0,0,wide,0,wide/2,slope]).face(white,n,we,p,null,[0,0,wide,0,wide/2,slope])
  }
}
function roofTop(roof,beacons,o) {
  const {x,z,w,d,h,floors,type} = o, r = random(o.id*7919+13), tall = floors>=8
  const wall = type===3 ? 0x8d99a2 : o.color
  roof.finish(0,.92)
  roof.floor(type===3 ? 0x7f8488 : gravel,x,h+.27,z,w-.4,d-.4)
  if (type===3) rim(roof,0x66727b,steel,o,h-.1,1.5,.1,.36)
  else {
    roof.box(plaster,x,h,z,w+1,.42,d+1)
    rim(roof,wall,plaster,o,h+.2,.95)
  }
  const sx = x+r.range(-.14,.14)*w, sz = z+r.range(-.16,.16)*d, sw = tall ? w*.46 : Math.min(5,w*.32), sd = tall ? d*.42 : Math.min(4.4,d*.3), sh = tall ? 3.7 : 2.5
  roof.box(wall,sx,h+.2+sh/2,sz,sw,sh,sd).box(plaster,sx,h+.26+sh,sz,sw+.35,.16,sd+.35)
  roof.box(0x4a5157,sx+sw/2+.02,h+1.3,sz,.06,2.05,1)
  if (tall) for (let k=0;k<4;k++) roof.box(0x565f66,sx,h+1.35+k*.55,sz,sw+.09,.3,sd*.7)
  if (type!==3 && floors>4 && r()<.6) {
    const tx = x-w*.3, tz = z+(r()<.5 ? -1 : 1)*d*.3, wood = r.pick([0x8a6a4f,0x7a7f83,0x9b8f7f])
    for (const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]) roof.box(0x4d5359,tx+a*1.05,h+1.1,tz+b*1.05,.16,1.8,.16)
    roof.cyl(wood,tx,h+3.3,tz,1.65,2.7,1.6,12).cyl(0x666c70,tx,h+5,tz,1.75,.75,.1,12)
  }
  if (floors>17) {
    const top = h+sh, len = 5+floors*.34
    roof.finish(.6,.5).rod(0xb9c0c4,[sx,top,sz],[sx,top+len,sz],.16,.04,5).rod(0xb9c0c4,[sx+1.6,top,sz+.6],[sx+1.6,top+len*.5,sz+.6],.09,.03,5)
    beacons.box(white,sx,top+len,sz,.34,.4,.34)
    beacons.box(white,x+w/2-.2,h+1.7,z+d/2-.2,.3,.36,.3).box(white,x-w/2+.2,h+1.7,z-d/2+.2,.3,.36,.3)
  }
}

export function towers(scene,island,solid) {
  const walls = [0,1,2,3,4].map(()=>new Shape()), roof = new Shape(), clay = new Shape()
  const ads = new Shape(), blades = new Shape(), neon = new Shape(), beacons = new Shape()
  for (const o of island.houses) {
    const right = o.x+o.w/2, south = o.z+o.d/2, tint = neonAt(o)
    wrap(walls[4],o,0,4.25,.25,0xeef1ee)
    wrap(walls[o.type],o,4.25,o.h-4.25,o.floors/4,o.color)
    if (pitched(o)) {
      roof.finish(0,.9).box(plaster,o.x,o.h-.04,o.z,o.w+1.3,.3,o.d+1.3)
      hip(clay,o,o.h+.1)
    } else roofTop(roof,beacons,o)
    roof.finish(0,.75).box(o.trim,o.x,4.26,o.z,o.w+.7,.44,o.d+.6)
    const cell = [(o.sign%4)*.25+.001,.75-Math.floor(o.sign/4)*.25+.001]
    const uv = [cell[0],cell[1],cell[0]+.248,cell[1],cell[0]+.248,cell[1]+.248,cell[0],cell[1]+.248], y = 4.56, sz = o.z+(o.type===0 ? o.d*.27 : 0)
    // Sign cabinets stand off the wall on short arms.
    roof.finish(.5,.45).box(0x262b33,right+.44,y+1.31,sz,.2,2.78,5.56)
    for (const s of [-1,1]) roof.box(0x262b33,right+.18,y+1.3,sz+s*1.8,.4,.14,.14)
    ads.face(white,[right+.55,y,sz+2.7],[right+.55,y,sz-2.7],[right+.55,y+2.62,sz-2.7],[right+.55,y+2.62,sz+2.7],uv)
    if (o.x>-67 && o.sign<8 && o.h>12) {
      const x = right+1.17, ty = Math.min(o.h+1.1,18), z = south-.92
      roof.finish(.2,.4).box(0xc93a33,x,ty-4.9,z,1.75,10.09,.5).box(steel,x-.7,ty-1.6,z,1.2,.12,.12).box(steel,x-.7,ty-8.2,z,1.2,.12,.12)
      blades.face(white,[x-.82,ty-9.8,z+.26],[x+.82,ty-9.8,z+.26],[x+.82,ty,z+.26],[x-.82,ty,z+.26])
        .face(white,[x+.82,ty-9.8,z-.26],[x-.82,ty-9.8,z-.26],[x-.82,ty,z-.26],[x+.82,ty,z-.26])
      for (const s of [-1,1]) neon.box(tint,x+s*.9,ty-4.9,z,.07,10.1,.34)
    } else {
      roof.box(0x262b33,o.x,y+1.5,south+.3,6.16,3.16,.2)
      ads.face(white,[o.x-3,y,south+.41],[o.x+3,y,south+.41],[o.x+3,y+3,south+.41],[o.x-3,y+3,south+.41],uv)
    }
    if (tint) {
      // Glass tubes follow the ledges on the street side and around the corner.
      const line = (y,out)=>neon.box(tint,right+out,y,o.z,.075,.075,o.d+out*2).box(tint,o.x,y,south+out,o.w+out*2,.075,.075)
      line(4.52,.40)
      if (!pitched(o)) line(o.h+.30,.54)
      if (o.type===0 || (o.type===1 && !pitched(o))) for (let i=2;i<o.floors;i+=2) line(4.52+i*3.4,o.type ? .36 : .60)
      if (o.type===0) for (const s of [-1,1]) neon.box(tint,right+.72,4.6+(o.h-2.4)/2,o.z+s*.62,.075,o.h-2.4,.075)
    }
  }
  for (const [i,s] of walls.entries()) reflected(mesh(scene,s,facade(i)))
  const signs = [[ads,signage()],[blades,verticalSign()]].map(([s,map])=>{
    const mat = new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.1,roughness:.35})
    reflected(mesh(scene,s,mat,false))
    return mat
  })
  const tubes = new T.MeshBasicMaterial({vertexColors:true}), blinks = new T.MeshBasicMaterial({color:0xff1208})
  reflected(mesh(scene,neon,tubes,false,false))
  mesh(scene,beacons,blinks,false,false)
  reflected(mesh(scene,roof,solid))
  reflected(mesh(scene,clay,tiles()))
  return {signs,tubes,blinks}
}

// Small parts that only appear around the player, one box or prop per call.
export function defineTrim(bank,solid) {
  bank.define('detail',new Shape().box(white,0,0,0,1,1,1),solid)
  const unit = new Shape().finish(.3,.55).box(0xc9ccca,0,.62,0,1.7,1.05,1.15).box(0x81868a,0,.07,0,1.5,.14,1)
  for (const x of [-.4,.4]) unit.finish(.2,.8).cyl(0x2c3034,x,1.16,0,.33,.05,.33,12).finish(.7,.4).torus(0xaeb3b6,x,1.2,0,.33,.028,Math.PI/2,0,0,14,4)
  for (let k=0;k<4;k++) unit.finish(.2,.7).box(0x54595d,0,.4+k*.15,.585,1.45,.05,.02)
  bank.define('unit',unit,solid)
  const pane = sheer(new T.MeshStandardMaterial({color:0x7fb9bb,roughness:.06,metalness:.25,transparent:true,opacity:.34,side:T.DoubleSide,depthWrite:false}))
  bank.define('pane',new Shape().box(white,0,0,0,1,1,1),pane,false,false,2)
}
export function architecture(bank,o,near,far) {
  const {x,z,w,d,h,floors,type,trim} = o, rx = x+w*.5
  const add = (c,x,y,z,w,h,d,rz=0)=>bank.put('detail',pose(x,y,z,0,0,rz,w,h,d),c)
  const flat = !pitched(o)
  if (type===2) {
    for (let i=0;i<floors;i++) {
      const y = 4.3+i*3.4
      add(plaster,x,y,z,w+1.9,.2,d+1.9)
      if (!far) continue
      // Glass balustrades with a steel rail on top.
      const W = w+1.84, D = d+1.84
      for (const s of [-1,1]) {
        add(steel,x+s*W/2,y+1.08,z,.055,.055,D)
        add(steel,x,y+1.08,z+s*D/2,W,.055,.055)
        if (!near) continue
        bank.put('pane',pose(x+s*W/2,y+.6,z,0,0,0,.025,.86,D-.1))
        bank.put('pane',pose(x,y+.6,z+s*D/2,0,0,0,W-.1,.86,.025))
      }
    }
  } else {
    const step = type===0 ? 2 : type===3 ? 5 : 1, margin = type===0 ? 1.1 : .6
    for (let i=0;i<floors;i+=step) add(type===3 ? 0x7d8f9b : plaster,x,4.3+i*3.4,z,w+margin,.22,d+margin)
  }
  if (flat) add(type===3 ? 0x566b78 : trim,x,h-.45,z,w+.62,.42,d+.62)
  for (const side of [-1,1]) {
    const sz = z+side*(d*.5-.6)
    if (type===3) add(0xb4c2c8,x,h*.5,sz,w+.7,h,.4)
    else {
      add(plaster,rx+.1,h*.5,sz,.54,h,1.3)
      add(trim,rx+.36,h*.5,sz,.095,h,.4)
    }
    if (flat && (type===1 || type===0)) {
      add(plaster,x,h+.55,sz,w+.27,1.4,1.13)
      add(trim,rx+.31,h+.5,sz,.4,1.9,1.1)
    }
  }
  if (type===0) {
    // The stepped tower in the middle of the front is what makes a deco hotel.
    add(o.color,rx+.2,h*.5+2.6,z,.7,h-3.4,2.5)
    add(plaster,rx+.24,h*.5+3.1,z,.86,h-4.2,1.1)
    add(trim,rx+.32,h+1.3,z,.9,.16,2.9)
  }
  if (flat && far) {
    const r = random(o.id*31+7), n = Math.min(7,2+Math.floor(w*d/170))
    for (let k=0;k<n;k++) {
      const px = x+(k%2 ? 1 : -1)*w*r.range(.27,.38), pz = z+d*(-.36+.72*(k+.5)/n)
      bank.put('unit',pose(px,h+.27,pz,0,r()<.5 ? 0 : Math.PI/2,0,r.range(.85,1.25)))
    }
  }
  if (!near) return
  const n = bays(d), bay = d/n
  for (let k=0;k<=n;k+=2) {
    const sz = z+d*.5-Math.min(d-.3,Math.max(.3,k*bay))
    add(plaster,rx+.07,2.1,sz,.55,4.2,.5)
    add(trim,rx+.14,.3,sz,.66,.6,.62)
  }
  if (o.sign>=8) {
    const n = Math.ceil((d-1)/.94)
    for (let k=0;k<n;k++) {
      const c = k%2 ? 0xfff4db : trim, sz = z-d*.5+1+k*.94
      add(c,rx+.96,3.47,sz,2.15,.05,.942,-.285)
      add(c,rx+1.961,3.04,sz,.03,.32,.942)
    }
  } else {
    add(0x2f3a45,rx+1.13,3.51,z,2.41,.14,d*.8)
    add(trim,rx+1.2,3.75,z,2.58,.4,d*.81)
    add(plaster,rx+1.26,3.97,z,2.71,.11,d*.83)
    for (const s of [-1,1]) add(plaster,rx+1.96,1.74,z+s*d*.34,.26,3.5,.26)
  }
}
// Where a lit front throws its light on the pavement.
export function shopfront(o,list) {
  const x = o.x+o.w*.5, neon = neonAt(o), n = Math.max(1,Math.round(o.d/13))
  for (let k=0;k<n;k++) list.push({x:x+1.5,y:2.9,z:o.z+(k-(n-1)/2)*o.d/n,tint:neon ? color(neon) : null})
  return list
}
export function lightFronts(list,night) {
  if (night<.05) return
  for (const {x,y,z,tint} of list) {
    lamps.add(x,y,z,9.5,1.5*night,1.12*night,.74*night)
    if (tint) lamps.add(x+1.6,5.2,z,13,tint.r*1.9*night,tint.g*1.9*night,tint.b*1.9*night)
  }
}
// `power` turns radiance on the ground into what the camera needs to see it as bright.
export function lightSigns({signs,tubes,blinks},night,exposure,time) {
  evening.value = smooth(0,.8,night)
  for (const m of signs) m.emissiveIntensity = .06+night*1.5/exposure*1.6
  tubes.color.setScalar((.5+night*7.5)/exposure)
  blinks.color.setRGB(1,.05,.02).multiplyScalar((.2+night*14*smooth(.3,.7,Math.sin(time*2.3)*.5+.5))/exposure)
}
