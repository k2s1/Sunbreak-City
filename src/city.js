import * as T from 'three'
import { BLOCK, COLS, END, PIER, ROAD, ROWS, WEST, beachHeight, roadX, shore } from './island.js'
import { facade, paving, signage, verticalSign } from './art.js'
import { color, Instances, mesh, pose, Shape } from './geometry.js'
import { Attractions, defineProps } from './scenery.js'
import { profiles } from './graphics.js'
import { clamp, random } from './math.js'

const white = 0xffffff, plaster = 0xfff8e9
function strip(s, l0, l1, r0, r1, top, bottom, y, u, v, tint = white) {
  s.face(tint, [l1,y,bottom], [r1,y,bottom], [r0,y,top], [l0,y,top], [0,0,u,0,u,v,0,v])
}
function ground(scene, island, solid) {
  const road = new Shape(), tar = new Shape(), pavers = new Shape(), sand = new Shape(), grass = new Shape()
  const wood = new Shape(), marks = new Shape(), details = new Shape(), pools = new Shape()
  const k = ROAD, c = k + .05
  function street(i, z) { return roadX(i,z) }
  for (let j = -ROWS; j <= ROWS; j++) {
    const top = j * BLOCK, end = top + BLOCK
    for (let i = 0; i <= COLS; i++) {
      const x = street(i, top)
      tar.floor(white, x, 0, top, k * 2 + .04, k * 2, 1, 1)
      if (i < COLS) {
        const l = street(i + 1,top) + k, r = x - k, len = r - l
        road.face(white, [l,0,top-k], [l,0,top+k], [r,0,top+k], [r,0,top-k],
          [0,0,1,0,1,len/13.2,0,len/13.2])
        if (!i) {
          for (let n = -4; n <= 4; n++) marks.floor(0xfff9ea, x - k - 1.95, .014, top + n * 1.17, 2.6,.62)
          marks.floor(white,x-k-3.95,.013,top+3, .25,5.65)
        }
      }
      if (j === ROWS) continue
      const t = top + k, b = end - k, a1 = street(i,t), a2 = street(i,b)
      strip(road, a1-k, a2-k, a1+k, a2+k, t, b, 0, 1, (b-t)/13.2)
      for (const sign of [-1, 1]) {
        const u = a1 + sign * k, v = a2 + sign * k
        marks.face(0xded3c0, [u,-.03,t], [v,-.03,b], [v,.08,b], [u,.08,t])
      }
      if (i < COLS) {
        const l = street(i+1, t) + k
        strip(pavers, l, l, a1-k, a2-k, t, b, .076, Math.round((a1-l-k)/5), (b-t)/5)
      }
      if (!i || (i+j)%3 === 0) {
        for (const z of [t + 2, b - 2]) {
          const cx = street(i,z)
          for (let n = -4; n <= 4; n++) marks.floor(0xfaf7e9,cx + n * 1.18,.015,z,.65,2.6)
          const ahead = z < top + 30 ? 1 : -1
          marks.floor(white,cx + 3.02*ahead,.016,z + 2.13*ahead,5.51,.27)
        }
      }
    }
    if (j === ROWS) continue
    const a = street(0, top), b = street(0, end)
    strip(pavers, a+k,b+k,a+11.6,b+11.6,top,end,.076,1,29,0xfff1e7)
    strip(wood, a+9.8,b+9.8,a+12.55,b+12.55,top,end,.097,1,26)
    pavers.floor(white, WEST - k - 2, .075, top + BLOCK/2, 4, BLOCK, 1,29)
  }
  for (const side of [-1,1]) {
    pavers.floor(white, (WEST + roadX(0,side*END))*.5, .076, side*(END+9), -WEST+roadX(0,side*END)+16, 5, 239,1)
    sand.floor(white,WEST/2,-.035,side*(END+10),-WEST+130,33,215,5)
  }
  sand.floor(white, WEST-14, -.1, 0, 27, END*2+45, 5,800)
  const bands = [null, -16, -10, -6, -3, -1, 0, 2, 5, 16]
  for (let z = -END-16; z < END+16; z += 4) {
    for (let i = 1; i < bands.length; i++) {
      const at = (n, zz) => {
        const x = n === 0 ? street(0,zz)+11.4 : shore(zz)+bands[n]
        return [x,beachHeight(x,zz),zz]
      }
      const p = [at(i-1,z+4),at(i,z+4),at(i,z),at(i-1,z)]
      sand.face(i > 4 ? 0xe1cfbd : white, ...p, p.flatMap(([x,,z]) => [x/6,-z/6]))
    }
  }
  for (const o of island.parks) {
    grass.floor(white,o.x,.1,o.z,o.w,o.d,o.w/6,o.d/6)
    pavers.floor(0xffe9d7,o.x,.112,o.z,4,o.d,1,25)
    pavers.floor(0xffe9d7,o.x,.119,o.z,o.w,4,20,1)
  }
  for (const o of island.yards) {
    tar.floor(0xb9b5be,o.x,.093,o.z,o.w,o.d,o.w/13,o.d/13)
    for (const side of [-1,1]) for (let k = -7; k <= 7; k++) {
      marks.floor(0xffebce,o.x+side*18,.116,o.z + k*7,.16,4.5)
    }
  }
  for (const o of island.pools) {
    marks.floor(0xfffcf5,o.x,.095,o.z,o.w+1.4,o.d+1.4)
    marks.floor(0x1d99af,o.x,.103,o.z,o.w+.36,o.d+.36)
    pools.floor(white,o.x,.126,o.z,o.w,o.d,o.w/6,o.d/6)
    for (const d of [-1,1]) {
      details.torus(0xd3e5e5,o.x-o.w*.5,.22,o.z+d*.31,.34,.035,0,0,0,12)
    }
  }
  wood.floor(white,67,.16,PIER,110,18,21,4)
  wood.floor(white,69,.16,PIER-17,58,16,11,4)
  for (let x=18;x<122;x+=6) for (const s of [-1,1]) {
    details.cyl(0x75493c,x,-1.8,PIER+s*8.5,.24,4)
  }
  details.box(0x9b6344,67,-.03,PIER,109.95,.34,17.96)
  details.box(0x9b6344,69,-.03,PIER-17,57.95,.34,15.97)
  const dockMat = new T.MeshLambertMaterial({ map:paving('wood'), vertexColors:true })
  const base = {}
  for (const [kind,shape] of Object.entries({road,tar, sand,grass,stone:pavers,wood})) {
    const mat = kind === 'wood' ? dockMat : kind === 'road' || kind === 'tar'
      ? new T.MeshPhongMaterial({ map:paving(kind), vertexColors:true, shininess:20, specular:0x17191d })
      : new T.MeshLambertMaterial({ map:paving(kind), vertexColors:true })
    mesh(scene,shape,mat,false)
    base[kind] = mat
  }
  mesh(scene,marks,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false)
  mesh(scene,details,solid)
  const pool = new T.ShaderMaterial({
    uniforms:{time:{value:0}, night:{value:0}}, vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float time, night; varying vec2 st;
      void main(){
        vec2 p=st*36.;
        float t=time*.6;
        float caustic=sin(p.x+t+sin(p.y*.73)) + sin(p.y-t+sin(p.x*.9+t));
        vec3 c=mix(vec3(.045,.685,.784),vec3(.32,.936,.963),caustic*.17+.5);
        gl_FragColor=vec4((c+.24*smoothstep(1.79,2.,caustic))*(1.-.46*night),1.);
      }`
  })
  mesh(scene,pools,pool,false,false)
  return { pool, road:base.road, tar:base.tar }
}

function towers(scene, island, solid) {
  const walls = [0,1,2,3,4].map(() => new Shape()), roof = new Shape()
  const ads = new Shape(), hotels = new Shape()
  function wrap(s, o, y, h, v, c) {
    const l = o.x-o.w/2, r = o.x+o.w/2, t = o.z-o.d/2, b = o.z+o.d/2
    const u = Math.max(.5, Math.round(o.w/3.6)/4), u2 = Math.max(.5, Math.round(o.d/3.6)/4)
    const front = [0,0,u,0,u,v,0,v], side = [0,0,u2,0,u2,v,0,v]
    const top = y + h
    s.face(c,[l,y,b],[r,y,b],[r,top,b],[l,top,b],front)
      .face(c,[r,y,t],[l,y,t],[l,top,t],[r,top,t],front)
      .face(c,[r,y,b],[r,y,t],[r,top,t],[r,top,b],side)
      .face(c,[l,y,t],[l,y,b],[l,top,b],[l,top,t],side)
  }
  for (const o of island.houses) {
    wrap(walls[4],o,0,4.25,.25,0xf6fbfc)
    wrap(walls[o.type],o,4.25,o.h-4.25,o.floors/4,o.type === 3 ? 0xe5f8ff : o.color)
    roof.box(plaster,o.x,o.h,o.z,o.w+1,.49,o.d+1)
    roof.box(o.type === 3 ? 0xacc3d0 : o.color,o.x,o.h+1.02,o.z,o.w*.43,2.3,o.d*.46)
    roof.box(o.trim,o.x,4.26,o.z,o.w+.7,.44,o.d+.6)
    const sign = o.sign
    const u = (sign%4)*.25 + .001, v = .75 - Math.floor(sign/4)*.25 + .001
    const uv = [u,v,u+.248,v,u+.248,v+.248,u,v+.248]
    const right = o.x + o.w/2
    const y = 4.16
    ads.face(white,[right+.46,y,o.z+2.7],[right+.46,y,o.z-2.7],[right+.46,y+2.62,o.z-2.7],[right+.46,y+2.62,o.z+2.7],uv)
    const b = o.z+o.d/2
    if (o.x > -67 && sign < 8 && o.h > 12) {
      const x = right + 1.17, ty = Math.min(o.h + 1.1,18)
      roof.box(0xe25143,x,ty-4.9,b-.92,1.65,9.99,.5)
      hotels.face(white,[x-.82,ty-9.8,b-.66],[x+.82,ty-9.8,b-.66],[x+.82,ty,b-.66],[x-.82,ty,b-.66])
      hotels.face(white,[x+.82,ty-9.8,b-1.18],[x-.82,ty-9.8,b-1.18],[x-.82,ty,b-1.18],[x+.82,ty,b-1.18])
    } else {
      ads.face(white,[o.x-3,y,b+.43],[o.x+3,y,b+.43],[o.x+3,y+3,b+.43],[o.x-3,y+3,b+.43],uv)
    }
  }
  const mats = walls.map((s,i) => {
    const mat = facade(i)
    mesh(scene,s,mat)
    return mat
  })
  for (const [s,map] of [[ads,signage()],[hotels,verticalSign()]]) {
    const mat = new T.MeshLambertMaterial({ map, emissiveMap:map, emissive:0xffffff, emissiveIntensity:.22 })
    mesh(scene,s,mat,false)
    mats.push(mat)
  }
  mesh(scene,roof,solid)
  return mats
}
function architecture(bank, o, near) {
  const { x,z,w,d,h,floors,type,trim } = o
  const add = (c,x,y,z,w,h,d,rz = 0) => bank.put('detail',pose(x,y,z,0,0,rz,w,h,d),c)
  const rx = x+w*.5
  const step = type === 0 ? 2 : type === 3 ? 5 : 1
  for (let i=0; i<floors; i+=step) {
    const margin = type === 2 ? 1.76 : type === 0 ? 1.1 : .6
    add(type === 3 ? 0x7d96a8 : plaster,x,4.3 + i*3.4,z,w+margin,.22,d+margin)
  }
  add(type === 3 ? 0x578da7 : trim,x,h-.45,z,w+.62,.49,d+.62)
  for (const side of [-1,1]) {
    const sz = z+side*(d*.5-.6)
    add(plaster,rx+.1,h*.5,sz,.54,h,1.5)
    add(trim,rx+.36,h*.5,sz,.095,h,.47)
    if (type === 3) add(0xc6d8dd,x,h*.5,sz,w+.7,h,.51)
    if (type === 1 || type === 0) {
      add(plaster,x,h+.42,sz,w+.27,1.2,1.13)
      add(trim,rx+.31,h+.38,sz,.4,1.7,1.1)
    }
  }
  if (!near) return
  for (let zz = -d*.5+1; zz < d*.5-.5; zz+=5.4) {
    add(plaster,rx+.07,2.1,z+zz,.55,4.2,.55)
    add(trim,rx+.14,.45,z+zz,.71,.89,.71)
  }
  if (o.sign >= 8) {
    const n = Math.ceil((d-1)/.94)
    for (let k=0; k<n; k++) {
      const c = k%2 ? 0xfff4db : trim
      const sz = z-d*.5+1+k*.94
      add(c,rx+.96,3.47,sz,2.15,.105,.942,-.285)
      add(c,rx+1.961,3.04,sz,.09,.32,.942)
    }
  } else {
    add(0x374959,rx+1.13,3.51,z,2.41,.18,d*.8)
    add(trim,rx+1.2,3.75,z,2.58,.4,d*.81)
    add(plaster,rx+1.26,3.97,z,2.71,.11,d*.83)
    for (const s of [-1,1]) add(plaster,rx+1.96,1.74,z+s*d*.34,.26,3.5,.26)
  }
}

function jumps(scene, island, solid) {
  const pieces = new Shape()
  for (const {x,z,a,w,d,h,sin,cos} of island.ramps) {
    const p = (dx, t, lift = 0) => [x+dx*cos+(t-.5)*d*sin,.09+h*t+lift,z+dx*sin-(t-.5)*d*cos]
    const l = -w/2, r = w/2
    pieces.face(0x383c4c,p(l,0),p(r,0),p(r,1),p(l,1))
    for (const side of [-1,1]) {
      const edge = side*w*.5
      pieces.face(0x2a3947,p(edge,0),p(edge,1),p(edge,1,-h))
      for (let k=0;k<12;k++) {
        const c = k%2 ? 0xffad16 : 0x182a3c
        pieces.face(c,p(edge,k/12,.027),p(edge-side*.68,k/12,.027),p(edge-side*.68,(k+1)/12,.027),p(edge,(k+1)/12,.027))
      }
      for (let k=0; k<3; k++) {
        const t = .12+k*.245
        pieces.face(0xffcf35,p(0,t+.13,.04),p(side*w*.31,t,.04),p(side*w*.31,t+.083,.04),p(0,t+.213,.04))
      }
      for (let k=1;k<=4;k++) pieces.rod(0xff7515,p(edge,k/4,-h*k/4),p(edge,k/4),.13)
    }
    pieces.face(0x374257,p(l,1),p(r,1),p(r,1,-h),p(l,1,-h))
  }
  const mat = solid.clone()
  mat.side = T.DoubleSide
  mesh(scene,pieces,mat)
}

export class City {
  constructor(scene, island) {
    this.island = island
    this.solid = new T.MeshLambertMaterial({vertexColors:true})
    this.ground = ground(scene,island,this.solid)
    this.glow = towers(scene,island,this.solid)
    jumps(scene,island,this.solid)
    this.bank = new Instances(scene)
    this.bank.define('detail',new Shape().box(white,0,0,0,1,1,1),this.solid)
    this.props = defineProps(this.bank,this.solid)
    this.attractions = new Attractions(scene,this.solid)
    this.last = {x:Infinity,z:Infinity}
    this.quality = profiles.High
    this.revision = -1
  }
  refresh(x,z) {
    const { bank,island,quality } = this
    const {range,detail,trees} = quality
    const lights = []
    bank.begin()
    for (const {obj} of island.scenery.near(x,z,range)) {
      if (obj.broken) continue
      const distance = Math.hypot(obj.x-x,obj.z-z)
      if (distance > range) continue
      const {kind,tint,s,a} = obj
      if (distance > detail && !['palm','tree','guard','tower','kiosk','umbrella','light'].includes(kind)) continue
      const transform = pose(obj.x,obj.y,obj.z,0,-a,0,s)
      if (kind === 'palm' || kind === 'tree') {
        if (distance > trees) bank.put(kind+'Far',transform)
        else {
          bank.put(kind,transform)
          if (kind === 'palm') bank.put('fronds',transform)
        }
      } else {
        bank.put(kind,transform,this.props.tint.has(kind) ? tint : white)
        if (this.props.extra.has(kind)) bank.put(kind+'Detail',transform)
      }
      if (kind === 'light' || kind === 'signal') lights.push(obj)
    }
    for (const o of island.houses) {
      const distance = Math.hypot(o.x-x,o.z-z)
      if (distance < range) architecture(bank,o,distance < detail)
    }
    bank.end()
    this.last.x = x
    this.last.z = z
    this.lights = lights
    this.revision = island.revision
  }
  update(game,sky) {
    const { x,z } = game.player
    if (this.revision !== this.island.revision || (x-this.last.x)**2+(z-this.last.z)**2>14**2) this.refresh(x,z)
    const { night } = sky
    this.glow.forEach((mat,i) => { mat.emissiveIntensity = i>=5 ? .27 + night*.91 : night*.81 })
    this.ground.pool.uniforms.time.value = game.time
    this.ground.pool.uniforms.night.value = night
    this.ground.road.specular.setScalar(.014 + .41*game.rain)
    this.ground.road.color.setScalar(1 - .53*game.rain)
    this.ground.tar.color.copy(this.ground.road.color)
    this.ground.tar.specular.copy(this.ground.road.specular)
    this.attractions.update(game,night,this.lights)
  }
}
