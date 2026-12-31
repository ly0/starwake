import { pipelines } from './couplers.js'
import { fracture } from './momentum.js'
import { V, dice, portBreak } from './course.js'
import { workshop, finish as m, turn, X, Y, tau } from './foundry.js'

const sector = tau / 24
const both = [-1, 1]
const along = turn(Math.PI / 2, Y)
const across = turn(Math.PI / 2, X)
const grey = [m.plate, m.iron, m.enamel, m.plate, m.nickel, m.deck, m.ceramic, m.plate]

// Each berth has two pressure decks separated by an open approach slot.
// The blue lanes are recessed inside the throat. Only the corner beacons
// and the docking bars are continuously lit.
function berth(f, i, seed) {
  const cargo = i % 3 === 0
  const depth = cargo ? 1.43 : 0.98
  f.slab(10.79, 0, 0.02, 0.81, 2.49, 1.54, m.city)
  f.slab(11.434, -0.513, 0.713, 0.882, 0.341, 0.081, m.number + ((i + 23) % 24), false, turn(Math.PI))
  f.slab(11.544, 0.568, 0.711, 1.038, 0.229, 0.067, m.warning)
  f.slab(11.204, 0, 0.045, 0.12, 1.98, 0.66, m.well)
  f.box(11.27, 0, 0.23, 0.017, 1.42, 0.032, m.amber)
  for (const s of both) {
    f.slab(11.39, s * 1.027, -0.047, 1.29, 0.33, 1.48, m.deck)
    f.slab(11.58, s * 0.934, -0.052, depth, 0.19, 1.31, m.iron)
    f.box(11.84, s * 0.844, 0.283, 0.57, 0.014, 0.025, m.ice)
    f.slab(11.36, 0, 0.548 * s, depth + 0.96, 2.16, 0.274, s > 0 ? m.plate : m.deck)
    f.slab(11.76, 0, 0.395 * s, depth, 1.72, 0.082, m.carbon)
    for (let k = 0; k < 9; k++) {
      const x = 11.35 + k * 0.119
      f.box(x, s * 0.76, -0.334, 0.062, 0.013, 0.016, k % 3 ? m.ice : m.amber, true)
      f.box(x, s * 0.99, 0.54, 0.043, 0.48, 0.34, m.nickel, true)
    }
    // Rail truss and cranes, proud of the lip and supported at both ends.
    if (cargo) {
      const t = f.sub(11.58, s * 1.086, -0.32)
      t.slab(1.36, 0, 0, 3.31, 0.16, 0.27, m.deck)
      t.slab(2.92, 0, 0.04, 0.41, 0.31, 0.37, m.safety)
      t.box(3.121, 0, 0.072, 0.04, 0.18, 0.029, m.red)
      t.line([0, 0, 0.77], [2.58, 0, 0.08], 0.071, m.nickel)
      t.line([0.4, 0, 0.663], [0.4, 0, 0], 0.05, m.iron)
      for (let k = 0; k < 12; k++) t.box(0.42 + 0.205 * k, 0, 0.156, 0.028, 0.186, 0.08, m.plate, true)
    }
  }
  const aft = f.sub(10.13, 0, -1.217)
  for (let j = -2; j < 3; j++) {
    aft.slab(0, 0.48 * j, -0.12, 1.36, 0.45, 0.64, m.iron)
    aft.tank(0.57, 0.48 * j, -0.06, 0.36, 0.36, 1.06, j === -2 ? m.safety : m.nickel, false, along)
    aft.box(0, 0.48 * j, -0.43, 0.9, 0.21, 0.062, m.louvre, true)
  }
  const corner = seed < 0.5 ? -1 : 1
  f.slab(11.007, 0.69 * corner, 0.924, 0.754, 0.548, 0.56, m.city)
  f.slab(11.08, 0.69 * corner, 1.24, 0.668, 0.381, 0.079, m.enamel)
  f.line([11, 0.69 * corner, 1.24], [11, 0.69 * corner, 1.62], 0.022, m.nickel, false, true)
}

