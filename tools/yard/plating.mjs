// Material authoring for maintenance decks. Each sample covers a square
// 125 mm on a side. The first pass draws relief in units of 31.25 mm,
// a bare-metal fraction, albedo and coatings. Pass two differentiates the
// physical height and bakes contact shadow into a separate linear channel.
import { savePNG } from './sheet.mjs'
import assert from 'node:assert/strict'
const S = 2048,
  total = S * S,
  stride = 4 * S + 1
const height = new Int16Array(total),
  metal = new Uint8Array(total),
  finish = new Uint8Array(total)
const ochre = new Uint8Array(total),
  chalk = new Uint8Array(total),
  neon = new Uint8Array(total)
const offset = (x, y) => (x & 2047) + ((y & 2047) << 11)
const dab = (j, z, l, m = 140, amber = 0, white = 0, glow = 0) => {
  height[j] = z
  finish[j] = l
  metal[j] = m
  ochre[j] = amber
  chalk[j] = white
  neon[j] = glow
}
let seed = 271070
const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const int = (n) => Math.floor(roll() * n)
const any = (a) => a[int(a.length)]
const chance = (p) => roll() < p
const rect = (x, y, w, h, ...v) => {
  for (let i = y; i < y + h; i++) for (let k = x; k < x + w; k++) dab(offset(k, i), ...v)
}
function ring(x, y, r, ...v) {
  const f = r * r
  for (let k = -r; k <= r; k++)
    for (let i = -r; i <= r; i++) if (i * i + k * k <= f) dab(offset(x + i, y + k), ...v)
}
function bolts(x, y, w, h, z, r = 3) {
  for (const cx of [x, x + w])
    for (const cy of [y, y + h]) {
      ring(cx, cy, r, z - 4, 89, 110)
      rect(cx - r + 1, cy - r + 1, 2 * r - 1, 2 * r - 1, z + 1, 204, 231)
      dab(offset(cx, cy), z - 2, 68, 134)
    }
}
const digits = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f]
function serial(x, y, z) {
  const bars = [
    [0, 0, 11, 2],
    [0, 2, 2, 8],
    [9, 2, 2, 8],
    [0, 10, 11, 2],
    [0, 12, 2, 8],
    [9, 12, 2, 8],
    [0, 20, 11, 2],
  ]
  for (let j = 0; j < 2; j++) {
    const bits = digits[int(10)]
    for (let k = 0; k < 7; k++) {
      if (!(bits & (1 << k))) continue
      const [a, b, w, h] = bars[k]
      rect(x + 15 * j + a, y + b, w, h, z, 212, 31, 0, 202)
    }
  }
}
function caution(x, y, w, h, z) {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const orange = (i + j) % 18 < 9
      dab(offset(x + i, y + j), z, orange ? 181 : 74, 51, orange ? 239 : 0)
    }
}
function screen(x, y, w, h, z) {
  rect(x, y, w, h, z - 3, 54, 45)
  for (let i = x + 3; i < x + w - 3; i += 7) {
    rect(i, y + 2, 3, h - 4, z + 1, 185, 220)
    rect(i + 3, y + 3, 2, h - 6, z - 1, 103, 210)
  }
}

