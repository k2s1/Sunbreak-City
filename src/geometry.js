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

export class Shape {
  constructor() {
    this.positions = []
    this.normals = []
    this.colors = []
    this.uv = []
    this.indices = []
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
        if (j === 0) continue
        const a0 = start + (j - 1) * n + i, b0 = start + (j - 1) * n + (i + 1) % n
        this.indices.push(a0, b0, a0 + n, a0 + n, b0, b0 + n)
      }
    }
    return this
  }
  geometry() {
    const g = new T.BufferGeometry()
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
  constructor(scene) {
    this.scene = scene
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
