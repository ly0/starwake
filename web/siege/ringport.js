import { balance } from './momentum.js'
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
function viaduct(w, f, i) {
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
      const key = j * 133 + 116 * s
      const x = 3.81 + 0.471 * j
      const b = f.sub(x, 0.183 * s, 0.531)
      w.section(
        '检修板 ' + s + '/' + j,
        b.at(),
        portBreak + 0.019 * j + 0.116 * dice(key),
        f.dir(
          0.317 + 0.751 * dice(key + 3),
          s * (0.291 + 0.951 * dice(key + 14)),
          0.571 + 1.553 * dice(key + 44),
        ),
        f.dir(s * (0.47 + 1.71 * dice(key + 75)), 0.49 * Math.sin(key), 0.767 * Math.cos(key)),
        0.096,
      )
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

function spindle(w) {
  const base = w.frame(V())
  const heights = [-7.48, -5.34, -3.985, -2.81, -1.39, 0, 1.56, 2.89, 4.13, 5.6, 7.27]
  const radii = [1.06, 1.49, 2.19, 2.877, 3.287, 3.518, 3.176, 2.66, 2.434, 2.068, 1.563]
  for (let i = 0; i < heights.length; i++) {
    const z = heights[i],
      r = radii[i]
    const h = ((heights[i + 1] ?? 9.1) - (heights[i - 1] ?? -9.7)) * 0.5
    const a = 0.213 + 2.39 * i
    const s = z < 0 ? -1 : 1
    const delay = Math.abs(z) * 0.126 + 0.146 * dice(273 + i)
    const axial = V(Math.sin(a) * 0.451, Math.cos(a) * 0.452, s * (0.937 + Math.abs(z) * 0.135))
    const twist = V(-0.173 * Math.cos(a), 0.125 * Math.sin(a), s * 0.216)
    const tip = i === 0 || i === 10
    if (tip) w.section('端盖 ' + i, V(0, 0, z), portBreak + delay, axial, twist, 0.388)
    // Joints are staggered between the pressure decks. In particular a
    // ruptured hub splits along its seams, never into a stack of washers.
    let unit
    for (let index = 0; index < 24; index++) {
      const k = (index + 15) % 24
      const f = w.frame(V(0, 0, z), turn(k * sector))
      const stops = i % 2 ? [0, 5, 13, 19, 24] : [0, 9, 15, 24]
      if (!tip && stops.includes(index)) {
        const next = stops[stops.indexOf(index) + 1]
        const key = 377 * i + 29 * k
        const arc = f.sub(0, 0, 0, turn(0.5 * (next - index - 1) * sector))
        const lag = i === 5 && next === 24 ? 0 : delay + 0.268 * dice(key + 81)
        const drift = arc.dir(
          0.859 + 0.662 * dice(key),
          0.51 * (dice(key + 31) - 0.5),
          s * 0.63 * (dice(key + 76) - 0.57),
        )
        const roll = arc.dir(
          0.531 * (dice(key + 337) - 0.5),
          0.473 * (dice(key + 137) - 0.5),
          0.412 * (dice(key + 58) - 0.5),
        )
        unit = w.section(
          '轴井 ' + i + (next === 24 ? '' : '/' + k),
          arc.at(r * 0.762),
          portBreak + lag,
          drift.add(axial),
          roll.add(twist),
          0.214 + 0.247 * dice(key + 33),
        )
      }
      f.arc(0.774 * r, 0, r * 0.309, h * 1.128, sector * 0.997, m.cut)
      f.arc(0.917 * r, 0.382 * h, r * 0.163, 0.121, sector * 0.996, m.iron)
      f.arc(0.914 * r, -0.419 * h, r * 0.132, 0.118, sector * 0.998, m.nickel)
      f.slab(0.639 * r, 0, 0.049, r * 0.173, r * 0.106, h * 1.184, k % 3 ? m.deck : m.copper)
      f.line([0.617 * r, 0.034 * r, h * 0.37], [0.614 * r, 0.168 * r, -0.373 * h], 0.071, m.pipe, true)
      if ((i === 5 || i === 9 || i === 2) && k === 14)
        w.mark(f.at(r * 0.984, 0, 0.279), f.dir(1, -0.261, s * 0.34), unit.at + 0.007, i === 5 ? 3.34 : 1.82)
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

export function ringPort() {
  const w = workshop()
  spindle(w)
  // Return leads, deck plating and the inner reactor surviving behind
  // the armoured belt become visible when it opens.
  for (let j = -3; j <= 3; j++) {
    const z = j * 1.654
    const f = w.frame(V(0, 0, z))
    const u = w.section(
      '堆芯 ' + j,
      f.at(),
      portBreak + 0.122 * Math.abs(j),
      V(0.129 * Math.cos(j), 0.18 * Math.sin(j), j * 0.623),
      V(j * 0.052, 0.361, j * 0.129),
      0.367,
    )
    f.tank(0, 0, 0, 1.51, 1.51, 1.81, m.cut)
    f.hoop(0, 0, 0.25, 1.661, 1.661, 0.618, m.louvre)
    for (let k = 0; k < 14; k++) {
      const b = f.sub(0, 0, 0, turn((k * tau) / 14))
      b.slab(0.814, 0, -0.147, 0.387, 0.21, 1.317, k % 3 ? m.iron : m.nickel)
      b.line([0.86, 0, 0.291], [0.696, 0, 1.44], 0.124, m.copper, true)
    }
    if (j === 0) w.mark(f.at(-0.84, 0, 0.01), V(-1, -0.6, 0.2), u.at + 0.043, 4.11)
  }
  for (let i = 0; i < 24; i++) {
    const f = w.frame(V(), turn(sector * i))
    const seed = dice(7819 + i * 211)
    const sign = i % 2 ? 1 : -1
    const crossed = Math.min(Math.abs(14 - i), 24 - Math.abs(14 - i))
    // The severed radial and a second stress wave travelling outwards
    // from the core release different quadrants at different times.
    const arrival = Math.min(0.078 + crossed * 0.208, 1.24 + 0.93 * dice(i + 182)) + 0.11 * seed
    const kick = f.dir(
      0.721 + 0.862 * seed,
      (dice(i + 941) - 0.5) * 1.773,
      sign * (0.218 + dice(18 + i) * 0.879),
    )
    const spin = f.dir(0.124 * sign, dice(i + 892) * 0.391 - 0.19, 0.155 * Math.sin(371 + i * 91))
    if (i % 2 === 0) {
      const u = w.section(
        '辐条 ' + i,
        f.at(6.43),
        portBreak + 0.228 + 0.641 * seed,
        kick.clone().multiplyScalar(0.89),
        spin,
        0.277,
      )
      if (i % 4 === 2) w.mark(f.at(8.903, 0, 1.13), f.dir(-0.36, -0.431, 1), u.at, 0.74)
      viaduct(w, f, i)
    }
    const skin = w.section('环段 ' + i, f.at(10.38), portBreak + arrival, kick, spin, 0.351)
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
    if (i % 4 === 0 || i === 14)
      w.mark(f.at(9.46, 0.871, 0.723), f.dir(-0.49, sign * 0.3, 1), skin.at + 0.012, 1.27 + 0.524 * seed)
    const block = w.section(
      '泊位 ' + i,
      f.at(11.44, 0, 0.154),
      skin.at + 0.19 + 0.187 * seed,
      kick.clone().add(f.dir(0.282, -sign * 0.249, sign * 0.327)),
      spin.clone().multiplyScalar(-1.431),
      0.354,
    )
    if (i % 6 === 1 || i % 6 === 4) refinery(f, i)
    else if (i % 4 === 3) radiators(f, i)
    else berth(f, i, seed)
    if (i % 6 === 1 || i === 16 || i === 14)
      w.mark(f.at(11.55, 0.603, 1.07), f.dir(0.833, 0.326, 0.879), block.at + 0.038, 1.81 + 0.792 * seed)
    // A lower, staggered maintenance tramway. Habitats are serviced by
    // physically continuous angled linkages, not suspended in empty space.
    const u = f.sub(0, 0, 0, turn(sector * 0.5))
    w.section(
      '回流带 ' + i,
      u.at(8.154, 0, -2.37),
      skin.at + 0.53,
      kick
        .clone()
        .multiplyScalar(0.79)
        .add(f.dir(0.1, 0.087, -0.51)),
      spin.clone().multiplyScalar(1.33),
      0.42,
    )
    u.arc(8.227, -2.37, 0.78, 0.627, sector * 0.992, m.city)
    u.arc(8.475, -2.797, 0.438, 0.181, sector * 0.994, m.plate)
    u.arc(7.788, -2.417, 0.189, 0.243, sector * 0.993, m.nickel)
    for (let s of both) {
      u.line([8.16, 0, -2.46], [9.747, s * 0.618, -0.85], 0.207, m.plate)
      u.line([8.52, s * 0.614, -2.47], [9.72, s * 0.846, -0.85], 0.109, m.pipe, true)
      u.slab(8.148, s * 0.352, -2.83, 0.761, 0.541, 0.36, m.louvre)
    }
  }
  return balance(w)
}
