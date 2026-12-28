// Bake the original pressure cladding and the equipment behind it.
// Run node tools/ship/hardfacing.mjs from the root after installing the
// manual's Sharp dependency. No renderer, AI model or source photos needed.
// Distances in the moulds are decimetres, heights in metres. The left
// sheet holds the jacket and the right sheet the exposed mechanism.
import { createRequire } from 'node:module'
const sharp = createRequire(new URL('../../site/package.json', import.meta.url))('sharp')

const width = 2048,
  half = width / 2,
  samples = 2,
  stride = width * samples
const height = new Float32Array(stride ** 2).fill(-3.28)
const paint = new Float32Array(stride ** 2).fill(0.36)
const { abs, min, max, sqrt, floor, ceil, round, hypot, sin, cos, PI } = Math
let seed = 6167019
const roll = () => ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const clamp = (x) => max(0, min(1, x))

// Bevel profiles are independent of face size. A cut is local to the
// current mould. Service pipes use an arc in place of a flat crown.
function stamp(x, y, w, h, top, tone, clip = 0, edge = 1.1, lift = 0.14, kind = 'plate') {
  if (w <= 0 || h <= 0) return
  const a = Math.max(0, floor(x * samples)),
    b = Math.min(stride, ceil((x + w) * samples))
  const c = Math.max(0, floor(y * samples)),
    d = Math.min(stride, ceil((y + h) * samples))
  const X = x + w / 2,
    Y = y + h / 2
  for (let j = c; j < d; j++) {
    const v = abs((j + 0.5) / samples - Y)
    for (let i = a; i < b; i++) {
      const u = abs((i + 0.5) / samples - X)
      const nx = w / 2 - u,
        ny = h / 2 - v
      let dist = min(nx, ny, (nx + ny - clip) * Math.SQRT1_2)
      if (kind === 'round') dist = w / 2 - sqrt(u * u + v * v)
      if (dist < 0) continue
      let level = top - (1 - clamp(dist / edge)) * lift
      if (kind === 'line') {
        const t = w < h ? (2 * u) / w : (2 * v) / h
        level += min(w, h) * 0.05 * (sqrt(max(0, 1 - t * t)) - 1)
      }
      const k = j * stride + i
      height[k] = level
      paint[k] = tone * (0.79 + 0.21 * clamp(dist / (edge * 1.5)))
    }
  }
}

function disk(x, y, r, z, c, edge = 0.8) {
  stamp(x - r, y - r, 2 * r, 2 * r, z, c, 0, edge, edge * 0.089, 'round')
}
function plug(x, y, r, z) {
  disk(x, y, r + 1.3, z - 0.041, 0.44)
  disk(x, y, r, z + 0.014, 0.98)
  disk(x, y, r * 0.58, z + 0.093, 0.74, 0.5)
  if (r > 3) disk(x, y, r * 0.286, z + 0.031, 0.32, 0.44)
}
function shoe(x, y, w, h, z, k = 1) {
  stamp(x, y, w, h, z - 0.061, 0.39, 3)
  stamp(x + 1.3, y + 1.3, w - 2.6, h - 2.6, z + 0.08, 0.79 * k, 2.6)
  for (const t of [5, w - 5]) for (const b of [5, h - 5]) plug(x + t, y + b, 1.87, z + 0.077)
}
function slats(x, y, w, h, z, count, tone) {
  stamp(x, y, w, h, z + 0.14, tone, 3, 1.75)
  stamp(x + 3, y + 3, w - 6, h - 6, z - 0.38, 0.33, 2.1)
  const pitch = (h - 8) / count
  for (let i = 0; i < count; i++)
    stamp(x + 4, y + 4 + i * pitch, w - 8, pitch * 0.63, z + 0.044, tone * 0.811, 0.27, 1.18, 0.22)
  if (w > 113) stamp(x + w * 0.5 - 1.9, y, 3.8, h, z + 0.19, tone)
}

function pipe(x, y, w, h, z, tone, n) {
  stamp(x, y, w, h, z, tone, 0, 0.3, 0.01, 'line')
  const step = h / n
  for (let i = 0; i < n; i++) {
    const a = y + step * (i + 0.5),
      k = min(w * 0.38, step * 0.34)
    stamp(x - w * 0.128, a - 0.5 * k, w * 1.256, k, z + 0.042, 0.55 * tone, 0, 0.47, 0.05)
    stamp(x - w * 0.143, a - 0.36 * k, w * 1.286, k * 0.47, z + 0.112, 1.27 * tone, 0, 0.63, 0.02)
  }
}

