// White Hart medical institute. The covered transfer gallery faces
// across the city. A through-slot between two sterile decks is open
// along the pilot's approach. Its ribs are outside the swept hull.
import { cladding } from './cladding.js'
import { landingWorks } from './landingworks.js'
import { loft, pair, line, bow, mix, keel, iron, plate, white, day, warning } from './yardloft.js'
import { serviceBay } from './stationgauge.js'

const nacre = 0xfff7e7,
  glaze = 0xe9e5dc,
  shell = 0xf9f6ed
const electrum = 0xe9b758,
  gold = 0xf4c977,
  deepGold = 0xb77928
const pewter = 0x545461,
  enamel = 0x313541,
  joint = 0x161c26
const sky = 0x87e6ee,
  glow = 0xffd892
const vertical = (z, x, y) => [x, y, z]

// Glazed ceramic and warm metal are continuous at this scale. Narrow
// joints lead the eye to the ends of each arc, never around the lane.
function carapace(yard, points, place, variant = 0) {
  const f = cladding(yard, points, place)
  const c = variant === 1 ? [0, 0.31, 0.52, 0.693, 0.93, 1] : [0, 0.215, 0.41, 0.487, 0.81, 1]
  f.core(enamel, 39, 38)
  f.clad(c, 8, 88, [nacre, shell, glaze], 1, 9, 10)
  f.clad(c, 90, 159, [shell, glaze, shell, nacre], 1, 11, 9)
  f.pin(0.013, 0.985, 159, 3.3, electrum, 11)
  f.pin(0.095, 0.88, 164, 1.23, gold, 6)
  f.pin(0.14, 0.94, 3.8, 3.4, electrum, 8)
  f.windows(0.081, 0.943, 164, 192, 34, joint, glow)
  f.windows(0.094, 0.926, 337, 368, 30, joint, sky)
  f.clad([0.026, 0.144, 0.238, 0.64, 0.89, 0.986], 194, 216, [glaze, nacre, nacre], 1, 9, 5)
  f.clad([0.01, 0.26, 0.47, 0.613, 0.79, 0.97], 218, 243, [deepGold, electrum, electrum], 2, 6, 5)
  f.windows(0.075, 0.917, 244, 269, 33, keel, sky)
  f.clad([0, 0.205, 0.374, 0.78, 0.956, 1], 271, 307, [pewter, joint, enamel], 3, 3, 6)
  f.clad([0.082, 0.49, 0.764, 0.965], 309, 336, [glaze, shell], 1, 8, 5)
  f.pin(0.039, 0.962, 336, 2.2, electrum, 7)
  return f
}