// Sheet radiator cassettes, their coolant mains and feed manifolds.
function radiators(f, i) {
  const span = 1.09 + 0.53 * dice(3435 + i)
  f.slab(11.34, 0, 0.21, 1.51, 2.37, 1.53, m.louvre)
  f.slab(11.96, 0, 0.46, 0.69, 2.18, 1.234, m.plate)
  f.box(12.322, 0, 0.54, 0.13, 2.02, 0.47, m.well)
  for (let j = 0; j < 12; j++) {
    const side = (j - 5.5) * 0.167
    f.slab(11.92 + span * 0.5, side, 0.36, span + 0.71, 0.076, 1.26, m.carbon, false, turn(0.36, Y))
    f.box(
      12.04 + span * 0.5,
      side,
      0.119,
      span + 0.63,
      0.086,
      0.057,
      j % 4 ? m.iron : m.copper,
      true,
      turn(0.36, Y),
    )
  }
  for (const s of both) {
    f.line([10.6, s * 1.046, 1.12], [12.35, s * 1.046, 1.12], 0.161, m.pipe, true)
    f.line([12.36, s * 1.046, 1.12], [12.96, s * 1.046, -0.11], 0.149, m.pipe, true)
    f.line([12.96, s * 1.046, -0.11], [11.74, s * 1.046, -0.47], 0.128, m.pipe, true)
  }
}

// Asymmetric refineries give the rim a recognisable skyline in silhouette.
function refinery(f, i) {
  f.slab(10.928, 0, 0.28, 1.922, 2.39, 2.119, m.deck)
  for (let j = -1; j <= 1; j++) {
    const h = 1.1 + dice(1632 + 37 * i + 5 * j) * 1.6
    const x = 11.503 - 0.13 * Math.abs(j)
    f.tank(x, 0.69 * j, 1.18, 0.609, 0.609, 1.31, j ? m.nickel : m.safety)
    for (const s of both) f.round(x, 0.69 * j, 1.21 + 0.379 * s, 0.663, 0.663, 0.085, m.iron)
    f.slab(10.64, 0.701 * j, 1.26 + 0.38 * h, 0.7, 0.67, h, m.city)
    f.slab(10.58, 0.701 * j, 1.25 + 0.851 * h, 0.592, 0.566, 0.26, m.ceramic)
    f.box(10.442, 0.701 * j, 1.46 + 0.85 * h, 0.157, 0.373, 0.27, m.deck)
    f.line([10.442, 0.701 * j, 1.55 + 0.85 * h], [10.442, 0.701 * j, 1.36 + 1.52 * h], 0.043, m.nickel)
    for (let k = 0; k < 7; k++)
      f.box(10.25, 0.701 * j, 1.37 + h * k * 0.108, 0.152, 0.61, 0.047, m.plate, true)
  }
  f.slab(11.918, 0, 0.292, 0.173, 1.883, 0.83, m.well)
  for (let k = 0; k < 11; k++)
    f.box(12.07, 0, -0.121 + 0.078 * k, 0.24, 1.713, 0.031, m.iron, true, turn(0.37, Y))
}