// Split interlocking shell courses over two fixed longitudinal ribs.
// Leave the middle faces calm. Drain channels collect at the edges.
function jacket() {
  for (const [x, w, spans] of [
    [0, 214, [168, 93, 231, 312, 148, 236, 158, 265, 94, 220, 123]],
    [214, 343, [211, 126, 320, 225, 102, 181, 284, 121, 249, 229]],
    [557, 172, [103, 183, 237, 108, 216, 293, 251, 154, 226, 277]],
    [729, 295, [201, 177, 276, 113, 301, 155, 237, 198, 121, 269]],
  ]) {
    let y = 0
    for (const [j, h] of spans.entries()) {
      const thick = j === 0 || j === 4 || j === 8
      const cut = thick ? 17 : 6
      const z = -0.18 + roll() * 0.15
      const c = 0.874 + roll() * 0.218
      stamp(x, y, w, h, -0.76, 0.43)
      stamp(x + 1.13, y + 1.1, w - 2.26, h - 2.2, z, c, cut, 2.47, 0.28)
      if (thick) {
        // Keep-out corners for the dogs on adjacent shields.
        for (const i of [12, w - 12]) for (const k of [11, h - 11]) plug(x + i, y + k, 4.5, z)
        stamp(x + 23, y + h - 9, w - 46, 2.1, z - 0.09, c * 0.721, 0, 0.38, 0.09)
      }
      const right = (j % 3 === 0) !== w < 220
      const a = x + (right ? w - 16 : 16)
      if (h > 107) {
        for (const v of [27, h - 27]) {
          stamp(a - 4, y + v - 11, 8, 22, z - 0.16, 0.411, 2)
          plug(a, y + v - 5, 2.29, z - 0.06)
          plug(a, y + v + 5, 2.29, z - 0.06)
        }
        stamp(a - 1.42, y + 40, 2.84, h - 80, z - 0.07, c * 0.836, 0, 0.69)
      }
      if (j % 3 === 2 || j === 6) {
        const u = x + (right ? 16 : w - 64),
          b = y + h - 35
        stamp(u, b, 48, 21, z - 0.047, c * 0.91, 2)
        stamp(u + 2, b + 3, 44, 14, z - 0.19, 0.507, 3)
        for (let k = 0; k < 6; k++) stamp(u + 6 + k * 6.1, b + 4, 4.5, 11, z + 0.013, 0.881, 1)
      }
      if (w > 220 && h > 210) {
        const u = x + (right ? 14 : w - 108),
          b = y + 24
        const m = j % 3 === 0 ? 101 : 61
        stamp(u, b, 94, m, z - 0.19, 0.58, 7)
        stamp(u + 2, b + 2, 90, m - 4, z + 0.042, c * 0.93, 6)
        for (const i of [8, 86]) for (const t of [9, m - 9]) plug(u + i, b + t, 2.12, z + 0.036)
        if (m > 91) slats(u + 16, b + 19, 62, 63, z + 0.05, 10, 0.881)
        else {
          stamp(u + 19, b + 38, 53, 8, z - 0.081, 0.48, 2)
          stamp(u + 21, b + 39, 49, 4, z + 0.12, 1.02, 1)
        }
      }
      if (h > 190 && w > 200) {
        for (const i of [0.19, 0.29, 0.61, 0.71, 0.81]) disk(x + w * i, y + 11, 1.64, z - 0.024, 0.52, 0.42)
        const b = y + h * 0.573
        stamp(x + 2, b, w - 4, 1.29, z - 0.059, c * 0.75, 0, 0.45, 0.013)
      }
      y += h
    }
    if (y !== width) throw Error('Incomplete course ' + y)
  }
  for (const [x, y, h] of [
    [214, 338, 585],
    [557, 1017, 534],
    [729, 103, 345],
    [729, 1697, 209],
    [214, 1348, 325],
  ]) {
    stamp(x - 19, y, 38, h, -0.641, 0.49, 12)
    for (const i of [-1, 1]) {
      stamp(x + 13 * i - 1.5, y + 18, 3, h - 36, 0.006, 0.962, 1)
      pipe(x + 6 * i - 4.1, y + 14, 8.2, h - 28, -0.264, i === 1 ? 0.85 : 0.673, 4)
      for (let a = 32; a < h - 12; a += 67) plug(x + 13 * i, y + a, 2.28, 0.018)
    }
    for (let i = 29; i < h - 18; i += 97) shoe(x - 21, y + i, 42, 14, 0.116)
  }
}

