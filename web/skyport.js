// Lan Port. A narrow financial district sits to the west of the loading
// cut. The fast passenger apron, deep freight gallery and service keel
// run in different directions, with a view through the transfer levels.
import { facades, upright, broadside, crosswise } from './facades.js'
import { landingWorks } from './landingworks.js'
import { serviceBay } from './stationgauge.js'
import { loft, line, mix, keel, iron, plate, white, ice, day, warning } from './yardloft.js'

const zinc = 0x8896a0,
  carbon = 0x17232d,
  lead = 0x354554,
  cobalt = 0x2c5b78
const glass = 0x223847,
  stripe = 0xce7132,
  marine = 0x87e7ff,
  horizon = 0x435d6b

export function exchange(yard, gauge) {
  const { lamp } = yard
  const { rail, seam, beacons, sweep, flood, strut } = loft(yard)
  const { course, strip, fascia, windows } = facades(yard)
  const skin = (i, j) => (j % 4 === 0 ? 3 : j % 4 === 2)
  const lining = (i, j) => [keel, iron, lead, plate, horizon, iron, glass, lead][j]
  // The high-speed terminal projects past the city on two levels. A
  // deep overhang throws the cargo route into shadow.
  const viaduct = course(
    broadside,
    [
      [-928, 116, 9, 62, 51],
      [-820, 107, 61, 99, 114],
      [-638, 74, 92, 179, 172],
      [-389, 54, 89, 294, 221, 0.32],
      [-103, 31, 67, 342, 234, 0.43],
      [284, 51, 21, 263, 157, 0.36],
      [623, 99, 36, 198, 113],
      [862, 135, 72, 110, 79],
      [954, 157, 89, 58, 54],
    ],
    lining,
    skin,
  )
  for (let i = 1; i < 7; i++) {
    const face = viaduct[i][6]
    windows(face, [0.15, 0.12], [0.15, 0.86], 11, ice, 0.023, true)
    windows(viaduct[i][2], [0.71, 0.09], [0.71, 0.92], 15, day)
  }
  const ledge = course(
    broadside,
    [
      [-738, -54, 223, 76, 65],
      [-507, -88, 286, 179, 73],
      [-165, -119, 295, 241, 109],
      [114, -83, 303, 275, 115],
      [461, -24, 302, 202, 84],
      [712, 0, 292, 127, 63],
      [830, 24, 276, 80, 56],
      [866, 34, 270, 58, 39],
    ],
    (i, j) => [0x1a242b, carbon, iron, lead, i === 2 ? cobalt : lead, horizon, glass, carbon][j],
    skin,
  )
  for (let i = 0; i < 7; i++) {
    windows(ledge[i][6], [0.34, 0.03], [0.34, 0.94], 11, marine, 0.035)
    strip(ledge[i][6], 0.76, 0.026, 0.023, 0.93, day)
    for (const y of [0.02, 0.91]) strip(ledge[i][6], 0.14, y, 0.52, 0.013, day)
  }
  // Forward louvre plates and knife-like wave breaks are mostly opaque.
  // Leave separate strips of habitable decks between each major mass.
  for (const [x, y, z, end, drift, climb, w, d] of [
    [-801, -149, 17, -334, -254, -71, 93, 161],
    [-674, -292, 93, -276, -73, 1, 82, 88],
    [-438, -387, 77, 137, -58, 49, 101, 126],
    [-334, -471, 89, 87, -41, 62, 77, 105],
    [55, -442, 142, 787, 73, 64, 122, 99],
    [184, -462, 224, 752, 115, 60, 64, 57],
    [201, 302, -18, 745, 90, 46, 139, 139],
    [-722, 311, 45, -148, 296, -28, 141, 132],
  ]) {
    const s = (f, b, c) => [mix(x, end, f), y + f * drift, z + f * climb, w * b, d * c, 0.5, 0.23]
    const wing = course(
      broadside,
      [s(0, 0.46, 0.36), s(0.24, 0.93, 0.89), s(0.6, 1, 1), s(0.9, 0.86, 0.71), s(1, 0.63, 0.42)],
      (i, j) =>
        [carbon, lead, iron, horizon, i === 2 ? 0x516576 : lead, lead, i === 0 ? cobalt : iron, carbon][
          j
        ],
      (i, j) => (j === 4 || j === 6 ? 3 : j === 2),
    )
    for (const [i, row] of wing.entries()) {
      windows(row[7], [0.7, 0.056], [0.7, 0.94], i === 1 ? 15 : 7, day, 0.031)
      if (i === 0) {
        strip(row[4], 0.045, 0.34, 0.91, 0.063, marine)
        strip(row[4], 0.045, 0.43, 0.91, 0.021, marine)
      }
      if (i === 1) {
        for (let n = 0; n < 6; n++) {
          const u = 0.14 + 0.105 * n
          strut(row[4](0.15, u, 1), row[4](0.23, u + 0.038, 2), 4, lead)
          lamp(row[4](0.25, u + 0.038, 5), n % 3 ? white : ice, 9)
        }
        strut(row[6](0.47, 0.04, 2), row[6](0.47, 0.94, 2), 4, lead)
      }
    }
  }

  // The central exchange. East and west ends carry actual station names,
  // attached to inclined walls; a wide lift shaft punctures the upper deck.
  const hub = course(
    upright,
    [
      [256, -133, 22, 489, 246, 0.5, 0.47],
      [385, -114, 14, 483, 331, 0.4, 0.38],
      [427, -96, 13, 459, 347, 0.24, 0.4],
      [518, -95, 13, 453, 328, 0.26, 0.36],
      [540, -113, 19, 435, 313, 0.26, 0.3],
      [598, -136, 33, 394, 269, 0.39, 0.36],
    ],
    (i) => [carbon, horizon, lead, glass, lead][i],
    (i) => (i === 2 || i === 0 ? true : i === 3 || i === 4 ? 3 : false),
  )
  fascia(hub[2][0], 0.14, 0.15, 0.727, 0.727)
  fascia(hub[2][4], 0.135, 0.175, 0.742, 0.649)
  for (const j of [0, 2, 4, 6]) {
    windows(hub[1][j], [0.03, 0.54], [0.98, 0.54], 29, marine, 0.077, true)
    strip(hub[3][j], 0.013, 0.38, 0.95, 0.11, white)
    for (let i = 0; i < 19; i++) {
      const p = hub[1][j](0.045 + 0.05 * i, 0.2, 6)
      const q = hub[0][j](0.045 + 0.05 * i, 0.64, 4)
      strut(p, q, i % 4 ? 3.5 : 5, iron)
    }
  }
  // Free-standing office needles. The central stack is stepped back
  // twice. Wide glazed strips remain uninterrupted between full-height
  // firewalls. A change of setback changes the entire skyline.
  function tower(x, y, z, end, w, d, bias, flag) {
    w *= flag ? 0.88 : 0.69
    d *= flag ? 0.89 : 0.75
    const t = (f, k, g = k) => [mix(storey(z), end, f), x + f * bias, y, w * k, d * g, 0.23, 0.32]
    const a = [
      t(0, 1.15, 1.07),
      t(0.22, 1),
      t(0.27, 0.96, 1),
      t(0.64, 0.88, 0.88),
      t(0.69, 0.79),
      t(0.93, 0.76, 0.74),
      t(0.97, 0.64, 0.51),
      t(1, 0.58, 0.46),
    ]
    const block = course(
      upright,
      a,
      (i, j) => (i === 5 ? cobalt : j % 2 ? lead : i === 1 ? zinc : glass),
      (i, j) => (j % 2 ? 3 : i !== 1),
    )
    for (const j of [0, 2, 4, 6]) {
      for (const k of [0, 2, 4]) {
        const f = block[k][j]
        const frame = j % 4 ? plate : flag ? 0x677f92 : iron
        const n = flag ? 5 : 3
        for (let l = 0; l <= n; l++) {
          const s = l / n
          strut(f(s, 0, 1.5), f(s, 1, 1.5), l % n === 0 ? w * 0.072 : w * 0.027, frame)
        }
        if (flag || k === 2) {
          windows(f, [0.109, 0.05], [0.109, 0.95], flag ? 13 : 6, j % 4 ? day : marine, 0.045)
        }
      }
      strip(block[5][j], 0.023, 0.07, 0.91, 0.21, marine)
      lamp(block[5][j](0.17, 1, 2), marine, 14)
    }
    // Service fins and thick corner mullions run past the cap.
    for (const j of [1, 3, 5, 7]) {
      const x = j === 3 || j === 5
      const a = block[0][j](0.5, 0, 0)
      const b = block[4][j](0.5, x ? 0.92 : 0.57, 5)
      const c = flag ? lead : iron
      const support = sweep(line(a, b), w * 0.16, d * 0.19, c, 3, { up: [0, 1, 0], windows: true })
      if (j === 7 && flag) seam(support, -0.65, -1.04, -0.4, -1.04, marine)
      if (flag && x) {
        const p = block[6][j](0.5, 1, 7)
        const q = [p[0], p[1], p[2] + 19]
        sweep(line(b, q), w * 0.12, d * 0.11, c, 2, { up: [0, 1, 0] })
        lamp(q, day, 17)
      }
    }
    for (let i = 0; i < (flag ? 5 : 2); i++) {
      const p = block[6][0](0.13 + 0.165 * i, 1, 0)
      const q = [p[0], p[1], p[2] + (flag ? 24 : 14) + (i % 2 ? 22 : 0)]
      strut(p, q, i % 2 ? 1.8 : 1.1, zinc)
      lamp(q, warning, 13, 0.86)
    }
  }
  // Three open freight levels hang from the underside of the exchange.
  // Counterweights are offset to make the centre of the deck visible.
  for (const s of [-1, 1]) {
    const v = s > 0 ? 0 : 95
    const strake = course(
      crosswise,
      [
        [-617, -322 + v, -336 * s, 62, 44],
        [-509, -272 + v, -316 * s, 102, 81],
        [-260, -148 + v, -291 * s, 139, 127],
        [67, -120 + v, -262 * s, 212, 166],
        [465, -153 + v, -214 * s, 103, 106],
        [736, -183 + v, -183 * s, 49, 62],
      ],
      (i, j) => [carbon, iron, horizon, lead, cobalt, iron, glass, keel][j],
      skin,
    )
    for (const row of strake) {
      strip(row[0], 0.08, 0.07, 0.052, 0.86, s > 0 ? ice : day)
      windows(row[2], [0.64, 0.07], [0.64, 0.95], 12, marine, 0.021, true)
    }
    for (let i = 0; i < 7; i++) {
      const y = -564 + i * 63
      const p = [s * 336, y, -315 + v + i * 26]
      const q = [s * 459, y, -277 + v + i * 24]
      sweep(line(p, q), 24, 41, lead, 1, { windows: true })
      const end = [s * 459, y, -209 + v + i * 23]
      strut(q, end, 12, cobalt)
      lamp(end, day, 12)
    }
    const out = rail(line([s * 176, 331, -178], [s * 112, 819, -248]), 22, 24, lead, 9, ice)
    beacons(out, -0.6, 0.94, day, 1, 13, true)
    seam(out, 0.5, 0.98, 0.64, 0.98, ice)
    strut([s * 143, 492, -202], [s * 156, 424, -27], 14, horizon)
  }

  const tail = course(
    upright,
    [
      [-912, -141, 44, 28, 21],
      [-717, -107, 59, 68, 64],
      [-653, -91, 61, 93, 85],
      [-412, -89, 63, 123, 131],
      [-276, -64, 84, 217, 228],
      [-121, -69, 72, 287, 284],
      [12, -30, 41, 355, 292],
    ],
    lining,
    (i, j) => (j % 2 ? 3 : i % 3 !== 0),
  )
  for (const j of [0, 2, 4, 6]) {
    for (const [k, row] of tail.entries()) {
      const f = row[j]
      if (k > 1) windows(f, [0.33, 0.09], [0.33, 0.91], 11, marine, 0.032)
      if (k % 2 === 0) strip(f, 0.02, 0.92, 0.96, 0.019, day)
      for (const u of [0.1, 0.88]) strut(f(u, 0, 3), f(u, 1, 3), k > 2 ? 9 : 4, iron)
    }
    for (let i = 0; i < 9; i++) {
      const f = tail[4][j]
      const u = i * 0.105 + 0.07
      const p = f(u, 0.47, 7)
      const q = f(u, 0.07, 53 + (i % 3) * 22)
      const v = [q[0], q[1], q[2] - 42 - 51 * (i % 5)]
      sweep(line(p, q), 11, 13, i % 2 ? zinc : iron, 1, { up: [0, 1, 0] })
      sweep(line(q, v), 10, 11, i % 4 ? lead : iron, 1, { up: [0, 1, 0], windows: true })
      lamp(v, i % 4 ? day : warning, 14)
    }
    const p = tail[0][j](0.5, 0, 0)
    strut(p, [p[0], p[1], p[2] - 36], 2, plate)
    lamp([p[0], p[1], p[2] - 36], warning, 24)
  }
  // Set the working decks low, letting the exchange towers clear the
  // passenger levels. The three metre-based docks are fitted last.
  const storey = (z) => 0.78 * z - 177
  for (const layer of [yard.metal.pos, yard.light.pos, yard.points])
    for (let i = 2; i < layer.length; i += 3) layer[i] = storey(layer[i])
  for (const t of [
    [-319, -28, 518, 838, 76, 74, -13, true],
    [-398, 93, 510, 678, 68, 89, 4, true],
    [-245, 162, 531, 591, 48, 66, -6],
    [-464, -13, 459, 499, 63, 62, -16],
    [-431, -124, 495, 438, 43, 45, -8],
    [-361, -134, 536, 595, 35, 38, -8],
    [-248, -177, 475, 448, 43, 32, -4],
    [37, 242, 524, 519, 64, 47, 6, true],
    [172, 135, 477, 426, 45, 36, 12],
    [308, 33, 331, 382, 57, 64, 44],
    [478, -27, 289, 326, 39, 57, 38],
    [570, 24, 289, 197, 29, 37, 11],
    [-642, 27, 151, 373, 68, 65, -19, true],
    [-711, 73, 111, 223, 48, 49, -11],
    [-577, 152, 166, 253, 37, 48, 7],
    [-766, 168, 96, 143, 32, 51, -34],
  ])
    tower(...t)

  freightTransfer(yard, course)
  exchangeLane(yard, gauge)
  flood([-187, -398, 101], 362, marine, 1.4)
  flood([318, -454, 0], 469, ice, 1.3)
  flood([550, -369, -294], 245, day, 0.97)
  flood([-341, 196, 247], 417, white, 1.5)
}

