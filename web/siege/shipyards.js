import { V, dice, towerBreak } from './course.js'
import { finish as m, tau, turn, X, Y } from './foundry.js'

const face = turn(Math.PI / 2, X)
const levels = [-1, 1]

// Nested pressure bells, concentric armoured vaults and a deep service
// shaft. Each annular sleeve and its piston rods have actual clearance.
function bell(f, r, seed) {
  f.lip(0, 0, 0, r * 2.24, r * 2.24, r * 1.29, m.deck)
  f.tank(0, 0, 0.02, r * 1.79, r * 1.79, r * 0.39, m.well)
  f.lip(0, 0, 0.483 * r, r * 2.04, r * 2.04, r * 0.47, m.plate)
  f.hoop(0, 0, 0.567 * r, r * 1.44, r * 1.44, r * 0.213, m.copper)
  f.hoop(0, 0, 0.38 * r, r * 1.298, r * 1.298, r * 0.27, m.iron)
  f.hoop(0, 0, 0.181 * r, r * 0.882, r * 0.882, r * 0.16, m.nickel)
  for (let k = 0; k < 20; k++) {
    const u = f.sub(0, 0, 0, turn((tau * k) / 20))
    u.slab(0.989 * r, 0, 0.462 * r, 0.329 * r, 0.188 * r, 1.064 * r, k % 5 ? m.iron : m.enamel)
    u.line([0.716 * r, 0, 0.81 * r], [0.924 * r, 0, 0.982 * r], 0.086 * r, m.pipe, true, true)
    u.slab(0.41 * r, 0, 0.233 * r, 0.422 * r, 0.097 * r, 0.124 * r, m.iron, true, turn(0.29))
    if (k % 5 === 0)
      u.box(0.81 * r, 0, 0.87 * r, 0.087 * r, 0.128 * r, 0.027 * r, dice(seed) > 0.51 ? m.amber : m.ice)
  }
}

function refinery(f, w, h, seed) {
  const count = Math.ceil(w / 3.1)
  const pitch = w / count
  f.slab(0, 0, 0, w, 8.2, h, m.iron)
  for (let j = 0; j < count; j++) {
    const b = f.sub((j - (count - 1) * 0.5) * pitch, -4.53, 0)
    const l = h * (0.812 + 0.238 * dice(seed + j * 79))
    b.tank(0, 0, 0, pitch * 0.93, pitch * 0.93, l, j % 4 ? m.pipe : m.copper)
    for (let q = 0; q < 6; q++) {
      const z = l * (q - 2.5) * 0.162
      b.round(0, 0, z, pitch, pitch, 0.32, m.iron)
      b.box(0.11 * pitch, -0.472 * pitch, z, 0.144 * pitch, 0.186, 0.311, m.plate, true)
    }
    b.line(
      [-0.331 * pitch, -0.343 * pitch, -l * 0.437],
      [-0.331 * pitch, -0.343 * pitch, l * 0.418],
      pitch * 0.076,
      m.nickel,
      true,
    )
  }
  for (const s of levels) {
    f.slab(0, -4.654, s * h * 0.38, w + 0.11, 5.21, 1.471, m.deck)
    f.slab(0, -5.443, s * h * 0.322, w, 4.833, 1.03, m.plate)
    f.box(0, -7.261, s * h * 0.38, w * 0.713, 0.329, 0.66, m.louvre, true)
    f.slab(s * 0.5 * w, -2, 0, 1.16, 8.92, h + 0.314, m.city)
  }
}

// Cantilevered dock command block. Each floor changes set-back at
// service cores and galleries. Only a few rows contain habitation lamps.
function terraces(f, w, h, seed) {
  const floors = 6 + Math.floor(7 * dice(seed))
  f.slab(0, 0, 0, w, 7.44, h, m.deck)
  for (let j = 0; j < floors; j++) {
    const z = ((j - (floors - 1) * 0.5) * h) / floors
    const depth = 3.77 + 4.118 * dice(seed + Math.floor(j / 3) * 127)
    const ledge = h / floors
    f.slab(0, -depth * 0.5, z, w * 0.961, depth, ledge * 0.833, j % 3 === 0 ? m.city : m.iron)
    f.slab(
      0,
      -depth * 0.5 - 0.19,
      z + 0.39 * ledge,
      w,
      depth + 0.49,
      ledge * 0.19,
      j % 4 === 0 ? m.enamel : m.plate,
    )
    for (let n = 0; n < 7; n++) f.box((w * (n - 3)) / 7, -depth, z, 0.148, 0.41, ledge * 0.818, m.iron, true)
  }
  for (let s of levels) {
    f.slab(w * s * 0.356, -6.44, -0.49, 0.991, 3.59, h * 0.841, m.louvre)
    f.slab(w * s * 0.367, -6.83, -0.256, 0.478, 3.64, h * 0.693, m.plate)
  }
}

