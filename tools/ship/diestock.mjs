// Offline relief plates for the foundry. One 2 x 2 sheet per Node build.
import { createRequire } from 'node:module'
const sharp = createRequire(new URL('../../site/package.json', import.meta.url))('sharp')
const { abs, max, min, hypot, round, cos, sin } = Math
const clamp = (v) => max(0, min(1, v))
const side = 1024
const channels = Buffer.alloc(side * side * 16)
const height = new Float32Array(side * side)
const reflectance = new Float32Array(side * side)
let w, h, origin
export function start(width, span, from) {
  w = width / side
  h = span / side
  origin = from
  height.fill(0)
  reflectance.fill(0.55)
}

// Cut either a recessed or a raised seat. Cut-outs do not depend on the
// material below them. A thin lip catches grazing reflections.
export function stamp(x, y, width, length, z, finish, corner = 0, bevel = 0.046, angle = 0) {
  const c = cos(angle),
    s = sin(angle)
  const xPad = (width * abs(c) + length * abs(s)) * 0.5
  const yPad = (length * abs(c) + width * abs(s)) * 0.5
  const left = max(0, Math.floor((x - xPad) / w + side * 0.5))
  const right = min(side, Math.ceil((x + xPad) / w + side * 0.5))
  const first = max(0, Math.floor((y - yPad - origin) / h))
  const last = min(side, Math.ceil((y + yPad - origin) / h))
  for (let j = first; j < last; j++) {
    const dy = origin + h * (j + 0.5) - y
    for (let i = left; i < right; i++) {
      const dx = w * (i + 0.5 - side * 0.5) - x
      const a = width * 0.5 - abs(dx * c + dy * s)
      const b = length * 0.5 - abs(dy * c - dx * s)
      const d = corner < 0 ? width * 0.5 - hypot(dx, dy) : min(a, b, (a + b - corner) * Math.SQRT1_2)
      if (d <= 0) continue
      const k = j * side + i
      const f = clamp(d / bevel)
      height[k] = z + (height[k] - z) * (1 - f) ** 2
      reflectance[k] = finish
    }
  }
}
export function turn(x, y, r, z, tone, bevel = 0.04) {
  stamp(x, y, r * 2, r * 2, z, tone, -1, bevel)
}
export function stud(x, y, r, z = 0) {
  turn(x, y, r * 1.52, z - 0.085, 0.17)
  turn(x, y, r * 1.27, z + 0.039, 0.72)
  stamp(x, y, r * 1.75, r * 1.75, z + 0.123, 0.58, r * 0.49)
  turn(x, y, r * 0.37, z + 0.081, 0.2)
}
export function hatch(x, y, a, b, inset = 0) {
  const k = min(a, b) * 0.183
  stamp(x, y, a, b, inset - 0.128, 0.076, k, 0.08)
  stamp(x, y, a - 0.138, b - 0.138, inset + 0.036, 0.731, k, 0.046)
  stamp(x, y, a - 0.227, b - 0.227, inset - 0.024, 0.434, k, 0.037)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) stud(x + s * (a * 0.5 - 0.253), y + t * (b * 0.5 - k - 0.17), 0.075, inset)
  }
}
export function grille(x, y, a, b, n) {
  hatch(x, y, a, b, -0.041)
  const step = (b - 0.54) / n
  const slot = step * 0.63
  for (let i = 0; i < n; i++) {
    const at = y + step * (i + 0.5 - n / 2)
    stamp(x, at, a - 0.83, slot, -0.213, 0.076, slot * 0.4)
    stamp(x, at - slot * 0.42, a - 0.94, 0.071, 0.06, 0.653)
  }
}

// RG holds the unit normal's in-plane components. The remaining two
// channels give the local finish with cavity shade, then the relief in
// a one-metre window. Insets need height rather than a painted outline.
export function finish(index) {
  const byte = (v) => round(255 * clamp(v))
  const read = (i, j) => height[min(side - 1, max(0, j)) * side + min(side - 1, max(0, i))]
  for (let y = 0; y < side; y++) {
    const row = (index >> 1) * side + y
    for (let x = 0; x < side; x++) {
      const k = y * side + x
      const out = ((row * 2 + (index % 2)) * side + x) * 4
      const z = height[k]
      const dx = ((read(x + 1, y) - read(x - 1, y)) * 0.5) / w
      const dy = ((read(x, y + 1) - read(x, y - 1)) * 0.5) / h
      const inv = 1 / hypot(1, dx, dy)
      let shade = 0
      for (const step of [2, 5, 11, 23]) {
        const xOccluded = max(0, read(x + step, y) - z) + max(0, read(x - step, y) - z)
        const yOccluded = max(0, read(x, y + step) - z) + max(0, read(x, y - step) - z)
        shade += min(1, (xOccluded / w + yOccluded / h) / step)
      }
      channels[out] = byte(0.5 - 0.5 * dx * inv)
      channels[out + 1] = byte(0.5 - 0.5 * dy * inv)
      channels[out + 2] = byte(reflectance[k] * (1 - shade * 0.131))
      channels[out + 3] = byte(0.5 + z)
    }
  }
}

export async function writeSheet(path) {
  await sharp(channels, { raw: { width: side * 2, height: side * 2, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(path)
}
