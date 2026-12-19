// The outer breakwaters, armoured yards and transport machinery are
// fixed to local city coordinates. The docking survey stays in metres.
import { facades, broadside, crosswise, upright } from './facades.js'
import {
  loft,
  line,
  bow,
  keel,
  iron,
  plate,
  silver,
  china,
  clay,
  brass,
  copper,
  ice,
  day,
  warning,
  fire,
  white,
  glacier,
  amber,
} from './yardloft.js'

const ash = 0x3c4146,
  coal = 0x191c22,
  bronze = 0x71402b,
  red = 0x6e241c
const storm = 0x394857,
  zinc = 0x7a8592,
  navy = 0x1f3448,
  blue = 0x335574
const band = 0xefaa52,
  sun = 0xff6724

export function armour(yard, id) {
  const work = { ...loft(yard), ...facades(yard) }
  switch (id) {
    case 8:
      return manifold(work)
    case 9:
      return dryDock(work)
    case 10:
      return redoubt(work)
    case 17:
      return refrigerant(work)
    case 20:
      return caisson(work)
    case 21:
      return cableYard(work)
    case 23:
      return headland(work)
  }
}

// A hull-length gash between the overlapping glacis plates shelters the
// command bridge. Deflect the tips in three different planes.
function redoubt({ course, strip, windows, fascia, strut, lamp, spire, sweep }) {
  const slabs = [red, ash, keel, bronze, clay, iron, coal, bronze]
  const cast = (i, j) => (j % 4 === 0 ? 3 : j === 6)
  for (const s of [-1, 1]) {
    const leading = s > 0 ? 0 : 84
    for (let i = 0; i < 3; i++) {
      const k = 68 * i
      const q = (x, y, z, w, h) => [x * s, y + i * 37, z - k + leading, w, h, 0.51, 0.23]
      const sections = [
        q(-93, -246, 95, 151, 44),
        q(216, -286, 108, 189, 69),
        q(415, -225, 174, 224, 65),
        q(705 - k, -197, 260 - k * 0.29, 155, 52),
        q(834 - k, -242, 282 - k, 68, 32),
        q(859 - k, -261, 287 - k, 23, 24),
      ]
      const deck = course(
        broadside,
        s < 0 ? sections.reverse() : sections,
        (m, j) => (j === 4 ? [0x632d22, 0x7c3b30, ash][i] : slabs[j]),
        cast,
      )
      for (const [m, row] of deck.entries()) {
        const f = row[6]
        if (i === 0 && ((s === 1 && m < 3) || (s === -1 && m > 1))) {
          windows(f, [0.29, 0.04], [0.29, 0.91], 14, day, 0.02, true)
          strip(f, 0.73, 0.082, 0.042, 0.78, sun)
          for (const v of [0.035, 0.965]) {
            strut(row[4](0.03, v, 4), row[4](0.95, v, 4), 5, ash)
          }
          for (let j = 0; j < 8; j++) {
            const p = 0.159 + 0.081 * j
            const a = row[4](0.41, p, 2),
              b = row[4](0.85, p + 0.024, 3)
            strut(a, b, 3.3, bronze)
            lamp(a, j % 4 ? day : sun, 8)
          }
        }
        if (m === 3 || m === 0) {
          strip(row[7], 0.29, 0.12, 0.121, 0.63, fire)
          lamp(row[6](0.63, 0.24, 1), warning, 22, 0.9)
        }
      }
    }
    // Paired needles shielded by a cowl, with a narrow amber emitter.
    for (let j = 0; j < 2; j++) {
      const p = [s * (519 + j * 116), -157, 156 + leading]
      const q = [p[0] + s * (143 - 42 * j), -199, 429 - j * 23]
      spire(p, q, 47, j ? iron : clay, fire)
      const v = [q[0], q[1] + 29, q[2] + 44]
      strut(p, v, 5.7, zinc)
      lamp(v, warning, 17, 0.8)
    }
    const foot = [s * 286, 58, 347]
    spire(foot, [s * 341, 74, s === 1 ? 668 : 564], 52, copper, amber)
  }
  const spine = course(
    upright,
    [
      [-943, -163, -81, 48, 42, 0.18],
      [-741, -163, -114, 96, 92],
      [-567, -145, -71, 149, 125, 0.57],
      [-382, -134, -49, 179, 157, 0.47],
      [-219, -75, -99, 271, 214, 0.44],
      [-130, -29, -155, 386, 241, 0.53],
      [15, -52, -156, 326, 293, 0.67],
      [136, -72, -141, 244, 225, 0.26],
    ],
    (i, j) => (i === 4 ? keel : j % 2 ? ash : i % 2 ? red : bronze),
    (i, j) => (i === 4 || j === 2 || j === 6 ? true : 3),
  )
  fascia(spine[4][0], 0.052, 0.13, 0.88, 0.68)
  for (const j of [0, 2, 4, 6]) {
    for (let i = 0; i < 6; i++) {
      const f = spine[i][j]
      for (const u of [0.03, 0.86]) {
        strut(f(u, -0.012, 6), f(u, 1.012, 6), i > 2 ? 12 : 5, i % 3 ? ash : bronze)
        lamp(f(u, 0.58, 17), i % 4 ? sun : day, 12)
      }
      strip(f, 0.1, 0.14, 0.65, 0.018, fire)
      if (i === 3) windows(f, [0.18, 0.66], [0.84, 0.66], 19, amber)
    }
    for (let i = 1; i <= 3; i++) {
      const p = spine[3][j](i * 0.25, 0.51, 4)
      const q = [p[0] * 1.15, p[1] * 1.16, p[2] - 56 - 29 * i]
      sweep(line(p, q), 16, 9, i % 2 ? coal : iron, 1, { up: [1, 0, 0] })
      strut(q, [q[0], q[1], q[2] - 146], 6, iron)
    }
  }
  // The rear counterweight balances a projecting drill and the upper
  // sentry deck, leaving a sharp step in the side silhouette.
  const fin = course(
    crosswise,
    [
      [-69, -17, 15, 208, 186],
      [194, -64, 17, 261, 271],
      [411, -111, 14, 180, 202],
      [627, -219, 4, 137, 163],
      [762, -300, -24, 92, 74],
      [812, -329, -37, 31, 32],
    ],
    (i, j) => slabs[j],
    cast,
  )
  for (const f of fin) {
    strip(f[0], 0.74, 0.064, 0.041, 0.82, amber)
    windows(f[2], [0.29, 0.07], [0.29, 0.92], 16, fire, 0.033)
  }
}

