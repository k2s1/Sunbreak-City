import { clamp, mix, mod, random, smooth, TAU } from './math.js'
import { raise } from './bank.js'

export const BLOCK = 144, AVENUE = 120, COLS = 10, ROWS = 16
export const END = BLOCK * ROWS, WEST = -COLS * AVENUE
export const START = { x: 3.25, z: 57, a: 0 }
export const PIER = -72
export const WHEEL = { x: 69, z: PIER - 11, r: 17 }
export const SEA = -0.52
export const ROAD = 6.6
export const LOTS = [
  [0, 1], [3, -4], [7, 10], [1, -13], [6, 0], [9, -7], [2, 6], [0, -8], [5, 14]
]
export const COLORS = [0xff5042, 0x12bfbb, 0xffb31d, 0x159ada, 0xf9718b, 0x2a77d2]
export const SIGNS = [
  'PALMS', 'CORAL', 'OASIS', 'THE TIDES', 'SUNDOWN', 'AZURE', 'CALYPSO', 'HAVANA',
  'CAFE SOL', 'MANGO', 'SURF SHOP', 'PIZZA', 'LUNA', 'BAYSIDE', 'COCO', 'ARCADE'
]

const bends = Array.from({ length: ROWS * 2 + 1 }, (_, n) => {
  const i = n - ROWS
  return (Math.sin(i * .64) * 26 + Math.sin(i * 1.39) * 10) * smooth(1, 4, Math.abs(i))
})
export function roadX(col, z) {
  if (col) return -col * AVENUE
  const f = clamp(z / BLOCK + ROWS, 0, ROWS * 2)
  const i = Math.min(ROWS * 2 - 1, Math.floor(f))
  return mix(bends[i], bends[i + 1], f - i)
}
export const shore = z => roadX(0, z) + 45 + 6 * Math.sin(z * .022) - 5 * Math.cos(z * .008)
export const avenueAt = (x, z) => x > (roadX(0, z) - AVENUE) * .5 ? 0 : clamp(Math.round(-x / AVENUE), 1, COLS)
export const crossAt = z => clamp(Math.round(z / BLOCK), -ROWS, ROWS) * BLOCK
export const pierAt = (x, z) => x >= 12 && x < 122 && (Math.abs(z - PIER) < 9 || (x > 40 && x < 98 && z > PIER - 25 && z <= PIER))
export function onRoad(x, z) {
  return (Math.abs(x - roadX(avenueAt(x, z), z)) <= ROAD && Math.abs(z) <= END + ROAD) ||
    (x > WEST - ROAD && x < roadX(0, z) + ROAD && Math.abs(z - crossAt(z)) <= ROAD)
}
export function roadSpawn(x, z, a = 0) {
  const col = avenueAt(x, z)
  const row = crossAt(z)
  if (Math.abs(z - row) < Math.abs(x - roadX(col, z)) && x < -20 && x > WEST + 20) {
    const dir = Math.sin(a) < 0 ? -1 : 1
    return { x, z: row + dir * 3.15, a: dir * Math.PI / 2 }
  }
  const dir = Math.cos(a) >= 0 ? 1 : -1
  z = clamp(z, -END + 15, END - 15)
  return { x: roadX(col, z) + dir * 3.15, z, a: (dir < 0 ? Math.PI : 0) + Math.atan((roadX(col, z - 4) - roadX(col, z + 4)) / 8) }
}
export function location(x, z) {
  if (x > 10 && Math.abs(z - PIER) < 26) return ['Riptide Pier', 'Palma Beach']
  if (x > roadX(0, z) + 12) return [z < -600 ? 'Laguna Beach' : z > 700 ? 'Sunset Beach' : 'Palma Beach', 'East Shore']
  const c = avenueAt(x, z)
  const district = z < -1500 ? 'North Point' : z < -650 ? 'Laguna' : z > 1450 ? 'Southport' :
    z > 650 ? 'Sunset Hills' : x < -900 ? 'West Bay' : x < -320 ? 'Downtown' : 'Palma Beach'
  const streets = ['Ocean Drive', 'Coral Avenue', 'Marina Way', 'Citrus Street', 'King Avenue',
    'Sunrise Blvd', 'Mirage Avenue', 'Orchid Street', 'Causeway', 'Bayview Road', 'West Quay']
  const cross = ['Palm', 'Biscayne', 'Grove', 'Avalon', 'Venice', 'Pacific', 'Lincoln', 'Hibiscus']
  if (Math.abs(z - crossAt(z)) < Math.abs(x - roadX(c, z))) return [cross[mod(crossAt(z) / BLOCK, 8)] + ' Street', district]
  return [streets[c], district]
}

