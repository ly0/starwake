// One texel is 25 cm. A deck is four metres. The linear channels are
// incandescent, cool-white, glass coverage and the finish underneath.
import { savePNG } from './sheet.mjs'
import assert from 'node:assert/strict'
const path = new URL('../../web/media/yards/windows.png', import.meta.url)
const side = 2048,
  stride = side * 4 + 1
const image = Buffer.alloc(stride * side)
let seed = 816929
const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const chance = (p) => roll() < p
const pick = (a) => a[Math.floor(roll() * a.length)]
const slot = (x, y) => ((y + side) & 2047) * stride + 1 + 4 * ((x + side) & 2047)
const pane = (x, y, w, h, warm, cool, mask, paint) => {
  for (let v = 0; v < h; v++)
    for (let u = 0; u < w; u++) {
      const i = slot(x + u, y + v)
      image[i] = warm
      image[i + 1] = cool
      image[i + 2] = mask
      image[i + 3] = paint
    }
}
const bulk = (x, y, w, h, l) => pane(x, y, w, h, 0, 0, 0, l)
function band(x, y, w, pitch, open, tint, peak, wide) {
  const h = wide ? 9 : 6
  const u = wide ? pitch - 1 : Math.min(11, pitch - 5)
  bulk(x, y - 2, w, h + 4, 144)
  pane(x, y - 1, w, h + 1, 0, 0, 184, 115)
  bulk(x, y + h, w, 1, 202)
  let suite = 0,
    bright = false,
    kelvin
  for (let k = x + 3; k + u < x + w - 2; k += pitch) {
    if (!suite--) {
      suite = pick([0, 1, 2, 3, 5, 6])
      bright = chance(open)
      kelvin = chance(0.87) ? tint : 1 - tint
    }
    let power = bright && chance(0.89) ? peak * (0.45 + 0.55 * roll()) : 0
    if (chance(0.028)) power = 170
    const r = power * (1 - kelvin),
      b = power * kelvin
    pane(k, y, u, h, r, b, 255, 104)
    pane(k, y + h - 1, u, 1, r * 0.41, b * 0.45, 245, 135)
    if (u >= 10) bulk(k + Math.floor(u * 0.68), y, 1, h, 88)
    if (wide && pitch >= 18) bulk(k + 3, y + 1, 1, h - 1, 152)
  }
}

function tower(x, y, w, h) {
  const pitch = pick([12, 14, 16, 16, 18, 21])
  const warm = chance(0.48)
  const tint = warm ? pick([0, 0.03, 0.06, 0.23]) : pick([0.76, 0.94, 0.98, 1])
  const occupancy = 0.2 + roll() * 0.63
  const interior = pick([62, 84, 110, 125, 147, 185])
  const design = pick([0, 0, 1, 2, 3, 4])
  bulk(x, y, w, h, pick([196, 202, 218, 226, 235, 245]))
  for (let deck = 0; deck < h / 16; deck++) {
    const v = y + 16 * deck
    const gallery = deck === 0 && chance(0.54)
    if (deck === h / 16 - 1 || (!gallery && chance(0.16))) {
      // Services and thermal exchangers break the rhythm of the cabins.
      bulk(x + 2, v + 4, w - 4, 7, 160)
      for (let j = 0; j < 3; j++) bulk(x + 6, v + 5 + j * 2, w - 12, 1, 82)
      if (chance(0.32)) {
        const len = Math.floor(w * pick([0.25, 0.5, 0.75, 0.9]))
        pane(x + 5, v + 4, len, 2, warm ? 108 : 8, warm ? 20 : 93, 30, 200)
        for (let i = 0; i < 4; i++) bulk(x + 4 + i * 34, v + 2, 3, 9, 174)
      }
      continue
    }
    const continuous = gallery || design === 1 || design === 3
    const wide = gallery || design === 3
    const roomWidth = continuous ? w - 8 : Math.floor((w - 14) / 2)
    const demand = gallery ? 0.97 : occupancy * (chance(0.23) ? 0.34 : 1)
    const power = gallery ? 228 : interior
    band(x + 4, v + 4, roomWidth, pitch, demand, tint, power, wide)
    if (!continuous) band(x + w - roomWidth - 4, v + 4, roomWidth, pitch, demand, tint, power, wide)
  }
  // Vertical service risers and the edge of the elevator shaft.
  bulk(x, y, 3, h, 155)
  bulk(x + 3, y, 1, h, 246)
  if (design === 4) {
    const d = x + Math.floor(0.5 * w)
    bulk(d - 8, y, 16, h, 158)
    bulk(d - 7, y, 3, h, 230)
    bulk(d - 1, y, 4, h, 81)
    for (let i = 6; i < h - 8; i += 9) bulk(d - 1, y + i, 3, 2, 166)
    const car = Math.floor(roll() * (h - 28))
    pane(d - 1, y + car, 3, 15, warm ? 142 : 0, warm ? 14 : 146, 180, 98)
  }
}
bulk(0, 0, side, side, 255)
for (let y = 0; y < side;) {
  const h = Math.min(side - y, pick([96, 128, 128, 144, 160, 192, 240]))
  for (let x = 0; x < side;) {
    let w = pick([80, 96, 128, 160, 160, 192, 224, 256, 288])
    if (side - x < w + 56) w = side - x
    tower(x, y, w, h)
    x += w
  }
  y += h
}
let dark = 0,
  lit = 0,
  power = 0
for (let i = 0; i < side * side; i++) {
  const p = slot(i % side, Math.floor(i / side))
  assert(image[p + 3] >= 72)
  const amount = image[p] + image[p + 1]
  if (image[p + 2] > 175) amount > 0 ? lit++ : dark++
  power += amount
}
assert(lit > 0 && dark > lit)
const bytes = await savePNG(path, side, side, image)
console.log('PASS cabin atlas', { lit, dark, flux: power / (side * side * 255), bytes })