// The entrance is a street between a signal gantry and the glass city.
// Dimensions below are in metres, independent of the station drawing.
function exchangeLane(yard, gauge) {
  const { bearing, lane, rib, stripe, cast } = landingWorks(yard, gauge)
  const { lamp } = yard
  const { strut, sweep, beacons, rail, seam } = loft(yard)
  const { depth } = serviceBay
  const bed = bearing(0)
  cast(
    bed,
    [
      [depth + 11420, -880, 3480, 0, 1671],
      [depth + 5760, 1170, 2240, 0, 583],
      [depth + 1731, -821, 2833, 0, 1128],
      [depth + 410, -3980, 4860, 0, 1685],
      [depth + 270, -4080, 4930, 0, 1755],
    ],
    (i, j) => (j === 0 ? glass : j % 2 ? cobalt : i === 1 ? iron : lead),
    true,
  )
  for (const side of [-1, 1]) {
    const p = bearing(side > 0 ? 0 : 180)
    for (const u of [-1, 1]) {
      const A = p(3384, u * 1853, depth + 926),
        B = p(6357, u * 2033, depth + 10552)
      const track = rail(line(A, B), 10, 11, horizon, 17, ice)
      beacons(track, 0.02, 0.99, ice, 2, 9, true)
      seam(track, -0.57, -1.02, -0.37, -1.02, white)
      strut(p(3421, u * 2442, depth + 504), p(4102, u * 950, depth + 9150), 9, lead)
      strut(p(3652, u * 3120, depth + 1660), p(3950, u * 922, depth + 5217), 7, zinc)
      const link = p(8161, u * 4288, depth + 11074)
      const pier = p(3358, u * 1873, depth + 1741)
      sweep(line(link, pier), 21, 15, iron, 3, { windows: true })
      strut(p(7161, u * 3694, depth + 8920), p(3460, u * 1748, depth + 6730), 11, carbon)
      strut(p(3358, u * 1138, depth + 2521), p(1694, 0, depth + 6730), 8, lead)
    }
    for (let i = 0; i < 4; i++) {
      rib(
        p,
        3604,
        4415,
        0,
        792,
        depth + 3761 + 1286 * i,
        depth + 5344 + 1286 * i,
        i % 2 ? horizon : cobalt,
        true,
      )
    }
  }
  rib(bed, -2251, 2583, 0, 741, depth, depth + 821, horizon, false, 'watch')
  for (let i = -3; i <= 3; i++) {
    if (!i) continue
    rib(bed, -3347, 4752, i * 1195, 379, depth + 104, depth + 931, i % 2 ? glass : iron, true)
    stripe(bed, -3127, 4483, i * 1195, 16, depth + 95, day)
  }
  for (const s of [-1, 1]) {
    const p = bearing(s > 0 ? 0 : 180)
    const d = s > 0 ? 5250 : 6110
    lane(p, d, 95 * s, 1471, marine, s)
    cast(
      p,
      [
        [depth + 5912, 3541, 4262, 0, 908],
        [depth + 845, 3483, 4835, 0, 2376],
        [depth - 380, 3448, 5112, 0, 2641],
        [d + 505, 3516, 4539, 294 * s, 2570],
        [d, 3784, 4473, 292 * s, 1781],
      ],
      (i, j) => (j % 2 ? cobalt : i % 2 ? plate : lead),
      true,
    )
    for (let i = -2; i <= 2; i++) {
      const v = i * 1011 + 241 * s
      const z = d + 516 * i * i
      rib(p, 3320, 3977, v, 291, z, depth + 1061, i % 2 ? keel : iron, true)
      stripe(p, 3370, 3900, v, 46, z - 8, i === 0 ? day : marine)
      lamp(p(3540, v, z - 22), ice, 21)
    }
  }
}

