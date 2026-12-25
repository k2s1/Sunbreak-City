import * as T from 'three'
import { BANK, COLUMNS, COUNTER, POSTS, STACKS, HUNG } from './bank.js'
import { Shape, mesh } from './geometry.js'
import { texture } from './art.js'
import { copied, lamps, shared, sheer } from './light.js'
import { clamp } from './math.js'

const Z = BANK.z
const stone = 0xd9caa9, trim = 0xc4ae82, granite = 0x5d616b, brass = 0xb08d3e, dark = 0x14202e
const wood = 0x6a4a30, cream = 0xe8e2d4, slate = 0x3a3f4a, steel = 0x848b96, iron = 0x565c66

// One window: brass frame, dark glass, a sill and a shallow arch on top.
function window_(s, glass, x, y, z, w, h, ry = 0) {
  const sin = Math.sin(ry), cos = Math.cos(ry)
  const put = (shape, c, dx, dy, dz, ww, hh, dd) =>
    shape.box(c, x + dx * cos - dz * sin, y + dy, z + dx * sin + dz * cos, ry ? dd : ww, hh, ry ? ww : dd, 0, ry, 0)
  put(s, trim, 0, 0, 0, w + .3, h + .3, .1)
  put(glass, dark, 0, 0, .055, w, h, .06)
  put(s, brass, 0, 0, .09, .05, h, .05)
  put(s, brass, 0, h * .18, .09, w, .05, .05)
  put(s, granite, 0, -h / 2 - .22, .1, w + .44, .16, .3)
}
// A row of windows for one floor of a flat wall. `along` is 0 for a wall facing +x, 1 for +z.
function row(s, glass, x, y, z, n, gap, w, h, ry) {
  const off = (n - 1) * gap / 2
  for (let i = 0; i < n; i++) window_(s, glass, ry ? x : x + i * gap - off, y, ry ? z + i * gap - off : z, w, h, ry)
}