// The near girder is a transfer spine. The rest carry a staggering of
// tension trusses and return pipes, leaving real gaps all the way through.
function viaduct(w, f, i, covers) {
  const wide = i % 4 === 2
  f.slab(6.506, 0, -0.084, 7.08, wide ? 0.846 : 0.46, 0.67, m.cut)
  f.slab(6.293, 0, 0.283, 6.667, wide ? 0.87 : 0.56, 0.356, m.deck)
  for (const s of both) {
    const track = s * (wide ? 0.47 : 0.3)
    f.line([2.38, track, 0.41], [9.84, track, 0.41], 0.139, m.pipe, true)
    f.line([2.38, track, -0.85], [9.84, track, -0.85], 0.152, m.iron)
    f.line([2.71, track + 0.018, 0.528], [9.92, track + 0.018, 0.528], 0.032, m.copper, true, true)
    for (let j = 0; j < 15; j++) {
      const x = 2.76 + j * 0.475
      f.line([x, track, j % 2 ? 0.39 : -0.85], [x + 0.475, track, j % 2 ? -0.85 : 0.39], 0.055, m.nickel)
      f.box(x, track, 0.459, 0.076, 0.215, 0.185, m.iron, true)
    }
    if (wide) {
      f.line([3.98, s * 0.521, -0.28], [9.54, s * 2.04, -0.39], 0.154, m.plate)
      f.line([6.9, s * 1.31, -0.353], [9.54, s * 1.813, 0.84], 0.093, m.plate)
      f.line([4.8, s * 0.456, 0.28], [9.46, s * 2.041, 0.17], 0.07, m.pipe, true)
    }
  }
  if (!wide) return
  for (let j = 0; j < 12; j++) {
    const x = 3.81 + 0.471 * j
    if (i !== 14) f.slab(x, 0, 0.53, 0.434, 0.733, 0.163, j % 3 ? m.plate : m.enamel)
    else f.slab(x, 0, 0.501, 0.426, 0.718, 0.087, m.cut)
    f.slab(x, 0, -0.647, 0.36, 0.551, 0.65, m.louvre)
    if (i !== 14) {
      f.box(x, 0, 0.619, 0.319, 0.36, 0.017, m.well, true)
      for (let k = -1; k <= 1; k++) f.box(x + k * 0.107, 0, 0.643, 0.026, 0.361, 0.04, m.nickel, true)
      if (j % 4 === 1) f.box(x, 0.299, 0.618, 0.137, 0.027, 0.012, m.amber)
    }
  }
  f.slab(8.918, 0, 0.381, 1.211, 1.927, 0.875, m.city)
  f.slab(8.946, 0, 0.88, 0.87, 1.35, 0.191, m.plate)
  f.slab(8.903, 0, 1.041, 0.379, 1.09, 0.23, m.enamel)
  f.slab(8.91, 0, 1.174, 0.912, 0.332, 0.051, m.number + ((i + 23) % 24), false, turn(Math.PI * 0.5))
  for (const s of both) f.slab(8.969, s * 0.796, 0.829, 0.756, 0.162, 0.043, m.warning, false, turn(Math.PI))
  for (const s of both) {
    const scaffold = f.sub(6.071, 0.536 * s, 0.445)
    scaffold.box(0, 0, -0.209, 5.812, 0.183, 0.092, m.deck)
    for (let k = 0; k < 4; k++)
      scaffold.line(
        [-2.83, 0.067 * s, 0.082 * k - 0.19],
        [2.83, 0.067 * s, 0.082 * k - 0.19],
        0.026,
        k === 1 ? m.copper : m.pipe,
        true,
        true,
      )
    for (let j = 0; j < 23; j++) {
      const x = -2.792 + 0.257 * j
      scaffold.slab(x, 0.046 * s, -0.108, 0.039, 0.181, 0.488, m.plate, true)
      scaffold.box(x, 0.012 * s, 0.127, 0.066, 0.109, 0.042, j % 6 ? m.iron : m.safety, true)
      scaffold.line([x, 0.041 * s, -0.197], [x + 0.219, 0.041 * s, 0.084], 0.014, m.nickel, false, true)
    }
    // The track under the cutter has two separately anchored cover
    // leaves per service hatch. Their broken fasteners are exposed.
    if (i !== 14) continue
    for (let j = 0; j < 11; j++) {
      const x = 3.81 + 0.471 * j
      const b = f.sub(x, 0.183 * s, 0.531)
      covers.push({ side: s, j, part: w.section('检修板 ' + s + '/' + j) })
      b.slab(0, 0, 0, 0.449, 0.361, 0.174, j % 3 ? m.plate : m.enamel)
      b.slab(0, -0.039 * s, 0.079, 0.391, 0.24, 0.027, m.iron)
      b.slab(0.027, 0.11 * s, 0.087, 0.28, 0.06, 0.043, m.louvre)
      for (let k = 0; k < 9; k++) {
        const dx = 0.041 * k - 0.161
        b.box(dx, -0.048 * s, 0.096, 0.014, 0.181, 0.021, k % 5 ? m.plate : m.nickel, true)
        b.box(dx, 0.161 * s, 0.091, 0.022, 0.056, 0.017, m.deck, true)
      }
      if (!(j % 3)) b.box(0, 0.136 * s, 0.116, 0.126, 0.021, 0.024, m.amber)
    }
  }
}

