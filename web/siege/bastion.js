import { pipelines } from './couplers.js'
import { fracture } from './momentum.js'
import { V, dice, towerBreak } from './course.js'
import { exterior, abutments } from './shipyards.js'
import { workshop, finish as m, tau, turn, X, Y } from './foundry.js'

const pair = [-1, 1]
const outward = turn(Math.PI / 2, X)
const cross = turn(Math.PI / 2, Y)
// A segmented magnetic guideway behind the two buttresses. Each of its
// 48 saddles carries the rail and coolant loop, including on the way out.
function guideway(w) {
  const step = tau / 48
  const center = V(0, 16, 8)
  for (let i = 0; i < 48; i++) {
    const f = w.frame(center, outward.clone().multiply(turn(i * step)))
    w.section('质量导轨 ' + i)
    f.arc(61.6, 0, 3.55, 8.43, step * 0.997, m.cut)
    f.arc(58.66, 0.12, 1.08, 5.18, step * 0.999, m.plate)
    f.arc(57.19, 0.26, 0.78, 2.21, step * 0.993, m.nickel)
    f.arc(61.043, 4.5, 2.916, 0.943, step * 0.991, m.city)
    f.arc(59.381, 4.644, 0.269, 0.428, step * 0.942, m.pipe)
    f.arc(58.751, 2.98, 0.684, 0.309, step * 0.649, i % 3 ? m.iron : m.amber)
    f.slab(60.01, 0, 0.566, 5.629, 0.814, 7.741, m.deck)
    for (const s of pair) {
      f.slab(61.19, s * 3.418, 4.47, 5.027, 0.57, 1.961, m.plate)
      f.line([56.946, s * 2.7, 0.381], [61, s * 3.418, 4.86], 0.354, m.iron)
      f.line([56.946, s * 2.7, 0.381], [61, s * 3.418, -4.86], 0.354, m.iron)
      for (let j = 0; j < 5; j++)
        f.box(60.91, s * (0.542 + j * 0.587), 4.941, 1.863, 0.21, 0.341, m.nickel, true)
    }
    if (i % 6 === 0) {
      f.slab(63.137, 0, 0.376, 3.017, 4.88, 10.723, m.city)
      f.slab(64.53, 0, 0.2, 1.975, 4.24, 8.922, m.enamel)
    }
  }
}

// Six buried plant rooms feed a vertical shaft per district. The stagger
// of the windows, conduits, cargo faces and lamellae follows the floors.
function district(f, level, seed) {
  const blocks = level < 0 ? 6 : 5
  f.slab(0, 0, 0, 43.8, 66.41, 23.89, m.cut)
  f.slab(-3, 2, 0, 50.6, 54.12, 20.78, m.deck)
  f.slab(1, 13, 0, 41.55, 46.27, 24.17, m.city)
  for (let i = 0; i < blocks; i++) {
    const x = -19.13 + (39.29 * i) / (blocks - 1)
    f.tank(x, 24.3, 0, 8.42, 8.42, 24.17, i % 2 ? m.nickel : m.iron)
    f.round(x, 24.34, 8.15, 9.35, 9.35, 2.33, m.copper)
  }
  for (const side of pair) {
    f.slab(side * 23, 0, 0, 6.27, 35.25, 22.915, m.louvre)
    f.slab(side * 26.1, -1, 0, 3.19, 27.335, 20.432, m.plate)
    for (let i = 0; i < 6; i++) {
      const y = -15.22 + 5.58 * i
      f.slab(side * 27.16, y, -0.1, 3.82, 4.44, 19.19, i & 1 ? m.city : m.deck)
      f.box(side * 29.107, y, 0, 1.33, 1.779, 20.41, m.iron)
    }
    f.line([side * 16, -30, 10.39], [side * 24, -14, -9.63], 2.414, m.iron)
    f.line([side * 18, -30, 10.39], [side * 26, -14, -9.63], 0.944, m.plate)
  }
  // Lower dark construction seam with exposed service mains.
  for (let j = 0; j < 4; j++) {
    const z = -11.189 + 0.561 * j
    f.line([-23, -34, z], [23, -34, z], 0.457, j === 2 ? m.copper : m.pipe, true, true)
  }
}

