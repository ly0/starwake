// node tools/ship/bridgefinish.mjs [output.bin]
// Seamless linear data, not sRGB. RG holds the two components of a
// tangent-space normal. B is perceptual roughness, A is base reflectance
// modulation. The mip pyramid is built on upload for each separate layer.
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const side = 256,
  mask = side - 1,
  layers = 6
const { sin, cos, PI, abs, max, min, exp, floor, hypot, round } = Math
const saturate = (x) => min(1, max(0, x))
const index = (x, y) => (y & mask) * side + (x & mask)
const pixels = Buffer.alloc(4 * side * side * layers)
const height = new Float32Array(side * side)
const marks = new Float32Array(side * side)
let seed = 93257
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const noise = Float32Array.from(height, () => random() - 0.5)
function patch(x, y, k) {
  const a = floor(x / k),
    b = floor(y / k)
  const v = (i, j) => noise[index(i * k, j * k)]
  const smooth = (t) => t * t * (3 - 2 * t)
  const u = smooth(x / k - a),
    t = smooth(y / k - b)
  return ((1 - u) * v(a, b) + u * v(a + 1, b)) * (1 - t) + ((1 - u) * v(a, b + 1) + u * v(a + 1, b + 1)) * t
}
function tooling(n, long) {
  marks.fill(0)
  for (let i = 0; i < n; i++) {
    const x = side * random(),
      y = side * random()
    const angle = (random() < 0.67 ? 0.066 : PI) * (random() - 0.5)
    const length = 3 + random() ** 3 * long
    const weight = (random() < 0.38 ? -1 : 1) * (0.26 + random() * 0.72)
    for (let j = 0; j < length; j++) {
      const at = index(floor(x + cos(angle) * j), floor(y + sin(angle) * j))
      marks[at] += weight * sin((PI * j) / length)
    }
  }
}
function layer(k, paint, relief) {
  for (let y = 0; y < side; y++) {
    const row = random() - 0.5
    for (let x = 0; x < side; x++) {
      const i = index(x, y)
      const e = noise[i],
        cloud = patch(x, y, 64) * 0.73 + patch(x, y, 16) * 0.45 + patch(x, y, 4) * 0.27
      const [z, r, albedo] = paint(x, y, e, cloud, row, marks[i])
      height[i] = z
      const p = (k * side * side + i) * 4
      pixels[p + 2] = round(saturate(r) * 127) * 2
      pixels[p + 3] = round(saturate(albedo) * 127) * 2
    }
  }
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const dx = relief * (height[index(x - 1, y)] - height[index(x + 1, y)])
      const dy = relief * (height[index(x, y - 1)] - height[index(x, y + 1)])
      const g = 1 / hypot(1, dx, dy)
      const p = (k * side * side + index(x, y)) * 4
      pixels[p] = 128 + round(dx * g * 60) * 2
      pixels[p + 1] = 128 + round(dy * g * 60) * 2
    }
}

// Twill. Alternating warp and weft with a staggered underpass.
layer(
  0,
  (x, y, e, c) => {
    const a = cos((x * PI) / 2),
      b = cos((y * PI) / 2)
    const weave = (((x + 2) >> 2) + ((y + 2) >> 2)) % 3 === 1 ? a : b
    const thread = weave * 0.63 + cos(((x + y) * PI) / 8) * 0.31
    return [thread + e * 0.36, 0.76 + e * 0.14 - thread * 0.07, 0.62 + thread * 0.12 + c * 0.18 + e * 0.09]
  },
  0.37,
)
// Rolled, brushed aluminium with cross-grain handling marks.
tooling(229, 87)
layer(
  1,
  (x, y, e, c, row, m) => [
    e * 0.14 + row * 0.25 - m * 0.39,
    0.319 + row * 0.081 + c * 0.17 - m * 0.21,
    0.641 + row * 0.092 + c * 0.106 + e * 0.076 + m * 0.117,
  ],
  0.55,
)
// Anti-slip tread. Alternating milled lozenges with a dark lower lip.
tooling(350, 135)
layer(
  2,
  (x, y, e, c, row, m) => {
    const u = ((x + y + 512) % 64) - 32,
      v = ((x - y + 512) % 64) - 32
    const rib = (a, b) => saturate((5.8 - hypot(max(0, abs(a) - 14), b)) * 0.68)
    const plate = max(rib(u, v), rib(32 - abs(v), 32 - abs(u)))
    const dirt = patch(x, y, 8)
    return [
      plate + e * 0.058 - m * 0.17,
      0.53 - 0.185 * plate + 0.146 * c + 0.137 * dirt - 0.145 * m,
      0.54 + plate * 0.173 + 0.178 * c + 0.115 * m + 0.059 * e,
    ]
  },
  0.65,
)
// Hammered powder coat. Fine dimples with chipped high points.
tooling(147, 49)
layer(
  3,
  (x, y, e, c, row, m) => {
    const chip = saturate((c + e * 0.41 - 0.354) * 5)
    return [
      c * 0.53 + e * 0.074 - m * 0.21 - chip * 0.13,
      0.515 + 0.197 * c - 0.149 * m - 0.167 * chip,
      0.62 + 0.164 * c + 0.071 * e + 0.117 * m + 0.083 * chip,
    ]
  },
  0.54,
)
// Padded ballistic webbing with edge stitching.
layer(
  4,
  (x, y, e, c) => {
    const u = (x % 64) - 32,
      v = (y % 16) - 8
    const seam = exp(-0.24 * (abs(u) - 26) ** 2)
    const stitch = seam * saturate(6 - abs(v))
    const ridge = cos(((x + 2 * sin((y * PI) / 32)) * PI) / 4)
    return [
      0.13 * ridge + stitch * 0.63 - 0.51 * seam + 0.092 * e,
      0.694 + 0.12 * c + 0.066 * e,
      0.62 + 0.106 * c + 0.071 * ridge + 0.093 * e - 0.24 * seam + 0.41 * stitch,
    ]
  },
  0.69,
)
// Diamond knurling on wheels, grips and collars.
layer(
  5,
  (x, y, e, c) => {
    const h = min(cos(((x + y) * PI) / 8), cos(((x - y) * PI) / 8))
    return [h * 0.73 + e * 0.074, 0.432 - 0.112 * h + 0.15 * c, 0.621 + 0.201 * h + 0.101 * c]
  },
  0.84,
)
const header = Buffer.from([83, 87, 70, 49, 0, 1, layers, 4])
writeFileSync(
  process.argv[2] || new URL('../../web/media/bridgefinish.bin', import.meta.url),
  Buffer.concat([header, deflateSync(pixels, { level: 9 })]),
)