export function medicalInstitute(yard, id, gauge) {
  const kit = loft(yard)
  if (id === 1) return convalescent(yard, gauge, kit)
  const { rail, beacons, seam, strut, spire, lamp, flood } = kit
  // The west wing runs into a broad vault. The high tip and tapered
  // underside bound a recess which is visible from the planet.
  const wing = carapace(yard, [
    [-947, 33, 81, 15, 13, -14],
    [-877, 36, 211, 62, 64, -13],
    [-712, 42, 334, 147, 138, -8],
    [-476, 68, 436, 234, 187, -5],
    [-188, 91, 413, 301, 208, -7],
    [73, 107, 372, 316, 253, -13],
    [300, 94, 293, 274, 261, -19],
    [530, 60, 137, 202, 226, -21],
    [728, 21, -63, 128, 168, -18],
    [881, -40, -306, 37, 57, -9],
    [909, -48, -385, 10, 9, 0],
  ])
  const root = carapace(
    yard,
    [
      [-906, -235, 73, 7, 9, 0],
      [-799, -141, 51, 44, 35, 5],
      [-653, -7, 48, 108, 85, 7],
      [-458, 124, 62, 182, 154, 12],
      [-206, 224, 43, 211, 193, 8],
      [18, 257, 47, 255, 222, 4],
      [224, 234, 35, 229, 206, 0],
      [420, 124, 63, 126, 114, 0],
    ],
    vertical,
    1,
  )
  // A shorter isolation wing and its insulated umbilical enclose
  // a crescent of open sky below the gallery.
  const ward = carapace(yard, [
    [-791, -58, -436, 8, 11],
    [-729, -67, -270, 57, 56],
    [-644, -81, -112, 103, 111],
    [-500, -106, 47, 119, 146],
    [-325, -106, 211, 155, 136],
    [-191, -95, 292, 142, 85],
    [-42, -62, 348, 93, 58],
    [155, 21, 383, 41, 25],
  ])
  const west = bow(ward.at(0.25, 316), [-570, 51, -527], root.at(0.39, 180))
  const cable = rail(west, 15, 22, deepGold, 33, glow)
  seam(cable, 0.33, 1.04, -0.22, 1.04, day)
  beacons(cable, 0.71, 1, glow, 2, 8)
  const link = rail(
    bow(ward.at(0.57, 280), [-76, -178, -66], root.at(0.71, 197)),
    36,
    23,
    enamel,
    34,
    sky,
  )
  seam(link, -0.64, 1.05, 0.64, 1.05, gold)
  // Internal transit galleries, recessed between the outer shells.
  for (let i = 0; i < 3; i++) {
    const f = bow(
      wing.at(0.278 + i * 0.014, 221),
      [-254, -54 - i * 19, 195 - i * 28],
      root.at(0.68 + i * 0.042, 207),
    )
    const w = rail(f, 14 + i * 6, 13 + i * 3, i === 2 ? electrum : pewter, 38, i % 2 ? day : sky)
    for (let k = 3; k < 36; k += 4) {
      strut(w[k].at(0.92, -0.6), wing.at(0.32 + k * 0.006, 204), 6, iron)
    }
  }
  for (let j = 0; j < 5; j++) {
    const p = root.at(0.49 + j * 0.032, 194)
    const b = [p[0] - 62, p[1] - 17, p[2] - 202 + j * 16]
    spire(p, b, 14 - j * 1.3, j % 3 ? enamel : gold, warning)
  }
  // Long wafer-thin ribs follow the swept belly instead of cutting it
  // into strips. Small service lamps make the thickness legible.
  for (let i = 0; i < 3; i++) {
    const arc = (t) => wing.at(0.39 + 0.54 * t, 268 + i * 11, 17 + i * 9)
    const row = rail(arc, 6, 10, i === 0 ? gold : joint, 52, i === 0 ? day : sky)
    for (let j = 2; j < 50; j += 3) {
      strut(row[j].p, wing.at(0.39 + (0.54 * j) / 52, 268 + i * 11, 1), 4, pewter)
      lamp(row[j].at(0.81, 0.84), day, 6)
    }
  }
  flood([-395, -216, 71], 391, sky, 1.1)
  flood([381, -315, -61], 412, glow, 0.6)
  hospitalWharf(yard, gauge, kit)
  infirmary(yard, kit, wing, ward)
  lateralPort(yard, kit, wing, 0.445, 0.697)
}