// Launch galleries are recessed all the way back to their pressure lock.
// The open fork and cargo bridges break the silhouette of each wing.
function arsenal(f, side, seed, trim) {
  const out = side * 31
  f.slab(out, -21.73, 0, 19.15, 38.2, 20.81, m.iron)
  f.slab(out, -40.58, 0.021, 18.283, 3.22, 14.18, m.well)
  f.slab(out, -48.024, 8.426, 5.19, 1.94, 0.916, m.number + (seed % 32), false, outward)
  f.slab(out, -48.013, -8.11, 13.762, 1.319, 0.691, m.warning, false, outward)
  f.slab(out, -42.1, 0.671, 13.483, 0.531, 11.141, m.louvre)
  for (const s of pair) {
    f.slab(out, -33.07, 8.122 * s, 21.191, 29.743, 3.411, m.deck)
    f.slab(out, -32.1, 9.979 * s, 21.822, 29.211, 1.677, trim)
    f.slab(out + 8.836 * s, -40, 0.15, 2.858, 16.94, 14.572, m.plate)
    f.slab(out + 9.127 * s, -44, 0.15, 2.362, 14.94, 9.772, m.city)
    f.box(out + 7.191 * s, -44, 0.058, 0.31, 4.24, 8.227, m.louvre)
    f.box(out + 7.262 * s, -45, 0.6, 0.32, 4.678, 0.164, m.ice)
    f.slab(out, -45.36, 5.78 * s, 15.481, 7.5, 0.925, m.nickel)
    for (let k = 0; k < 10; k++) {
      const y = -47.961 + k * 0.543
      f.box(out + s * 6.82, y, -4.99, 0.14, 0.226, 0.063, k % 3 ? m.ice : m.red, true)
    }
    f.line([out + 8.74 * s, -28.597, 8.02], [out + 11.667 * s, -54.67, 2.66], 1.14, m.iron)
    f.line([out + 8.74 * s, -28.597, -8.02], [out + 11.667 * s, -54.67, -2.66], 1.14, m.iron)
    f.slab(out + 11.28 * s, -46.5, 0, 2.44, 18.73, 6.75, trim)
    f.slab(out + 11.28 * s, -55.5, 1.35, 2.056, 3.363, 1.63, m.safety)
    f.box(out + 11.28 * s, -57.121, 1.55, 1.411, 0.41, 0.172, m.amber)
  }
  // Offset slabs in the trench, a strip of amber inspection lamps overhead.
  for (let i = 0; i < 6; i++) {
    const x = out - 5.2 + i * 2.086
    f.slab(x, -42.65, -0.629, 1.944, 1.056, 6.031, i % 2 ? m.carbon : m.deck)
    f.box(x, -43.006, 3.616, 1.439, 0.418, 0.24, m.amber)
    for (let k = 0; k < 8; k++) {
      f.box(
        x,
        -21 - k * 3.73,
        11.1,
        1.958,
        3.298,
        0.65 + 1.37 * dice(seed + k * 174 + i),
        k % 4 ? m.plate : m.iron,
        true,
      )
    }
  }
}

function crown(f, seed, n, sign) {
  // Terraced habitat galleries and navigation spires, thick at the root.
  f.slab(0, 0, sign * 7, 42.6, 64.2, 19.85, m.deck)
  for (let i = 0; i < n; i++) {
    const k = i * 116 + seed
    const x = -17.81 + (i % 6) * 7.114
    const y = -23.79 + Math.floor(i / 6) * 9.771
    const h = (14.351 + 25.873 * dice(k + 18)) * (1.14 - 0.025 * Math.abs(x))
    const b = f.sub(x, y, sign * 13, sign < 0 ? turn(Math.PI, X) : turn(0))
    b.slab(0, 0, h * 0.451, 6.912, 9.417, h, i % 5 ? m.city : m.iron)
    b.slab(0, 0.657, h * 0.754, 5.819, 6.263, h * 0.52, m.plate)
    b.slab(0, -3.228, h * 0.789, 3.864, 1.784, h * 0.49, m.louvre)
    b.slab(1.383, -1, h * 0.991, 1.75, 2.087, h * 0.419, m.city)
    b.line([1.3, -1, h * 0.982], [1.3, -1, h * 1.43], 0.225, m.nickel)
    for (let j = 0; j < 4; j++)
      b.box(-2.63, -3.772, h * (0.537 + j * 0.109), 1.02, 2.431, 0.681, m.nickel, true)
    if (i % 4 === 0) b.box(1.3, -1, h * 1.428, 0.286, 0.298, 0.344, m.red)
  }
}