// Circular inspection covers and the dogs that hold them under load.
function valve(x, y, r, z, teeth) {
  for (const [ratio, level, tone] of [
    [1.18, -0.31, 0.45],
    [1.1, -0.045, 0.67],
    [1, 0, 1.01],
    [0.81, -0.12, 0.458],
    [0.73, -0.04, 0.721],
    [0.61, -0.38, 0.36],
    [0.33, 0.098, 0.872],
    [0.25, 0.2, 0.62],
  ])
    disk(x, y, ratio * r, z + level, tone)
  for (let i = 0; i < teeth; i++) {
    const a = (2 * PI * i) / teeth
    plug(x + 0.904 * r * cos(a), y + 0.904 * r * sin(a), min(3.09, r * 0.06), z)
  }
  for (const i of [-1, 1]) {
    stamp(x + i * (r * 0.199) - 1.25, y - r * 0.31, 2.5, r * 0.62, z + 0.174, 0.815)
  }
}
function manifold(x, y, w, h, k) {
  const z = -0.53 - roll() * 0.4
  stamp(x, y, w, h, z - 0.993, 0.587, 7, 3)
  const length = h - 32
  const n = k % 2 ? 5 : 3
  const pitch = (w - 33) / n
  for (let i = 0; i < n; i++) {
    const a = x + 16 + (i + 0.5) * pitch
    const gauge = pitch * (i === n - 1 ? 0.55 : 0.819)
    pipe(a - 0.5 * gauge, y + 16, gauge, length, z, i === 1 ? 0.53 : 0.884, 4)
    if (gauge > 18) pipe(a + 0.42 * gauge, y + 15, 3.8, length + 0.6, z + 0.096, 1.18, 5)
  }
  for (let i = 0; i < 3; i++) {
    const b = y + 6 + length * i * 0.5
    stamp(x + 4, b, w - 8, 18, z + 0.144, 0.597, 4)
    stamp(x + 9, b + 3, w - 18, 12, z + 0.264, 0.79, 2)
    for (let j = 0; j <= n; j++) plug(x + 16.5 + j * pitch, b + 9, 3.05, z + 0.29)
  }
  for (const a of [x + 1, x + w - 9]) stamp(a, y + 4, 8, h - 8, z + 0.37, 0.72, 3)
}

// A working cassette can be stripped in sections without disconnecting
// a whole stack. Leave some of the covers in place to break the cadence.
function cassette(x, y, w, h, index) {
  const z = -0.937 + roll() * 0.422
  const c = 0.682 + roll() * 0.423
  stamp(x, y, w, h, z - 0.59, 0.429, 3)
  if (index === 5 || index === 10 || index === 13 || index === 18) {
    manifold(x + 5, y + 6, w - 10, h - 12, index)
    return
  }
  stamp(x + 3.5, y + 3.5, w - 7, h - 7, z, c, 13, 4.15, 0.4)
  const a = x + 14,
    b = y + 18
  if (index === 0 || index === 6 || index === 11 || index === 16 || index === 19) {
    const r = min(w, h) * 0.319
    valve(x + w / 2, y + h / 2, r, z + 0.214, index % 2 ? 12 : 18)
    for (const u of [a, x + w - 14]) for (const k of [b, y + h - 18]) plug(u, k, 4.25, z)
    return
  }
  const n = index % 4
  if (n === 2 || n === 0) {
    slats(a, b, w - 28, h - 36, z, round((h - 36) / 10), c * 0.863)
    for (const i of [12, h - 12]) for (let j = 24; j < w - 12; j += 23) plug(x + j, y + i, 2.42, z)
    return
  }
  const p = index % 2 ? 1 : 2
  for (let i = 0; i < p; i++) {
    const step = (w - 30) / p,
      u = a + i * step
    stamp(u, y + 11, step - 2, h - 22, z - 0.23, c * 0.472, 4)
    const modules = floor((h + 13) / 83)
    const pitch = (h - 25) / modules
    for (let j = 0; j < modules; j++) {
      const k = y + 13 + j * pitch
      const f = z + roll() * 0.209
      stamp(u + 3, k, step - 8, pitch - 3, f, c * (0.68 + roll() * 0.34), 4)
      for (const v of [u + 11, u + step - 13]) {
        plug(v, k + 8, 1.88, f)
        stamp(v - 2.21, k + 15, 4.42, pitch - 27, f + 0.17, 0.853, 1)
      }
      if (j % 2) {
        slats(u + 18, k + 12, step - 38, pitch - 24, f, round(pitch / 11), c * 0.808)
      } else {
        const n = floor((step - 30) / 21)
        for (let m = 0; m < n; m++) shoe(u + 17 + 21 * m, k + 12, 17, pitch - 23, f + 0.11, c * 0.715)
      }
    }
  }
}