function shutters(f, w, h, seed) {
  const dark = dice(seed) > 0.491
  f.slab(0, -1, 0, w, 9.334, h, m.iron)
  const count = 3 + Math.floor(4 * dice(15 + seed))
  const l = w / count
  for (let k = 0; k < count; k++) {
    const x = l * (k - (count - 1) * 0.5)
    const b = f.sub(x, -4.23, 0, turn(-0.096 + 0.235 * dice(k + seed), X))
    const paint = dark ? m.deck : k ? m.plate : m.enamel
    b.slab(0, 0, 0, l * 0.963, 6.371, h * (0.753 + 0.209 * dice(15 + k * 73)), paint)
    b.box(0, -2.481, h * 0.054, l * 0.681, 1.921, h * 0.597, m.iron)
    b.box(0, -3.543, h * 0.061, l * 0.426, 0.262, h * 0.514, m.louvre)
    for (let j = -3; j <= 3; j++)
      b.box(0, -3.75, h * (0.053 + j * 0.067), l * 0.55, 0.559, 0.203, m.plate, true)
    b.slab(0.092, -3.26, -h * 0.301, l * 0.59, 1.349, 0.731, m.nickel)
    if (k === 0) b.box(0.072, -3.941, -h * 0.311, l * 0.462, 0.084, 0.126, m.amber)
  }
}

function furnace(f, w, h, seed) {
  f.slab(0, 0, 0, w, 6.846, h, m.louvre)
  const r = Math.min(w, h) * 0.412
  bell(f.sub(0, -4.553, 0.219, face), r, seed)
  for (let s of levels) {
    for (let q = 0; q < 4; q++)
      f.box(s * 0.416 * w, -4.12, -h * (0.304 + 0.035 * q), 0.19 * w, 4.721, 0.413, m.deck, true)
    f.line([s * 0.453 * w, -3.3, 0.47 * h], [s * 0.453 * w, -3.3, -0.47 * h], 0.858, m.nickel, true)
  }
}

export function exterior(w, f, unit, side, level, seed) {
  const plans = [
    [
      [14, shutters],
      [26, refinery],
    ],
    [
      [10, refinery],
      [17, terraces],
      [12, shutters],
    ],
    [
      [21, furnace],
      [19, shutters],
    ],
    [
      [12, shutters],
      [28, terraces],
    ],
    [
      [21, terraces],
      [19, refinery],
    ],
    [
      [22, furnace],
      [16, terraces],
    ],
    [
      [15, refinery],
      [24, shutters],
    ],
  ]
  const plan = plans[level]
  let along = -20.15
  for (const [j, [width, build]] of plan.entries()) {
    const mark = seed + 47 + 119 * j
    const y = -32.426 - 2.813 * dice(mark + 438)
    const x = side * (along + width * 0.5)
    const b = f.sub(x, y, 0.81 * Math.sin(seed + j))
    const spin = V(
      0.134 * dice(mark) - 0.067,
      0.11 * dice(mark + 281) - 0.055,
      0.096 * dice(mark + 72) - 0.048,
    )
    const drift = V(x * 0.161, -1.273 - 3.016 * dice(mark + 158), -0.961 + 1.733 * dice(mark + 48))
    const at = unit.at - 0.269 + 0.856 * dice(mark + 61)
    w.section('前缘 ' + seed + ' ' + j, b.at(), at, drift.add(unit.velocity), spin.add(unit.spin), 0.771)
    build(b, width, 20.141 + 2.37 * dice(mark + 43), mark)
    if ((level === 2 || level === 5) && j === 0)
      w.mark(b.at(0, -7, 0.21), b.dir(0.217 * side, -1, 0.052), at, 13.64)
    along += width + 0.213
  }
}

