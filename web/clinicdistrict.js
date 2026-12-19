// White Hart University Hospital, main campus. The transfer hall connects
// two wards to a sheltered side quay below the public concourse.
import { city, enamelDistrict as porcelain, faceQuay } from './civicworks.js'
import { broadside, upright } from './facades.js'
import { cladding } from './cladding.js'
import { bow, iron, day, white } from './yardloft.js'

const { pale, frame, dark, seam: night, roof, gilt, glass, warm, cold } = porcelain
const chalk = 0xe0dacc
const shadow = 0x596376

export function campus(yard) {
  const { lamp } = yard
  const { course, strip, strut, beacons, rail, seam, flood, streets, highrise, sign } = city(yard)
  // Narrow service strips wrap the long sides. Return faces remain the
  // thickness of the actual armour, including on the underslung blocks.
  function gallery(rows, tilt = 0) {
    for (const [index, row] of rows.entries()) {
      for (const j of [0, 2, 4, 6]) {
        const wall = row[j]
        const tint = (index + j + tilt) % 3 ? warm : cold
        for (let i = 0; i < 9; i++) {
          const t = (i + 0.21) / 9
          if (i % 4 === 1) strip(wall, 0.716, t, 0.196, 0.014, tint)
          lamp(wall(0.12, t, 1.361), i % 4 ? warm : white, 6.8)
        }
      }
    }
  }
  // Thick stratified lower city. The lift shaft opens to the outside
  // between inpatient piers. Its bottom levels contain the tank farm.
  const pier = course(
    upright,
    [
      [-817, 149, 62, 48, 62, 0.55],
      [-693, 139, 55, 86, 103, 0.43],
      [-472, 131, 31, 148, 174, 0.52],
      [-371, 83, 17, 247, 218, 0.42],
      [-296, 76, 12, 249, 224, 0.36],
      [-226, 38, 19, 321, 257, 0.4],
      [-62, 40, 18, 334, 292, 0.437],
      [122, 10, 28, 285, 271, 0.379],
      [217, 21, 28, 175, 139, 0.433],
    ],
    (i, j) => (j % 2 ? shadow : i === 3 || i === 5 ? night : glass),
    (i, j) => (j % 2 ? 3 : true),
  )
  gallery(pier)
  const shaft = cladding(
    yard,
    [
      [-841, 138, 92, 17, 26],
      [-746, 156, 90, 78, 79],
      [-568, 182, 77, 125, 158],
      [-361, 140, 62, 232, 214],
      [-72, 72, 57, 361, 303],
      [93, 75, 63, 337, 298],
      [195, 94, 67, 199, 166],
    ],
    upright,
  )
  shaft.core(dark, 24, 26)
  const lips = [0.026, 0.124, 0.372, 0.408, 0.469, 0.751, 0.978]
  shaft.clad(lips, -39, 78, [gilt, frame, chalk, roof, shadow], 1, 9, 12)
  shaft.clad(lips, 105, 148, [frame, shadow, pale, gilt, frame], 2, 5, 7)
  shaft.clad(lips, 172, 214, [chalk, pale, gilt], 1, 5, 6)
  shaft.clad(lips, 293, 317, [gilt, pale, frame, roof], 1, 6, 5)
  shaft.windows(0.14, 0.86, 318, 339, 31, night, cold, 7)
  shaft.pin(0.081, 0.911, 102, 2.71, gilt, 10)
  for (const a of [32, 86, 94, 125, 164, 183, 210, 267, 326]) {
    const f = rail((t) => shaft.at(0.068 + 0.694 * t, a, 11), 6.11, 7.4, dark, 23, cold)
    seam(f, 1.02, -0.347, 1.02, 0.067, gilt)
    beacons(f, 0.547, 1.05, warm, 2, 7)
    for (const u of [0.182, 0.267, 0.451, 0.515, 0.694]) {
      const p = shaft.at(u, a)
      const q = shaft.at(u, a, 23)
      strut(p, q, 11, frame)
      lamp(q, day, 7.1)
    }
  }
  const undercity = [
    [-61, -159, -325, -322, 28, 29],
    [8, -204, -284, -288, 33, 30],
    [59, -211, -284, -245, 16, 19],
    [214, -156, -177, -287, 29, 23],
    [248, -184, -211, -150, 17, 14],
    [372, -49, 52, -297, 23, 28],
    [412, -54, 51, -236, 18, 17],
    [395, 77, 59, -282, 15, 29],
    [390, 109, 58, -198, 31, 42],
    [151, 281, -208, -306, 41, 31],
    [199, 252, -208, -249, 29, 23],
    [93, 248, -244, -217, 35, 31],
  ]
  for (const [k, [x, y, z, h, a, b]] of undercity.entries()) highrise(x, y, z, h, a, b, k % 4)

  // Deep twin tramways at the front of the lower city.
  for (const [i, y] of [-121, -184].entries()) {
    const x = i ? 103 : 63
    const to = (t) => [x - 88 * t, y - 146 * t, -603 + 817 * t]
    const q = rail(to, 11, 15, dark, 25, warm)
    beacons(q, -0.741, 1.04, cold, 2, 12)
    seam(q, 0.41, 1.03, 0.69, 1.03, gilt)
  }
  highrise(132, 68, -723, -226, 26, 32, 2)
  highrise(191, 81, -557, -212, 27, 39, 1)
  highrise(35, 22, -394, -249, 42, 62, 2)
  // Cantilevered lower berth, with blocks of apartments above a deep
  // lit trench. The concourse sits between a dark return and a clean lip.
  function podium(x, y, z, l, w, h, u = 1) {
    const cuts = [
      [-1, 0.093, 0.085, 0.161],
      [-0.876, 0.139, 0.664, 0.722],
      [-0.68, 0.068, 0.857, 0.94],
      [-0.179, 0, 0.992, 0.984],
      [0.324, -0.068, 1, 1],
      [0.77, -0.011, 0.816, 0.818],
      [0.935, 0.112, 0.562, 0.397],
      [1, 0.271, 0.086, 0.127],
    ]
    const section = (rise, expand, thickness, reach = 1) =>
      cuts.map(([t, b, e, k]) => [
        x + t * l * reach,
        y + b * w * u,
        z + rise + (1 - k) * h * 0.091,
        w * e * expand,
        k * thickness,
        0.394,
      ])
    course(
      broadside,
      section(-0.03 * h, 0.94, 0.833 * h),
      (i, j) => (j % 2 ? dark : night),
      (i, j) => j === 6 || j === 2,
    )
    for (const s of [-1, 1]) {
      const a = course(broadside, section(s * 0.743 * h, 1, 0.112 * h), (i, j) =>
        j === 6 || j === 2 ? gilt : j % 2 ? roof : frame,
      )
      for (const row of a) for (const j of [2, 6]) strip(row[j], 0.511, 0.018, 0.126, 0.966, warm)
    }
    const row = course(
      broadside,
      section(0, 0.985, 0.549 * h),
      (i, j) => (j % 2 ? shadow : j === 2 || j === 6 ? glass : frame),
      (i, j) => j === 2 || j === 6,
    )
    for (const [i, r] of row.entries())
      for (const j of [2, 6]) {
        for (const height of [0.163, 0.766]) {
          strip(r[j], height, 0.03, 0.038, 0.94, i % 2 ? cold : warm)
          for (let k = 0; k < 11; k++) lamp(r[j](height, k / 11, 2), k % 3 ? warm : white, 5)
        }
        for (let k = 0; k < 6; k++)
          strut(r[j](0, k / 6, 2), r[j](1, k / 6, 2), k % 3 ? 1.13 : 2.56, k % 3 ? frame : gilt)
      }
    const ledge = course(broadside, section(0.836 * h, 1.023, h * 0.126), (i, j) =>
      j === 4 ? shadow : j % 2 ? chalk : frame,
    )
    for (const wall of ledge) strip(wall[6], 0.643, 0.06, 0.113, 0.897, warm)
    // A thin porcelain shield shelters the front of the concourse only.
    const bottom = cladding(
      yard,
      cuts.map(([t, b, e, k]) => [x + t * l, y + b * w * u, z - 0.469 * h, e * w, k * h * 0.612]),
    )
    bottom.core(shadow, 25, 21 + 1)
    bottom.clad(
      [0, 0.214, 0.326, 0.667, 0.874, 1],
      172,
      303,
      [pale, frame, chalk, frame, pale],
      1,
      6,
      10,
    )
    bottom.pin(0.075, 0.941, 178, 3, gilt, 7)
    bottom.windows(0.09, 0.925, 239, 257, 21, dark, warm)
  }
  podium(-319, -47, -226, 604, 168, 61)
  streets(-537, -99, -173, 407, 181, 174, 20, 5)
  streets(-516, -111, -284, 407, 154, -112, 19, 5)
  highrise(-609, -91, -259, -186, 34, 28, 1)
  highrise(-627, -19, -228, -173, 23, 18, 0)
  highrise(-381, -102, -269, -157, 29, 51, 3)
  highrise(-544, 28, -189, 324, 45, 29, 3)
  highrise(-684, -78, -197, 172, 32, 26, 2)
  // Main medical campus. The roof is a public square, not a sealed bubble.
  podium(135, -23, 57, 787, 352, 74)
  // Hangers on the undersides of the two piers carry the return tracks
  // and emergency power plant down to the lower wards.
  streets(526, -64, -3, 378, 152, -115, 16, 5)
  streets(-432, 54, -7, 213, 117, -92, 10, 4)
  const beams = [
    [
      [-834, -54, -227],
      [-648, -31, -313],
      [-259, -37, -387],
    ],
    [
      [-772, -104, -218],
      [-563, -63, -271],
      [-217, -101, -335],
    ],
    [
      [812, -21, 47],
      [602, -42, -114],
      [177, -67, -251],
    ],
    [
      [761, 83, 42],
      [624, 56, -64],
      [208, 138, -132],
    ],
    [
      [607, -143, 39],
      [487, -176, -65],
      [196, -126, -248],
    ],
  ]
  for (const [i, control] of beams.entries()) {
    const path = bow(...control)
    const row = rail(path, 13 + (i % 2) * 5, 14, frame, 30, warm)
    seam(row, 0.381, 1.01, 0.743, 1.01, gilt)
    beacons(row, 0.851, 1.014, warm, 2, 11, true)
    for (const t of [0.074, 0.181, 0.277, 0.373, 0.474, 0.611, 0.73]) {
      const q = path(t)
      strut(q, [q[0], q[1], i < 2 ? -220 : 43], 4.2, dark)
    }
  }
  streets(-53, -278, 116, 616, 89, 218, 29, 5)
  streets(583, -113, 112, 367, 184, 196, 18, 7)
  streets(31, 219, 114, 657, 143, 203, 26, 6)
  highrise(363, -221, 107, 216, 41, 39, 2)
  highrise(466, -164, 108, 188, 26, 27, 1)
  highrise(591, -163, 111, 103, 18, 17, 4)
  highrise(698, -52, 103, 124, 21, 24, 2)
  highrise(547, 113, 103, 291, 44, 47, 0)
  // Tall central lift bank, with open sides under the hospital proper.
  const transit = course(
    upright,
    [
      [69, -16, 0, 206, 181, 0.421],
      [208, -36, 0, 158, 139, 0.418],
      [252, -39, 0, 139, 126, 0.369],
      [373, -104, -3, 135, 113, 0.351],
      [489, -120, 4, 166, 134, 0.312],
      [584, -90, 0, 196, 149, 0.307],
    ],
    (i, j) => (j % 2 ? (i === 1 ? gilt : shadow) : glass),
    (i, j) => !(j % 2) && i !== 1,
  )
  gallery(transit)
  // Parallel access piers.
  const access = course(
    broadside,
    [
      [-447, 0, 581, 51, 16],
      [-346, 0, 618, 109, 27],
      [-228, 0, 612, 147, 37],
      [99, 0, 617, 135, 34],
      [314, 0, 604, 115, 41],
      [410, 0, 612, 83, 19],
    ],
    (i, j) => (j % 2 ? shadow : j === 6 || j === 2 ? glass : dark),
    (i, j) => j === 2 || j === 6,
  )
  for (const wall of access)
    for (const j of [2, 6]) {
      const at = wall[j]
      for (const k of [0.216, 0.274, 0.68, 0.834])
        strip(at, k, 0.013, 0.009, 0.965, k > 0.3 ? warm : cold)
      for (let i = 0; i < 17; i++) {
        const t = (i + 0.5) / 17
        strut(at(0.023, t, 0), at(0.952, t, 0), 0.81, i % 4 ? dark : frame)
        lamp(at(0.523, t, 2), i % 7 ? warm : cold, 6.2)
      }
    }
  for (const [x, y, base, h, a, b, style] of [
    [224, 247, 126, 574, 68, 54, 1],
    [298, 155, 118, 508, 37, 38, 0],
    [-154, 248, 129, 652, 53, 48, 2],
    [253, 248, 121, 598, 30, 34, 0],
    [-348, 111, 119, 643, 49, 66, 2],
    [-392, 159, 115, 391, 21, 26, 1],
    [-291, 178, 123, 713, 47, 42, 0],
    [-119, 217, 201, 622, 32, 27, 1],
    [-249, -202, 115, 301, 28, 43, 3],
    [3, -209, 111, 229, 22, 29, 4],
    [-143, -233, 119, 212, 31, 26, 0],
    [109, -145, 112, 364, 23, 21, 1],
    [117, 19, 113, 368, 31, 39, 3],
    [138, -9, 81, 361, 43, 36, 0],
    [285, -87, 116, 392, 56, 56, 0],
    [347, 5, 104, 363, 23, 23, 1],
  ])
    highrise(x, y, base, h, a, b, style)
  streets(-37, -215, 122, 409, 54, 297, 26, 3)
  streets(-274, 196, 561, 154, 121, 265, 11, 6)
  streets(331, 5, 592, 99, 258, 145, 6, 16)
  const tower = cladding(
    yard,
    [
      [166, 63, 247, 176, 139],
      [344, 105, 273, 158, 133],
      [521, 159, 261, 122, 114],
      [667, 168, 243, 81, 93],
      [785, 133, 186, 69, 51],
      [863, 91, 174, 41, 32],
      [931, 72, 157, 5, 7],
    ],
    upright,
  )
  tower.core(dark, 31, 32)
  const seams = [0, 0.128, 0.272, 0.506, 0.69, 0.772, 0.916, 1]
  tower.clad(seams, 11, 152, [gilt, chalk, pale, pale], 1, 7, 15)
  tower.clad(seams, 183, 256, [chalk, frame, pale], 1, 8, 8)
  tower.clad(seams, 261, 299, [gilt, roof, gilt], 2, 6, 6)
  tower.windows(0.07, 0.88, 305, 352, 32, glass, warm, 5)
  tower.windows(0.09, 0.961, 153, 179, 29, glass, cold, 7)
  tower.pin(0.159, 0.936, 259, 3, gilt, 8)
  // Narrow inhabited bridges across the light wells. Short vertical
  // struts and insulated lines carry the pressure seals to the end piers.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 1 : -1
    const base = s * 136
    for (const [i, z] of [466, 539, 589].entries()) {
      const l = i === 0 ? -371 : i === 1 ? -542 : -388
      const r = i === 0 ? 312 : i === 1 ? 395 : 454
      const run = (t) => [
        l + (r - l) * t,
        base + s * (5 + 36 * Math.sin(Math.PI * t)),
        z - 14 * Math.sin(3 * t) + 9 * side * t,
      ]
      const q = rail(
        run,
        i === 0 ? 6 : 11,
        i === 1 ? 12 : 7,
        i === 1 ? shadow : frame,
        25,
        i === 1 ? warm : cold,
      )
      beacons(q, -0.85, 1.013, warm, 2, 9, true)
      seam(q, -1.013, -0.27, -1.013, 0.01, gilt)
      for (const k of [0.19, 0.57, 0.71, 0.86]) {
        const [x, y, z0] = run(k)
        strut([x, y, z0], [x * 0.812, s * 115, 623], 4.21, dark)
      }
    }
  }
  for (const [x, y, z, h, a, b, i] of [
    [-536, -85, 56, 552, 34, 42, 1],
    [-486, -136, 92, 453, 23, 28, 0],
    [-461, -161, 105, 371, 19, 24, 3],
    [-561, -19, 47, 408, 16, 26, 4],
    [443, 31, 74, 534, 23, 29, 1],
    [403, -76, 117, 497, 27, 53, 0],
    [373, -144, 117, 582, 26, 29, 4],
    [442, -155, 113, 368, 21, 17, 2],
    [-23, 228, 184, 651, 24, 29, 0],
    [-111, 284, 158, 544, 21, 32, 3],
  ])
    highrise(x, y, z, h, a, b, i)
  // The upper ambulatory and the patient transport line.
  for (const s of [-1, 1]) {
    const route = (t) => [-413 + 768 * t, s * (157 + 24 * Math.sin(6 * t)), 617 + 14 * Math.sin(4 * t)]
    const under = rail(route, 10, 9, roof, 30, warm)
    beacons(under, 0.75, 1.013, cold, 2, 9, true)
    const steelwork = (t) => [
      -333 + 645 * t,
      s * (157 + 17 * Math.sin(4 * t)),
      653 - 5 * Math.cos(6 * t),
    ]
    const main = rail(steelwork, 16, 8, dark, 35, warm)
    seam(main, 0.19, 1.03, 0.398, 1.03, cold)
    for (let k = 0; k < 21; k++) {
      const a = steelwork(k / 20)
      const b = route(0.085 + k * 0.042)
      strut(a, b, k % 3 ? 1.7 : 4.4, k % 3 ? frame : gilt)
      lamp(a, white, 7.3)
    }
  }
  // Secondary receiving bays set back from the city rim.
  for (const j of [-1, 1]) {
    const start = j < 0 ? -413 : 298
    const path = (t) => [start + 331 * t, -287 - Math.sin(t * Math.PI) * 51, 67 + 31 * j * t]
    const f = rail(path, 17, 11, dark, 22, cold)
    beacons(f, 0.418, 1.013, cold, 2, 12)
    seam(f, 0.431, 1.013, 0.816, 1.013, gilt)
    for (let k = 0; k < 6; k++)
      strut(path(k / 5), [start + (331 * k) / 5, -197, 69 + (31 * j * k) / 5], 6.4, frame)
  }
  // Enclosed patient delivery below the main hospital. Offset platforms
  // give the outer edge its own skyline, carried by the transverse hall.
  const hall = course(
    broadside,
    [
      [-481, -364, 19, 46, 35, 0.4],
      [-396, -407, 29, 143, 79, 0.5],
      [-289, -432, 19, 199, 134, 0.38],
      [-147, -457, 9, 183, 137, 0.38],
      [111, -458, 19, 201, 141, 0.33],
      [287, -435, 16, 226, 107, 0.49],
      [377, -418, 24, 194, 94, 0.48],
      [471, -379, 17, 117, 75, 0.38],
      [536, -314, 41, 41, 23, 0.4],
    ],
    (i, j) => (j % 2 ? shadow : j === 2 || j === 6 ? glass : dark),
    (i, j) => j === 2 || j === 6,
  )
  gallery(hall)
  for (const s of [-1, 1]) {
    for (const x of [-341, -159, 117, 351]) {
      const path = bow([x * 0.82, -146, s * 142], [x * 1.21, -421, s * 171], [x, -669, s * 129])
      const ribs = rail(path, 31, 23, s < 0 ? roof : frame, 32, warm)
      seam(ribs, -0.95, 1.006, -0.77, 1.006, gilt)
      seam(ribs, 0.796, 1.006, 0.846, 1.006, cold)
      beacons(ribs, 0.766, 1.011, cold, 2, 10)
      for (const t of [0.33, 0.54, 0.78, 0.92]) {
        const q = path(t)
        strut(q, [q[0] * 0.88, q[1], 0], 9.4, dark)
      }
    }
    const link = cladding(yard, [
      [-493, -469, s * 29, 23, 28],
      [-402, -564, s * 67, 85, 66],
      [-234, -601, s * 81, 83, 88],
      [-98, -613, s * 96, 66, 81],
      [144, -599, s * 105, 70, 76],
      [339, -554, s * 93, 114, 84],
      [451, -503, s * 38, 94, 61],
      [532, -381, s * 26, 16, 29],
    ])
    link.core(iron, 26, 22)
    link.clad(
      [0, 0.142, 0.264, 0.369, 0.577, 0.741, 0.88, 1],
      s > 0 ? 32 : 167,
      s > 0 ? 145 : 303,
      [chalk, pale, frame, pale],
      1,
      6,
      14,
    )
    link.pin(0.084, 0.92, s > 0 ? 150 : 311, 4, gilt, 5)
    link.windows(0.108, 0.9, s > 0 ? 153 : 318, s > 0 ? 193 : 341, 46, glass, warm)
  }
  streets(-77, -502, 124, 473, 129, 136, 21, 6)
  streets(46, -509, -117, 518, 139, -152, 23, 5)
  for (const [x, y, z, h, a, b, style] of [
    [-239, -496, 77, 282, 38, 47, 0],
    [-127, -488, 99, 224, 36, 37, 3],
    [-76, -415, 98, 285, 24, 33, 2],
    [91, -537, 83, 179, 39, 35, 1],
    [282, -487, 76, 164, 32, 44, 0],
    [304, -417, -39, -188, 28, 45, 2],
    [-143, -438, -57, -274, 48, 61, 1],
    [42, -411, -32, -177, 23, 53, 3],
  ])
    highrise(x, y, z, h, a, b, style)
  // Signs are mounted alongside the service they identify.
  sign(-281, 132, 778, 32, 54, 1)
  strut([-106, 186, 796], [-109, 177, 678], 11, shadow)
  sign(-106, 166, 795, 19, 32, 3)
  sign(117, 128, 804, 25, 42, 2)
  sign(-345, 49, 716, 29, 46, 2)
  sign(373, -177, 604, 36, 61, 4)
  sign(282, -149, 321, 45, 73, 1)
  sign(-292, -244, 306, 42, 73, 3)
  sign(-549, -129, 428, 26, 43, 4)
  sign(-129, -177, 556, 116, 56, 5)
  sign(128, -167, 572, 76, 39, 7)
  sign(73, -687, 159, 132, 54, 5)
  sign(-537, -213, -223, 94, 51, 6)
  sign(194, 361, 530, 61, 109, 1, Math.PI)
  flood([421, -423, 266], 306, cold, 2.6)
  flood([-433, -624, 71], 253, warm, 2.9)
  faceQuay(yard)
}
