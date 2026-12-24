export const TAU = 2 * Math.PI
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (lo, hi, x) => {
  const t = clamp((x - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
export const damp = (current, target, rate, dt) => mix(current, target, 1 - Math.exp(-rate * dt))
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a))
export const heading = (dx, dz) => Math.atan2(dx, -dz)
export const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2
export const mod = (x, size) => ((x % size) + size) % size
export function random(seed) {
  let state = seed | 0
  const next = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  next.range = (min, max) => mix(min, max, next())
  next.pick = array => array[Math.floor(next() * array.length)]
  return next
}
