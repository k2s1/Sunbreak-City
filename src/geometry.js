import * as T from 'three'
import { TAU } from './math.js'

const box = new T.BoxGeometry(), primitives = new Map(), palette = new Map()
const vec = new T.Vector3(), normal = new T.Vector3(), p = new T.Vector3(), q = new T.Vector3()
const up = new T.Vector3(0, 1, 0), quat = new T.Quaternion(), euler = new T.Euler()
const transform = new T.Matrix4(), normalMatrix = new T.Matrix3()

export function color(c) {
  if (c?.isColor) return c
  if (!palette.has(c)) palette.set(c, new T.Color(c))
  return palette.get(c)
}
export function pose(x, y, z, rx = 0, ry = 0, rz = 0, w = 1, h = w, d = w) {
  quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ'))
  return transform.compose(p.set(x, y, z), quat, q.set(w, h, d))
}
export function span(a, b, w = 1, d = w) {
  p.subVectors(b, a)
  const h = Math.max(.0001, p.length())
  quat.setFromUnitVectors(up, p.divideScalar(h))
  return transform.compose(p.addVectors(a, b).multiplyScalar(.5), quat, q.set(w, h, d))
}
const endA = new T.Vector3(), endB = new T.Vector3()
function primitive(key, create) {
  if (!primitives.has(key)) primitives.set(key, create())
  return primitives.get(key)
}
const cylinder = (top, n) => primitive(`c${n}/${top}`, () => new T.CylinderGeometry(top, 1, 1, n))

// A smooth curve through [x, y] pairs that never overshoots between them.
export function curve(points) {
  const n = points.length, slope = [], bend = []
  for (let i=0;i<n-1;i++) slope[i] = (points[i+1][1]-points[i][1])/(points[i+1][0]-points[i][0])
  for (let i=0;i<n;i++) {
    const a = slope[Math.max(0,i-1)], b = slope[Math.min(n-2,i)]
    bend[i] = a*b<=0 ? 0 : 2*a*b/(a+b)
  }
  return x => {
    if (x<=points[0][0]) return points[0][1]
    if (x>=points[n-1][0]) return points[n-1][1]
    let i = 0
    while (x>points[i+1][0]) i++
    const [x0,y0] = points[i], [x1,y1] = points[i+1], w = x1-x0, t = (x-x0)/w
    return y0*(1+2*t)*(1-t)**2+bend[i]*w*t*(1-t)**2+y1*t*t*(3-2*t)+bend[i+1]*w*t*t*(t-1)
  }
}