// The shell and everything that never moves, inside and out.
function structure() {
  const s = new Shape(), glass = new Shape()
  const { wings, front, lobby, back, safe, end, rear, door, gap, hall, strong, low } = BANK
  const mid = (a, b) => (a + b) / 2, span = lobby - back
  // Wings and the recessed front between them.
  for (const side of [-1, 1]) {
    const z0 = Z + side * hall, z1 = Z + side * 22, depth = Math.abs(z1 - z0)
    s.box(stone, mid(rear, wings), 6, mid(z0, z1), wings - rear, 12, depth)
    // Quoins and a string course between floors.
    s.box(trim, wings - .12, 6, mid(z0, z1), .24, 12, depth)
    for (const y of [4.1, 8.1]) s.box(trim, mid(rear, wings), y, mid(z0, z1), wings - rear + .24, .22, depth + .24)
    // Windows on the side and the projecting east face.
    for (const y of [2.3, 5.9, 9.5]) {
      row(s, glass, wings + .02, y, mid(z0, z1), 2, 3.1, 1.5, 2.2, 0)
      row(s, glass, mid(rear, wings), y, z1 + (side > 0 ? .02 : -.02) - (side > 0 ? 0 : 0), 3, 5.4, 1.5, 2.2, Math.PI / 2)
    }
  }
  // The front wall with its tall arches, and the glazed bank door.
  for (const side of [-1, 1]) {
    const z0 = Z + side * door, z1 = Z + side * hall
    s.box(stone, mid(lobby, front), 6, mid(z0, z1), front - lobby, 12, Math.abs(z1 - z0))
    for (const y of [2.9, 6.4, 9.6]) row(s, glass, front + .02, y, mid(z0, z1), 2, 4.6, 1.7, 2.6, 0)
  }
  // Lintel above the entrance, up to the full height.
  s.box(stone, mid(lobby, front), mid(4.4, 12), Z, front - lobby, 12 - 4.4, door * 2)
  // Brass-framed glass doors and the transom above them.
  glass.box(dark, front - .08, 1.6, Z, .12, 3.2, door * 2 - .3)
  glass.box(dark, front - .08, 3.85, Z, .12, 1.2, door * 2 - .3)
  for (const dz of [-door + .1, -door / 2, 0, door / 2, door - .1]) s.box(brass, front - .06, 2.2, Z + dz, .14, 4.4, dz ? .1 : .14)
  s.box(brass, front - .06, 4.42, Z, .14, .12, door * 2)
  for (const side of [-1, 1]) {
    s.box(brass, front - .16, 1.35, Z + side * .5, .1, .06, .5)
    s.box(brass, front - .16, 1.05, Z + side * .5, .1, .06, .5)
  }
  // Portico: columns, canopy and the entablature that carries the name.
  for (const [x, z] of COLUMNS.front) {
    s.box(granite, x, .25, z, 1.5, .5, 1.5)
    s.cyl(stone, x, 5.3, z, .62, 9.6, .56, 14)
    s.box(trim, x, 9.35, z, 1.4, .5, 1.4)
  }
  s.box(stone, mid(front, -613.1), 9.9, Z, -613.1 - front, .7, 33)
  s.box(trim, mid(front, -613.1), 10.42, Z, -613.1 - front + .3, .34, 33.3)
  s.box(granite, mid(front, -613.1), 9.52, Z, -613.1 - front, .1, 33)
  // Cornice, slate roof deck and a stone parapet all the way round.
  s.box(trim, mid(rear, wings), 11.7, Z, wings - rear + .5, .5, 44.5)
  s.box(slate, mid(rear, wings), 11.95, Z, wings - rear + .1, .2, 44.1)
  const rim = (x, z, w, d) => {
    s.box(stone, x, 12.42, z, w, .92, d)
    s.box(trim, x, 12.94, z, w + .16, .14, d + .16)
  }
  rim(mid(rear, wings), Z - 22, wings - rear + .44, .34)
  rim(mid(rear, wings), Z + 22, wings - rear + .44, .34)
  rim(wings, Z, .34, 44.34)
  rim(rear, Z, .34, 44.34)
  for (const [x, z, w, d] of [[-622, Z - 8, 3, 4], [-633, Z + 9, 4, 3], [-628, Z - 13, 2, 2]]) {
    s.box(iron, x, 12.5, z, w, .9, d)
    s.box(granite, x, 12.99, z, w + .1, .1, d + .1)
  }
  // Plinth round the outside only, so it never covers the lobby floor.
  s.box(granite, rear - .1, .3, Z, .2, .6, 44.4)
  for (const side of [-1, 1]) {
    s.box(granite, mid(rear, wings), .3, Z + side * 22.1, wings - rear + .42, .6, .2)
    s.box(granite, wings + .1, .3, Z + side * mid(hall, 22), .2, .6, 22 - hall)
    s.box(granite, front + .1, .3, Z + side * mid(door, hall), .2, .6, hall - door)
  }
  s.box(granite, front + .8, .045, Z, 1.9, .09, door * 2 + 1.4)
  for (const [x, z] of POSTS) {
    s.cyl(iron, x, .49, z, .13, .9, .11, 10)
    s.cyl(brass, x, .94, z, .12, .06, .12, 10)
  }
  // ---- Inside: marble floor, wainscot, counters, columns, coffered ceiling. ----
  s.finish(.16, .22)
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++)
    s.floor((i + j) % 2 ? cream : 0x4a4f5c, back + (i + .5) * (lobby - back - .1) / 12, .105, Z - 14 + (j + .5) * 28 / 12, (lobby - back - .1) / 12, 28 / 12)
  s.finish(0, .6)
  s.floor(0x2e3138, mid(end, safe), .105, Z, safe - end, strong * 2)
  // Wainscot and plaster above, on the lobby's long walls and the back wall.
  for (const side of [-1, 1]) {
    const z = Z + side * (hall - .06)
    s.box(wood, mid(lobby, back), .6, z, span, 1.2, .12)
    s.box(0xe4d9be, mid(lobby, back), 4.6, z, span, 6.8, .1)
    s.box(brass, mid(lobby, back), 1.26, z, span, .06, .14)
  }
  for (const side of [-1, 1]) {
    const z = Z + side * mid(gap, hall), len = hall - gap
    s.box(wood, back + .06, .6, z, .12, 1.2, len)
    s.box(0xe4d9be, back + .06, 4.6, z, .1, 6.8, len)
  }
  s.box(0xe4d9be, back + .06, mid(low, 8), Z, .1, 8 - low, gap * 2)
  // The wall the vault sits in, with its brass-clad opening.
  for (const side of [-1, 1]) s.box(0xe4d9be, safe - .04, mid(0, low), Z + side * mid(gap, hall), .1, low, hall - gap)
  s.box(brass, back + .25, mid(0, low), Z - gap, .5, low, .12)
  s.box(brass, back + .25, mid(0, low), Z + gap, .5, low, .12)
  s.box(brass, back + .45, low + .18, Z, .9, .36, gap * 2 + .24)
  // Counters: marble top on a wood base, with a brass lamp rail and a glass screen.
  for (const side of [-1, 1]) {
    const z = Z + side * COUNTER.off
    s.box(wood, COUNTER.x, .65, z, COUNTER.long * 2, 1.3, COUNTER.deep)
    s.finish(.16, .2)
    s.box(cream, COUNTER.x, 1.33, z, COUNTER.long * 2 + .24, .08, COUNTER.deep + .24)
    s.finish(0, .6)
    glass.box(0x33556e, COUNTER.x, 1.72, z, COUNTER.long * 2 - .4, .62, .05)
    for (const dx of [-COUNTER.long + .2, 0, COUNTER.long - .2]) s.box(brass, COUNTER.x + dx, 1.72, z, .07, .68, .09)
    for (const dx of [-COUNTER.long + .8, COUNTER.long - .8]) {
      s.cyl(brass, COUNTER.x + dx, 1.58, z, .03, .42, .03, 8)
      s.oval(0xffe9b0, COUNTER.x + dx, 1.84, z, .16, .12, .16)
    }
  }
  // Marble columns down the hall.
  for (const [x, z] of COLUMNS.hall) {
    s.box(granite, x, .2, z, 1.3, .4, 1.3)
    s.cyl(0xded5c2, x, 4.35, z, .52, 7.9, .46, 14)
    s.box(trim, x, 7.85, z, 1.2, .4, 1.2)
  }
  // Coffered ceiling and its beams.
  s.box(0xe4d9be, mid(lobby, back), 8.02, Z, span, .16, hall * 2)
  for (const x of [-620, -624, -628, -632]) s.box(wood, x, 7.9, Z, .3, .25, hall * 2)
  for (const dz of [-9.5, -4.75, 0, 4.75, 9.5]) s.box(wood, mid(lobby, back), 7.9, Z + dz, span, .25, .3)
  // Chandeliers.
  for (const x of [-621.5, -626, -630.5]) {
    s.rod(brass, [x, 8, Z], [x, 6.7, Z], .035)
    s.torus(brass, x, 6.6, Z, .62, .05, 0, 0, 0, 20, 6)
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      s.oval(0xffe9b0, x + Math.sin(a) * .62, 6.78, Z + Math.cos(a) * .62, .09, .16, .09)
    }
  }
  // ---- Vault: steel shell, deposit boxes, and the frame the round door sits in. ----
  s.finish(.7, .42)
  for (const side of [-1, 1]) s.box(0x6f7887, mid(end, safe), low / 2, Z + side * (strong - .05), safe - end, low, .1)
  s.box(0x616a78, end + .05, low / 2, Z, .1, low, strong * 2)
  s.box(0x59616e, mid(end, safe), low - .04, Z, safe - end, .08, strong * 2)
  s.finish(0, .6)
  // Deposit boxes on the rear wall: a grid of little brass doors.
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
    s.box(i % 3 ? brass : 0x8a7134, end + .14, .5 + j * .62, Z - 4.4 + i * .585, .06, .5, .48)
  }
  // The round casing on the lobby face that the door seals against.
  s.torus(iron, back + .17, 1.8, Z, 2.06, .13, 0, Math.PI / 2, 0, 32, 8)
  s.torus(brass, back + .13, 1.8, Z, 2.2, .05, 0, Math.PI / 2, 0, 32, 6)
  s.box(iron, back + .1, .12, Z, .5, .24, 3.4)
  return { solid: s, glass }
}