function hospitalWharf(yard, gauge, kit) {
  const { unit, sill } = gauge
  const { depth } = serviceBay
  const atDepth = (d) => (sill - d) * unit
  const base = atDepth(depth)
  const { bearing, rib, stripe, lane } = landingWorks(yard, gauge)
  const { rail, lamp, seam, beacons, strut } = kit
  // Both access doors slide towards the tips, leaving a long, narrow
  // transfer slot with only the arrestor across the centre.
  const p = bearing(0)
  const floor = depth + 1580
  // Recessed ward gates. The centre datum is the raised arrestor.
  // All other machinery sits behind it on two staggered levels.
  rib(p, -12640, 12640, 0, 3630, floor + 114, depth + 4951, joint, true)
  const well = (x0, x1, y, h, d, tone = 0x0e1821) => {
    const a = p(x0, y - h, d),
      b = p(x1, y - h, d),
      c = p(x1, y + h, d),
      q = p(x0, y + h, d)
    yard.metal.skin(a, b, c, q, tone, null, 4)
    for (const [left, right] of [
      [a, b],
      [b, c],
      [c, q],
      [q, a],
    ]) {
      const below = (t) => [t[0], t[1], atDepth(floor + 383)]
      yard.metal.face(left, below(left), below(right), right, keel, true)
    }
  }
  well(-421, 421, 0, 3450, depth, 0x526275)
  for (const x of [-282, 282]) stripe(p, x - 25, x + 25, 0, 2960, depth - 4, glow)
  for (const x of [-10050, -6030, -2010, 2010, 6030, 10050]) {
    const begin = x - 1980,
      end = x + 1980
    well(begin, end, 0, 3380, floor, 0x06101e)
    for (let j = 0; j < 15; j++) {
      const y = 200 * (j - 7)
      const u = begin + 706
      if (j % 4 === 0) stripe(p, u + 172, u + 2287, y, 19, floor - 9, 0x163748)
    }
    for (const sign of [-1, 1]) {
      const y = sign * 2470
      well(begin + 115, end - 115, y, 200, floor - 175, 0x253846)
      for (let j = 0; j < 16; j++) {
        const step = begin + j * 235 + 170
        stripe(p, step, step + 166, y, 22, floor - 183, j % 4 ? 0x3c7486 : sky)
        if (j % 4 === 0) lamp(p(step, y, floor - 197), sky, 14)
      }
      const q = sign * 1700
      well(begin + 272, end - 272, q, 152, floor - 85, 0x193341)
      stripe(p, begin + 393, end - 393, q, 31, floor - 88, 0x327789)
      for (let k = 0; k < 22; k++) {
        const r = begin + 351 + k * 146
        yard.runner(p(r, q, floor - 102), k % 6 ? sky : day, 11, (r + 12470) / 24940)
      }
      // Lights along the hollow track show the direction of transfer.
      for (let j = 0; j < 8; j++) {
        const step = begin + j * 417 + 520
        const h = sign * (741 + 17 * j)
        stripe(p, step, step + 247, h, 18, floor - 7, j % 4 ? 0x245276 : 0x62abcd)
      }
      const x0 = x + sign * 1740
      if (Math.abs(x0) > 505) {
        well(x0 - 130, x0 + 130, 0, 2550, floor - 231, 0x293949)
        stripe(p, x0 - 48, x0 + 48, 0, 2020, floor - 239, 0x608aa8)
      }
    }
  }
  // A low lintel at each end leans into the side of the vault.
  pair((s) => {
    const f = bearing(s < 0 ? 180 : 0)
    const u = 12120
    const q = rail(
      bow(f(u, -5440, depth + 1163), f(u + 937, 0, depth - 1340), f(u, 5440, depth + 1163)),
      17,
      16,
      glaze,
      25,
      glow,
    )
    seam(q, -0.67, 1.028, 0.67, 1.028, gold)
    rib(f, u, u + 1030, 0, 4510, depth + 92, depth + 4600, pewter, true)
    rib(f, u + 726, u + 1684, 0, 3890, depth + 360, depth + 5160, deepGold)
  })
  pair((s) => {
    const f = bearing(s * 90)
    // A high bank on the far side and a lower glass reception terrace
    // on the near side. The outer edge merges with the vault below.
    const edge = base + (s > 0 ? 37 : 9)
    const recess = s > 0 ? 101 : 8
    const flange = cladding(yard, [
      [-639, 92 * s, base - 167, 11, 13],
      [-475, 139 * s, edge - 112, 40, 97],
      [-319, 179 * s, edge - 96 - recess * 0.6, 76, 104],
      [-47, 224 * s, edge - 114 - recess, 113, 121],
      [196, 215 * s, edge - 137, 101, 137],
      [344, 165 * s, edge - 142, 61, 126],
      [449, 100 * s, edge - 160, 36, 82],
      [568, 92 * s, edge - 324, 12, 11],
    ])
    flange.core(pewter, 33, 28)
    flange.clad([0.021, 0.207, 0.329, 0.598, 0.746, 0.993], 9, 88, [nacre, glaze], 1, 4, 9)
    flange.clad([0.012, 0.271, 0.541, 0.687, 0.956, 0.996], 91, 158, [shell, nacre], 1, 5, 8)
    flange.windows(0.07, 0.91, 163, 180, 56, joint, sky)
    flange.clad([0.063, 0.452, 0.62, 0.927], 185, 224, [electrum, deepGold], 2, 4, 6)
    flange.pin(0.13, 0.93, 157, 4, gold, 7)
    rib(f, 3440, 4060, 0, 12470, depth - 226, depth + 2567, enamel, true)
    const a = [-364, 122 * s, base + 11],
      b = [364, 122 * s, base + 11]
    const railWay = rail(line(a, b), 15, 9, glaze, 62, sky)
    seam(railWay, 0.18, 1.025, -0.42, 1.025, day)
    beacons(railWay, 0.39, 1.03, sky, 1, 13)
    lane(f, depth - 1090, 0, 1191, sky, s)
    for (const v of [-6640, 6640]) {
      const h = 318
      const w = 2020
      const d = depth - 110
      rib(f, 3220, 3690, v, w + 106, d - h - 73, d + h + 104, pewter)
      const sign = (u, z) => f(3216, v + u * w, d + z * h)
      yard.light.board(sign(1, 1), sign(-1, 1), sign(-1, -1), sign(1, -1))
    }
    for (let i = -11; i <= 11; i++) {
      const x = i * 1100
      const main = i % 4 === 0
      const top = depth - (main ? 523 : 360)
      rib(f, 3280, 4270, x, 458, top, depth + 249, i % 3 ? pewter : deepGold, true)
      stripe(f, 3360, 3540, x, 371, top - 7, main ? day : sky)
      for (let j = 0; j < 5; j++) lamp(f(3500, x + (j - 2) * 129, top - 13), j ? sky : glow, 8.2)
      if (main) {
        const foot = [x * unit, -s * 133, base - 53]
        strut(foot, [x * unit * 0.83, -s * 111, base - 288], 21, iron)
      }
    }
    for (const j of [-1, 1]) {
      const x = j * 194
      const f = bow([x, 215 * s, base - 151], [x - 53, 198 * s, base + 14], [x - 62, 135 * s, base + 16])
      const v = rail(f, 6, 12, electrum, 17, glow)
      beacons(v, -0.77, 0.98, day, 2, 8)
    }
  })
}