export const DESTINATIONS = [
  { ...START, name: 'Ocean Drive', type: 'home' },
  { x: 25, z: PIER, a: Math.PI / 2, name: 'Riptide Pier', type: 'wheel' },
  { x: -53, z: 264, a: 0, name: 'Crash Course', type: 'jump' },
  { x: -24, z: -908, a: 0, name: 'Laguna Pools', type: 'pool' },
  { x: -177, z: -208, a: 0, name: 'Mirage Park', type: 'park' },
  { x: -597, z: -20, a: 0, name: 'Downtown', type: 'city' },
  { x: -173, z: -1752, a: 0, name: 'North Point', type: 'jump' },
  { x: -893, z: 1560, a: 0, name: 'Southport Yard', type: 'jump' },
  { x: roadX(0, 960) + 3, z: 960, a: 0, name: 'Sunset Beach', type: 'beach' }
]

class Neighborhood {
  constructor() {
    this.cells = new Map()
    this.stamp = 0
  }
  add(item, rx, rz) {
    for (let i = Math.floor((item.x - rx) / 24); i <= Math.floor((item.x + rx) / 24); i++) {
      for (let j = Math.floor((item.z - rz) / 24); j <= Math.floor((item.z + rz) / 24); j++) {
        const key = i * 2048 + j
        if (!this.cells.has(key)) this.cells.set(key, [])
        this.cells.get(key).push(item)
      }
    }
    return item
  }
  remove(item) {
    for (const cell of this.cells.values()) {
      const at = cell.indexOf(item)
      if (at >= 0) cell.splice(at, 1)
    }
  }
  near(x, z, radius, result = []) {
    const stamp = ++this.stamp
    result.length = 0
    for (let i = Math.floor((x - radius) / 24); i <= Math.floor((x + radius) / 24); i++) {
      for (let j = Math.floor((z - radius) / 24); j <= Math.floor((z + radius) / 24); j++) {
        const cell = this.cells.get(i * 2048 + j)
        if (!cell) continue
        for (const obj of cell) {
          if (obj.seen === stamp || obj.broken) continue
          obj.seen = stamp
          result.push(obj)
        }
      }
    }
    return result
  }
}