function pier(w, side, decks) {
  const mark = side < 0 ? 0 : 2127
  for (let j = 0; j < 7; j++) {
    const seed = mark + 113 * j
    const z = (j - 3) * 23.576
    const x = [59.87, 65.228, 67.43, 71.12, 68.98, 63.26, 58.7][j] * side
    const f = w.frame(V(x, 0, z))
    const row = (decks[j] = {})
    row.tower = w.section('主塔 ' + side + ' ' + j)
    district(f, j - 2, seed)
    if (j === 6 || !j) {
      const s = j > 0 ? 1 : -1
      w.section('天线区 ' + side + ' ' + s)
      crown(f.sub(0, 0, 10.591 * s), seed, 36, s)
    }
    row.front = exterior(w, f, side, j, seed)
    row.dock = w.section('船坞 ' + side + ' ' + j)
    if (j === 3 || j === 1 || j === 4) arsenal(f, side, seed, j % 3 ? m.plate : m.enamel)
    else {
      const t = f.sub(side * 27, -23.14, 0, turn(side * 0.169, Y))
      t.slab(0, 0, 0, 13.84, 25.77, 21.886, m.iron)
      for (let k = 0; k < 11; k++) {
        const u = t.sub(0, 0, 1.83 * (k - 5), turn(side * 0.34))
        u.slab(0, 0, 0, 17.417, 32.31, 1.61, m.deck)
        u.slab(0, -15, 0.147, 15.62, 8.57, 1.377, k % 3 ? m.plate : m.carbon)
      }
    }
    // The exposed outer armour consists of individual hinged fins.
    for (let k = 0; k < 3; k++) {
      const y = -18 + k * 18.351
      const b = f.sub(35.914 * side, y, 2.84)
      w.section('裙甲 ' + side + ' ' + j + ' ' + k)
      b.slab(0, 0, 0, 18.46, 17.24, 19.772, m.iron)
      b.slab(7.3 * side, 0, 1.266, 9.441, 16.352, 17.24, m.city)
      b.slab(11.784 * side, 0, 1, 2.379, 15.642, 15.718, k % 2 ? m.enamel : m.plate)
      for (let q = 0; q < 6; q++) {
        const u = b.sub(10.782 * side, -5.927 + q * 2.381, 1, turn(side * 0.313, Y))
        u.slab(0, 0, 0, 6.673, 1.921, 17.319, q % 4 ? m.deck : m.plate)
        u.box(3.374 * side, 0, -1.88, 0.322, 0.739, 12.881, m.louvre, true)
      }
    }
  }
}

// A service bore runs the whole depth of the centre span. Its inner
// liners, flange ribs and cut cable bundles are exposed by the retreating
// pressure plug. It also casts a real shadow through the torn span.
function throat(f) {
  const duct = f.sub(0, -2.86, 0, outward)
  for (const s of pair) {
    f.slab(s * 4.436, 0, 0, 0.446, 34.38, 11.61, m.cut)
    f.slab(0, 0, s * 4.899, 9.16, 34.48, 1.23, m.deck)
  }
  for (let i = 0; i < 9; i++) {
    const z = -17.7 + 3.861 * i
    duct.hoop(0, 0, z, 9.122, 9.122, 3.854, m.cut)
    duct.hoop(0, 0, z + 1.477, 8.96, 8.96, 0.364, i % 3 ? m.iron : m.copper)
    for (let k = 0; k < 16; k++) {
      const rib = duct.sub(0, 0, z, turn((k * tau) / 16))
      rib.slab(4.061, 0, 0.103, 0.339, 0.517, 3.082, m.iron)
      rib.line([3.927, 0.35, -1.924], [3.927, 0.35, 1.924], 0.137, m.pipe, true)
    }
  }
}

function shearFace(f, side) {
  // Interleaved ties wrap from the skin into the void at a sheared end.
  const rack = f.sub(4.577 * side, -0.71, 0)
  for (let k = 0; k < 15; k++) {
    const y = -14.39 + 2.067 * k
    const c = rack.sub(0, y, 0)
    for (const sign of pair) {
      const tip = sign * (6.46 + 1.73 * dice(k + 27))
      c.slab(0.097 * side, 0, sign * 7.23, 0.334, 1.764, 3.287, m.iron)
      c.line([0, -0.663, sign * 5.96], [0.134 * side, 0.664, sign * 8.711], 0.214, m.cut)
      c.line([0, -0.99, tip], [0.279 * side, 0.994, tip + 0.413], 0.145, m.copper, true)
      c.slab(0.139 * side, 0.107, sign * 6.377, 0.312, 0.769, 1.817, k % 3 ? m.louvre : m.cut)
    }
  }
}