const key = (a,i)=>`${Math.round(a[i]*2000)},${Math.round(a[i+1]*2000)},${Math.round(a[i+2]*2000)}`
export class Shape {
  constructor() {
    this.positions = []
    this.normals = []
    this.colors = []
    this.uv = []
    this.indices = []
    // Metalness and roughness of everything added next. Shapes that never set them don't store them.
    this.now = null
    this.finishes = []
  }
  finish(metal,rough) {
    if (!this.finishes.length) for (let i=0;i<this.positions.length/3;i++) this.finishes.push(0,.6)
    this.now = [metal,rough]
    return this
  }
  add(geom, c = 0xffffff, m = transform.identity()) {
    const { position, normal: normals, uv, color: tint } = geom.attributes
    const { r, g, b } = color(c)
    const offset = this.positions.length / 3
    normalMatrix.getNormalMatrix(m)
    for (let i = 0; i < position.count; i++) {
      vec.fromBufferAttribute(position, i).applyMatrix4(m)
      this.positions.push(vec.x, vec.y, vec.z)
      normal.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix)
      this.normals.push(normal.x, normal.y, normal.z)
      if (tint) this.colors.push(tint.getX(i) * r, tint.getY(i) * g, tint.getZ(i) * b)
      else this.colors.push(r, g, b)
      this.uv.push(uv?.getX(i) ?? 0, uv?.getY(i) ?? 0)
      if (this.now) this.finishes.push(...this.now)
    }
    if (geom.index) for (const i of geom.index.array) this.indices.push(i + offset)
    else for (let i = 0; i < position.count; i++) this.indices.push(i + offset)
    return this
  }
  box(c, x, y, z, w, h, d, rx, ry, rz) {
    return this.add(box, c, pose(x, y, z, rx, ry, rz, w, h, d))
  }
  oval(c, x, y, z, w, h, d, rx, ry, rz, n = 10) {
    const g = primitive('s' + n, () => new T.SphereGeometry(.5, n, Math.max(4, Math.round(n * .6))))
    return this.add(g, c, pose(x, y, z, rx, ry, rz, w, h, d))
  }
  cyl(c, x, y, z, r, h, top = r, n = 10, rx, ry, rz) {
    return this.add(cylinder(top / r, n), c, pose(x, y, z, rx, ry, rz, r, h, r))
  }
  rod(c, a, b, r, top = r, n = 7) {
    return this.add(cylinder(top / r, n), c, span(endA.fromArray(a), endB.fromArray(b), r))
  }
  torus(c, x, y, z, r, tube, rx, ry, rz, segments = 24, sides = 6) {
    const g = primitive(`t${tube / r}-${segments}-${sides}`, () => new T.TorusGeometry(1, tube / r, sides, segments))
    return this.add(g, c, pose(x, y, z, rx, ry, rz, r))
  }
  face(c, a, b, d, e, tex = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const k = this.positions.length / 3
    const col = color(c)
    p.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    q.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])
    normal.crossVectors(p, q).normalize()
    for (let i = 0; i < (e ? 4 : 3); i++) {
      const v = i === 0 ? a : i === 1 ? b : i === 2 ? d : e
      this.positions.push(v[0], v[1], v[2])
      this.normals.push(normal.x, normal.y, normal.z)
      this.colors.push(col.r, col.g, col.b)
      this.uv.push(tex[i * 2], tex[i * 2 + 1])
      if (this.now) this.finishes.push(...this.now)
    }
    this.indices.push(k, k + 1, k + 2)
    if (e) this.indices.push(k, k + 2, k + 3)
    return this
  }
  floor(c, x, y, z, w, d, u = 1, v = 1) {
    const l = x - w / 2, r = x + w / 2, t = z - d / 2, b = z + d / 2
    return this.face(c, [l,y,b], [r,y,b], [r,y,t], [l,y,t], [0,0,u,0,u,v,0,v])
  }
  loft(c, rings, n = 14) {
    const start = this.positions.length / 3
    for (let j = 0; j < rings.length; j++) {
      const [y, w, d, z = 0, x = 0, tint = c] = rings[j]
      const col = color(tint)
      const l = rings[Math.max(j - 1, 0)], h = rings[Math.min(j + 1, rings.length - 1)]
      for (let i = 0; i < n; i++) {
        const a = TAU * i / n, sx = Math.sin(a), sz = Math.cos(a)
        this.positions.push(sx * w + x, y, sz * d + z)
        normal.set(sx / w, ((l[1] - h[1]) * sx ** 2 / w + (l[2] - h[2]) * sz ** 2 / d) / Math.max(.001, h[0] - l[0]), sz / d).normalize()
        this.normals.push(normal.x, normal.y, normal.z)
        this.colors.push(col.r, col.g, col.b)
        this.uv.push(i / n, j / (rings.length - 1))
        if (this.now) this.finishes.push(...this.now)
        if (j === 0) continue
        const a0 = start + (j - 1) * n + i, b0 = start + (j - 1) * n + (i + 1) % n
        this.indices.push(a0, b0, a0 + n, a0 + n, b0, b0 + n)
      }
    }
    return this
  }
  // Rows of points joined into a surface. `skip` leaves out single patches by row and column.
  grid(c, rows, skip) {
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < rows[j].length; i++) {
      if (!skip?.(j - 1, i - 1)) this.face(c, rows[j-1][i-1], rows[j-1][i], rows[j][i], rows[j][i-1])
    }
    return this
  }
  // Turns a profile of [radius, x] pairs around the x axis.
  lathe(c, profile, n = 32, x = 0, y = 0, z = 0) {
    const rows = profile.map(([r, along]) => Array.from({length: n + 1}, (_, i) => {
      const a = i % n / n * TAU
      return [x + along, y + Math.cos(a) * r, z + Math.sin(a) * r]
    }))
    return this.grid(c, rows)
  }
  // Moves every point, for bending finished parts.
  bend(move) {
    const { positions: at } = this
    for (let i = 0; i < at.length; i += 3) [at[i], at[i+1], at[i+2]] = move(at[i], at[i+1], at[i+2])
    return this
  }
  // Rounds the shading over edges flatter than `limit` (the cosine of their angle) and merges the points that become equal.
  smooth(limit = .76) {
    const { positions: at, indices, colors, uv, finishes } = this
    const around = new Map(), flat = []
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i] * 3, indices[i+1] * 3, indices[i+2] * 3]
      const ux = at[b] - at[a], uy = at[b+1] - at[a+1], uz = at[b+2] - at[a+2]
      const vx = at[c] - at[a], vy = at[c+1] - at[a+1], vz = at[c+2] - at[a+2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, size = Math.hypot(nx, ny, nz)
      const face = size > 1e-10 ? [nx / size, ny / size, nz / size, size] : null
      flat.push(face)
      if (!face) continue
      for (const p of [a, b, c]) {
        const k = key(at, p)
        if (!around.has(k)) around.set(k, [])
        around.get(k).push(face)
      }
    }
    const out = { positions: [], normals: [], colors: [], uv: [], finishes: [] }, seen = new Map(), list = []
    for (let i = 0; i < indices.length; i++) {
      const face = flat[Math.floor(i / 3)]
      if (!face) continue
      const v = indices[i], p = v * 3, k = key(at, p)
      let x = 0, y = 0, z = 0
      for (const f of around.get(k)) {
        if (f[0] * face[0] + f[1] * face[1] + f[2] * face[2] < limit) continue
        x += f[0] * f[3]
        y += f[1] * f[3]
        z += f[2] * f[3]
      }
      const size = Math.hypot(x, y, z) || 1
      const id = `${k}/${Math.round(x/size*200)},${Math.round(y/size*200)},${Math.round(z/size*200)}/${colors[p].toFixed(3)},${colors[p+1].toFixed(3)},${colors[p+2].toFixed(3)}/${finishes[v*2] ?? 0},${finishes[v*2+1] ?? 0}`
      let n = seen.get(id)
      if (n === undefined) {
        seen.set(id, n = out.positions.length / 3)
        out.positions.push(at[p], at[p+1], at[p+2])
        out.normals.push(x / size, y / size, z / size)
        out.colors.push(colors[p], colors[p+1], colors[p+2])
        out.uv.push(uv[v*2], uv[v*2+1])
        if (finishes.length) out.finishes.push(finishes[v*2], finishes[v*2+1])
      }
      list.push(n)
    }
    this.indices = []
    for (let i = 0; i < list.length; i += 3) if (list[i] !== list[i+1] && list[i+1] !== list[i+2] && list[i] !== list[i+2]) this.indices.push(list[i], list[i+1], list[i+2])
    return Object.assign(this, out)
  }
  geometry() {
    const g = new T.BufferGeometry()
    if (this.finishes.length) g.setAttribute('finish', new T.Float32BufferAttribute(this.finishes, 2))
    for (const [key, data] of [['position', this.positions], ['normal', this.normals], ['color', this.colors], ['uv', this.uv]]) {
      g.setAttribute(key, new T.Float32BufferAttribute(data, key === 'uv' ? 2 : 3))
    }
    g.setIndex(this.indices)
    return g
  }
}

