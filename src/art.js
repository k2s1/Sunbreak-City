import * as T from 'three'
import { random, TAU } from './math.js'
import { SIGNS } from './island.js'

export function texture(w, h, draw, repeat = true) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  if (repeat) tex.wrapS = tex.wrapT = T.RepeatWrapping
  return tex
}
const rng = random(526573)
function grain(g, strength, w = g.canvas.width, h = g.canvas.height) {
  const im = g.getImageData(0, 0, w, h)
  for (let i = 0; i < im.data.length; i += 4) {
    const v = (rng() + rng() - 1) * strength
    for (let j = 0; j < 3; j++) im.data[i + j] += v
  }
  g.putImageData(im, 0, 0)
}
const line = (g, x1, y1, x2, y2) => {
  g.beginPath()
  g.moveTo(x1, y1)
  g.lineTo(x2, y2)
  g.stroke()
}
function fill(g, c, x, y, w, h) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}
export function paving(type) {
  const road = type === 'road' || type === 'tar'
  return texture(road ? 1024 : 512, road ? 1024 : 512, (g, w, h) => {
    if (road) {
      fill(g, '#68676e', 0, 0, w, h)
      for (let i = 0; i < 1400; i++) {
        const x = rng() * w, y = rng() * h, r = rng.range(3, 95)
        const grad = g.createRadialGradient(x, y, 0, x, y, r)
        grad.addColorStop(0, rng.pick(['#100f250e', '#ffeed80d', '#090d1a0b']))
        grad.addColorStop(1, '#33333300')
        fill(g, grad, x - r, y - r, r * 2, r * 2)
      }
      for (let i = 0; i < 30; i++) {
        let x = rng() * w, y = rng() * h
        g.strokeStyle = '#2b252e33'
        g.lineWidth = rng.range(.5, 1.5)
        for (let j = 0; j < 18; j++) {
          const xx = x + rng.range(-8, 7), yy = y + rng() * 8
          line(g, x, y, xx, yy)
          x = xx
          y = yy
        }
      }
      if (type === 'road') {
        for (const x of [190, 320, 704, 834]) {
          const grad = g.createLinearGradient(x - 62, 0, x + 62, 0)
          grad.addColorStop(0, '#17132100')
          grad.addColorStop(.5, '#17132129')
          grad.addColorStop(1, '#17132100')
          fill(g, grad, x - 62, 0, 124, h)
        }
        for (const x of [498, 516]) {
          fill(g, '#ffbe34', x, 0, 10, h)
          fill(g, '#ffdf67', x + 1, 0, 1, h)
        }
        for (const s of [0, 1]) {
          const x = s ? 1 : 1023
          const d = s ? 1 : -1
          fill(g, '#413f4e95', x, 0, d * 14, h)
          fill(g, '#c2babb', x, 0, d * 8, h)
          fill(g, '#f7f1dc', x + d * 98, 0, d * 10, h)
          for (let j = 0; j < 4; j++) {
            fill(g, '#ffdc83', 508, j * 256 + 13, 8, 11)
            fill(g, '#48444c', 509, j * 256 + 23, 6, 2)
            fill(g, '#eeeae0', x + d * 22, j * 256, d * 4, 131)
          }
          fill(g, '#484852', x + d * 17, 545, d * 42, 73)
          for (let j = 0; j < 8; j++) fill(g, '#282731', x + d * 21, 549 + j * 8, d * 34, 5)
        }
      }
      for (let i = 0; i < 23000; i++) {
        fill(g, rng() < .7 ? '#3430394a' : '#cfceca59', rng() * w, rng() * h, rng() * 2, rng() * 4)
      }
      grain(g, 47)
    } else if (type === 'sand') {
      fill(g, '#ffdfae', 0, 0, w, h)
      for (let i = 0; i < 840; i++) {
        const x = rng() * w, y = rng() * h
        g.strokeStyle = '#b67b3124'
        g.lineWidth = rng.range(.5, 2.5)
        g.beginPath()
        g.moveTo(x, y)
        g.quadraticCurveTo(x + 5, y + 10, x - 2, y + rng.range(18, 36))
        g.stroke()
      }
      for (let i = 0; i < 2200; i++) fill(g, '#8b482544', rng() * w, rng() * h, rng() * 2, rng() * 2.2)
      grain(g, 32)
    } else if (type === 'grass') {
      fill(g, '#91bd58', 0, 0, w, h)
      for (let i = 0; i < 25000; i++) fill(g, rng() < .5 ? '#26662857' : '#faffac62',
        rng() * w, rng() * h, rng.range(.5, 2.5), rng.range(3, 7))
      grain(g, 28)
    } else {
      const wood = type === 'wood'
      const tw = wood ? 32 : 128, th = wood ? 256 : 128
      fill(g, wood ? '#765246' : '#ad9f93', 0, 0, w, h)
      for (let i = 0; i < w / tw; i++) for (let j = -1; j < h / th; j++) {
        const x = i * tw, y = (j + (i % 2) / 2) * th
        fill(g, wood ? rng.pick(['#ca9775', '#c59677', '#bf8f6f', '#c99879']) :
          rng.pick(['#eadbc7', '#e5dacd', '#e6d9c8']), x + 1.5, y + 1.5, tw - 2, th - 2)
        fill(g, '#fffffd69', x + 2, y + 2, 1, th - 4)
        fill(g, '#fffffd66', x + 2, y + 2, tw - 4, 1)
        if (wood) for (let n = 0; n < 30; n++) fill(g, '#54161117', x + rng() * tw, y + rng() * th, 1, rng() * 200)
      }
      grain(g, 19)
    }
  })
}