function equipment() {
  const x0 = half
  stamp(x0, 0, half, width, -2.64, 0.421)
  const zones = [
    [0, 166, [338, 120, 230, 164, 372, 202, 223, 196, 203]],
    [174, 316, [265, 195, 251, 265, 301, 255, 286, 230]],
    [494, 196, [221, 360, 159, 326, 122, 187, 232, 205, 236]],
    [785, 239, [301, 200, 291, 208, 180, 329, 306, 233]],
  ]
  let id = 0
  for (const [a, w, state] of zones) {
    let y = 0
    const x = x0 + a
    for (const [j, h] of state.entries()) {
      if (w >= 220 && h >= 230) {
        const k = j % 3 ? 69 : 87
        const at = j % 2
        cassette(x + 3, y + 2, w - 6, h - k - 8, (id + 6) % 20)
        const b = y + h - k - 2
        for (let m = 0; m < 2; m++) {
          const u = x + 5 + m * (w - 10) * 0.5
          const f = -0.521 - 0.241 * roll()
          shoe(u, b, (w - 10) * 0.5 - 2, k - 2, f, 0.77 + 0.42 * roll())
          if (m === at) slats(u + 13, b + 11, (w - 10) * 0.5 - 28, k - 24, f + 0.105, 6, 0.61)
          else for (let i = 0; i < 3; i++) shoe(u + 14 + i * 19, b + 7, 17, k - 16, f + 0.223, 0.823)
        }
      } else {
        cassette(x + 3, y + 2, w - 6, h - 4, id % 20)
      }
      y += h
      id++
    }
    if (y !== width) throw Error('Incomplete assembly ' + y)
  }
  const u = x0 + 692
  for (const [x, w, z, tone] of [
    [0, 12, -0.8, 0.723],
    [14, 13, -0.58, 0.924],
    [29, 36, -0.413, 0.772],
    [66, 8, -0.831, 0.84],
    [75, 12, -0.831, 0.68],
  ]) {
    pipe(u + x, 0, w, width, z, tone, w > 16 ? 11 : 18)
  }
  for (let i = 0; i < 8; i++) {
    const b = round(((i + 0.4) * width) / 8)
    shoe(u - 22, b, 134, 33, -0.38, 0.739)
    shoe(u + 6, b + 7, 67, 28, -0.111, 1.03)
    for (const j of [-31, 96]) {
      stamp(u + j, b - 19, 26, 71, -0.157, 0.706, 6)
      for (const k of [-9, 41]) plug(u + j + 12, b + k, 4.691, -0.15)
    }
  }
}

// Trace horizons on the original surface, then reduce to the size used
// in flight. Normals stay linear for mip filtering. Alpha stores height,
// not transparency. Keep it nonzero even in the deepest expansion gap.
jacket()
equipment()
const out = Buffer.alloc(4 * width * width)
const bytes = (t) => round(clamp(t) * 255)
const rays = []
for (let j = 0; j < 12; j++) {
  const a = (j * PI) / 6 + 0.241
  rays.push(
    [1.5, 3.2, 7, 14, 24, 44].map((d) => [round(samples * cos(a) * d), round(samples * sin(a) * d), 10 / d]),
  )
}
for (let y = 0; y < width; y++) {
  for (let x = 0; x < width; x++) {
    let nx = 0,
      ny = 0,
      h = 0,
      albedo = 0
    const u = x * samples,
      v = y * samples,
      base = 4 * (y * width + x)
    const lo = x < half ? 0 : half * samples,
      hi = lo + half * samples - 1
    for (let j = v; j < v + samples; j++) {
      for (let i = u; i < u + samples; i++) {
        const p = j * stride + i
        const a = height[p]
        let dx = (height[j * stride + max(lo, i - 1)] - height[j * stride + min(hi, i + 1)]) * samples * 5
        let dy =
          (height[max(0, j - 1) * stride + i] - height[min(stride - 1, j + 1) * stride + i]) * samples * 5
        const f = 1 / sqrt(1 + dx * dx + dy * dy)
        nx += dx * f
        ny -= dy * f
        h += a
        albedo += paint[p]
      }
    }
    const factor = 1 / (samples * samples)
    h *= factor
    let ao = 0
    for (const ray of rays) {
      let slope = 0
      for (const [dx, dy, gain] of ray) {
        const i = max(lo, min(hi, u + dx)),
          j = max(0, min(stride - 1, v + dy))
        slope = max(slope, (height[j * stride + i] - h) * gain)
      }
      ao += slope / sqrt(1 + slope * slope)
    }
    out[base] = bytes(0.5 + nx * 0.485 * factor)
    out[base + 1] = bytes(0.5 + ny * 0.485 * factor)
    out[base + 2] = bytes(0.731 * albedo * factor * (1 - ao * 0.079))
    out[base + 3] = max(1, bytes(0.923 + h * 0.267))
  }
}
await sharp(out, { raw: { width, height: width, channels: 4 } })
  .webp({ lossless: true, effort: 6 })
  .toFile('web/media/yards/jacket.webp')
