// Author a wraparound block of jointed stone in metres. No photographs
// enter the compiler. Green is up in the texture and in its slope map.
// Run with node tools/sheeting.mjs [output.bin].
import { encode, half } from './blocks.mjs'
import { writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const { abs, max, min, floor, imul, sqrt } = Math
const side = 1024,
  length = side * side,
  scale = 248 / side
const sat = (x) => max(0, min(1, x))
const smooth = (x) => sat(x) ** 2 * (3 - 2 * sat(x))
const byte = (x) => Math.round(sat(x) * 255)
const mix = (x, y, t) => x + t * (y - x)
const phase = (x) => x - floor(x)
const offset = (x, y) => ((y & 1023) << 10) + (x & 1023)
function roll(i) {
  i = imul(i ^ (i >>> 16), 0x21f0aaad)
  i = imul(i ^ (i >>> 15), 0x735a2d97)
  return ((i ^ (i >>> 15)) >>> 0) / 2147483648 - 1
}
// Bounds are integer cycles so even crossed fracture sets agree at
// the seam. Interpolate the most angular families on two facets.
function field(k, x, y, w, h, hard = false) {
  const u = x * w,
    v = y * h
  const a = floor(u),
    b = floor(v)
  const dx = u - a,
    dy = v - b
  const i = ((a % w) + w) % w,
    j = ((b % h) + h) % h
  const base = k * 11173 + j * w,
    upper = k * 11173 + ((j + 1) % h) * w
  const l = roll(base + i),
    r = roll(upper + ((i + 1) % w))
  const m = roll(base + ((i + 1) % w)),
    n = roll(upper + i)
  if (hard) return dx > dy ? l * (1 - dx) + r * dy + m * (dx - dy) : l * (1 - dy) + r * dx + n * (dy - dx)
  return mix(mix(l, m, smooth(dx)), mix(n, r, smooth(dx)), smooth(dy))
}
function chisel(p, depth, width) {
  const x = phase(p)
  // A shallow ramp meets the next bench at a bevel, with the deepest
  // fissure at the foot. Screen-space filtering is applied after baking.
  return (
    depth *
    (x - smooth((x - 1 + width) / width) - 0.24 * max(0, 1 - abs(x - 1 + 0.17 * width) / (0.26 * width)))
  )
}
function rock(x, y) {
  const bulk = field(4, x, y, 6, 4)
  const shell = field(17, x, y, 8, 7, true)
  const facet = field(33, x, y, 13, 11, true)
  const grain = field(69, x, y, 113, 82, true)
  const chip = field(156, x, y, 62, 44, true)
  const curl = field(63, x, y, 22, 25)
  const primary = field(285, x, y, 6, 5, true)
  const layer = field(73, x, y, 13, 4, true)
  const buckle = smooth((shell + bulk * 0.41 + 0.11 * chip) * 4.5)
  const lamina = smooth((primary - 0.45 * facet + 0.13 * chip - 0.046) * 6.1)
  const lift = smooth(0.41 + field(114, x, y, 15, 11) * 1.51)
  const u = x + 0.012 * bulk + 0.004 * shell + 0.0018 * curl + 0.00123 * grain + 0.019 * lamina
  const v = y + 0.027 * primary + 0.01 * facet + 0.003 * chip + 0.00155 * grain - 0.043 * buckle
  const sidePlane = 8 * u + y + field(21, y, x, 2, 4) * 0.31
  const sheet = 4 * v - x + 0.15 * bulk + 0.54 * shell
  const trace = smooth(0.29 + field(12, u, v, 13, 8) * 1.16)
  const chipped = smooth(0.31 + field(20, u, v, 7, 8) * 1.07)
  const branch = 21 * u - y * 3 + field(70, u, v, 12, 4, true) * 0.64
  const roof = 16 * v + 3 * x + 0.59 * field(29, u, v, 9, 7, true)
  const flank = field(8, u, v, 11, 4, true)
  const bevel = abs(shell + 0.47 * facet + 0.21 * curl - 0.23)
  const exposed = max(0, 1 - bevel * 2.05)
  let height = 0.94 * bulk + 0.89 * shell + 0.74 * flank + 0.37 * facet + 0.43 * exposed
  height += 0.43 * (lamina - 0.5) + 0.54 * (buckle - 0.5) + 0.29 * layer
  height += chisel(sheet, 1.61 * (0.05 + 0.95 * trace), 0.046 + 0.085 * chipped)
  height += chisel(sidePlane, 2.11 * (0.079 + 0.921 * chipped), 0.174 - 0.122 * trace)
  height += chisel(branch, 1.04 * lift * trace + 0.056 * (1 - chipped), 0.107)
  height += chisel(roof, 0.57 * lift * chipped, 0.115)
  height += chisel(43 * u + 27 * v + curl, 0.331 * lift * chipped, 0.24)
  height += chisel(39 * v - 11 * u + flank, 0.281 * trace, 0.263)
  height += 0.208 * chip + 0.118 * grain + 0.084 * field(11, u, v, 295, 210)
  return height - 0.7
}

// Let water from undercut lips descend the face. Each strip passes a
// fraction to its neighbour. The second lap replaces the artificial
// upstream boundary with runoff from exactly the same cliff.
function wash(p) {
  const wet = new Float32Array(length)
  let a = new Float64Array(side),
    b = new Float64Array(side)
  for (let row = 2 * side - 1; row >= 0; row--) {
    b.fill(0)
    for (let x = 0; x < side; x++) {
      const i = offset(x, row)
      const w = offset(x - 1, row),
        e = offset(x + 1, row)
      const f = p[i] - p[offset(x, row + 3)]
      const slope = p[e] - p[w]
      const feed = smooth((-f - 0.14) * 1.78) * smooth(0.33 + field(12, x / side, row / side, 19, 6))
      const fork = 0.27 * sat(abs(slope) * 2.1)
      const lift = 1 - 0.38 * smooth((f - 0.19) * 1.6)
      const value = min(2.7, (a[x] * 0.987 + feed * 0.174) * lift)
      b[x] += value * (0.96 - fork)
      b[w & 1023] += value * (0.02 + (slope > 0 ? fork : 0))
      b[e & 1023] += value * (0.02 + (slope > 0 ? 0 : fork))
      wet[i] = value
    }
    ;[a, b] = [b, a]
  }
  return wet
}
// Ambient exposure measured at both bevel and slab scales. Preserve a
// separate normal for real-time illumination from either side.
function aperture(p, x, y, h) {
  let total = 0
  for (let axis = 0; axis < 8; axis++) {
    const a = [1, 1, 0, -1, -1, -1, 0, 1][axis],
      b = [0, 1, 1, 1, 0, -1, -1, -1][axis]
    let peak = 0
    for (const d of [2, 5, 10, 21, 42, 83])
      peak = max(peak, (p[offset(x + d * a, y + d * b)] - h - 0.035) / d)
    peak /= scale * sqrt(a * a + b * b)
    total += peak / sqrt(1 + peak * peak)
  }
  return total / 8
}
export function reliefPlate() {
  const depth = new Float32Array(length)
  for (let i = 0; i < length; i++) depth[i] = rock(((i % side) + 0.5) / side, ((i >> 10) + 0.5) / side)
  const water = wash(depth)
  const texels = new Uint8Array(length * 6)
  for (let i = 0; i < length; i++) {
    const x = i & 1023,
      y = i >> 10,
      u = x / side,
      v = y / side
    const h = depth[i]
    const dark = aperture(depth, x, y, h)
    const dx = (depth[offset(x + 1, y)] - depth[offset(x - 1, y)]) / (2 * scale)
    const dy = (depth[offset(x, y + 1)] - depth[offset(x, y - 1)]) / (2 * scale)
    const s = u + 0.0052 * field(122, u, v, 9, 4) + 0.0011 * field(87, u, v, 16, 12)
    const t = v + 0.013 * field(112, u, v, 7, 4) + 0.0035 * field(52, u, v, 22, 21)
    const pigment = field(143, s, t, 9, 8)
    const streak = field(83, s, t, 24, 4)
    const drip = 0.52 * streak + 0.36 * field(57, s, t, 53, 6) + 0.24 * field(89, s, t, 138, 18)
    const rill = smooth((drip + 0.21 * pigment + 0.65 * water[i] - 0.017) * 2.04)
    const stain = sat(0.61 * water[i] + rill * 0.8)
    const oxidized = sat(0.52 + 0.82 * field(7, u, v, 8, 7) - 0.13 * streak - 0.32 * water[i])
    const vein = 1 - smooth(abs(field(155, s, t, 6, 5) + 0.25 * field(156, s, t, 17, 19)) / 0.07)
    const grain = roll(i)
    let tone =
      0.707 +
      0.086 * pigment +
      0.049 * field(196, s, t, 159, 33) +
      0.049 * drip +
      0.051 * grain +
      0.126 * vein
    tone *= max(0.39, 1.192 - 1.466 * dark)
    tone *= 1 - 0.58 * stain
    const warm = oxidized * 0.11 - 0.027 * stain
    texels.set(
      [
        byte(tone * (1 + warm * 0.63)),
        byte(tone * (1 - 0.053 * warm)),
        byte(tone * (1.017 - 0.99 * warm)),
        byte(0.5 + h / 7.45),
        byte(0.502 + 0.34 * dx),
        byte(0.502 + 0.34 * dy),
      ],
      i * 6,
    )
  }
  return texels
}
export function compress(texels) {
  const colors = [],
    slopes = []
  for (let w = side; w > 0; w >>= 1) {
    const bytes = Math.ceil(w / 4) ** 2 * 16
    const color = Buffer.alloc(bytes),
      slope = Buffer.alloc(bytes)
    encode(texels, w, color, slope, 0)
    colors.push(color)
    slopes.push(slope)
    if (w > 1) texels = half(texels, w)
  }
  return Buffer.concat([Buffer.from('SWJOINT1'), ...colors, ...slopes])
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bytes = compress(reliefPlate())
  await writeFile(process.argv[2] || new URL('../web/media/descent/sheeting.bin', import.meta.url), bytes)
  console.log(bytes.length, createHash('sha256').update(bytes).digest('hex'))
}