function spindle(w, levels) {
  const base = w.frame(V())
  const heights = [-7.48, -5.34, -3.985, -2.81, -1.39, 0, 1.56, 2.89, 4.13, 5.6, 7.27]
  const radii = [1.06, 1.49, 2.19, 2.877, 3.287, 3.518, 3.176, 2.66, 2.434, 2.068, 1.563]
  for (let i = 0; i < heights.length; i++) {
    const z = heights[i],
      r = radii[i]
    const h = ((heights[i + 1] ?? 9.1) - (heights[i - 1] ?? -9.7)) * 0.5
    const s = z < 0 ? -1 : 1
    const tip = i === 0 || i === 10
    const row = (levels[i] = [])
    if (tip) row.push(w.section('端盖 ' + i))
    // The circumferential joints are staggered between decks.
    for (let index = 0; index < 24; index++) {
      const k = (index + 15) % 24
      const f = w.frame(V(0, 0, z), turn(k * sector))
      const stops = i % 2 ? [0, 5, 13, 19, 24] : [0, 9, 15, 24]
      if (!tip && stops.includes(index)) {
        const next = stops[stops.indexOf(index) + 1]
        row.push(w.section('轴井 ' + i + (next === 24 ? '' : '/' + k)))
      }
      f.arc(0.774 * r, 0, r * 0.309, h * 1.128, sector * 0.997, m.cut)
      f.arc(0.917 * r, 0.382 * h, r * 0.163, 0.121, sector * 0.996, m.iron)
      f.arc(0.914 * r, -0.419 * h, r * 0.132, 0.118, sector * 0.998, m.nickel)
      f.slab(0.639 * r, 0, 0.049, r * 0.173, r * 0.106, h * 1.184, k % 3 ? m.deck : m.copper)
      f.line([0.617 * r, 0.034 * r, h * 0.37], [0.614 * r, 0.168 * r, -0.373 * h], 0.071, m.pipe, true)
      const stock = grey[(i + Math.floor(k * 0.5)) % 8]
      if (i === 8 && k % 4 === 2)
        f.slab(
          r * 1.03,
          0,
          -0.117,
          0.476,
          0.201,
          0.289,
          m.number + ((k + 23) % 24),
          false,
          along.clone().multiply(turn(Math.PI * 0.5)),
        )
      f.arc(0.902 * r, 0, r * 0.144, h * 0.81, 0.2515, (i + k) % 5 === 1 ? m.louvre : m.city)
      f.arc(0.972 * r, 0.185 * h, r * 0.068, h * 0.282, 0.2428, stock)
      if (k % 3 === 1 && i % 2) f.arc(0.968 * r, -0.14 * h, r * 0.064, h * 0.084, 0.18, m.amber)
      const span = r * 0.162
      f.slab(
        0.991 * r,
        -span * 0.665,
        -0.033,
        span * 0.674,
        span * 0.35,
        h * 0.976,
        k % 6 ? m.plate : m.safety,
      )
      if (k % 6 === 0 && i !== 0) f.tank(1.046 * r, 0, 0.055, span * 0.72, span * 0.72, h * 0.98, m.pipe)
      else {
        for (let side of both)
          f.box(0.991 * r, 0.21 * span * side, -0.207 * h, 0.052, 0.086 * span, h * 0.285, m.nickel, true)
      }
      for (let j = 0; j < 6; j++)
        f.box(
          0.964 * r,
          -span * 0.36 + 0.156 * span * j,
          -0.353 * h,
          0.211,
          0.088 * span,
          0.099,
          m.iron,
          true,
        )
    }
    if (i === 7) {
      const gun = w.frame(V(0, 0, z), turn(14 * sector)).sub(2.24, 0, 0, turn(1.116, Y))
      gun.tank(0, 0, 0.638, 1.36, 1.36, 1.679, m.deck)
      gun.lip(0, 0, 1.14, 1.817, 1.817, 0.649, m.nickel)
      gun.tank(0, 0, 1.488, 0.712, 0.712, 1.021, m.copper)
      for (let j = 0; j < 8; j++) {
        const node = gun.sub(0, 0, 0, turn((j * tau) / 8))
        node.slab(0.633, 0, 1.347, 0.234, 0.213, 1.394, m.plate)
        node.box(0.561, 0, 1.826, 0.138, 0.141, 0.462, m.arc)
        gun.hoop(0, 0, 0.4 + 0.093 * j, 1.588, 1.588, 0.049, m.iron)
      }
      gun.lip(0, 0, 1.943, 0.88, 0.88, 0.278, m.iron)
      gun.round(0, 0, 2.012, 0.319, 0.319, 0.191, m.arc)
      w.anode = gun.at(0, 0, 2.1075)
    }
    if (i === 10 || !i) {
      base.lip(0, 0, z + s * 0.525 * h, r * 1.72, r * 1.72, 0.561, m.enamel)
      base.hoop(0, 0, z + s * 0.698 * h, r * 1.404, r * 1.404, 0.044, m.amber)
      for (let k = 0; k < 20; k++) {
        const f = w.frame(V(0, 0, z), turn((k * tau) / 20))
        const length = 0.59 + 2.86 * dice(319 + k * 184 + i)
        f.slab(r * 0.784, 0, s * 0.924, 0.327, 0.267, 1.16, m.deck)
        f.slab(r * 0.787, 0, s * (1.18 + length * 0.5), 0.178, 0.133, length, m.city)
        f.line([r * 0.787, 0, s * 1.33], [r * 0.787, 0, s * (1.33 + length * 1.349)], 0.036, m.plate)
        if (k % 3 === 0) f.box(r * 0.787, 0, s * (1.348 + length * 1.344), 0.044, 0.047, 0.064, m.red)
      }
    }
  }
}