// One feeder district per bridge span. Cargo galleries, pressure tanks
// and power trains have different silhouettes and maintenance access.
function transferDeck(f, i) {
  const n = Math.abs(i),
    side = Math.sign(i)
  f.slab(0, -17.438, 0, 8.55, 2.81, 8.64, m.iron)
  f.slab(0, -18.719, 0, 7.638, 1.169, 7.16, m.well)
  if (n === 1) {
    const unit = f.sub(-0.481 * side, -19.22, 0.237, outward)
    unit.tank(0, 0, 0.21, 6.733, 6.733, 1.891, m.iron)
    unit.lip(0, 0, 0.871, 6.44, 6.44, 1.24, m.deck)
    unit.hoop(0, 0, 1.261, 5.253, 5.253, 0.461, m.copper)
    unit.hoop(0, 0, 1.496, 4.772, 4.772, 0.202, m.nickel)
    unit.lip(0, 0, 1.592, 3.617, 3.617, 1.325, m.cut)
    unit.round(0, 0, 1.456, 2.328, 2.328, 0.541, m.well)
    unit.hoop(0, 0, 1.761, 1.876, 1.876, 0.291, m.iron)
    for (let k = 0; k < 16; k++) {
      const b = unit.sub(0, 0, 0, turn((tau * k) / 16))
      b.slab(2.778, 0, 1.303, 1.413, 0.569, 0.791, k % 4 ? m.plate : m.enamel)
      b.box(2.634, 0, 1.714, 0.832, 0.364, 0.092, m.louvre, true)
      b.line([2.083, 0, 1.513], [1.562, 0, 2.311], 0.163, m.pipe, true)
      b.slab(1.22, 0, 1.981, 0.578, 0.154, 0.541, m.deck, true)
    }
    f.slab(side * 3.221, -19.32, 0.26, 1.118, 2.713, 6.851, m.plate)
    f.slab(side * 3.221, -20.72, 2.41, 0.746, 1.31, 0.231, m.warning, false, outward)
  } else if (i === 2 || i === -4) {
    for (let k = 0; k < 6; k++) {
      const x = (k - 2.5) * 1.18
      f.tank(x, -19.81, 0, 1.063, 1.063, 6.521, k % 4 === 1 ? m.copper : m.pipe)
      for (let j = -2; j <= 2; j++) f.round(x, -19.81, j * 1.274, 1.122, 1.122, 0.19, m.iron, true)
      f.line([x + 0.266, -20.373, -2.639], [x + 0.266, -20.373, 2.639], 0.123, m.plate, true)
    }
    for (const s of pair) {
      f.slab(0, -19.937, s * 2.761, 7.442, 1.243, 0.311, m.plate)
      f.box(0, -20.633, s * 2.762, 6.341, 0.269, 0.134, m.louvre)
      f.line([s * 3.572, -20.36, -2.969], [s * 0.881, -20.82, 2.412], 0.332, m.iron)
    }
  } else {
    const rows = i === -2 ? 6 : 4
    for (let k = 0; k < rows; k++) {
      const h = 6.96 / rows
      const width = 6.867 + 0.553 * dice(771 * k + 41 * i)
      const deck = f.sub(0, -19.53 - 0.342 * Math.sin(k * 0.817), h * (k - (rows - 1) * 0.5))
      deck.slab(0, 0, 0, width, 1.534, h * 0.93, k % 3 ? m.deck : m.city)
      deck.slab(0, -0.193, h * 0.339, width + 0.084, 1.703, h * 0.248, k % 2 ? m.plate : m.nickel)
      deck.box(0, -0.818, -0.091 * h, width * 0.928, 0.173, h * 0.234, m.well)
      for (let j = -6; j <= 6; j++) {
        const x = j * 0.481
        const lamp = dice(k * 119 + i * 734 + j * 62)
        deck.box(
          x,
          -0.92,
          -0.072 * h,
          0.344,
          0.094,
          0.067,
          lamp > 0.84 ? m.amber : lamp > 0.57 ? m.ice : m.iron,
          true,
        )
        deck.box(x - 0.21, -0.906, 0, 0.054, 0.244, h * 0.713, m.plate, true)
      }
    }
    for (const s of pair) f.slab(s * 3.461, -20.179, 0, 0.548, 2.917, 7.83, s === side ? m.nickel : m.deck)
  }
  // Inter-district mains and covered cable trays.
  for (const s of pair) {
    for (let j = 0; j < 3; j++) {
      const z = s * (3.518 + j * 0.3)
      f.line([-4.691, -19.38, z], [4.691, -19.38, z], 0.232, j ? m.pipe : m.copper, true)
    }
    for (let j = -6; j <= 6; j++) f.box(0.68 * j, -19.621, 3.813 * s, 0.093, 0.28, 1.059, m.nickel, true)
    f.slab(4.158 * s, -18.02, 0, 0.699, 2.966, 14.116, m.deck)
    for (let j = -3; j <= 3; j++)
      f.slab(4.158 * s, -19.144, 1.96 * j, 0.724, 1.538, 1.817, j % 3 ? m.plate : m.enamel, true)
  }
}