export function facade(type) {
  const glass = type === 3, shop = type === 4
  const glow = document.createElement('canvas')
  glow.width = glow.height = 512
  const lights = glow.getContext('2d')
  fill(lights, '#000', 0, 0, 512, 512)
  const map = texture(512, 512, (g) => {
    fill(g, '#fffefa', 0, 0, 512, 512)
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      const y = row * 128, x = col * 128
      let margin = [17, 24, 7, 1, 6][type]
      const top = glass ? 2 : shop ? 18 : type === 2 ? 12 : 21
      const h = glass ? 121 : shop ? 105 : type === 2 ? 105 : 80
      const w = 128 - margin * 2
      const tx = x + margin, ty = y + top
      fill(g, '#957e783d', x, y, 128, 9)
      fill(g, '#554e4a44', tx - 2, ty - 3, w + 6, h + 9)
      fill(g, shop ? '#2a3244' : '#414958', tx - 2, ty - 1, w + 3, h + 1)
      const grad = g.createLinearGradient(tx, ty, tx + w * .17, ty + h)
      const low = shop ? '#21425a' : glass ? '#43749a' : '#346284'
      grad.addColorStop(0, shop ? '#162c43' : '#345578')
      grad.addColorStop(.23, glass ? '#7bb1c9' : '#6199b4')
      grad.addColorStop(.55, glass ? '#afdbdf' : '#85bed1')
      grad.addColorStop(.57 + rng() * .15, low)
      grad.addColorStop(1, '#253c51')
      fill(g, grad, tx + 1, ty + 2, w - 2, h - 3)
      for (let n = 0; n < 5; n++) {
        const k = rng() * w, height = h * rng.range(.12, .52)
        fill(g, '#242a432f', tx + k, ty + h - height, Math.min(rng() * 31, w - k), height)
      }
      if (!glass && !shop && rng() > .24) {
        const cw = rng.range(.1, .6) * w
        for (let n = 0; n < cw; n += 5) fill(g, n % 2 ? '#d0bdb17d' : '#e3d4c682', tx + 2 + n, ty + 2, 5, h - 4)
      }
      if (shop) {
        for (let n = 0; n < 5; n++) {
          const px = tx + 8 + n * (w - 16) / 5
          fill(g, '#ffdca4', px, ty + 10, 10, 2)
          fill(g, '#ecd09653', px, ty + 36, 9, 26)
        }
        fill(g, '#cdefed88', tx + 4, ty + h * .68, w - 6, 3)
      }
      if (rng() < (shop ? 1 : .51)) fill(lights, rng.pick(['#ffcc83','#ffe8bf','#ffb378','#a8daff']), tx + 2, ty + 2, w - 3, h - 4)
      for (const ctx of [g, lights]) {
        const frame = ctx === g ? (shop ? '#24455a' : glass ? '#617888' : '#e0e6e5') : '#000'
        fill(ctx, frame, tx + w / 2 - 1, ty, 2, h)
        if (glass || shop) fill(ctx, frame, tx, ty + h * .27, w, 3)
      }
      if (type === 2) {
        fill(g, '#3491a661', x, y + 87, 128, 31)
        for (let n = 0; n < 11; n++) fill(g, '#effaffb8', x + 12 * n, y + 86, 1.5, 31)
        fill(g, '#fff', x, y + 85, 128, 3)
      }
      fill(g, '#202e4149', x, y + 126, 128, 2)
    }
    grain(g, 8)
  })
  const emissiveMap = new T.CanvasTexture(glow)
  emissiveMap.wrapS = emissiveMap.wrapT = T.RepeatWrapping
  emissiveMap.colorSpace = T.SRGBColorSpace
  const material = new T.MeshLambertMaterial({ map, emissiveMap, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 })
  return material
}