// The big round door, hung on a rim hinge at the local origin. The disc sits R along +z; once swung it swings into the lobby.
const R = 1.9
function vaultDoor() {
  const s = new Shape()
  s.finish(.85, .32)
  s.cyl(steel, -.15, 0, R, R, .3, R, 30, 0, 0, Math.PI / 2)
  s.cyl(iron, -.32, 0, R, R - .1, .08, R - .1, 30, 0, 0, Math.PI / 2)
  s.finish(.9, .25)
  s.torus(brass, .02, 0, R, 1.02, .09, 0, Math.PI / 2, 0, 24, 8)
  s.cyl(brass, .06, 0, R, .24, .18, .24, 16, 0, 0, Math.PI / 2)
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3, y = Math.sin(a) * 1.02, z = Math.cos(a) * 1.02
    s.rod(brass, [.05, y, R + z], [.05, -y, R - z], .055)
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + .26
    s.cyl(iron, .02, Math.sin(a) * 1.68, R + Math.cos(a) * 1.68, .075, .1, .075, 8, 0, 0, Math.PI / 2)
  }
  return s
}
function cashCart() {
  const s = new Shape()
  s.finish(.5, .5)
  s.box(steel, 0, .42, 0, 2.5, .08, .95)
  for (const dx of [-1.15, 1.15]) for (const dz of [-.4, .4]) {
    s.box(iron, dx, .22, dz, .07, .44, .07)
    s.cyl(0x2c2f36, dx, .06, dz, .08, .08, .08, 10, Math.PI / 2)
  }
  s.finish(0, .72)
  for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
    const x = -1 + (i % 3) * 1, z = (j - .5) * .46, y = .5 + Math.floor(i / 3) * .17
    s.box(0xd9e2c8, x, y + .07, z, .92, .13, .4)
    s.box(0x4a7d4a, x, y + .07, z, .2, .14, .41)
  }
  return s
}
function pallet(withGold) {
  const s = new Shape()
  s.box(wood, 0, .07, 0, 1.4, .13, 1.4)
  if (withGold) {
    s.finish(.9, .25)
    for (let i = 0; i < 10; i++) {
      const layer = Math.floor(i / 4), n = i % 4
      s.box(0xf0b13e, (n - 1.5) * .34 + (layer % 2) * .17, .21 + layer * .12, (layer - 1) * .3, .3, .1, .56)
    }
  } else {
    s.box(0x8a6a42, -.34, .48, 0, .62, .7, 1.1)
    s.box(0x77572f, .38, .42, .2, .58, .58, .8)
    s.finish(0, .72)
    for (const [x, z] of [[-.34, 0], [.38, .2]]) {
      s.box(0xd9e2c8, x, .87, z, .5, .12, .7)
      s.box(0x4a7d4a, x, .87, z, .52, .13, .15)
    }
  }
  return s
}
function sign() {
  return texture(1024, 128, g => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#d9b36a'
    g.font = '800 76px Barlow, sans-serif'
    g.fillText('H A R B O R   T R U S T', 512, 52)
    g.font = '600 26px Barlow, sans-serif'
    g.fillStyle = '#b99b63'
    g.fillText('EST. 1927', 512, 106)
  }, false)
}