function buttress(f, i, j, s) {
  const x = j * 2.721,
    k = 1341 + i * 91 + s * 781 + 39 * j
  const l = 1.44 + 0.81 * dice(k)
  const b = f.sub(x, -17.213, 7.261 * s)
  const high = s * i > 0 && j === 0
  b.slab(0, 0, 0, 2.571, 2.571, 6.343, m.deck)
  b.slab(0, -0.83, 0, 2.41, l, 5.861, high ? m.enamel : m.iron)
  b.box(0, -1.713, 0, 1.844, 0.368, 4.574, m.well)
  for (const side of pair) {
    const g = b.sub(0.976 * side, -1.173, 0)
    g.slab(0, 0, 0, 0.436, l, 6.533, (j + i) % 3 ? m.plate : m.nickel)
    g.line([0, -0.53, 2.961 * s], [0, 4.731, 3.839 * s], 0.379, m.iron)
    g.line([0, 4.628, 3.818 * s], [0, 11.613, 3.478 * s], 0.213, m.pipe, true)
    g.line([-0.241 * side, -0.886, -2.044], [-0.241 * side, -0.886, 2.161], 0.157, m.pipe, true)
    g.slab(0, -0.625, 2.19 * s, 0.491, 1.013, 0.479, m.deck, true)
  }
  if (high) {
    b.slab(0, -1.913, 0.74 * s, 1.692, 1.142, 0.264, m.number + 14 + i, false, outward)
    b.slab(0, -1.938, -0.341 * s, 1.437, 0.383, 0.171, m.warning, false, outward)
  } else {
    for (let n = 0; n < 14; n++) {
      const z = -1.961 + 0.287 * n
      b.box(0, -1.917, z, 1.287, 0.272, 0.153, (n + j + i) % 4 ? m.iron : m.plate, true, turn(0.214, X))
      if (n === 9 && j !== 0) b.box(0.172, -2.062, z, 0.631, 0.072, 0.094, i % 2 ? m.ice : m.amber)
    }
  }
}