export function signage() {
  return texture(2048, 1024, g => {
    SIGNS.forEach((name, i) => {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 256
      const fg = ['#ffe491','#fff4d7','#e9ffff','#fff5b4'][i % 4]
      fill(g, ['#147777','#df4e46','#104457','#e25d54'][i % 4], x, y, 512, 256)
      g.strokeStyle = fg
      g.lineWidth = 3
      g.strokeRect(x + 14, y + 16, 484, 224)
      g.fillStyle = fg
      g.textBaseline = 'middle'
      g.textAlign = 'center'
      g.font = 'italic 900 105px Barlow, sans-serif'
      g.fillText(name, x + 256, y + 101, 451)
      g.font = '700 29px Barlow, sans-serif'
      g.fillText(i < 8 ? 'H O T E L   &   S P A' : i === 10 || i === 15 ? 'O C E A N   D R I V E' : 'E A T   &   D R I N K', x + 256, y + 190, 399)
    })
  }, false)
}
export function verticalSign() {
  return texture(128, 768, g => {
    fill(g, '#ee5b56', 0, 0, 128, 768)
    g.strokeStyle = '#ffdf92'
    g.lineWidth = 5
    g.strokeRect(8, 9, 112, 750)
    g.fillStyle = '#fffacf'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = '#882827'
    g.shadowOffsetY = 5
    g.font = '900 118px Barlow, sans-serif'
    for (let i = 0; i < 5; i++) g.fillText('HOTEL'[i], 64, 95 + 143 * i, 90)
  }, false)
}
export function frond() {
  return texture(512, 256, g => {
    for (const side of [-1, 1]) {
      for (let n = 0; n < 51; n++) {
        const t = n / 51, x = 454 * t
        const len = (Math.sin(t * Math.PI) ** .77 * .66 + .23) * rng.range(.62, 1.15)
        const dx = Math.min(505 - x, len * 144 + 42 * t), dy = len * 121 * side
        g.fillStyle = rng.pick(['#95ce5b', '#769c3d', '#75ae48', '#619539', '#aecf53', '#498436'])
        g.beginPath()
        g.moveTo(x, 128)
        g.quadraticCurveTo(x + dx * .31, 128 + dy * .86, x + dx, 128 + dy)
        g.quadraticCurveTo(x + dx * .39 + 12, 128 + dy * .74, x + 14, 128)
        g.fill()
      }
    }
    g.fillStyle = '#acbf55'
    g.beginPath()
    g.moveTo(0, 121)
    g.lineTo(511, 128)
    g.lineTo(0, 135)
    g.fill()
  }, false)
}
export const softDot = () => texture(64,64, g => {
  const grad = g.createRadialGradient(32,32,0,32,32,32)
  grad.addColorStop(0, '#ffffffff')
  grad.addColorStop(.47, '#ffffff90')
  grad.addColorStop(1, '#ffffff00')
  fill(g, grad, 0, 0, 64, 64)
}, false)
export function noise() {
  const tex = texture(256, 256, (g,w,h) => {
    const d = g.createImageData(w,h)
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = rng() * 255
      d.data[i+1] = rng() * 255
      d.data[i+2] = rng() * 255
      d.data[i+3] = 255
    }
    g.putImageData(d, 0, 0)
  })
  tex.colorSpace = T.NoColorSpace
  tex.anisotropy = 1
  return tex
}
export function reflections() {
  const tex = texture(1024, 512, (g,w,h) => {
    const grad = g.createLinearGradient(0, 0, 0, h)
    for (const [stop,c] of [[0,'#428add'], [.33,'#a9eaff'], [.47,'#fff5eb'], [.52,'#9c8b80'], [1,'#30283a']]) grad.addColorStop(stop,c)
    fill(g, grad, 0, 0, w, h)
    for (let i = 0; i < 70; i++) {
      const x = rng() * w, y = rng.range(160,256), width = rng.range(9, 42)
      fill(g, rng.pick(['#3b5364','#35475e','#cddad8','#ecbd9a']), x, y, width, 270 - y)
      for (let j = y + 4; j < 256; j += 8) fill(g, '#ffffffae', x, j, width, 2)
    }
    for (let i = 0; i < 15; i++) {
      g.beginPath()
      g.fillStyle = '#ffffffb8'
      g.ellipse(rng() * w, rng.range(59,172), rng.range(12,90), rng.range(4,18), rng() * TAU / 40, 0, TAU)
      g.fill()
    }
    fill(g, '#fff', 0, 271, w, 5)
  })
  tex.mapping = T.EquirectangularReflectionMapping
  return tex
}
