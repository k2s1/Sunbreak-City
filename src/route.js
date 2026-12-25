import { BLOCK, COLS, END, ROWS, WEST, avenueAt, crossAt, roadX } from './island.js'
import { clamp } from './math.js'

const rows = Array.from({length:ROWS*2+1},(_,i)=>(i-ROWS)*BLOCK), avenues = Array.from({length:COLS+1},(_,i)=>i)
// The nearest point on a street: on an avenue it carries `col`, on a cross street `row`.
function curb({x,z}) {
  const col = avenueAt(x,z), row = crossAt(z), avenue = roadX(col,z)
  if (Math.abs(x-avenue)<=Math.abs(z-row) || x>avenue && !col || x<WEST) return {col,x:avenue,z:clamp(z,-END,END)}
  return {row,x,z:row}
}
const least = (list,cost)=>list.reduce((best,o)=>cost(o)<cost(best) ? o : best)

// The way along the streets from one place to another, as a line through its corners.
export function route(from,to) {
  const a = curb(from), b = curb(to), points = [from,a]
  const turn = (col,z)=>points.push({x:roadX(col,z),z})
  // Ocean Drive bends at every cross street. All other avenues are straight.
  const follow = (col,z0,z1)=>{
    if (col) return
    for (const z of z1>z0 ? rows : rows.toReversed()) if ((z-z0)*(z1-z)>0) turn(0,z)
  }
  if (a.col!==undefined && b.col!==undefined) {
    if (a.col!==b.col) {
      // Several cross streets can be equally short. The one closest to the end keeps the line steady while driving.
      const z = least(rows,z=>Math.abs(a.z-z)+Math.abs(z-b.z)*1.001)
      follow(a.col,a.z,z)
      turn(a.col,z)
      turn(b.col,z)
      follow(b.col,z,b.z)
    } else follow(a.col,a.z,b.z)
  } else if (a.col!==undefined) {
    follow(a.col,a.z,b.z)
    turn(a.col,b.row)
  } else if (b.col!==undefined) {
    turn(b.col,a.row)
    follow(b.col,a.z,b.z)
  } else if (a.row!==b.row) {
    const col = least(avenues,i=>Math.abs(a.x-roadX(i,a.row))+Math.abs(roadX(i,b.row)-b.x)*1.001)
    turn(col,a.row)
    follow(col,a.row,b.row)
    turn(col,b.row)
  }
  points.push(b,to)
  return points
}
export const distance = points=>points.reduce((sum,p,i)=>i ? sum+Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z) : 0,0)