// These are the opposing faces of a load joint. The broken ends are
// normally hidden under the joint cover. Both halves carry their own
// shear keys, cable tails and torn coolant tubes when they separate.
function flange(f, side, seed) {
  const rack = f.sub(0, 0, 0, turn(side * sector * 0.5))
  for (let k = 0; k < 10; k++) {
    const z = (k - 4.5) * 0.173
    const node = rack.sub(10.087, -side * 0.068, z)
    const nick = dice(seed + k)
    node.slab(-0.032, 0, 0, 1.264, 0.127, 0.163, m.deck)
    node.line([-0.451, 0.074 * side, -0.051], [0.39, 0.074 * side, 0.046], 0.061, m.cut)
    node.box(-0.432, 0.057 * side, 0, 0.148, 0.067, 0.122, m.copper)
    node.box(0.463, 0.057 * side, 0.01, 0.169, 0.043, 0.121, m.iron)
    if (k % 2 === Number(side > 0)) {
      node.line(
        [-0.17, 0, 0],
        [-0.163 + 0.071 * nick, side * (0.126 + 0.21 * nick), 0.024],
        0.049,
        m.pipe,
        true,
      )
      node.line([0.18, 0, 0], [0.249, side * (0.168 + 0.113 * nick), -0.027], 0.039, m.cut, true)
    }
  }
}