// A broken aqueduct of projecting service bridges and armoured rails.
function causeway(w, bridge) {
  for (let i = -4; i <= 4; i++) {
    const f = w.frame(V(i * 9.354, -12.01, -29))
    bridge[i + 4] = w.section('连桥 ' + i)
    if (i === 0) throat(f)
    else {
      f.slab(0, 3.4, 0, 9.376, 29.681, 14.947, m.cut)
      f.slab(0, -11.726, 0, 8.781, 10.629, 10.413, m.deck)
      transferDeck(f, i)
    }
    if (Math.abs(i) < 3) for (const side of pair) shearFace(f, side)
    for (const s of pair) {
      f.slab(0, 0.12, 7.01 * s, 9.194, 32.196, 3.81, m.city)
      f.slab(0, -6.221, 9.474 * s, 9.107, 14.79, 1.979, i % 3 ? m.plate : m.enamel)
      f.slab(0, 9.748, 9.492 * s, 8.53, 8.06, 2.24, m.louvre)
      f.line([-4.733, -16.72, 6.57 * s], [4.734, -16.72, 6.57 * s], 1.61, m.pipe, true)
      f.line([-4.71, 18, 7.34 * s], [4.74, 18, 7.34 * s], 1.819, m.nickel, true)
      for (let j = -1; j <= 1; j++) buttress(f, i, j, s)
    }
  }
  // At y=-35 km the centre of this round pressure gate is the actual
  // first surface intersected by the incoming core, ahead of the bridge.
  const iris = w.frame(V(0, -30, -29), outward)
  const gate = w.section('气闸')
  const leaves = [gate]
  for (let i = 0; i < 24; i++) {
    if (i === 17 || i === 21) leaves.push(w.section('锁环 ' + i))
    const f = iris.sub(0, 0, 0, turn((i * tau) / 24))
    const pitch = tau / 24
    f.arc(5.286, 1.25, 1.872, 7.5, pitch * 0.999, m.cut)
    f.arc(7.21, 3.641, 2.41, 2.914, pitch * 0.997, m.nickel)
    f.arc(4.898, 4.436, 0.712, 1.621, pitch * 0.999, m.copper)
    f.arc(4.492, 5.218, 0.633, 0.181, pitch * 0.992, m.amber)
    // Pressure ribs run inside each lock tooth. Broken hoses end at
    // the shear plane; the wider blind grooves face out to space.
    for (const sign of pair) {
      f.slab(7.478, 0.657 * sign, 4.251, 1.633, 0.343, 3.733, m.iron)
      f.box(7.26, 0.655 * sign, 6.117, 1.162, 0.182, 0.093, m.louvre)
      f.line([6.23, 0.527 * sign, 3.64], [8.551, 0.467 * sign, 4.79], 0.32, m.cut)
      f.line([5.161, 0.512 * sign, 4.93], [7.14, 0.556 * sign, 5.89], 0.184, m.pipe, true)
      for (let q = 0; q < 7; q++) {
        const v = f.sub(8.654, 0.477 * sign, -0.41 + 0.833 * q)
        v.slab(0.667, 0, 0, 1.876, 0.71, 0.463, q % 3 ? m.deck : m.nickel)
        v.box(1.604, 0, 0, 0.089, 0.61, 0.172, m.louvre)
      }
    }
    const torn = 3.01 + dice(i + 69) * 1.737
    f.line([4.375, 0.211, -2.411], [4.116, 0.137, torn], 0.293, m.cut, true)
    f.slab(4.27, 0, 1, 0.321, 0.53, 5.32, i % 4 ? m.iron : m.copper)
    f.line([4.32, -0.2, 3.44], [3.943, -0.352, torn], 0.176, m.nickel)
    f.slab(9.073, 0, 1.75, 3.349, 1.633, 6.236, i % 3 ? m.plate : m.enamel)
    f.slab(7.516, 0, 5.017, 1.92, 1.41, 2.11, m.iron)
    f.box(7.51, 0, 6.021, 1.562, 0.749, 0.322, m.louvre)
  }
  const plug = w.section('防爆闸芯')
  iris.tank(0, 0, 3.91, 7.374, 7.374, 2.18, m.cut)
  iris.tank(0, 0, 2.23, 5.87, 5.87, 2.79, m.iron)
  for (let k = 0; k < 12; k++) {
    const fuse = iris.sub(0, 0, 0, turn((tau * k) / 12))
    fuse.slab(3.158, 0, 2.25, 0.621, 0.68, 2.29, k % 3 ? m.copper : m.nickel)
  }
  return { leaves, plug }
}

export function bastion() {
  const w = workshop()
  const bridge = [],
    piers = []
  const gate = causeway(w, bridge)
  for (const side of pair) {
    const decks = [],
      spars = []
    pier(w, side, decks)
    abutments(w, side, spars)
    piers.push({ side, decks, spars })
  }
  guideway(w)
  return breach(w, bridge, gate, piers)
}