function freightTransfer(yard, course) {
  const { lamp } = yard
  const { sweep, rail, beacons, seam, strut } = loft(yard)
  const { strip, windows } = facades(yard)
  // Cargo booms reach past the main boulevard in staggered pairs.
  for (const s of [-1, 1]) {
    const shift = s > 0 ? 0 : 106
    const tilt = s > 0 ? 0 : 51
    const tip = (d, x, z, w, h) => [d + shift, z + tilt, s * x, h, w, 0.35, 0.35]
    const run = course(
      crosswise,
      [
        tip(-913, 256, -123, 32, 29),
        tip(-851, 245, -111, 64, 48),
        tip(-728, 219, -77, 86, 76),
        tip(-584, 208, -23, 104, 75),
        tip(-404, 257, 1, 81, 116),
        tip(-207, 268, 67, 55, 68),
      ],
      (i, j) => [carbon, lead, s > 0 ? horizon : lead, iron, cobalt, lead, glass, carbon][j],
      (i, j) => (j % 4 === 2 ? 3 : j === 0 || j === 4),
    )
    for (const [k, row] of run.entries()) {
      windows(row[0], [0.09, 0.71], [0.92, 0.71], 14, day, 0.035)
      for (const j of [2, 6]) {
        strip(row[j], 0.061, 0.05, 0.023, 0.89, marine)
        if (k === 1 || k === 2) {
          const a = row[j](0.8, 0.009, 4)
          const b = row[j](0.8, 0.967, 4)
          strut(a, b, 11, keel)
          strut(row[j](0.744, 0.009, 17), row[j](0.744, 0.967, 17), 3, plate)
        }
      }
      for (const u of [0.21, 0.77]) {
        const p = row[4](u, 0.043, 11)
        const q = row[4](u, 0.96, 11)
        strut(p, q, 11, zinc)
        lamp(p, k === 0 ? warning : white, 21)
      }
    }
    for (let i = 0; i < 8; i++) {
      const p = [s * (251 - 9 * i), shift - 824 + i * 38, tilt - 133 + 14 * i]
      const q = [s * (256 - 10 * i), p[1] - 32, p[2] - 128 + i * 6]
      const r = [s * (163 - 10 * i), q[1], q[2] - 41]
      sweep(line(p, q), 12, 19, lead, 1, { up: [1, 0, 0], windows: true })
      strut(q, r, 13, i === 0 || i === 7 ? stripe : iron)
      lamp(r, i === 0 || i === 7 ? warning : day, 17)
    }
    const walkway = rail(line([s * 261, -263, 49], [s * 166, 17, 386]), 21, 28, lead, 13, ice, {
      up: [1, 0, 0],
    })
    beacons(walkway, 0.88, 0.93, day, 1, 9, true)
    seam(walkway, -0.26, -1.02, -0.06, -1.02, ice)
    // Two thin lines of commuter lifts flank the main power duct.
    for (let i = 0; i < 4; i++) {
      const p = [s * (201 + 18 * i), -206, 204]
      const q = [s * (157 + 18 * i), -116, 314 + 31 * i]
      strut(p, q, 7, iron)
      lamp(q, marine, 11)
    }
  }
}