function bearing(f, j) {
  const sign = j === 0 ? 1 : -1
  for (let i = 0; i < 48; i++) {
    const u = f.sub(0, 0, 0.825 * sign, turn((tau * i) / 48))
    const d = dice(i * 59 + 111)
    u.slab(1.195, 0, -0.173 * sign, 0.794, 0.129, 0.393, m.deck)
    u.slab(1.31, 0, 0.014 * sign, 0.621, 0.117, 0.137, m.cut)
    u.line([1.532, 0, -0.46 * sign], [1.61, 0, 0.046 * sign], 0.084, m.copper, true)
    u.line([1.056, 0, -0.19 * sign], [1.121, 0, (0.084 + 0.31 * d) * sign], 0.043, m.iron, true)
    if (j === i % 2) {
      u.line([1.724, 0, -0.556 * sign], [1.718, 0.041, 0.022 * sign], 0.078, m.pipe, true)
      u.line(
        [1.718, 0.041, 0.022 * sign],
        [1.701 - 0.154 * d, 0.073, (0.194 + 0.381 * d) * sign],
        0.047,
        m.cut,
        true,
      )
    }
  }
}
export function ringPort() {
  const w = workshop()
  const levels = [],
    covers = [],
    core = [],
    rim = []
  w.hub = { levels, covers, core, rim }
  spindle(w, levels)
  // Return leads, deck plating and the inner reactor surviving behind
  // the armoured belt become visible when it opens.
  for (let j = -3; j <= 3; j++) {
    const z = j * 1.654
    const f = w.frame(V(0, 0, z))
    core[j + 3] = w.section('堆芯 ' + j)
    if (j === 0 || j === 1) bearing(f, j)
    f.tank(0, 0, 0, 1.51, 1.51, 1.81, m.cut)
    f.hoop(0, 0, 0.25, 1.661, 1.661, 0.618, m.louvre)
    for (let k = 0; k < 14; k++) {
      const b = f.sub(0, 0, 0, turn((k * tau) / 14))
      b.slab(0.814, 0, -0.147, 0.387, 0.21, 1.317, k % 3 ? m.iron : m.nickel)
      b.line([0.86, 0, 0.291], [0.696, 0, 1.44], 0.124, m.copper, true)
    }
  }
  for (let i = 0; i < 24; i++) {
    const f = w.frame(V(), turn(sector * i))
    const seed = dice(7819 + i * 211)
    const bay = (rim[i] = {})
    if (i % 2 === 0) {
      bay.spoke = w.section('辐条 ' + i)
      viaduct(w, f, i, covers)
    }
    bay.ring = w.section('环段 ' + i)
    if (i >= 12 && i <= 16) for (const side of both) flange(f, side, i * 579)
    f.arc(10.147, 0, 1.329, 1.887, sector * 0.999, m.cut)
    f.arc(9.471, 0.135, 0.425, 1.224, sector * 0.991, m.city)
    f.arc(9.149, -0.843, 0.297, 0.25, sector * 0.99, m.nickel)
    f.arc(10.228, -1.043, 1.83, 0.292, sector * 0.992, m.deck)
    f.arc(10.364, 0.947, 1.28, 0.204, sector * 0.996, m.plate)
    // Longitudinal cable trays and saddles around the inside edge.
    for (let k = 0; k < 4; k++)
      f.arc(9.236, 0.424 - 0.186 * k, 0.118, 0.068, 0.261, k === 2 ? m.pipe : m.iron, true)
    for (let j = -2; j <= 2; j++) {
      const p = f.sub(0, 0, 0, turn(j * sector * 0.2))
      p.slab(9.519, 0, 0.035, 0.729, 0.146, 1.7, m.iron)
      p.line([9.043, 0, -0.92], [9.751, 0, -1.24], 0.09, m.plate)
      p.slab(10.124, 0, 1.008, 1.17, 0.451, 0.173, grey[(i * 3 + j + 11) % 8])
      p.slab(10.428, 0, 1.126, 0.48, 0.381, 0.17, m.louvre, true)
      p.box(9.997, 0, 1.092, 0.244, 0.241, 0.023, m.well, true)
      for (let q = 0; q < 5; q++) p.box(9.902 + q * 0.045, 0, 1.109, 0.013, 0.268, 0.027, m.nickel, true)
    }
    bay.dock = w.section('泊位 ' + i)
    if (i % 6 === 1 || i % 6 === 4) refinery(f, i)
    else if (i % 4 === 3) radiators(f, i)
    else berth(f, i, seed)
    // A lower, staggered maintenance tramway. Habitats are serviced by
    // physically continuous angled linkages, not suspended in empty space.
    const u = f.sub(0, 0, 0, turn(sector * 0.5))
    bay.rail = w.section('回流带 ' + i)
    u.arc(8.227, -2.37, 0.78, 0.627, sector * 0.992, m.city)
    u.arc(8.475, -2.797, 0.438, 0.181, sector * 0.994, m.plate)
    u.arc(7.788, -2.417, 0.189, 0.243, sector * 0.993, m.nickel)
    for (let s of both) {
      u.line([8.16, 0, -2.46], [9.747, s * 0.618, -0.85], 0.207, m.plate)
      u.line([8.52, s * 0.614, -2.47], [9.72, s * 0.846, -0.85], 0.109, m.pipe, true)
      u.slab(8.148, s * 0.352, -2.83, 0.761, 0.541, 0.36, m.louvre)
    }
  }
  return w
}

