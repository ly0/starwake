// Original, tileable, linear material atlas for the in-game fleet.
// RG hold the tangent-plane normal, B the exposed metal, A reflectance.
// Offline tool, no photo or asset input. 'node tools/ship/plates.mjs --check'
import { deflateSync, inflateSync } from 'node:zlib'
import { readFile, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const path = new URL('../../web/media/hulls/plates.png', import.meta.url)
const size = 2048,
  area = size * size
const height = new Float32Array(area),
  steel = new Uint8Array(area),
  tone = new Uint8Array(area)
const bound = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
let seed = 0x5a49fe
function rnd() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const roll = (n) => Math.floor(rnd() * n)
const at = (x, y) => (y & (size - 1)) * size + (x & (size - 1))
function fill(x0, y0, w, h, z, m, t, cut = 0) {
  for (let y = 0; y < h; y++) {
    let inset = Math.max(0, cut - Math.min(y, h - 1 - y))
    for (let x = inset; x < w - inset; x++) {
      const i = at(x + x0, y + y0)
      height[i] = z
      steel[i] = m
      tone[i] = t
    }
  }
}
// Four concentric frames make chamfered lips instead of drawn outlines.
function flap(x, y, w, h, cut, z, m, t) {
  for (const [n, b, s, l] of [
    [0, -2.7, 66, 110],
    [1, -1.8, 125, 148],
    [2, -0.6, 215, 205],
    [4, 0.6, 203, 244],
    [5, 0, m, t],
  ]) {
    fill(x + n, y + n, w - 2 * n, h - 2 * n, z + b, s, l, Math.max(0, cut - n))
  }
}
function latch(x, y, z) {
  fill(x - 3, y - 3, 7, 7, z - 0.9, 77, 135, 2)
  fill(x - 2, y - 2, 5, 5, z - 0.3, 207, 176, 1)
  fill(x - 1, y - 1, 3, 3, z + 0.72, 218, 228)
}
function sign(x, y, z, pale = false) {
  const ink = pale ? 250 : 136
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 7; j++) fill(x + 7 * i + Math.floor(j / 2), y + j, 4, 1, z, 112, ink)
  }
  const span = 10 + roll(14)
  for (let i = 0; i < 2; i++) fill(x + 27, y + i * 4, span - roll(7), 2, z, 74, ink)
}
// Large, quiet interrupted surfaces separate clusters of denser parts.
function course(x, y, w, h) {
  const z = roll(8) * 0.13,
    m = 68 + roll(67),
    t = 210 + roll(23)
  const cut = roll(6)
  fill(x, y, w, h, z - 2.3, 60, 108)
  fill(x + 1, y + 1, w - 2, h - 2, z - 1.6, 95, 121, cut)
  fill(x + 2, y + 2, w - 4, h - 4, z - 0.45, 170, 192, cut)
  fill(x + 3, y + 3, w - 6, h - 6, z + 0.27, 193, 246, cut)
  fill(x + 5, y + 5, w - 10, h - 10, z, m, t, cut)
  if (w < 80 || h < 60) return
  // Recessed boltheads on two or four points.
  for (const edge of [11, w - 12]) {
    latch(x + edge, y + 11, z)
    if (rnd() > 0.23) latch(x + edge, y + h - 12, z)
  }
  if (rnd() < 0.47) sign(x + w - 72, y + h - 18, z, rnd() > 0.4)
  if (w < 122 || h < 84) return
  const flip = roll(2)
  const x0 = x + (flip ? w - 104 : 20),
    y0 = y + 16
  switch (roll(9)) {
    case 0:
    case 1: {
      const band = 38 + roll(30)
      flap(x0, y0, 82, band, 9, z, 138, 188)
      fill(x0 + 8, y0 + 7, 66, band - 14, z - 0.7, 136, 155, 4)
      for (let k = 0; k < 6; k++) {
        const u = x0 + 12 + k * 10
        fill(u, y0 + 10, 7, band - 20, z - 2, 75, 103, 1)
        fill(u + 3, y0 + 10, 3, band - 20, z + 0.2, 198, 203, 1)
      }
      break
    }
    case 2:
    case 3: {
      flap(x0, y0, 75, 49, 7, z, m + 45, t + 7)
      for (let a of [13, 62]) {
        fill(x0 + a - 6, y0 + 36, 12, 11, z - 0.62, 94, 144, 1)
        fill(x0 + a - 4, y0 + 39, 8, 5, z + 1.2, 214, 222)
      }
      fill(x0 + 30, y0 + 11, 16, 5, z - 0.9, 91, 136)
      if (w > 204) {
        const sx = flip ? x0 - 78 : x0 + 88
        flap(sx, y0 + 1, 66, 48, 5, z, m, t - 19)
        for (let k = 0; k < 3; k++) fill(sx + 10, y0 + 12 + k * 5, 30 - k * 6, 2, z, 112, 170)
        latch(sx + 53, y0 + 36, z)
      }
      break
    }
    case 4: {
      const count = 3 + roll(4)
      for (let k = 0; k < count; k++) {
        const u = x0 + k * 14
        fill(u, y0, 10, 29, z - 0.31, 98, 152, 2)
        fill(u + 1, y0 + 2, 8, 25, z + 0.8, 155, t, 2)
        fill(u + 3, y0 + 5, 2, 20, z + 0.93, 188, 242)
      }
      break
    }
    case 5: {
      if (h < 132 || w < 195) break
      let px = x + (flip ? 34 : w - 117)
      flap(px, y + 14, 87, h - 28, 15, z, m + 81, t - 18)
      for (let i = 0; i < 2; i++) for (const v of [28, h - 28]) latch(px + 15 + i * 57, y + v, z)
      fill(px + 9, y + 35, 4, h - 70, z + 0.38, 212, 234)
      fill(px + 72, y + 35, 4, h - 70, z + 0.38, 212, 234)
      break
    }
  }
  const length = 7 + roll(32)
  if (rnd() < 0.56) {
    const x1 = x + Math.floor(w * 0.55),
      y1 = y + 6
    fill(x1, y1, length, 4, z + 0.24, 197, 210)
    fill(x1 + 4, y1, length - 8, 2, z + 0.26, 225, 233)
  }
}
// Break vertical seams, maintain shared longitudinal service runs.
let y = 0
while (y < size) {
  let h = 96 + roll(130)
  if (size - y - h < 91) h = size - y
  let x = 0
  while (x < size) {
    let w = 124 + roll(265)
    if (size - x - w < 100) w = size - x
    if (w > 240 && h > 161 && roll(3) == 1) {
      const q = 62 + roll(35)
      course(x, y, w, q)
      course(x, y + q, w, h - q)
    } else course(x, y, w, h)
    x += w
  }
  y += h
}
// Short scratches follow the long axis. A few expose primer.
for (let j = 0; j < 5700; j++) {
  const x = roll(size),
    y = roll(size)
  const w = 1 + Math.floor(rnd() ** 3 * 65),
    slope = (rnd() - 0.5) * 0.17
  const exposure = roll(6)
  for (let k = 0; k < w; k++) {
    const i = at(x + k, y + Math.round(k * slope))
    if (tone[i] < 155) continue
    if (exposure == 0) {
      steel[i] = 220
      tone[i] = 245
      height[i] -= 0.44
    } else {
      tone[i] = Math.max(100, tone[i] - (k < w / 2 ? 14 : 6))
      steel[i] = Math.min(255, steel[i] + 25)
    }
  }
}
const stride = size * 4 + 1,
  raw = Buffer.alloc(stride * size)
