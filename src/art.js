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
// The soft dark patch under a car: solid below the body and gone a little way outside it.
export const softBox = () => texture(64,128, g => {
  const d = g.createImageData(64,128), edge = (v,n) => {
    const t = Math.min(1, Math.min(v + .5, n - v - .5) / (n * .5) / (n > 64 ? .24 : .44))
    return t * t * (3 - 2 * t)
  }
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) d.data[(y * 64 + x) * 4 + 3] = 255 * edge(x, 64) * edge(y, 128)
  g.putImageData(d, 0, 0)
}, false)
// Light scattered around a lamp: bright in the middle with a long, thin tail.
export const flare = () => texture(128,128, g => {
  const d = g.createImageData(128,128)
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const r = Math.hypot(x - 63.5, y - 63.5) / 63.5, k = (y * 128 + x) * 4
    d.data[k] = d.data[k+1] = d.data[k+2] = 255
    d.data[k+3] = 255 * Math.max(0, 1 - r) ** 2 * (.32 + .68 * Math.exp(-r * r * 26))
  }
  g.putImageData(d, 0, 0)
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
