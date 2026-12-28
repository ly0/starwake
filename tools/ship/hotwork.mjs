// node tools/ship/hotwork.mjs after installing the handbook dependencies.
// Machine four dies in metres. Exposed edges and ambient occlusion are
// baked in the part frame. The sky and the moving furnace stay live.
import { createRequire } from 'node:module'
const sharp = createRequire(new URL('../../site/package.json', import.meta.url))('sharp')
const { abs, max, min, hypot, round, cos, sin, PI } = Math
const clamp = (v) => max(0, min(1, v))
const side = 1024
const channels = Buffer.alloc(side * side * 16)
const height = new Float32Array(side * side)
const reflectance = new Float32Array(side * side)
let w, h, origin
function start(width, span, from) {
  w = width / side
  h = span / side
  origin = from
  height.fill(0)
  reflectance.fill(0.55)
}

// Cut either a recessed or a raised seat. Cut-outs do not depend on the
// material below them. A thin lip catches grazing reflections.
function stamp(x, y, width, length, z, finish, corner = 0, bevel = 0.046, angle = 0) {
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
function turn(x, y, r, z, tone, bevel = 0.04) {
  stamp(x, y, r * 2, r * 2, z, tone, -1, bevel)
}
function stud(x, y, r, z = 0) {
  turn(x, y, r * 1.52, z - 0.085, 0.17)
  turn(x, y, r * 1.27, z + 0.039, 0.72)
  stamp(x, y, r * 1.75, r * 1.75, z + 0.123, 0.58, r * 0.49)
  turn(x, y, r * 0.37, z + 0.081, 0.2)
}
function hatch(x, y, a, b, inset = 0) {
  const k = min(a, b) * 0.183
  stamp(x, y, a, b, inset - 0.128, 0.076, k, 0.08)
  stamp(x, y, a - 0.138, b - 0.138, inset + 0.036, 0.731, k, 0.046)
  stamp(x, y, a - 0.227, b - 0.227, inset - 0.024, 0.434, k, 0.037)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) stud(x + s * (a * 0.5 - 0.253), y + t * (b * 0.5 - k - 0.17), 0.075, inset)
  }
}
function grille(x, y, a, b, n) {
  hatch(x, y, a, b, -0.041)
  const step = (b - 0.54) / n
  const slot = step * 0.63
  for (let i = 0; i < n; i++) {
    const at = y + step * (i + 0.5 - n / 2)
    stamp(x, at, a - 0.83, slot, -0.213, 0.076, slot * 0.4)
    stamp(x, at - slot * 0.42, a - 0.94, 0.071, 0.06, 0.653)
  }
}

// Die 0. The shaft is 124 m from the centre of the runner. Turn the
// lock, two oil races and three guide grooves around the actual bore.
start(18, 36, 112)
for (const s of [-1, 1]) {
  for (let i = 0; i < 3; i++) {
    stamp(s * (5.98 - i * 0.22), 126.67, 0.121, 17.86 - i * 1.4, -0.091, 0.21)
    for (const y of [119.1, 126.9, 133.18]) stamp(s * 5.71, y, 0.89, 0.214, 0.068, 0.643, 0.061)
  }
  for (const y of [116.04, 117.52, 120.41, 125.91, 132.51, 134.36]) stud(s * 5.137, y, 0.171)
  hatch(3.953 * s, 131.664, 1.448, 5.064)
  for (const at of [130.7, 132.29]) turn(s * 3.953, at, 0.31, -0.113, 0.093)
  for (let i = 0; i < 10; i++) {
    stamp(s * 5.192, 135 + i * 0.345, 0.81, 0.197, 0.012, 0.777, 0, 0.013, -s * 0.34)
  }
  for (let i = 0; i < 4; i++) stud(s * (2.67 - 0.269 * i), 139.1 + i * 0.681, 0.14)
}
grille(0, 134.11, 5.11, 6.06, 9)
hatch(0, 139.732, 3.86, 2.967)
for (let i = 0; i < 5; i++) stamp(-1.03 + i * 0.51, 139.7, 0.24, 1.89, 0.11, 0.716, 0.064)
for (const [r, z, tone] of [
  [4.21, -0.16, 0.11],
  [4.09, 0.09, 0.66],
  [3.87, 0, 0.37],
  [3.74, -0.047, 0.16],
  [3.65, 0.06, 0.72],
  [3.56, 0, 0.61],
  [3.29, -0.053, 0.24],
  [3.24, 0, 0.56],
  [2.663, -0.04, 0.26],
  [2.576, 0.01, 0.51],
  [2.3, 0.059, 0.82],
  [2.195, 0.01, 0.32],
  [1.95, -0.12, 0.12],
  [1.74, 0.04, 0.44],
  [1.431, -0.041, 0.31],
  [1.23, 0.016, 0.52],
])
  turn(0, 124, r, z, tone)
for (let j = 0; j < 40; j++) {
  const a = (j * PI) / 20
  stamp(3.423 * cos(a), 124 + 3.423 * sin(a), 0.18, 0.07, -0.049, 0.196, 0, 0.02, a)
  if (j % 5 === 0) stud(2.96 * cos(a), 124 + 2.96 * sin(a), 0.155)
  if (j % 5 === 2) stud(1.6 * cos(a), 124 + 1.6 * sin(a), 0.141)
}
finish(0)