function encode(value) {
  return Math.round(128 + 126 * bound(value, -1, 1))
}
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    const i = at(x, y)
    const j = y * stride + x * 4 + 1
    // Image rows run down while the displayed v coordinate runs up.
    const u =
      (height[at(x - 1, y)] - height[at(x + 1, y)]) * 0.36 +
      (height[at(x - 2, y)] - height[at(x + 2, y)]) * 0.088
    const v =
      (height[at(x, y + 1)] - height[at(x, y - 1)]) * 0.36 +
      (height[at(x, y + 2)] - height[at(x, y - 2)]) * 0.088
    const norm = 1 / Math.sqrt(1 + u * u + v * v)
    raw[j] = encode(u * norm)
    raw[j + 1] = encode(v * norm)
    raw[j + 2] = steel[i]
    raw[j + 3] = tone[i]
    assert(tone[i] >= 96)
  }
}
function pngChunk(name, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length)
  out.write(name, 4)
  data.copy(out, 8)
  let v = 0xffffffff
  for (let i = 4; i < out.length - 4; i++) {
    v ^= out[i]
    for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  }
  out.writeUInt32BE(~v >>> 0, out.length - 4)
  return out
}
const header = Buffer.alloc(13)
header.writeUInt32BE(size)
header.writeUInt32BE(size, 4)
header[8] = 8
header[9] = 6
const picture = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  pngChunk('IHDR', header),
  pngChunk('IDAT', deflateSync(raw, { level: 8 })),
  pngChunk('IEND', Buffer.alloc(0)),
])
if (process.argv.includes('--check')) {
  const file = await readFile(path)
  assert(file.subarray(0, 33).equals(picture.subarray(0, 33)))
  const bytes = inflateSync(file.subarray(41, 41 + file.readUInt32BE(33)))
  assert(
    bytes.equals(raw),
    'Shipyard atlas has changed. Regenerate with node tools/ship/plates.mjs',
  )
} else await writeFile(path, picture)
console.log('Hull surface atlas', size, area, 'texels', picture.length, 'bytes')