// The projectile strikes the exposed airlock, well ahead of the towers.
// A vented gate recoils outwards while the damaged spine is driven back.
// Work values are budgets for the prescribed joints, in bulk mass km²/s².
function breach(w, bridge, { leaves, plug }, piers) {
  const { release, vent, solve } = fracture(w, towerBreak)
  const [gate, lower, jaw] = leaves
  const origin = V(0, -35, -29)
  const time = (p, hold = 0) => towerBreak + origin.distanceTo(p) / 5.28 + hold
  // The guide absorbs off-axis motion. The plug is punched back
  // through the bore, the surrounding lock kicks towards the camera.
  const slug = release(plug, gate, origin, V(0, 1), towerBreak, 0.924, 613)
  vent(plug, origin, V(0, -1), slug.at, 8.1, true)
  const airlock = release(
    leaves,
    bridge[4],
    V(0, -30, -29),
    V(0, -1),
    towerBreak + 0.147,
    1.876,
    372,
  )
  vent(gate, V(-4.82, -35, -28.91), V(-0.24, -1, 0.12), airlock.at + 0.44, 5.69)
  const tooth = release(
    jaw,
    gate,
    V(5.69, -31.86, -31.964),
    V(0.84, -0.76, -0.331),
    time(V(5.69, -31.86, -31.964), 1.41),
    2.018,
    77.43,
  )
  const sill = release(
    lower,
    gate,
    V(0.483, -31.94, -35.14),
    V(-0.11, -0.554, -1),
    time(V(0.483, -31.94, -35.14), 3.23),
    2.974,
    61.719,
  )
  vent(jaw, V(5.128, -35, -31.81), V(0.44, -1, -0.124), tooth.at + 0.024, 2.918)
  vent(lower, V(0, -35, -35.24), V(-0.054, -1, -0.47), sill.at, 3.128)
  const rift = release(
    bridge[4],
    bridge[3],
    bridge[4].center.clone().setY(-27),
    V(0, 1),
    time(V(0, -30, -29)),
    3.291,
    2812,
  )
  vent(bridge[4], V(0, -30, -21.37), V(-0.18, -1, 0.69), rift.at + 0.19, 3.41)
  for (const [n, { decks, spars, side }] of piers.entries()) {
    const x = 9.354 * side
    const d = n === 0 ? 0.186 : 1.097
    const left = bridge[4 + side],
      right = bridge[4 + 2 * side]
    const shoulder = V(x * 1.173, -27, -29)
    const link = release(
      [left, right],
      bridge[4 + 3 * side],
      shoulder,
      V(0.041 * side, 0.57, 0.81 * side),
      time(shoulder, d),
      3.74,
      4567,
    )
    vent(left, V(x, -31.2, -29), V(0.311 * side, -1, -0.27), link.at, 4.17)
    vent(right, V(x * 2, -30.79, -22.13), V(-0.2 * side, -1, 0.22), time(V(2 * x, -31, -29), d + 0.145), 2.73)
    const anchor = bridge[4 + 3 * side]
    const tip = V(x * 3, -29.91, -35.7)
    vent(anchor, tip, V(-0.11 * side, -1, -0.39), time(tip, d + 0.581), 2.319)
    // The interrupted feeder trips only its own dock district. The
    // far galleries, upper decks and the magnetic rail keep their shape.
    const foot = V(43 * side, -33, -30.1)
    const t = time(foot, d)
    const district = decks[2]
    district.tower.at = t + 0.68
    district.dock.at = t + 1.33
    const plant = district.front[0]
    vent(plant, plant.center, V(0.067 * side, -1, 0.051), t + 0.023, 5.14)
    const web = spars[3]
    const end = V(61.7 * side, -42, -31)
    if (side < 0) {
      const long = release(
        web,
        district.tower,
        V(-51, -31, -43),
        V(-0.19, -1, -0.16),
        time(end, 0.71),
        4.86,
        724,
      )
      vent(web, end, V(-0.32, -1, 0.073), long.at + 0.39, 3.11)
      vent(web, V(-59, -42, -83), V(-0.19, -1, -0.43), long.at + 6.93, 3.58)
    } else {
      vent(web, end, V(0.31, -1, -0.14), time(end, 1.47), 3.37)
    }
    const root = V(side * 46, -41, -19)
    vent(spars[0], root, V(-side * 0.32, -1, 0.076), time(root, 2.64 + d), 2.95)
  }
  solve()
  const connect = pipelines(w)
  for (const side of pair) {
    const direction = V(0, -1)
    for (const deck of pair) {
      const z = -29 + 7.21 * deck
      connect(
        bridge[4 + side],
        V(6.84 * side, -29.1, z),
        bridge[4],
        V(2.89 * side, -29.1, z),
        direction,
        0.547,
        deck === side ? 3.62 : 0,
      )
      connect(
        bridge[4 + 3 * side],
        V(25.31 * side, -31.1, z),
        bridge[4 + 2 * side],
        V(21.26 * side, -31.1, z),
        direction,
        0.486,
        deck === -side ? 2.883 : 0,
      )
    }
  }
  return w
}