// Long uninterrupted armoured spars in front of the segmented decks.
// The line of load runs past the equipment rooms to the ring anchors.
function keystone(f, width, length, seed, accent) {
  const w = width,
    h = length
  f.slab(0, 0.613, 0, w, 5.78, h, m.cut)
  f.slab(0, -2.11, -0.58, w * 0.917, 3.89, h * 0.971, m.iron)
  f.slab(0, -4.11, -0.09, w * 0.434, 1.39, h * 0.949, m.louvre)
  const count = Math.ceil(h / 8)
  for (let j = 0; j < count; j++) {
    const span = h / count
    const z = (j - 0.5 * (count - 1)) * span
    f.slab(0, -3.94, z, w * 0.57, 2.47, span * 0.817, m.deck)
    f.slab(0, -5.147, z - 0.14 * span, w * 0.429, 1.076, span * 0.216, (j + 1) % 3 ? m.plate : m.nickel)
    if (j % 4 === 1) f.box(0, -5.698, z - 0.14 * span, w * 0.368, 0.11, 0.164, m.ice)
    for (let k = 0; k < 7; k++)
      f.box(0, -5.183, z + span * (0.079 + 0.042 * k), w * 0.451, 0.788, 0.132, m.iron, true)
  }
  for (let s of levels) {
    const b = f.sub(0.381 * w * s, -3.29, 0)
    b.slab(0, 0, 0, 0.343 * w, 4.17, h * 1.048, accent)
    b.slab(0.122 * w * s, -1.992, 0, 0.099 * w, 0.791, h * 0.993, m.nickel)
    b.line([-0.148 * w * s, -1.7, -h * 0.482], [-0.148 * w * s, -1.7, h * 0.482], 0.095 * w, m.pipe, true)
    for (let k = 0; k < 14; k++) {
      const z = (k - 6.5) * h * 0.071
      b.slab(0, -1.52, z, 0.357 * w, 1.629, h * 0.018, k % 4 ? m.iron : m.copper)
      b.box(0.032 * s, -2.287, z - 0.072, 0.144 * w, 0.431, 0.312, m.plate, true)
      b.line([0, 0.391, z], [s * 1.611, 10.71, z - 1.411], 0.773, m.deck, false, true)
    }
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 0.071 * w
      b.box(x, -2.099, h * 0.365, 0.048 * w, 0.43, h * (0.11 + 0.126 * dice(seed + j * 414)), m.louvre, true)
    }
  }
}

export function abutments(w, side) {
  // A staggered split down the whole elevation gives the superstructure
  // one recognisable profile even from the backlit reverse angle.
  const seq = side > 0 ? 3918 : 1421
  const lag = side > 0 ? 1.37 : 0
  for (const [i, [x, y, z, h, k, width]] of [
    [45.7, -41, 21, 91, 0.103, 7.9],
    [58.2, -47, 58, 84, -0.189, 5.46],
    [74.6, -43, -8, 99, 0.052, 4.31],
    [54.3, -42, -62, 81, 0.238, 10.67],
    [84.6, -47, 31, 87, -0.052, 4.214],
    [100.7, -36, -9, 65, 0.23, 6.5],
  ].entries()) {
    const seed = seq + 137 * i
    const u = w.frame(V(x * side, y, z), turn(k * side, Y))
    const at = towerBreak + lag + 1.671 + Math.abs(z + 29) * 0.041 + dice(seed) * 1.267
    const spin = V(0.114 * (dice(seed + 16) - 0.561), side * (0.177 * dice(seed + 689) - 0.064), 0.061)
    const delta = V(side * (4.129 + 2.71 * dice(seed + 14)), -4.172 - 2.1 * dice(seed + 23), 0.073 * (z + 24))
    w.section('承力脊 ' + side + '/' + i, u.at(), at, delta, spin, 1.154)
    keystone(u, width, h, seed, i === 0 || i === 3 ? m.enamel : i % 3 ? m.plate : m.deck)
    for (let s of levels) {
      u.slab(0, 7.926, s * h * 0.356, width * 0.813, 23.771, 5.288, m.iron)
      u.line([0, 0, s * h * 0.317], [4 * side, 18, s * h * 0.135], width * 0.61, m.plate)
    }
  }
  for (let i = 0; i < 4; i++) {
    const seed = seq + i * 66
    const z = [-69, -49, 39, 71][i]
    const u = w.frame(V(94 * side, -27, z), turn((i > 1 ? 0.362 : -0.359) * side, Y))
    const length = 28 + 17.116 * dice(13 + seed)
    const at = towerBreak + lag + 2.711 + Math.abs(z + 25) * 0.038 + dice(seed + 34)
    w.section(
      '桅楼 ' + side + '/' + i,
      u.at(),
      at,
      V(6.1 * side, -2.71, 0.086 * z),
      V(0.151, -0.121 * side, 0.033),
      1.146,
    )
    u.slab(0, 0, 0, 22, 26, 23.167, m.iron)
    keystone(u.sub(8 * side, -12, 3), 8.172, length, seed, m.deck)
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * 1.861
      const h = length * (0.717 + 0.366 * dice(seed + j))
      const s = i > 1 ? 1 : -1
      const v = u.sub(x, -4.521, s * (h * 0.361))
      v.slab(0, 0, 0, 1.636, 5.77, h, j % 3 ? m.deck : m.city)
      v.slab(0, -2.876, 0.072, 1.205, 2.116, h * 0.941, m.plate)
      v.line([0, -2.76, s * h * 0.452], [0, -2.76, s * h * 0.704], 0.273, m.nickel)
      if (j % 4 === 1) v.box(0, -2.76, s * h * 0.707, 0.376, 0.397, 0.429, m.red)
    }
  }
}