export class BankView {
  constructor(scene, solid) {
    const { solid: shell, glass } = structure()
    mesh(scene, shell, copied(solid))
    const glazing = copied(solid)
    glazing.finish = undefined
    mesh(scene, glass, glazing)
    this.doorShape = vaultDoor()
    this.closedDoor = mesh(scene, this.doorShape, copied(solid))
    this.openLeaf = mesh(scene, this.doorShape, copied(solid))
    // Both hang on the same rim hinge; the open one has swung into the lobby.
    const hinge = [-633.47, 1.8, Z - R]
    this.closedDoor.position.set(...hinge)
    this.openLeaf.position.set(...hinge)
    this.openLeaf.rotation.y = HUNG
    this.openLeaf.visible = false
    const carts = cashCart(), pallets = pallet(false), gold = pallet(true)
    this.stacks = STACKS.map(o => {
      const m = mesh(scene, o.kind === 'cash' ? carts : o.kind === 'gold' ? gold : pallets, copied(solid))
      m.position.set(o.x, .08, o.z)
      return m
    })
    // A red beacon over the door and over the vault, dark until the alarm.
    this.beacons = [[-613.4, 11.1, Z, 0], [BANK.back + .8, 3.9, Z, 1]].map(([x, y, z]) => {
      const m = new T.Mesh(new T.SphereGeometry(.17, 10, 8), new T.MeshBasicMaterial({ color: 0x3a1214 }))
      m.position.set(x, y, z)
      scene.add(m)
      return m
    })
    const plate = new T.Mesh(new T.PlaneGeometry(9, 1.13), sheer(new T.MeshBasicMaterial({ map: sign(), transparent: true })))
    plate.position.set(-613.04, 9.9, Z)
    plate.rotation.y = Math.PI / 2
    scene.add(plate)
    this.room = false
  }
  update(game, sky) {
    const { bank, player: p } = game
    const open = bank.open
    if (this.closedDoor.visible === open) {
      this.closedDoor.visible = !open
      this.openLeaf.visible = open
    }
    for (const [i, o] of bank.stacks.entries()) {
      const m = this.stacks[i]
      m.visible = o.left > 0
      if (m.visible) m.scale.y = .15 + .85 * o.left
    }
    const d = Math.hypot(p.x - BANK.x, p.z - BANK.z)
    if (d < 70) {
      // The lobby and the vault are the game's first lit interior.
      shared.cityRoomLow.value.set(BANK.end - .2, -.2, Z - BANK.hall - .15)
      shared.cityRoomHigh.value.set(BANK.front, 8.4, Z + BANK.hall + .15)
      shared.cityRoomLight.value.set(.8, .68, .5)
      this.room = true
      lamps.add(-630.5, 6.5, Z, 17, 1, .8, .56, -2, 1, 0, -1, 0, true)
      lamps.add(-625.5, 6.5, Z, 18, 1, .82, .58, -2, 1, 0, -1, 0, true)
      lamps.add(-620.5, 6.5, Z, 18, 1, .82, .58, -2, 1, 0, -1, 0, true)
      lamps.add(-640, 3.1, Z, 10, .9, .92, 1, -2, 1, 0, -1, 0, true)
      lamps.add(-614.3, 9.2, Z, 15, 1, .82, .55, .35, .7)
      const blink = bank.alarm && Math.sin(game.time * 7) > 0
      if (blink) {
        lamps.add(BANK.back + 1, 3.6, Z, 12, 1, .1, .06, -2, 1, 0, -1, 0, true)
        lamps.add(-613.4, 11, Z, 14, 1, .12, .08)
      }
      for (const [i, beacon] of this.beacons.entries()) beacon.material.color.setHex(blink ? 0xff2222 : 0x3a1214)
    } else if (this.room) {
      shared.cityRoomLow.value.set(1, 1, 1)
      shared.cityRoomHigh.value.set(0, 0, 0)
      this.room = false
    }
  }
}