// Separate towers for the emergency block. Service floors sit behind
// the ceramic sunshade, with a warm gold spine visible from the lane.
function infirmary(yard, kit, wing, ward) {
  const { rail, seam, lamp, spire, strut, beacons } = kit
  const mast = cladding(
    yard,
    [
      [277, -478, 46, 136, 132],
      [447, -463, -48, 117, 147],
      [566, -436, -128, 96, 122],
      [643, -422, -173, 67, 86],
      [711, -421, -201, 41, 58],
      [784, -416, -205, 17, 26],
      [825, -409, -201, 3, 4],
    ],
    vertical,
  )
  mast.core(joint, 26, 22)
  mast.clad([0.04, 0.23, 0.51, 0.878, 1], 62, 212, [shell, glaze, nacre], 1, 7, 14)
  mast.clad([0.05, 0.37, 0.64, 0.921, 0.992], 219, 276, [deepGold, gold], 2, 6, 7)
  mast.pin(0.146, 0.956, 212, 4.7, gold, 7)
  mast.windows(0.14, 0.849, 278, 324, 18, enamel, glow, 4)
  mast.clad([0.09, 0.37, 0.81, 0.96], 329, 382, [shell, nacre], 1, 6, 7)
  for (let j = 0; j < 4; j++) {
    const point = mast.at(0.52 + j * 0.071, 293 + j * 9, 2)
    const tip = [point[0] + 67 - j * 4, point[1] - 15, point[2] + 139 - j * 8]
    spire(point, tip, 11 - j * 1.3, j % 2 ? gold : joint, j % 2 ? day : sky)
  }
  const support = rail(
    bow(ward.at(0.56, 151), [-633, -271, 374], mast.at(0.456, 210)),
    27,
    22,
    deepGold,
    35,
    glow,
  )
  seam(support, -0.73, 1.014, 0.35, 1.014, glaze)
  for (let n = 3; n < 33; n += 3) {
    const q = support[n]
    strut(q.at(0.74, 0.33), wing.at(0.216 + n * 0.002, 159, 3), 5.4, iron)
    lamp(q.at(0.05, 1.128), n % 2 ? day : sky, 9)
  }
  // Longitudinal inlays, with separate tessellation on the return.
  for (const i of [0, 1]) {
    const p = (t) => wing.at(0.324 + t * 0.558, 151 - 29 * Math.sin(t * 2.815) + i * 4, 13)
    const shoulder = rail(p, i ? 4 : 7, i ? 2.6 : 5.4, i ? gold : joint, 57, i ? null : glow)
    beacons(shoulder, -0.1, 1.052, day, 3, 6)
  }
  // The isolation bank meets a second, shorter aerial and a glazed
  // overhang along the inner edge of the surgical gallery.
  for (let j = 0; j < 7; j++) {
    const p = wing.at(0.705 + j * 0.016, 250, 3)
    const q = [p[0] + 23, p[1] - 8, p[2] - (j === 3 ? 202 : 82 + 18 * (j % 4))]
    spire(p, q, j === 3 ? 14 : 7, j % 2 ? electrum : enamel, j % 3 ? glow : warning)
  }
  const arc = (t) => wing.at(0.42 + 0.47 * t, 193, 20)
  const escarpment = rail(arc, (t) => 14 + 27 * Math.sin(t * 3.14), 12, pewter, 58, sky)
  seam(escarpment, 0.04, 1.034, 0.58, 1.034, electrum)
  beacons(escarpment, -0.77, 0.42, white, 3, 10)
  for (let j = 0; j < 19; j++) {
    const a = escarpment[j * 3 + 1].p,
      b = wing.at(0.42 + (0.47 * j) / 19, 204)
    strut(a, b, j % 3 ? 6 : 9, j % 3 ? deepGold : joint)
  }
}