// Die 1. Two rows of four panels. One row has the removable leading
// edge and the wash ports. Preserve a quiet centre on each large sheet.
const span = 178 / 6
start(24, span, 0)
for (let j = 0; j < 2; j++) {
  const by = j * span * 0.5
  const x = j ? -9.09 : 9.09
  hatch(x, by + 6.761, 3.287, 8.806)
  for (let k = 0; k < 2; k++) {
    const y = by + 4.573 + 3.97 * k
    turn(x, y, 1.03, -0.107, 0.19)
    turn(x, y, 0.92, 0.097, 0.71)
    turn(x, y, 0.746, 0.021, 0.46)
    turn(x, y, 0.652, -0.116, 0.13)
    for (let i = -1; i <= 1; i++) stamp(x + i * 0.316, y, 0.131, 1.169 - 0.15 * abs(i), -0.016, 0.56)
  }
  for (let i = 0; i < 32; i++) {
    stamp(-10.99, by + (i + 0.5) * 0.457, 0.936, 0.138, -0.142, 0.194, 0.06, 0.038, 0.18)
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const u = sign * (0.86 + 3.02 * i)
      const y = by + 0.753
      stamp(u, y, 0.474, 1.32, 0.038, 0.367, 0.12)
      stamp(u, y, 0.27, 1.07, 0.117, 0.753, 0.071)
    }
    for (let k = 0; k < 2; k++) {
      const u = sign * (1.64 + 6 * k)
      const y = by + 13.46
      stamp(u, y, 1.31, 0.653, -0.117, 0.132, 0.224)
      turn(u, y, 0.21, 0.054, 0.743)
      turn(u, y, 0.09, -0.034, 0.12)
    }
  }
}
grille(-2.619, span / 2 + 3.73, 3.647, 3.74, 9)
hatch(3.129, span / 2 - 4.433, 4.23, 5.16)
for (const y of [8.77, 11.169]) {
  for (let i = 0; i < 9; i++) {
    stamp(2.01 + i * 0.26, y, 0.12, 0.657, -0.02, 0.26, 0, 0.057, 0.17)
  }
}
finish(1)

// Die 2. Open equipment bays below the cooling runs. The narrow
// ribbed lips belong to the cassettes, the wider flanges to their rack.
start(48, 64, -32)
for (const s of [-1, 1]) {
  for (const x of [14.37, 16.07, 18.21, 19.672]) {
    stamp(s * x, -2, 0.83, 50.36, -0.183, 0.082, 0.23)
    stamp(s * x, -2, 0.61, 49.96, 0.18, 0.719, 0.26, 0.17)
    stamp(s * x, -2, 0.23, 49.62, 0.29, 0.491)
  }
  for (const y of [-24.1, -16.89, -9.37, 1.37, 7.41, 14.79, 21.68]) {
    stamp(s * 17, y, 6.6, 1.35, 0.32, 0.39, 0.18, 0.16)
    for (const x of [14.68, 16, 18, 19.24]) stud(s * x, y, 0.251, 0.32)
  }
  hatch(s * 10.507, -13.04, 4.829, 13.845)
  for (let j = 0; j < 4; j++) {
    const y = -17.16 + j * 2.08
    for (const x of [9.635, 11.31]) stud(s * x, y, 0.373)
  }
  for (const y of [-19, -9, 1.1, 10.9, 20]) grille(21.86 * s, y, 2.93, 7.1, 13)
  for (const y of [1.15, 10.231]) grille(11.1 * s, y, 4.04, 8.05, 11)
  for (const y of [-23.67, 16.91, 21.31]) {
    for (let j = 0; j < 7; j++)
      stamp(s * (4.7 + 1.05 * j), y, 0.578, 2.91, 0.14, 0.715, 0.16, 0.091, -0.3 * s)
  }
}
for (const y of [-20.73, -16.14, -11.13, -6.092, -1.012, 4.076, 9.113, 14.29, 19.22]) {
  for (let j = 0; j < 19; j++) {
    const x = 0.81 * (j - 9)
    stamp(x, y, 0.504, 2.547, -0.175, 0.18, 0.17, 0.16)
    stamp(x, y, 0.331, 2.143, 0.083, 0.628, 0.13)
  }
}
grille(0, 24.166, 24.441, 3.95, 5)
grille(0, -26.41, 26.122, 5.67, 7)
finish(2)

// Die 3. Replaceable firebricks and their anchor teeth, unrolled along
// the circumference. Gaps align with the expansion joints in the coil.
start(24, 24, 0)
for (let j = 0; j < 4; j++) {
  const x = (j - 1.5) * 6
  for (let k = 0; k < 6; k++) {
    const y = (k + 0.5) * 4
    stamp(x, y, 5.95, 3.946, -0.19, 0.107, 0.17)
    stamp(x, y, 5.861, 3.86, -0.073, 0.336, 0.22, 0.12)
    stamp(x, y, 5.681, 3.67, 0.069, 0.539, 0.18, 0.12)
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) stud(x + 2.421 * s, y + 1.263 * t, 0.13, 0.047)
    }
    for (let i = 0; i < 13; i++) {
      const xx = x + (i - 6) * 0.298
      stamp(xx, y, 0.181, 3.031, 0.158, 0.74, 0.074, 0.071)
      stamp(xx, y, 0.086, 2.561, 0.081, 0.388, 0.032)
    }
  }
}
finish(3)

// RG holds the unit normal's in-plane components. The remaining two
// channels give the local finish with cavity shade, then the relief in
// a one-metre window. Insets need height rather than a painted outline.
function finish(index) {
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

await sharp(channels, { raw: { width: side * 2, height: side * 2, channels: 4 } })
  .webp({ lossless: true, effort: 6 })
  .toFile('web/media/yards/hotwork.webp')
