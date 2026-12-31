import { balance } from './momentum.js'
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
    const p = f.at(61)
    const d = dice(i + 325)
    const at = towerBreak + 3.87 + Math.abs(p.x) * 0.043 + Math.max(p.z, 0) * 0.044 + 1.1 * d
    w.section(
      '质量导轨 ' + i,
      p,
      at,
      f.dir(3.3 + d * 3.1, d * 3 - 1.5, -3.41 + d * 5),
      f.dir(0.113, -0.077, 0.15 * d - 0.075),
      0.93,
    )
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
      w.mark(f.at(63.2, -1.41, 5.62), f.dir(0.72, -0.29, 1), at, 6.65)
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

function pier(w, side) {
  const mark = side < 0 ? 0 : 2127
  for (let j = 0; j < 7; j++) {
    const seed = mark + 113 * j
    const z = (j - 3) * 23.576
    const x = [59.87, 65.228, 67.43, 71.12, 68.98, 63.26, 58.7][j] * side
    const f = w.frame(V(x, 0, z))
    const lag = side < 0 ? 0 : 1.37
    const start = towerBreak + 1.41 + lag + Math.abs(z + 29) * 0.046 + 0.49 * dice(seed + 155)
    const impulse = f.dir(
      (2.129 + 2.1 * dice(seed + 878)) * side,
      1.724 - 3.57 * dice(seed + 73),
      0.051 * (z + 26),
    )
    const spin = f.dir(
      0.067 * dice(214 + seed) - 0.036,
      -side * (0.041 + 0.024 * dice(seed + 3)),
      side * 0.046,
    )
    const u = w.section('主塔 ' + side + ' ' + j, f.at(0, 0, 0), start, impulse, spin, 1.34)
    district(f, j - 2, seed)
    w.mark(
      f.at(-13 * side, -36.44, -8.7),
      f.dir(-side * 0.45, -1, dice(seed + 45) - 0.5),
      u.at + 0.017,
      8.45 + 5.21 * dice(seed + 613),
    )
    if (j === 6 || !j) {
      const s = j > 0 ? 1 : -1
      w.section(
        '天线区 ' + side + ' ' + s,
        f.at(0, 0, s * 23),
        start + 1.283,
        impulse.clone().add(V(-side, 1.65, 2.046 * s)),
        spin.clone().multiplyScalar(1.724),
        1.6,
      )
      crown(f.sub(0, 0, 10.591 * s), seed, 36, s)
    }
    exterior(w, f, u, side, j, seed)
    const a = w.section(
      '船坞 ' + side + ' ' + j,
      f.at(side * 31, -34, 0.18),
      start - 0.311 + 0.71 * dice(seed + 366),
      impulse.clone().add(f.dir(side * 2.74, -2.72, 0.903 * Math.sin(seed))),
      spin.clone().multiplyScalar(-1.53),
      0.84,
    )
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
    if (j === 3 || j === 1 || j === 4)
      w.mark(
        f.at(side * 31, -43.21, -2.1),
        f.dir(0.117 * side, -1, 0.233),
        a.at,
        14.17 + 5.47 * dice(seed + 192),
      )
    // The exposed outer armour consists of individual hinged fins.
    for (let k = 0; k < 3; k++) {
      const y = -18 + k * 18.351
      const b = f.sub(35.914 * side, y, 2.84)
      const vel = impulse
        .clone()
        .add(f.dir((1 + dice(seed + 61 * k + 38) * 3.51) * side, 0.151 * y, 0.113 * z))
      w.section(
        '裙甲 ' + side + ' ' + j + ' ' + k,
        b.at(),
        u.at + 0.454 + 0.523 * dice(seed + k + 149),
        vel,
        f.dir(0.12 * Math.sin(k + seed), 0.11 * side, 0.086 * Math.sin(67 * j + 57 * k)),
        0.863,
      )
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

// A broken aqueduct of projecting service bridges and armoured rails.
function causeway(w) {
  for (let i = -4; i <= 4; i++) {
    const f = w.frame(V(i * 9.354, -12.01, -29))
    const at = towerBreak + 0.081 + 0.173 * Math.abs(i) + 0.057 * dice(13 + i)
    w.section(
      '连桥 ' + i,
      f.at(),
      at,
      V(1.61 * i, 5.34 + 3.51 * dice(141 + i), 1.814 * Math.sin(515 * i + 94)),
      V(0.147 * Math.sin(2 * i), 0.177, -0.114 * i),
      0.621,
    )
    f.slab(0, 3.4, 0, 9.581, 29.681, 14.947, m.cut)
    f.slab(0, -11.726, 0, 8.781, 10.629, 10.413, m.deck)
    for (const s of pair) {
      f.slab(0, 0.12, 7.01 * s, 9.194, 32.196, 3.81, m.city)
      f.slab(0, -6.221, 9.474 * s, 9.107, 14.79, 1.979, i % 3 ? m.plate : m.enamel)
      f.slab(0, 9.748, 9.492 * s, 8.53, 8.06, 2.24, m.louvre)
      f.line([-4.733, -16.72, 6.57 * s], [4.734, -16.72, 6.57 * s], 1.61, m.pipe, true)
      f.line([-4.71, 18, 7.34 * s], [4.74, 18, 7.34 * s], 1.819, m.nickel, true)
      for (let j = -1; j <= 1; j++) {
        const x = j * 2.721
        f.slab(x, -16.13, 7.261 * s, 2.4, 4.186, 6.19, m.plate)
        f.box(x, -18.23, 7.238 * s, 1.41, 0.393, 3.011, m.well)
        f.box(x, -18.43, 7.891 * s, 0.848, 0.241, 0.218, m.amber)
        f.line([x, -16.89, 9.97 * s], [x, -6, 11.5 * s], 0.681, m.iron)
      }
    }
    f.slab(0, -17.606, 0, 7.412, 2.717, 6.431, m.city)
    for (let j = 0; j < 10; j++) f.box(0, -19.222, -2.72 + 0.543 * j, 6.771, 0.723, 0.228, m.nickel, true)
    if (i && !(i % 2)) w.mark(f.at(0, -19.23, 1.32), V(Math.sign(i) * 0.347, -1, 0.271), at + 0.013, 7.83)
  }
  // At y=-35 km the centre of this round pressure gate is the actual
  // first surface intersected by the incoming core, ahead of the bridge.
  const iris = w.frame(V(0, -30, -29), outward)
  w.section('气闸', iris.at(), towerBreak, V(0.378, 13.35, -2.28), V(0.134, 0.825, -0.615), 0.392)
  iris.tank(0, 0, 1.25, 12.413, 12.413, 7.5, m.cut)
  iris.lip(0, 0, 3.641, 16.862, 16.862, 2.914, m.nickel)
  iris.hoop(0, 0, 4.436, 10.486, 10.486, 1.621, m.copper)
  iris.hoop(0, 0, 5.218, 9.621, 9.621, 0.181, m.amber)
  w.mark(iris.at(0, 0, 5), V(0, -1, 0.05), towerBreak, 25.3)
  for (let i = 0; i < 24; i++) {
    const f = iris.sub(0, 0, 0, turn((i * tau) / 24))
    f.slab(9.073, 0, 1.75, 3.349, 1.633, 6.236, i % 3 ? m.plate : m.enamel)
    f.slab(7.516, 0, 5.017, 1.92, 1.41, 2.11, m.iron)
    f.box(7.51, 0, 6.021, 1.562, 0.749, 0.322, m.louvre)
  }
}

export function bastion() {
  const w = workshop()
  causeway(w)
  for (const side of pair) {
    pier(w, side)
    abutments(w, side)
  }
  guideway(w)
  return balance(w)
}