// The cape has a narrow illuminated ravine running down the dark,
// split armour. The citadel is hung from two enclosing buttresses.
function headland({ course, strip, windows, strut, sweep, spire, lamp }) {
  for (const s of [-1, 1]) {
    const z = s > 0 ? 84 : 0
    const row = (t, x, y, w, h) => [t + z, s * x, y, w, h, 0.52, 0.31]
    const wall = course(
      upright,
      [
        row(-822, 107, -238, 39, 31),
        row(-691, 149, -276, 83, 79),
        row(-336, 247, -312, 137, 144),
        row(-137, 333, -354, 221, 181),
        row(135, 357, -284, 240, 173),
        row(263, 319, -246, 177, 148),
        row(313, 266, -190, 144, 78),
        row(432, 181, -73, 64, 51),
      ],
      (i, j) => (j % 2 ? storm : i === 4 ? blue : j === 0 ? 0x3e4759 : navy),
      (i, j) => (j === 0 || j === 4 ? 3 : j % 2 === 0),
    )
    for (const [i, row] of wall.entries()) {
      const f = row[s === 1 ? 7 : 1]
      for (let j = 0; j < 4; j++) {
        const u = 0.15 + 0.208 * j
        strut(f(u, -0.005, 6), f(u, 1.005, 6), j % 2 ? 7 : 4, coal)
        strip(f, u + 0.07, 0.03, 0.022, 0.918, i === 3 ? day : band)
      }
      windows(row[2], [0.27, 0.08], [0.27, 0.89], 14, white, 0.035)
      if (i === 1 || i === 3) {
        for (const u of [0.11, 0.86]) {
          const q = row[0](u, 0.29, 11)
          const p = row[0](u, 1, 12)
          sweep(line(q, p), 19, 7, storm, 2, { up: [1, 0, 0] })
          lamp(q, amber, 18)
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = s * (286 + 71 * i),
        y = -278 + i * 81
      const a = [x, y, 241],
        b = [x + s * 16, y + 63, 589 - 71 * i + z * 0.63]
      spire(a, b, 42, blue, ice)
      strut([x + 37, y, 294], [x + 14, y + 65, b[2] + 22], 5, iron)
    }
    const p = [237 * s, -222, -232],
      q = [716 * s, 34, -125]
    sweep(line(p, q), 92, 59, storm, 3, { windows: true })
    strut([135 * s, -274, -427], q, 18, copper)
  }
}

// A long fabrication slip, open across the top. One side has a bank
// of high dock cranes. The other carries the covered passenger pier.
function dryDock({ course, strip, fascia, windows, rail, strut, beacons, seam, lamp, sweep }) {
  const turn = (i, j) => (j % 4 === 0 ? 3 : j === 6 || j === 2)
  const deck = course(
    broadside,
    [
      [-936, -52, -104, 68, 43],
      [-729, -93, -84, 173, 81],
      [-532, -118, -109, 265, 119],
      [-105, -115, -106, 290, 152],
      [346, -153, -121, 289, 131],
      [622, -121, -73, 211, 71],
      [929, -108, -56, 91, 36],
    ],
    (i, j) => [coal, navy, zinc, iron, blue, plate, ash, navy][j],
    turn,
  )
  const covered = course(
    broadside,
    [
      [-726, -271, -88, 68, 54],
      [-507, -429, -58, 88, 102],
      [-274, -493, -33, 103, 114],
      [203, -486, -44, 101, 103],
      [572, -397, -76, 86, 89],
      [733, -235, -93, 60, 47],
    ],
    (i, j) => (j % 2 ? navy : j === 4 ? 0x768491 : storm),
    turn,
  )
  for (const [i, row] of covered.entries()) {
    windows(row[6], [0.79, 0.08], [0.79, 0.92], 21, ice, 0.019, true)
    strip(row[7], 0.45, 0.07, 0.09, 0.88, day)
    if (i === 2) fascia((u, v, h) => row[6](1 - v, u, h), 0.053, 0.19, 0.91, 0.44)
    for (const u of [0.09, 0.37, 0.73]) {
      const a = row[4](0.31, u, 6)
      const b = deck[i + 1][4](0.3, u, 14)
      const thru = rail(line(a, b), 11, 13, zinc, 6, day)
      beacons(thru, 0.08, 1.05, white, 2, 9)
    }
  }
  const railSet = rail(line([-758, 261, -9], [766, 219, -96]), 64, 56, zinc, 37, ice)
  seam(railSet, -1.01, -0.3, -1.01, 0.08, ice)
  for (const [i, x] of [-584, -365, 126, 534].entries()) {
    const z = i === 2 ? 565 : i === 3 ? 417 : 545
    const p = [x, 161, -38],
      q = [x + 31, 186, z]
    const pendulum = course(
      upright,
      [
        [-138, x, 124, 73, 97],
        [213, x - 26, 153, 53, 68],
        [z - 14, x + 23, 179, 29, 53],
        [z + 29, x + 41, 188, 32, 28],
      ],
      (i, j) => (j === 0 ? plate : blue),
      (i, j) => j % 4 !== 1,
    )
    strip(pendulum[1][0], 0.46, 0.09, 0.091, 0.83, ice)
    const tip = [q[0] + 29, -408, z - 26]
    const crane = rail(line([x + 44, 293, z - 7], tip), 27, 23, china, 19, day)
    beacons(crane, -0.78, 0.98, day, 2, 10, true)
    for (let j = 1; j < 16; j += 2) {
      strut(crane[j].at(0.3, 0.86), crane[j + 1].at(0.2, -1.38), 5, blue)
      lamp(crane[j].at(0.06, -1.19), j % 4 === 1 ? ice : white, 10)
    }
    for (const offset of [-11, 11]) {
      const drop = [tip[0] + offset, tip[1] + 11, z - 115 - 26 * i]
      strut(crane[18].at(0.14, 0), drop, 1.7, coal)
      strut(drop, [drop[0], drop[1], drop[2] - 22], 8, brass)
      lamp(drop, warning, 13)
    }
    strut(p, [x + 99, 253, 268], 19, iron)
    sweep(line(q, [x - 42, 37, z - 86]), 11, 14, storm, 2, { windows: true })
  }
}

// Vacuum transfer trunk. The offset inlet crowns the first cluster of
// cryostats; the pairs of return pipes disappear in the inner rack.
function manifold({ course, strip, windows, strut, rail, beacons, barrel, lamp }) {
  // The far bank has a stepped bank of radiator leaves. Each leaf
  // has a return pipe to the cold trunk below the tanks.
  for (let i = 0; i < 6; i++) {
    const x = 44 * i
    const foot = [x - 343, 366, -188]
    const tip = [x - 477, 718 + 16 * i, -422]
    const fin = rail(line(foot, tip), 16, 65, i % 4 ? blue : glacier, 13, ice, { up: [1, 0, 0] })
    strut(tip, [x - 223, 167, -446], 12, iron)
    beacons(fin, 0.68, 1.03, ice, 3, 7)
    if (i) strut(tip, [tip[0] - 44, tip[1] - 16, -422], 5, zinc)
  }
  const rows = course(
    broadside,
    [
      [-819, -296, 44, 47, 42],
      [-706, -343, 122, 92, 83],
      [-417, -464, 173, 123, 115],
      [-115, -528, 148, 151, 123],
      [62, -539, 121, 139, 94],
      [463, -487, 27, 103, 84],
      [659, -348, 18, 94, 69],
      [741, -198, 36, 46, 55],
    ],
    (i, j) => (j % 2 ? blue : i === 3 ? navy : j === 4 ? glacier : zinc),
    (i, j) => (j === 4 || j === 0 ? 3 : j === 6),
  )
  for (const [i, row] of rows.entries()) {
    windows(row[6], [0.18, 0.037], [0.18, 0.94], 11, ice, 0.055, true)
    strip(row[6], 0.68, 0.056, 0.056, 0.91, white)
    for (const v of [0.19, 0.33, 0.56, 0.72]) {
      strut(row[4](0.11, v, 4), row[4](0.93, v, 3), i % 2 ? 5 : 7, storm)
      lamp(row[4](0.3, v, 11), ice, 10)
    }
  }
  for (const s of [-1, 1]) {
    const p = [s * 564, -423, 124 - s * 21]
    const end = [s * 502, -298, 426 + s * 36]
    barrel(
      p,
      end,
      [
        [0, 77, storm],
        [0.25, 72, blue],
        [0.27, 81, silver],
        [0.44, 72, glacier],
        [0.49, 71, blue, true],
        [0.71, 67, navy],
        [0.86, 76, iron, true],
        [0.95, 63, plate],
        [1, 45, storm],
      ],
      20,
    )
    for (let j = 0; j < 3; j++) {
      const t = 26 * j
      const a = [s * 514, -376 - t, 341 - j * 25]
      const b = [s * 712, -138, 577 - j * 37]
      const q = [s * 389, 202 + t, 162]
      const lift = rail(bow(a, b, q), 12, 16, j === 1 ? glacier : blue, 34, ice)
      beacons(lift, 0.25, 1.04, ice, 3, 10, true)
    }
    for (let j = 0; j < 5; j++) {
      const x = s * (103 + j * 53)
      strut([x, -537, 154], [x, -461, -102], 14, blue)
      strut([x, -461, -99], [x, -221, -131], 17, zinc)
    }
  }
}

// A keel emerges from the split body of the ship under repair. A
// movable lift table hangs over the rib cage on the starboard side.
function caisson({ course, strip, windows, rail, strut, beacons, spire }) {
  const frame = course(
    broadside,
    [
      [-892, 43, -115, 69, 65],
      [-661, 64, -179, 141, 110],
      [-211, 97, -263, 206, 128],
      [331, 118, -218, 173, 152],
      [527, 72, -156, 186, 134],
      [741, -24, -54, 119, 92],
      [847, -66, 7, 49, 36],
    ],
    (i, j) => (j % 2 ? iron : j === 4 ? zinc : navy),
    (i, j) => (j % 4 === 0 ? 3 : j === 6),
  )
  for (const [i, row] of frame.entries()) {
    windows(row[6], [0.37, 0.09], [0.37, 0.88], 19, day, 0.032)
    strip(row[6], 0.82, 0.09, 0.026, 0.78, ice)
    if (i % 2) strut(row[4](0.21, 0.09, 0), row[4](0.21, 0.9, 13), 14, china)
  }
  const bridge = rail(line([-654, -376, 118], [572, -447, 153]), 45, 22, china, 45, ice)
  beacons(bridge, 0.2, 1.05, ice, 1, 11, true)
  for (let j = 0; j < 18; j++) {
    const f = bridge[4 + j * 2]
    strut(f.p, [f.p[0], -300, -39], 11, iron)
    strut(f.p, [f.p[0] + 32, -293, 10], 6, zinc)
  }
  for (let j = 0; j < 3; j++) {
    const x = 433 + j * 76
    spire([x, 22, -27], [x - 29, 51, 611 - j * 106], 64 - j * 9, plate, white)
  }
}

// On a cable slip an open gulf separates the anchor from the receiver.
function cableYard({ course, windows, strut, sweep, lamp }) {
  const head = course(
    upright,
    [
      [-713, -328, -43, 47, 62],
      [-493, -334, -41, 71, 92],
      [-203, -357, -16, 92, 107],
      [24, -384, 63, 173, 136],
      [317, -341, 93, 117, 92],
      [513, -256, 120, 86, 76],
      [611, -226, 37, 44, 53],
    ],
    (i, j) => (j === 4 || j === 0 ? ash : j % 2 ? bronze : iron),
    (i, j) => (j % 4 === 0 ? 3 : j === 2),
  )
  const ends = [
    [443, -315, 182],
    [323, -376, 18],
    [401, -319, -47],
  ]
  for (const [i, row] of head.entries()) {
    windows(row[0], [0.24, 0.13], [0.24, 0.93], 16, i % 2 ? ice : amber, 0.036)
    if (i === 1 || i === 2 || i === 5) continue
    const q = ends.pop()
    const a = row[2](0.19, 0.09, 0)
    const b = row[2](0.79, 0.89, 0)
    for (let j = 0; j < 4; j++) {
      const p = line(a, b)(j / 3)
      strut(p, q, 2.5, plate)
      lamp(p, day, 11)
    }
    sweep(line(q, [q[0] - 66, q[1] + 232, q[2] + 21]), 38, 42, blue, 4, { windows: true })
    lamp(q, warning, 19)
  }
}

// The three independent refrigerant circuits have unequal lengths.
// Each has a row of inset heat exchangers on the shadow side, an
// illuminated intake at its nose and a continuous access walk above.
function refrigerant({ course, strip, windows, strut, rail, lamp, runner, barrel, beacons }) {
  const green = 0x297e7e,
    mint = 0x99efd4,
    jacket = 0xc5d2cb
  const steel = [ash, plate, zinc, green, jacket, glacier, navy, coal]
  for (let j = 0; j < 3; j++) {
    const z = 264 - j * 249,
      y = -193 + j * 31
    const tail = -938 + Math.abs(j - 1) * 243
    const nose = 886 - 97 * j
    const unit = course(
      broadside,
      [
        [tail, y - 31, z + 38, 72, 39, 0.37],
        [tail + 61, y, z + 34, 132, 94, 0.62],
        [tail + 197, y - 14, z + 21, 165, 98, 0.31],
        [-164, y, z - 12, 195, 105, 0.43],
        [206, y, z - 43, 184, 107, 0.42],
        [389, y - 51, z - 58, 142, 104, 0.23],
        [nose - 127, y - 12, z - 97, 113, 85, 0.35],
        [nose - 32, y + 11, z - 149, 83, 76, 0.26],
        [nose, y + 29, z - 164, 73, 52, 0.18],
      ],
      (m, f) => (f === 4 && j === 1 ? blue : f === 6 && (m === 2 || m === 5) ? green : steel[f]),
      (m, f) => (f === 4 || f === 2 ? 3 : 0),
    )
    for (const [m, c] of unit.entries()) {
      const front = c[6]
      windows(front, [0.28, 0.08], [0.28, 0.95], 11, ice, 0.029, true)
      if (m !== 7) strip(front, 0.71, 0.07, 0.072, 0.88, m % 4 ? mint : day)
      if (m === 1 || m === 6) {
        strut(c[4](0.13, 0.17, 2), front(0.29, 0.17, 3), 7, glacier)
        lamp(c[5](0.72, 0.17, 5), white, 24, 0.54)
      }
      for (let i = 1; i <= 6; i++) {
        const h = i / 7
        strut(c[0](0.12, h, 6), c[0](0.85, h, 6), 3.6, iron)
        if (m === 7) strut(c[4](0.04, h, 3), c[4](0.96, h, 3), 4, plate)
        if (m === 2 || m === 4 || m === 5) {
          const root = c[2](0.46, h, 0)
          const p = [root[0] - 68, root[1] + 187, root[2] + 92]
          const n = rail(line(root, p), 11, 33, plate, 6, mint, { windows: false })
          beacons(n, 0, 1.05, mint, 2, 9)
        }
      }
    }
    const hub = [nose - 40, y + 30, z - 167]
    barrel(
      hub,
      [nose + 17, hub[1], hub[2]],
      [
        [0, 61, glacier],
        [0.45, 65, ash],
        [0.72, 65, plate],
        [0.83, 48, green, true],
        [1, 42, coal],
      ],
      18,
    )
    for (let a = 0; a < 8; a++) {
      const u = (a * Math.PI) / 4
      runner([nose + 21, hub[1] + 37 * Math.cos(u), hub[2] + 37 * Math.sin(u)], mint, 14, a / 8)
    }
    strut([tail + 139, y, z], [4, 59, z + 31], 45, ash)
    strut([nose - 149, y, z - 111], [0, 59, z - 191], 31, plate)
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = side * (379 + 42 * j),
        k = j * 9
      const foot = [x, -179, -244 - k]
      const tip = [x - 34, 199, -474 + k]
      const r = rail(line(foot, tip), 15, 59, j % 3 ? plate : glacier, 12, mint, { up: [1, 0, 0] })
      beacons(r, 0.26, -1.01, ice, 3, 8)
      strut(tip, [37, 99, -457], 11, ash)
    }
  }
}
