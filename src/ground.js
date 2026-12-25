import { BLOCK, COLS, END, PIER, ROAD, ROWS, WEST, beachHeight, roadX, shore } from './island.js'
import { mesh, Shape } from './geometry.js'
import { smooth } from './math.js'
import { reflected } from './render.js'
import { ground, paint } from './surfaces.js'
import { poolWater } from './water.js'

const white = 0xffffff, curb = 0xc9c1b4
function strip(s,l0,l1,r0,r1,top,bottom,y,u,v,tint=white) {
  s.face(tint,[l1,y,bottom],[r1,y,bottom],[r0,y,top],[l0,y,top],[0,0,u,0,u,v,0,v])
}
export function groundwork(scene,island,solid) {
  const road = new Shape(), tar = new Shape(), slabs = new Shape(), sand = new Shape(), lawn = new Shape()
  const planks = new Shape(), lines = new Shape(), details = new Shape().finish(0,.86), pools = new Shape()
  const k = ROAD
  for (let j=-ROWS;j<=ROWS;j++) {
    const top = j*BLOCK, end = top+BLOCK
    for (let i=0;i<=COLS;i++) {
      const x = roadX(i,top)
      tar.floor(white,x,0,top,k*2+.04,k*2)
      if (i<COLS) {
        const l = roadX(i+1,top)+k, r = x-k, len = r-l
        road.face(white,[l,0,top-k],[l,0,top+k],[r,0,top+k],[r,0,top-k],[0,0,1,0,1,len/13.2,0,len/13.2])
        for (const s of [-1,1]) {
          const z = top+s*k
          if (Math.abs(j+s*.5)<ROWS) kerb(details,[l,z],[r,z],s,0)
        }
        if (!i) {
          for (let n=-4;n<=4;n++) lines.floor(0xf4f0e2,x-k-1.95,.012,top+n*1.17,2.6,.62)
          lines.floor(white,x-k-3.95,.012,top+3,.25,5.65)
        }
      }
      if (j===ROWS) continue
      const t = top+k, b = end-k, a1 = roadX(i,t), a2 = roadX(i,b)
      strip(road,a1-k,a2-k,a1+k,a2+k,t,b,0,1,(b-t)/13.2)
      for (const s of [-1,1]) kerb(details,[a1+s*k,t],[a2+s*k,b],0,s)
      if (i<COLS) {
        const l = roadX(i+1,t)+k
        strip(slabs,l,l,a1-k,a2-k,t,b,.076,Math.round((a1-l-k)/5),(b-t)/5)
      }
      if (!i || (i+j)%3===0) {
        for (const z of [t+2,b-2]) {
          const cx = roadX(i,z), ahead = z<top+30 ? 1 : -1
          for (let n=-4;n<=4;n++) lines.floor(0xf4f0e2,cx+n*1.18,.012,z,.65,2.6)
          lines.floor(white,cx+3.02*ahead,.012,z+2.13*ahead,5.51,.27)
        }
      }
    }
    if (j===ROWS) continue
    const a = roadX(0,top), b = roadX(0,end)
    strip(slabs,a+k,b+k,a+11.6,b+11.6,top,end,.076,1,29,0xfff1e7)
    // Boards lie across the walk. The first number tells the shader that they are turned.
    planks.finish(1,0).face(white,[b+9.8,.097,end],[b+12.55,.097,end],[a+12.55,.097,top],[a+9.8,.097,top],[0,0,0,.53,27.7,.53,27.7,0]).finish(0,0)
    details.box(0x8d7a66,(a+b)/2+12.6,.02,(top+end)/2,.12,.18,Math.hypot(b-a,BLOCK),0,Math.atan2(b-a,BLOCK))
    slabs.floor(white,WEST-k-2,.075,top+BLOCK/2,4,BLOCK,1,29)
  }
  for (const side of [-1,1]) {
    slabs.floor(white,(WEST+roadX(0,side*END))*.5,.076,side*(END+9),-WEST+roadX(0,side*END)+16,5,239,1)
    sand.floor(white,WEST/2,-.035,side*(END+10),-WEST+130,33)
  }
  sand.floor(white,WEST-14,-.1,0,27,END*2+45)
  const bands = [null,-16,-12,-9,-6.5,-4.5,-3,-1.5,0,2,5,16]
  for (let z=-END-16;z<END+16;z+=4) for (let i=1;i<bands.length;i++) {
    const at = (n,zz)=>{
      const x = n===0 ? roadX(0,zz)+11.4 : shore(zz)+bands[n]
      return [x,beachHeight(x,zz),zz]
    }
    sand.face(white,at(i-1,z+4),at(i,z+4),at(i,z),at(i-1,z))
  }
  // How close each point is to the water, for the wet strip along the sea.
  sand.smooth(.5)
  sand.finishes = []
  for (let i=0;i<sand.positions.length;i+=3) {
    const [x,,z] = sand.positions.slice(i,i+3)
    sand.finishes.push(smooth(-9.5,.5,Math.max(x-shore(z),WEST-18-x,Math.abs(z)-END-20)),0)
  }
  for (const o of island.parks) {
    lawn.floor(white,o.x,.1,o.z,o.w,o.d)
    slabs.floor(0xffe9d7,o.x,.112,o.z,4,o.d,1,25)
    slabs.floor(0xffe9d7,o.x,.119,o.z,o.w,4,20,1)
    for (const s of [-1,1]) {
      details.box(curb,o.x+s*2.08,.1,o.z,.16,.1,o.d).box(curb,o.x,.1,o.z+s*2.08,o.w,.1,.16)
      details.box(curb,o.x+s*o.w/2,.1,o.z,.2,.14,o.d).box(curb,o.x,.1,o.z+s*o.d/2,o.w,.14,.2)
    }
  }
  for (const o of island.yards) {
    tar.floor(0xd8d4d8,o.x,.093,o.z,o.w,o.d)
    for (const side of [-1,1]) for (let k=-7;k<=7;k++) lines.floor(0xffebce,o.x+side*18,.105,o.z+k*7,.16,4.5)
  }
  for (const o of island.pools) {
    details.finish(0,.4).box(0xf6f0e4,o.x,.05,o.z-o.d/2-.4,o.w+1.6,.13,.8).box(0xf6f0e4,o.x,.05,o.z+o.d/2+.4,o.w+1.6,.13,.8)
    details.box(0xf6f0e4,o.x-o.w/2-.4,.05,o.z,.8,.13,o.d).box(0xf6f0e4,o.x+o.w/2+.4,.05,o.z,.8,.13,o.d)
    pools.floor(white,o.x,.078,o.z,o.w,o.d,o.w/6,o.d/6)
    details.finish(.9,.15)
    for (const d of [-1,1]) details.torus(0xd3e5e5,o.x-o.w*.5,.22,o.z+d*o.d*.31,.34,.035,0,0,0,12)
    details.finish(0,.86)
  }
  planks.floor(white,67,.16,PIER,110,18,21,3.46)
  planks.floor(white,69,.16,PIER-17,58,16,11,3.1)
  for (let x=18;x<122;x+=6) for (const s of [-1,1]) details.cyl(0x6d5440,x,-1.8,PIER+s*8.5,.24,4)
  details.box(0x7b5f4a,67,-.03,PIER,109.95,.34,17.96).box(0x7b5f4a,69,-.03,PIER-17,57.95,.34,15.97)
  for (const [kind,shape] of Object.entries({road,tar,slabs,planks,sand,lawn})) reflected(mesh(scene,shape,ground(kind),false))
  mesh(scene,lines,paint(),false).renderOrder = 1
  mesh(scene,details,solid)
  const pool = poolWater()
  mesh(scene,pools,pool,false,false)
  return {pool}
}
// A stone edge between two points: its face towards the road and a narrow top.
function kerb(s,[ax,az],[bx,bz],across,side) {
  const top = .088, wide = .17
  const dx = across ? 0 : side*wide, dz = across*wide
  const face = [[ax,-.03,az],[bx,-.03,bz],[bx,top,bz],[ax,top,az]], lid = [[ax,top,az],[bx,top,bz],[bx+dx,top,bz+dz],[ax+dx,top,az+dz]]
  const flip = across ? across>0 : side<0
  if (flip) {
    face.reverse()
    lid.reverse()
  }
  s.face(curb,...lid)
  s.face(0xb5ada0,...face)
}