// A cut from the berth to the hub severs only the feed through bay 14.
// The axial pressure bulkhead takes the first load. The tear runs back
// along the damaged conduit, then round the rim. Distances are km and
// speeds are effective stress-front speeds, including joint compliance.
export function severRing(w, cut) {
  const { levels, covers, core, rim } = w.hub
  const { release, vent, solve } = fracture(w, portBreak)
  const path = new Map()
  for (const h of cut.contacts) {
    const hits = path.get(h.part) || []
    hits.push(h)
    path.set(h.part, hits)
  }
  const hit = cut.ray(portBreak).h
  const broken = w.sections[hit.part]
  const at = (p) => portBreak + p.distanceTo(hit.point) / 3.74
  const radial = w.frame(V(), turn(14 * sector))
  const point = radial.at,
    dir = radial.dir
  const { spoke, ring, dock } = rim[14]
  const crown = [broken, ...levels.slice(6).flat(), ...core.slice(4)]
  // A blowout at the thrust bearing lifts the whole upper drum. The
  // opposite rim and the intact eleven load paths share the recoil.
  release(crown, core[3], point(1.34, 0, 0.81), dir(0.048, -0.11, 1), portBreak, 2.73, 1.06)
  for (const part of crown) part.at = at(part.center) + 0.17
  vent(broken, hit.point, hit.normal, portBreak, 1.89, true)
  const bearingPoint = point(1.61, 0, 0.831)
  vent(core[3], bearingPoint, dir(1, -0.24, 0.11), at(bearingPoint) + 0.86, 1.13)
  vent(core[4], point(1.61, 0, 0.839), dir(0.93, 0.31, -0.12), at(bearingPoint) + 2.99, 1.319)
  vent(levels[6][0], point(2.98, 0.49, 1.16), dir(0.94, 0.12, 0.41), at(point(3, 0.49, 1.16)) + 0.31, 0.46)
  vent(
    levels[4][2],
    point(3.12, -0.43, -1.17),
    dir(1, -0.3, -0.48),
    at(point(3.12, -0.43, -1.17)) + 0.61,
    0.57,
  )
  // Only hatch leaves actually scored by the sweep lose their bolts.
  const web = [spoke]
  for (const { part, side, j } of covers) {
    const contacts = path.get(part.id)
    if (!contacts) {
      web.push(part)
      continue
    }
    const x = 3.81 + 0.471 * j
    const joint = point(x, 0.247 * side, 0.476)
    const start = at(joint) + 0.085
    const normal = dir(0.029, 0.28 * side, 1)
    const spent = 0.00156 + 0.000112 * Math.min(contacts.length, 16)
    release(part, spoke, joint, normal, start, 0.217, spent)
    if (j === 1 || j === 4 || j === 7) {
      const h = contacts[Math.floor(contacts.length * 0.5)]
      vent(part, h.point, h.normal, start, 0.21, true)
    }
  }
  const clamp = point(9.43, 0, 0.042)
  const arrival = at(clamp)
  // The busted feed truss folds below the ring. Its uncut panels and
  // equipment cabin remain attached, even after the last clamp parts.
  release(web, ring, point(8.64, -0.08, -0.19), dir(-0.034, 0.09, -1), arrival + 0.13, 1.348, 0.204)
  for (const part of web) part.at = at(part.center) + 0.12
  vent(spoke, point(8.903, 0, 1.13), dir(-0.31, 0.17, 1), arrival - 0.07, 0.69)
  vent(spoke, point(5.98, -0.31, -0.837), dir(0.13, -0.25, -1), at(point(5.98, -0.31, -0.837)) + 0.61, 0.48)
  // Saddle bolts part first. The dock pulls away with the rim, then
  // tears free from it with the rotation accumulated up to that instant.
  const left = rim[13],
    right = rim[15]
  const saddle = release(
    [ring, dock],
    right.ring,
    point(9.94, 0.59, 0.23),
    dir(1, 0.038, 0.397),
    arrival + 0.62,
    1.93,
    0.593,
  )
  vent(ring, point(9.72, 0.91, 0.92), dir(0.12, 0.17, 1), saddle.at, 0.726)
  vent(ring, point(9.57, -1.08, -0.93), dir(-0.38, -0.29, -1), saddle.at + 0.318, 0.573)
  const rail = release(
    [left.rail, rim[14].rail],
    left.ring,
    point(9.388, -0.9, -1.24),
    dir(-0.032, -0.24, -1),
    arrival + 0.35,
    1.44,
    0.108,
  )
  vent(left.rail, point(8.27, -1.09, -2.71), dir(0.32, -0.081, -1), rail.at + 0.083, 0.443)
  const lock = release(
    dock,
    ring,
    point(10.561, -0.18, 0.02),
    dir(1, -0.127, -0.191),
    saddle.at + 1.72,
    1.41,
    0.167,
  )
  vent(dock, point(11.55, 0.603, 0.58), dir(0.718, 0.24, 0.48), lock.at + 0.03, 0.82)
  for (const side of both) {
    const i = 14 + side
    const bay = w.frame(V(), turn(i * sector))
    const seam = bay.at(10.12, -side * 1.201, 0.69)
    const t = arrival + 0.89 + (10.12 * sector) / 3.48 + (side > 0 ? 0.38 : 0)
    const peel = release(
      [rim[i].ring, rim[i].dock],
      rim[i + side].ring,
      bay.at(10.31, side * 0.81, 0.07),
      bay.dir(0.42, 0, side),
      t,
      2.65,
      0.171,
    )
    vent(rim[i].ring, seam, bay.dir(0.16, -side * 0.35, 1), peel.at, 0.531)
    rim[i].dock.at = peel.at + 0.53
  }
  solve()
  const connect = pipelines(w)
  for (const side of both) {
    connect(
      spoke,
      point(8.81, 0.483 * side, 0.946),
      ring,
      point(9.89, 0.611 * side, 1.131),
      dir(0, 0, 1),
      0.106,
      side > 0 ? 0.612 : 0,
    )
    connect(
      ring,
      point(10.18, 0.926 * side, 1.036),
      dock,
      point(11.31, 0.96 * side, 0.62),
      dir(0, 0, 1),
      0.113,
      side < 0 ? 0.67 : 0,
    )
    const edge = w.frame(V(), turn((14 + 0.5 * side) * sector))
    connect(
      ring,
      edge.at(9.761, -0.433 * side, 1.14),
      rim[14 + side].ring,
      edge.at(9.761, 0.446 * side, 1.14),
      dir(0, 0, 1),
      0.076,
      side > 0 ? 0.498 : 0,
    )
  }
  return w
}