// Side port and its long canopy, continuous with the inward face of
// the wing. Its signs are attached to the lintel and occluded by the
// approach balconies. Only the upper apron has the full turning reserve.
function lateralPort(yard, kit, wing, a, b) {
  const { rail, seam, lamp, beacons, strut } = kit
  const point = (u, angle, offset) => wing.at(mix(a, b, u), angle, offset)
  wing.sheet(a, b, 166, 189, 0x071523, 4, 41, 4, 8, 1)
  for (const k of [164, 191]) {
    const path = (t) => point(t, k, 19 + 22 * Math.sin(Math.PI * t))
    const sill = rail(path, 15, 8, k === 164 ? nacre : deepGold, 42, sky)
    seam(sill, -0.75, 1.067, 0.76, 1.067, gold)
    beacons(sill, -0.75, 1.06, day, 2, 10)
    for (let j = 0; j <= 42; j += 2) {
      const p = point(j / 42, k, 3)
      strut(sill[j].p, p, 6.2, j % 8 ? iron : electrum)
    }
  }
  for (let i = 0; i < 8; i++) {
    const t = i / 7
    const edge = point(t, 167, 13),
      end = point(t, 189, 14)
    if (i < 2 || i > 5) {
      strut(edge, end, i === 0 || i === 7 ? 13 : 6, deepGold)
      const elbow = point(t, 181, 37)
      strut(edge, elbow, 4, pewter)
      lamp(elbow, glow, 11)
    }
  }
  // Curve the lettering around the shell by interpolating the texture
  // domain, not by placing a flat, always-facing sign outside the hull.
  const section = (t) => [point(0.224 + 0.56 * t, 183, 14), point(0.224 + 0.56 * t, 173, 14)]
  let p = section(0)
  for (let k = 1; k <= 24; k++) {
    const q = section(k / 24)
    yard.light.board(p[0], q[0], q[1], p[1], (k - 1) / 24, k / 24)
    p = q
  }
}