export const OBJECTS = {
  palm: [.32, 8], tree: [.47, 5], guard: [1.8, 5], light: [.18, 6], signal: [.17, 5],
  umbrella: [.38, 2.3, 80], lounger: [.7, .63, 45], bench: [.84, .87, 80], trash: [.38, 1, 65],
  table: [.75, 1.2, 75], hydrant: [.25, .87, 100], cone: [.28, .65, 25], pot: [.43, 1.1, 60],
  box: [.72, 1.25, 100], barrel: [.48, 1.15, 80], barricade: [.9, .94, 90],
  ball: [.23, .42, 20], board: [.41, 2.1, 50], kiosk: [1.85, 3], sign: [.3, 1.8, 75],
  rock: [.8, 1.5], tower: [3.4, 19], bollard: [.17, .81, 35]
}
export function contact(x, z, r, obj) {
  let dx = x - obj.x, dz = z - obj.z
  if (obj.w) {
    const ex = obj.w * .5, ez = obj.d * .5
    if (Math.abs(dx) >= ex + r || Math.abs(dz) >= ez + r) return null
    if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
      return ex - Math.abs(dx) < ez - Math.abs(dz)
        ? { nx: Math.sign(dx) || 1, nz: 0, depth: r + ex - Math.abs(dx) }
        : { nx: 0, nz: Math.sign(dz) || 1, depth: r + ez - Math.abs(dz) }
    }
    dx -= clamp(dx, -ex, ex)
    dz -= clamp(dz, -ez, ez)
  } else r += obj.radius
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return null
  const d = Math.sqrt(d2)
  return { nx: d ? dx / d : 1, nz: d ? dz / d : 0, depth: r - d }
}
export function beachHeight(x, z) {
  const edge = Math.max(x - shore(z), WEST - 18 - x, Math.abs(z) - END - 20)
  return .08 - .6 * smooth(-14, .5, edge) - clamp(edge, 0, 15) * .21
}
export class Island {
  constructor() {
    this.solid = new Neighborhood()
    this.scenery = new Neighborhood()
    this.surfaces = new Neighborhood()
    this.houses = []
    this.parks = []
    this.pools = []
    this.ramps = []
    this.yards = []
    // Ceilings and lintels: boxes that start above the ground. They stop bullets and the camera, never people.
    this.overhead = []
    this.rng = random(1792495)
    this.revision = 0
    for (let j = -ROWS; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) this.block(i, j)
      this.coast(j)
    }
    this.pier()
    raise(this)
  }
  add(kind, x, z, a = 0, s = 1, tint = 0xffffff, y = .08) {
    const obj = { kind, x, z, a, s, tint, y, broken: false }
    const def = OBJECTS[kind]
    if (def) {
      const [radius, h, points] = def
      Object.assign(obj, { radius: radius * s, h: h * s, points })
      this.solid.add(obj, obj.radius, obj.radius)
    }
    // Collision queries and render queries stamp their own references.
    this.scenery.add({ x, z, obj }, 0, 0)
    return obj
  }
  ramp(x, z, a = 0, w = 10, d = 16, h = 5) {
    const obj = { kind: 'ramp', x, z, a, w, d, h, sin: Math.sin(a), cos: Math.cos(a) }
    this.ramps.push(obj)
    this.surfaces.add(obj, Math.max(w, d), Math.max(w, d))
    this.solid.add(obj,w/2,d/2)
  }
  surface(x, z) {
    const cell = this.surfaces.cells.get(Math.floor(x / 24) * 2048 + Math.floor(z / 24))
    if (!cell) return null
    for (const o of cell) {
      const dx = x - o.x, dz = z - o.z
      if (o.kind === 'ramp') {
        const along = dx * o.sin - dz * o.cos
        if (Math.abs(along) < o.d / 2 && Math.abs(dx * o.cos + dz * o.sin) < o.w / 2) return o
      } else if (Math.abs(dx) < o.w * .5 && Math.abs(dz) < o.d * .5) return o
    }
    return null
  }
  ground(x, z, surface = this.surface(x, z)) {
    if (surface?.kind === 'ramp') return .08 + surface.h * (.5 + ((x - surface.x) * surface.sin - (z - surface.z) * surface.cos) / surface.d)
    if (surface?.kind === 'pool') return -1.6
    if (pierAt(x, z)) return .16
    if (x > roadX(0, z) + ROAD + 4 || x < WEST - ROAD || Math.abs(z) > END + ROAD) return beachHeight(x, z)
    return onRoad(x, z) ? 0 : .08
  }
  free(x, z, radius = 1.2) {
    return !this.solid.near(x, z, radius).some(o => contact(x, z, radius, o)) && this.ground(x, z) > -.3
  }
  block(i, j) {
    const rng = this.rng
    const bottom = j * BLOCK, z = bottom + BLOCK * .5
    const left = roadX(i + 1, z) + 11
    const right = Math.min(roadX(i, bottom), roadX(i, bottom + BLOCK)) - 11
    const x = (right + left) * .5, w = right - left
    const yard = LOTS.some(([c, r]) => c === i && r === j)
    const park = !yard && ((i === 1 && j === -2) || ((17 * i + j * 13) % 11 === 4 && i > 0))
    if (yard) this.stunts(x, z, w)
    else if (park) this.park(x, z, w)
    else {
      const coast = i === 0
      const city = i >= 2 && i <= 6 && Math.abs(j) < 5
      const hotel = (coast && j % 3 !== 0) || (!city && rng() < .22 && w > 76)
      const wall = right - (coast ? 3.5 : 2)
      const colors = [0xfff0ce, 0xb5e7e2, 0xf7e0da, 0xffcab1, 0xf5f2e5, 0x9edbce, 0xdadcfc, 0xffe9a6]
      const house = (east, start, width, depth, count, type, sign, color) => {
        const floors = Math.max(1, Math.round(count))
        const o = { kind: 'building', x: east - width * .5, z: start + depth * .5, w: width, d: depth,
          h: 4.25 + 3.4 * floors, floors, type, sign, color: color ?? rng.pick(colors), id: this.houses.length,
          trim: rng.pick([0xf48170, 0x28aaa9, 0x49a7bf, 0xe999ac, 0xf2ab49, 0xf3f7f1]) }
        this.houses.push(o)
        this.solid.add(o, width * .5, depth * .5)
      }
      if (coast && j === 0) {
        house(-14, 12, 28, 25, 4, 1, 0, 0xffd3aa)
        house(-14, 40, 31, 27, 2, 0, 8, 0x94dad5)
        house(-17, 73, 26, 47, 7, 2, 3)
        this.houses.at(-3).trim = 0xf3716a
        this.houses.at(-2).trim = 0xed705d
      } else if (hotel) {
        const height = coast && j === -1 ? 9 : rng.range(4, 16)
        house(wall - 1, bottom + 14, Math.min(30, .37 * w), 49, height, 2, mod(j + i + 2, 8))
        house(wall, bottom + 106, .36 * w, 24, 2, 0, 8 + mod(i - j, 8))
        this.pool(wall - 17, bottom + 85, 24, 22)
      } else {
        const n = city ? 2 : 3
        for (let k = 0; k < n; k++) {
          const span = 117 / n
          const tall = city || (coast && rng() < .4) || rng() < .13
          house(wall - rng.range(0, 4), bottom + 13 + k * span,
            w * rng.range(.29, .44), span - rng.range(4, 11),
            tall ? rng.range(7, city ? 33 : 17) : rng.range(1, 5),
            tall ? (rng() > .45 ? 2 : 3) : rng.pick([0, 1]), Math.floor(rng() * 16))
        }
      }
      for (let k = 0; k < 2; k++) {
        const size = w * rng.range(.29, .4)
        house(left + 2 + size, bottom + 14 + k * 62, size, rng.range(32, 53),
          city ? rng.range(10, 38) : rng.range(1, i === 9 ? 8 : 16), rng.pick([1, 2, 3]), Math.floor(rng() * 16))
      }
      if (coast) {
        for (let k = 0; k < 6; k++) {
          const zz = bottom + 15 + k * 19
          this.add(k % 3 === 1 ? 'table' : 'pot', wall + 1.4, zz, 0, 1, rng.pick(COLORS))
          if (k % 3 === 1) this.add('umbrella', wall + 1.4, zz + 1.55, 0, .9, rng.pick(COLORS))
        }
      }
    }
    for (let k = 0; k < 5; k++) {
      const zz = bottom + 17 + k * 26, rx = roadX(i, zz)
      this.add(i === 0 || rng() > .4 ? 'palm' : 'tree', rx - 8.65, zz, rng() * TAU, rng.range(.72, 1.21))
      if (i) this.add(rng() > .4 ? 'tree' : 'palm', rx + 8.35, zz + 5, rng() * TAU, rng.range(.74, 1.13))
      if (k % 2 === 0) this.add('light', rx - 7.32, zz + 7, 0)
    }
    for (let k = 0; k < 4; k++) {
      this.add('palm', left + 8 + w * k * .24, bottom + 8.7, rng() * TAU, rng.range(.68, 1.1))
      if (k % 2 === 1) this.add('light', left + w * k * .22, bottom + BLOCK - 7.3, Math.PI / 2)
    }
    this.add('trash', right + 3, bottom + 52)
    this.add('hydrant', right + 3.5, bottom + 33)
    this.add('bench', right + 1, bottom + 107, 0)
    if ((i + j) % 2 === 0) {
      this.add('signal', roadX(i, bottom + 8) - 7.4, bottom + 8, 0)
      if (i) this.add('signal', roadX(i, bottom - 8) + 7.4, bottom - 8, Math.PI)
    }
  }
  park(x, z, w) {
    this.parks.push({ x, z, w, d: 122 })
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (let n = 0; n < 10; n++) {
        this.add(n % 3 ? 'tree' : 'palm', x + sx * this.rng.range(6, w * .46),
          z + sz * this.rng.range(6, 57), this.rng() * TAU, this.rng.range(.7, 1.3))
      }
      this.add('bench', x + sx * 3.3, z + sz * 12, sx === 1 ? Math.PI : 0)
      this.add('trash', x + sx * 3.4, z + sz * 15)
    }
  }
  pool(x, z, w, d) {
    const pool = { kind: 'pool', x, z, w, d }
    this.pools.push(pool)
    this.surfaces.add(pool, w / 2, d / 2)
    for (const sign of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        this.add('lounger', x + sign * (w / 2 + 2.2), z + k * 4, sign * Math.PI / 2, .98, 0x69cecf)
        if (k % 2) this.add('umbrella', x + sign * (w / 2 + 3.2), z + k * 4 + 1.6, 0, 1, 0xf7645b)
      }
    }
  }
  stunts(x, z, w) {
    this.yards.push({ x, z, w, d: 122 })
    for (const side of [-1, 1]) {
      const a = side > 0 ? 0 : Math.PI
      this.ramp(x + side * 7, z + side * 10, a, 12, 19, 6)
      this.ramp(x + side * w * .34, z - side * 29, a, 10, 13, 3.6)
      for (let k = -5; k <= 5; k++) {
        this.add('cone', x + side * 15, z + k * 8, 0, 1, 0xffffff, .1)
        if (Math.abs(k) > 1) this.add('barrel', x + side * 21, z + k * 5)
      }
      for (let k = -4; k <= 4; k++) {
        this.add('box', x + side * 7 + k * 1.55, z - 28 * side)
        this.add('barricade', x + k * 2.25, z - 56 * side)
      }
    }
  }
  coast(j) {
    const rng = this.rng
    const start = j * BLOCK
    for (let k = 0; k < 6; k++) {
      const z = start + 10 + k * 24, rx = roadX(0, z)
      this.add('palm', rx + 8.7, z, rng() * TAU, rng.range(.84, 1.22))
      if (k % 2 === 1) this.add('light', rx + 7.25, z - 11, Math.PI)
      if (k % 2 === 0) this.add('bench', rx + 10.4, z + 6)
      this.add(k % 2 ? 'trash' : 'bollard', rx + 7.35, z + 3)
      if (Math.abs(z - PIER) < 22) continue
      const sx = shore(z)
      const tint = rng.pick(COLORS)
      for (let m = 0; m < 3; m++) {
        const x = m === 0 ? rx + 15.6 : m === 1 ? sx - 17 : sx - 9
        const zz = z + m * 4 + rng.range(-2, 2)
        if (x < rx + 20 && m > 0) continue
        if (k === 1 && m === 1 && j === 0) continue
        const t = m ? rng.pick(COLORS) : tint
        const s = m === 0 ? 1.09 : .97
        const y = beachHeight(x, zz)
        this.add('umbrella', x, zz, 0, s, t, y)
        this.add('lounger', x + 1, zz + 1.4, -1.1, s, t, y)
        this.add('towel', x + .3, zz - 1.65, -1.45, s, t, y)
        if (m === 2) this.add('ball', x + 2, zz - 3, 0, 1, t, beachHeight(x + 2, zz - 3))
      }
      if (k === 1 || k === 4) {
        this.add('board', rx + 13, z + 7, 1.7, 1, tint)
        this.add('board', rx + 13.2, z + 7.89, 1.4, .91, 0xffce33)
      }
    }
    if (j !== -1) {
      const gz = start + (j === 0 ? 17 : 55)
      this.add('guard', roadX(0, gz) + 24, gz, -.58, 1, j % 2 ? 0xf57870 : 0x1dbebc)
    }
    if (j !== -1 && j !== 0) {
      const z = start + 84
      this.add('kiosk', roadX(0, z) + 15.5, z, 0, 1, rng.pick(COLORS))
    }
    if (j % 2 || j === 0) {
      const z = start + (j === -1 ? 114 : 99)
      this.ramp(roadX(0, z) + 20, z, 0, 8.6, 15, 4.1)
    }
    for (let k = 0; k < 4; k++) {
      this.add('rock', WEST - 11, start + 28 + 31 * k, rng() * TAU, rng.range(.8, 2.8), 0xffffff, 0)
    }
  }
  pier() {
    for (let x = 16; x < 121; x += 5.1) {
      for (const side of [1, -1]) {
        if (side < 0 && x > 40 && x < 98) continue
        this.add('bollard', x, PIER + side * 8.6, 0, 1, 0xffffff, .16)
      }
    }
    for (const x of [33, 54, 83, 106]) this.add('kiosk', x, PIER + 5.5, 0, 1, this.rng.pick(COLORS), .16)
    for (const x of [WHEEL.x - 6, WHEEL.x + 6]) this.solid.add({ kind: 'support', x, z: WHEEL.z, w: 2.5, d: 6, h: 10 }, 1.3, 3)
    this.add('tower', 115, PIER - 3, 0, 1, 0xffffff, .16)
  }
}