function pipes(x, y, w, h, z) {
  rect(x, y, w, h, z - 9, 49, 98)
  let k = y + 3
  while (k < y + h - 7) {
    const d = any([4, 6, 8, 12])
    if (k + d > y + h - 1) break
    const al = any([108, 139, 163, 213])
    const stripe = chance(0.2) ? 154 : 0
    for (let j = 0; j < d; j++) {
      const normal = Math.sqrt(1 - (((j + 0.5) * 2) / d - 1) ** 2)
      rect(x + 1, k + j, w - 2, 1, z - 3 + Math.round(normal * 0.92 * d), al, 201, stripe)
    }
    k += d + 1 + int(3)
  }
  for (let a = x + 11; a < x + w - 4; a += any([20, 36, 63])) {
    rect(a - 1, y, 6, h, z + 8, 54, 158)
    rect(a, y + 1, 3, h - 2, z + 10, 213, 227)
  }
}
function plate(x, y, w, h, z, l) {
  rect(x, y, w, h, z - 3, 99, 104)
  const hammered = chance(0.12)
  const m = hammered ? 221 : any([65, 80, 112, 169, 193])
  const orange = chance(0.024) ? 136 : 0
  const white = !orange && chance(0.076) ? 92 : 0
  const broad = w > 90 && h > 90
  const v = any([4, 6, 7, 9])
  rect(x + 1, y + 1, w - 3, h - 3, z, l, m, orange, white)
  if (chance(0.72)) bolts(x + v, y + v, w - 2 * v, h - 2 * v, z, broad ? 3 : 2)
  if (w >= 64 && h >= 48 && chance(0.56)) {
    const h0 = chance(0.42) ? 8 : 4
    const px = x + 12,
      py = y + 11
    rect(px, py, w - 24, h0, z - 2, 73, 127)
    if (chance(0.34)) rect(px + 2, py + 1, w - 28, h0 - 2, z - 1, 185, 38, 180)
    if (chance(0.26)) rect(px + 5, py + 1, Math.min(27, w - 31), h0 - 2, z, 226, 61, 0, 118, 143)
  }
  if (w >= 83 && h >= 53 && chance(0.17)) {
    const cx = x + w - 26,
      cy = y + h - 31
    rect(cx, cy, 12, 23, z - 2, 91, 105)
    for (let j = 0; j < 4; j++) rect(cx + 2, cy + 2 + j * 5, 8, 2, z, 225, 221)
  }
  if (!broad) return
  // Blind inspection hatch, louvres, lettering or a clamped service rack.
  const mark = roll()
  if (mark < 0.16) {
    const cx = x + Math.floor(w * 0.5),
      cy = y + Math.floor(h * 0.55)
    const r = any([20, 24, 29, 34])
    ring(cx, cy, r + 3, z + 1, 51, 104)
    ring(cx, cy, r + 1, z + 4, 210, 229)
    ring(cx, cy, r - 5, z - 2, 48, 52)
    ring(cx, cy, r - 8, z + 2, 113, 185)
    rect(cx - 2, cy - r + 5, 4, 2 * r - 9, z + 5, 172, 195)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        s = r - 2
      ring(cx + Math.round(s * Math.cos(a)), cy + Math.round(s * Math.sin(a)), 2, z + 7, 83, 214)
    }
    rect(cx - 16, cy - 3, 32, 6, z + 6, 206, 111, 215)
    rect(cx - 8, cy - 1, 16, 2, z + 7, 174, 251)
  } else if (mark < 0.41) {
    const rows = h >= 110 ? 2 : 1
    for (let j = 0; j < rows; j++) screen(x + 18, y + 26 + 31 * j, w - 36, 26, z)
    if (chance(0.5)) caution(x + 17, y + h - 18, w - 34, 8, z)
  } else if (mark < 0.54) {
    pipes(x + 14, y + 22, w - 28, h - 36, z)
  } else if (mark < 0.84) {
    if (chance(0.62)) serial(x + 17, y + 26, z)
    if (chance(0.36)) caution(x + 14, y + h - 24, w - 28, 9, z)
    else {
      for (let j = 0; j < 5; j++)
        rect(x + 18, y + h - 31 + j * 3, any([7, 20, 23, 24]), 2, z, 206, 49, 0, 193)
      rect(x + 50, y + h - 30, 2, 14, z, 217, 57, 0, 228)
    }
  }
}