export function mesh(parent, shape, material, cast = true, receive = true) {
  const obj = new T.Mesh(shape instanceof Shape ? shape.geometry() : shape, material)
  obj.castShadow = cast
  obj.receiveShadow = receive
  parent.add(obj)
  return obj
}

// Only the active region occupies GPU instance slots. Reuse the buffers as the
// camera moves, including for actors with independently articulated limbs.
export class Instances {
  constructor(scene,...layers) {
    this.scene = scene
    this.layers = layers
    this.types = new Map()
  }
  define(name, shape, material, cast = true, receive = true, order = 0) {
    const geometry = shape instanceof Shape ? shape.geometry() : shape
    this.types.set(name, { geometry, material, cast, receive, order, count: 0, max: 0 })
    return geometry
  }
  begin() {
    for (const type of this.types.values()) type.count = 0
  }
  put(key, matrix, tint = 0xffffff) {
    const type = this.types.get(key)
    if (type.count === type.max) {
      type.max = type.max ? type.max * 2 : 16
      const obj = new T.InstancedMesh(type.geometry, type.material, type.max)
      obj.castShadow = type.cast
      obj.receiveShadow = type.receive
      obj.renderOrder = type.order
      obj.frustumCulled = false
      for (const n of this.layers) obj.layers.enable(n)
      obj.setColorAt(0, color(0xffffff))
      obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
      obj.instanceColor.setUsage(T.DynamicDrawUsage)
      if (type.mesh) {
        obj.instanceMatrix.array.set(type.mesh.instanceMatrix.array)
        obj.instanceColor.array.set(type.mesh.instanceColor.array)
        this.scene.remove(type.mesh)
        type.mesh.dispose()
      }
      this.scene.add(obj)
      type.mesh = obj
    }
    type.mesh.setMatrixAt(type.count, matrix)
    type.mesh.setColorAt(type.count++, color(tint))
  }
  // Gives every part a buffer up front, so its first appearance in play doesn't have to build one.
  prepare() {
    this.begin()
    for (const key of this.types.keys()) this.put(key,pose(0,-60,0,0,0,0,0))
    this.end()
  }
  end() {
    for (const type of this.types.values()) {
      const obj = type.mesh
      if (!obj) continue
      obj.visible = type.count !== 0
      if (!obj.visible) continue
      obj.count = type.count
      for (const attr of [obj.instanceMatrix, obj.instanceColor]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, type.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}