// The second medical station uses a suspended ward with two independent
// districts under a horizontal promenade. It has no central docking shaft.
function convalescent(yard, gauge, kit) {
  const { rail, beacons, seam, spire, flood, strut, lamp } = kit
  const promenade = carapace(yard, [
    [-937, 47, 199, 12, 8],
    [-842, 48, 276, 96, 63],
    [-668, 54, 327, 149, 96],
    [-348, 29, 371, 213, 141],
    [-71, 0, 396, 257, 182],
    [194, 0, 409, 246, 194],
    [517, -34, 407, 175, 167],
    [744, 5, 370, 134, 113],
    [868, 14, 319, 46, 36],
    [922, 21, 263, 9, 8],
  ])
  lateralPort(yard, kit, promenade, 0.226, 0.632)
  const nursery = cladding(
    yard,
    [
      [-958, 91, 9, 7, 6],
      [-854, 75, 0, 62, 44],
      [-676, 58, -16, 91, 82],
      [-530, 29, -23, 107, 80],
      [-358, 23, -28, 246, 173],
      [-147, 7, -27, 338, 245],
      [74, -11, -17, 319, 232],
      [154, -48, -23, 245, 183],
      [249, -72, 4, 126, 124],
      [388, -68, 34, 181, 157],
    ],
    vertical,
  )
  nursery.core(joint, 43, 38)
  // Petal-shaped glazed screens expose a central belt of lit wards.
  for (let j = 0; j < 6; j++) {
    const shift = j * 60
    const f = (t) => shift + 3 + 13 * Math.cos((t - 0.54) * 6)
    const b = (t) => f(t) + 49 - 9 * Math.cos(t * 7.5)
    nursery.clad(
      [0.035, 0.307, 0.471, 0.607, 0.778, 0.981],
      f,
      b,
      [gold, enamel, nacre, glaze, deepGold],
      j % 3 === 0 ? 2 : 1,
      11,
      6,
    )
    nursery.sheet(0.18, 0.899, b, (t) => f(t) + 60, pewter, 0, 31, 2, 2, -1)
    const contour = (t) => nursery.at(0.195 + 0.602 * t, b(0.195 + 0.602 * t), 15)
    const u = rail(contour, 9, 7, j % 2 ? electrum : pewter, 33, sky)
    seam(u, -0.37, 1.02, 0.47, 1.02, glow)
  }
  // The two crescent-shaped outriggers share neither height nor outline.
  const west = carapace(
    yard,
    [
      [-634, -619, 122, 6, 8],
      [-491, -691, 111, 65, 62],
      [-206, -711, 77, 124, 117],
      [10, -689, 57, 141, 202],
      [156, -614, 43, 139, 187],
      [355, -508, 37, 107, 107],
      [624, -432, 8, 61, 59],
      [757, -416, 24, 8, 6],
    ],
    vertical,
  )
  const east = cladding(
    yard,
    [
      [-485, 558, 39, 9, 6],
      [-367, 623, 14, 59, 48],
      [-177, 672, -4, 127, 136],
      [7, 642, -8, 165, 190],
      [170, 536, 6, 117, 142],
      [364, 439, 11, 87, 67],
    ],
    vertical,
  )
  east.core(keel)
  east.clad([0.009, 0.27, 0.62, 0.85, 0.994], 9, 169, [gold, shell, nacre, enamel], 1, 11, 14)
  east.clad([0.016, 0.31, 0.57, 0.83, 0.99], 174, 297, [electrum, glaze, shell, glaze], 1, 9, 13)
  east.windows(0.11, 0.9, 300, 364, 23, joint, glow)
  east.pin(0.08, 0.93, 165, 4, electrum, 12)
  for (const sign of [-1, 1]) {
    const chosen = sign < 0 ? west : east
    const aim = sign < 0 ? 0 : 180
    const p = chosen.at(0.47, aim)
    const q = nursery.at(0.495, aim + 180)
    const f = bow(p, [431 * sign, -68, -27], q)
    const viaduct = rail(f, 37, 28, pewter, 18, sky)
    beacons(viaduct, -0.55, 1.04, white, 2, 10)
    for (let i = 2; i < 17; i++) {
      const a = viaduct[i]
      strut(a.at(0.77, 0), [a.p[0], a.p[1] + 14, a.p[2] - 43], 11, i % 3 ? plate : deepGold)
      lamp(a.at(-1.02, 0), glow, 9)
    }
    const garden = rail(
      bow(chosen.at(0.21, aim), [321 * sign, 241, -553], nursery.at(0.31, aim + 180)),
      19,
      14,
      electrum,
      33,
      glow,
    )
    seam(garden, 0.17, 1.02, -0.17, 1.02, day)
    const foot = promenade.at(0.462 + sign * 0.271, 129)
    spire(foot, [foot[0] + sign * 47, foot[1], foot[2] + (sign > 0 ? 115 : 204)], 29, enamel, day)
    flood([416 * sign, -233, 82], 359, sky, 1.07)
  }
  const { bearing, lane, rib, stripe } = landingWorks(yard, gauge)
  const { depth } = serviceBay
  const bed = bearing(0)
  rib(bed, -11224, 11224, 0, 4370, depth + 670, depth + 4907, joint, true)
  rib(bed, -515, 515, 0, 3520, depth, depth + 1284, deepGold)
  for (const s of [-1, 1]) {
    const p = bearing(s * 90)
    lane(p, s > 0 ? 4350 : 7100, 0, 1070, sky, s)
    const e = s > 0 ? 840 : 355
    rib(p, 3370, 5710, 0, 10811, depth - e, depth + 4014, enamel, true)
    for (let i = -4; i <= 4; i++) {
      const u = i * 2280
      rib(p, 3340, 4900, u, 1035, depth - e - 383, depth + 941, i % 2 ? glaze : electrum)
      stripe(p, 3410, 4120, u, 48, depth - e - 391, sky)
      for (let k = -3; k <= 3; k++) lamp(p(3520, u + k * 244, depth - e - 401), k % 2 ? sky : day, 13)
    }
    const ridge = (t) =>
      p(4828 + 57 * Math.cos(6.28 * t), 24210 * (t - 0.5), depth - e - 504 + 7856 * (t - 0.5) ** 2)
    const rim = rail(ridge, (t) => 22 + 11 * Math.sin(Math.PI * t), 38, nacre, 39, glow)
    beacons(rim, 0, 1.04, sky, 2, 10)
    if (s > 0) {
      const crown = rail(
        bow(p(4282, -7200, depth - 860), p(7824, -4523, 4820), p(4214, 0, 4240)),
        33,
        16,
        electrum,
        28,
        glow,
      )
      seam(crown, 0.42, 1.02, -0.35, 1.02, day)
    }
  }
}