function block(x, y, w, h) {
  const z = any([0, 0, 0, 3, 4, 6])
  const l = any([149, 167, 181, 192, 192, 204, 211, 225, 240])
  rect(x, y, w, h, -16, 38, 119)
  rect(x + 2, y + 2, w - 5, h - 5, z - 7, 105, 137)
  if (chance(0.16)) {
    const split = any([28, 40, 51, 62])
    pipes(x + 4, y + 4, w - 9, split, z)
    plate(x + 4, y + split + 6, w - 9, h - split - 10, z, l)
  } else if (chance(0.17)) {
    const split = Math.floor(w * 0.75)
    plate(x + 4, y + 4, split - 4, h - 9, z, l)
    for (let j = 0; j < 2; j++)
      plate(x + split + 2, y + 4 + j * (h / 2 - 1), w - split - 7, h / 2 - 8, z - 3, l - 34)
  } else if (chance(0.29)) {
    const rows = 2 + int(2)
    let q = 4
    for (let i = 1; i <= rows; i++) {
      const hi = Math.floor((i * (h - 8)) / rows) + 4
      plate(x + 4, y + q, w - 9, hi - q, z, Math.min(250, l + any([0, -24, 17])))
      q = hi
    }
  } else plate(x + 4, y + 4, w - 9, h - 9, z, l)
}
for (let row = 0; row < S; row += 128) {
  for (let i = 0; i < S;) {
    const w = i + 256 <= S && chance(0.43) ? 256 : 128
    block(i, row, w, 128)
    i += w
  }
}
for (let i = 0; i < S; i += 128) {
  if (!chance(0.32)) continue
  const x = i + any([0, 128, 384, 768, 1408])
  for (let k = 0; k < 8; k++) {
    const q = offset(x + k * 256, i)
    const [u, v] = [q % S, i]
    pipes(u, v - 13, 256, 28, 4)
    rect(u + 137, v - 17, 61, 35, 16, 157, 183)
    rect(u + 141, v - 11, 53, 18, 18, 82, 151)
    caution(u + 142, v - 9, 23, 14, 18)
    rect(u + 169, v - 6, 22, 8, 17, 128, 92, 0, 0, k % 3 === 0 ? 180 : 0)
  }
}

const press = Buffer.alloc(stride * S),
  paint = Buffer.alloc(stride * S)
const clamp = (x) => Math.min(255, Math.max(0, Math.round(x)))
let detail = 0,
  dark = 0,
  coats = 0,
  lit = 0
for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = offset(x, y),
      k = y * stride + 4 * x + 1
    const z = height[i]
    const slope = (dx, dy) => 0.125 * (height[offset(x + dx, y + dy)] - height[offset(x - dx, y - dy)])
    const a = -slope(1, 0),
      b = slope(0, 1)
    const inv = 123 / Math.sqrt(1 + a * a + b * b)
    press[k] = clamp(128 + a * inv)
    press[k + 1] = clamp(128 + b * inv)
    press[k + 2] = metal[i]
    press[k + 3] = finish[i]
    paint[k] = ochre[i]
    paint[k + 1] = chalk[i]
    paint[k + 2] = neon[i]
    let sum = 0
    for (const d of [1, 3, 8]) {
      for (const s of [d, -d]) {
        const g = height[offset(x + s, y)] - z
        const h = height[offset(x, y + s)] - z
        sum += Math.min(1, Math.max(0, g / (d * 4))) + Math.min(1, Math.max(0, h / (d * 4)))
      }
    }
    paint[k + 3] = clamp(255 - 16 * sum)
    detail += Number(a !== 0 || b !== 0)
    dark += Number(paint[k + 3] < 225)
    coats += Number(ochre[i] !== 0 || chalk[i] !== 0)
    lit += Number(neon[i] !== 0)
  }
}
assert(detail > total * 0.21 && dark > total * 0.03 && coats > total * 0.04 && lit > 1000)
const save = (key, raw) =>
  savePNG(new URL('../../web/media/yards/' + key + '.png', import.meta.url), S, S, raw)
console.log('Plating', detail, dark, coats, lit, 'of', total)
console.log(await save('basalt', press), await save('service', paint))
