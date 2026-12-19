// Directional forms for the conservatories, schools and cold storage
// stations. The primary spans deliberately cross the bearing of the
// machinery below. These are part of the metal mesh and its shadow.
import { cladding } from './cladding.js'
import { upright, broadside, crosswise } from './facades.js'
import {
  loft,
  bow,
  pair,
  iron,
  plate,
  keel,
  silver,
  china,
  glacier,
  ice,
  amber,
  day,
  white,
  teal,
  brass,
} from './yardloft.js'

const jade = 0x4a9d98,
  beryl = 0x377e86,
  peacock = 0x15404b,
  dark = 0x171c25
const silverleaf = 0x86b7a9,
  green = 0xb5ffe1,
  verdigris = 0x4f7664,
  terrarium = 0x27604b
const alabaster = 0xeed4a2,
  bronze = 0x875a27,
  leaf = 0xd3a04a,
  amberGlass = 0x6c4524
const moon = 0x5d7793,
  mist = 0x8ae3fa,
  navy = 0x153a57,
  pool = 0x244e6b

export function gardens(yard, id) {
  const c = (knots, place) => cladding(yard, knots, place)
  const kit = loft(yard)
  switch (id) {
    case 3:
      return greenhouse(c, kit)
    case 4:
      return glasshouse(c, kit)
    case 6:
      return gnomon(c, kit)
    case 7:
      return mirrorWing(c, kit)
    case 11:
      return sailMast(kit)
    case 15:
      return conveyor(kit)
    case 13:
      return rotunda(c, kit)
    case 14:
      return scope(c, kit)
    case 17:
      return tankFarm(c, kit)
    case 20:
      return keelPlates(c, kit)
    case 22:
      return polar(c, kit)
  }
}

// The habitat occupies two independent canopy volumes. The low city
// links the far ends. Light filters through the long panes over orchards.
function greenhouse(c, { rail, strut, beacons, seam, spire, lamp }) {
  const bank = c(
    [
      [-784, 174, 138, 16, 27],
      [-627, 208, 83, 158, 114],
      [-471, 181, 83, 226, 192],
      [-182, 71, 44, 247, 219],
      [217, -51, -21, 289, 172],
      [576, -213, -107, 164, 131],
      [692, -282, -196, 49, 34],
      [784, -309, -232, 9, 8],
    ],
    broadside,
  )
  bank.core(peacock, 28, 24)
  bank.clad([0, 0.24, 0.62, 0.87, 1], 8, 151, [jade, teal, verdigris, silverleaf], 3, 7, 9)
  bank.clad([0.06, 0.38, 0.68, 0.925], 196, 246, [silverleaf, peacock, teal], 3, 9, 6)
  bank.windows(0.094, 0.946, 153, 195, 57, dark, green)
  bank.pin(0.05, 0.97, 150, 3, silver, 12)
  const leaves = [
    [
      [-258, -511, -153, 71, 63],
      [-153, -493, -185, 221, 193],
      [-71, -492, -214, 253, 238],
      [32, -513, -211, 252, 238],
      [94, -514, -215, 208, 213],
      [168, -499, -204, 119, 133],
      [203, -505, -207, 22, 19],
    ],
    [
      [-102, 331, -180, 58, 71],
      [-32, 351, -188, 196, 203],
      [78, 369, -205, 302, 303],
      [138, 388, -237, 342, 343],
      [198, 401, -240, 302, 308],
      [341, 419, -227, 246, 249],
      [391, 449, -216, 104, 131],
      [405, 452, -213, 45, 35],
    ],
  ]
  for (const [k, roots] of leaves.entries()) {
    const f = c(roots, upright)
    const u = k ? 0.392 : 0.346
    f.core(peacock, 20, 34)
    f.sheet(0.07, u, 0, 360, teal, 3, 9, 40, 7, -1)
    f.sheet(u + 0.008, u + 0.083, 0, 360, dark, 0, 3, 48, 8, -1)
    f.sheet(u + 0.017, u + 0.023, 0, 360, green, -1, 1, 48, 9)
    f.sheet(u + 0.109, u + 0.164, 0, 360, iron, 3, 4, 42, 13, 0)
    f.sheet(u + 0.176, 0.982, 0, 360, k ? terrarium : 0x2e7673, 6, 13, 48, 6, -2)
    f.sheet(0.982, 1, 0, 360, verdigris, 3, 2, 36, 5, -1)
    for (let j = 0; j < 19; j++) {
      const a = (j * 360) / 19
      const t0 = u + 0.114
      const p = (t) => f.at(t0 + (0.97 - t0) * t, a + 14 * t, 9)
      const stem = rail(p, j % 4 ? 2 : 4.5, 2.5, j % 4 ? iron : silverleaf, 12, j % 4 ? null : green, {
        up: [0, 1, 0],
      })
      lamp(stem[0].p, j % 2 ? day : green, 11)
      if (j % 3) continue
      const v = f.at(u + 0.1, a, 25)
      strut(f.at(0.18, a), v, 13, dark)
      strut(f.at(0.18, a + 7), v, 6, j % 2 ? teal : plate)
    }
    const l = f.at(0.17, 206)
    spire(l, [l[0] + 24, l[1] + 71, l[2] - 268], 33, silverleaf, green)
  }
  const railbed = rail(
    bow([-586, -117, 27], [-41, -557, -107], [604, -269, 164]),
    42,
    26,
    teal,
    43,
    green,
  )
  beacons(railbed, 0.5, 1.05, green, 2, 11, true)
  seam(railbed, -0.33, 1.04, 0.07, 1.04, day)
  for (let j = 1; j < 40; j += 4) strut(railbed[j].p, bank.at(0.117 + j * 0.019, 217), 17, peacock)
}

// A suspended lens cowl is seen in silhouette from the planet.
function glasshouse(c, { rail, spire, seam, lamp, strut }) {
  const lensBody = c(
    [
      [-642, -306, -129, 29, 16],
      [-575, -307, -163, 127, 109],
      [-487, -303, -191, 208, 142],
      [-321, -245, -200, 316, 187],
      [-124, -182, -180, 362, 213],
      [137, -78, -181, 268, 167],
      [358, 116, -166, 131, 89],
      [539, 190, -168, 17, 15],
    ],
    crosswise,
  )
  lensBody.core(navy, 28, 26)
  lensBody.sheet(0.09, 0.727, 15, 152, pool, 6, 25, 16, 9, -2)
  lensBody.sheet(0.084, 0.784, 174, 337, 0x315875, 6, 21, 16, 8, -1)
  lensBody.clad([0.018, 0.135, 0.46, 0.731, 0.97], 332, 372, [silver, glacier, plate, moon], 3, 16, 5)
  lensBody.pin(0.083, 0.778, 166, 5, brass, 12)
  lensBody.windows(0.196, 0.885, 151, 165, 39, dark, mist, 11)
  // Fine lines continue across the pressure partition.
  for (const t of [0.114, 0.233, 0.321, 0.608, 0.691]) {
    const ring = rail((v) => lensBody.at(t, 360 * v, 11), t < 0.116 ? 13 : 3.2, 4.7, iron, 42, null, {
      up: [0, 1, 0],
    })
    if (t < 0.2) seam(ring, 0.18, 1.02, 0.65, 1.02, mist)
    for (let k = 0; k < 42; k += 5) lamp(ring[k].p, ice, 11)
  }
  for (let j = 0; j < 3; j++) {
    const p = lensBody.at(0.27 + j * 0.077, 253)
    const q = [p[0] - 88, p[1] + 11, p[2] - 71 - 27 * j]
    strut(p, q, 6, iron)
    spire(q, [q[0], q[1] - 47, q[2] - 63], 13, plate, white)
  }
}

// A gilded meridian blade suspends the lecture hall below the star
// finder. Broad uninterrupted gold faces flank the glass light court.
function gnomon(c, { rail, strut, seam, beacons, spire }) {
  const blade = c(
    [
      [-876, 141, 7, 13, 9],
      [-704, 258, -23, 86, 73],
      [-503, 349, -52, 168, 131],
      [-210, 397, -112, 245, 181],
      [7, 357, -163, 263, 193],
      [233, 246, -163, 176, 141],
      [385, 129, -119, 145, 121],
      [492, 38, -98, 89, 86],
    ],
    upright,
  )
  const wire = rail(bow([-38, 576, 29], [-44, 779, 23], [-117, 915, 212]), 22, 42, brass, 21, day)
  strut(wire[14].p, [231, 458, 67], 13, bronze)
  beacons(wire, 0.49, 1.04, day, 2, 11)
  spire(wire[15].p, [-118, 939, 217], 31, alabaster, amber)
  blade.core(0x432e25, 28, 28)
  blade.clad([0, 0.29, 0.63, 0.89, 1], 38, 157, [leaf, brass, alabaster], 2, 8, 11)
  blade.clad([0.066, 0.33, 0.816, 0.979], 161, 219, [bronze, brass], 2, 9, 8)
  blade.windows(0.096, 0.91, 221, 241, 43, dark, day)
  blade.clad([0, 0.233, 0.541, 0.87, 0.993], 243, 307, [alabaster, china, alabaster], 1, 14, 8)
  blade.sheet(0.157, 0.794, 312, 388, amberGlass, 6, 17, 14, 7, -2)
  blade.pin(0.037, 0.978, 306, 3, leaf, 17)
  for (let j = 0; j < 3; j++) {
    const p = blade.at(0.304 + 0.049 * j, 315 + j * 8)
    const q = [p[0] - 135, p[1] - 51, -609 + j * 17]
    spire(p, q, 27 - j * 4, brass, amber)
  }
  const v = rail(bow(blade.at(0.37, 270), [679, -576, 57], blade.at(0.83, 308)), 33, 14, bronze, 39, day)
  beacons(v, -0.7, 1.04, day, 2, 10)
  seam(v, 0.24, 1.05, 0.72, 1.05, leaf)
  for (let j = 4; j < 32; j += 4) strut(v[j].p, blade.at(0.37 + 0.012 * j, 286), 11, brass)
}

// A Venetian sun shield crowns the main array; slots between its
// yellow fins leave the blue collection planes visible through it.
function mirrorWing(c, { rail, beacons, seam, strut, lamp }) {
  const arch = c([
    [-754, 86, -138, 9, 24],
    [-668, 45, 26, 27, 83],
    [-414, 0, 293, 115, 114],
    [-216, -53, 353, 139, 102],
    [83, -110, 329, 155, 86],
    [336, -131, 277, 139, 88],
    [505, -92, 127, 145, 121],
    [603, -41, -80, 77, 107],
    [681, -22, -293, 17, 36],
  ])
  arch.core(iron, 36, 20)
  arch.clad([0, 0.18, 0.38, 0.631, 0.79, 0.997], 10, 133, [amberGlass, brass, leaf, bronze], 2, 8, 8)
  arch.clad([0.022, 0.22, 0.52, 0.771, 0.963], 137, 174, [china, alabaster, brass], 1, 12, 6)
  arch.pin(0.042, 0.981, 137, 2, leaf, 15)
  arch.windows(0.12, 0.957, 174, 198, 25, keel, day)
  arch.clad([0.05, 0.31, 0.621, 0.928], 203, 318, [navy, moon], 3, 4, 6)
  for (let j = 0; j < 13; j++) {
    const t = 0.18 + 0.049 * j
    const a = arch.at(t, 129, 8)
    const b = [a[0] - 25, a[1] + 11, a[2] + 37 + 39 * Math.sin(Math.PI * t)]
    const q = arch.at(t + 0.012, 41, 8)
    const row = rail(bow(a, b, q), 11, 21, j % 3 ? leaf : brass, 15, null, { up: [1, 0, 0] })
    strut(a, q, 5, iron)
    lamp(a, day, 11)
    if (j % 4 === 0) {
      beacons(row, 0.7, 0.03, white, 3, 12)
      seam(row, -0.24, 1.02, 0.59, 1.02, day)
    }
  }
}

function rotunda(c, { rail, strut, beacons, spire }) {
  const globe = c(
    [
      [-579, 0, 0, 17, 16],
      [-417, 23, 6, 76, 93],
      [-331, 19, 11, 176, 161],
      [-224, -28, 26, 332, 294],
      [2, -62, 26, 445, 341],
      [195, -64, 22, 326, 262],
      [267, -41, 11, 199, 187],
      [386, 1, 3, 87, 62],
    ],
    upright,
  )
  globe.core(0x132240, 27, 36)
  globe.sheet(0.24, 0.694, 0, 360, pool, 6, 22, 60, 12, -2)
  globe.sheet(0.742, 0.87, 0, 360, leaf, 2, 7, 46, 10, -2)
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5 + 7
    const ridge = (t) => globe.at(t * 0.69 + 0.13, a + 46 * (t - 0.57) ** 2, 16)
    const u = rail(ridge, i % 4 ? 3 : 8, 4, i % 4 ? bronze : leaf, 19, null, { up: [1, 0, 0] })
    beacons(u, -0.37, 1.01, day, 4, 8)
    strut(u[16].p, globe.at(0.693, a + 11), 6, brass)
  }
  const point = globe.at(0.08, 17)
  spire(point, [point[0] - 131, -38, -867], 42, leaf, day)
}

function scope(c, { rail, seam, beacons, strut, lamp }) {
  const spine = c(
    [
      [-709, -24, 39, 9, 11],
      [-566, -36, 20, 52, 63],
      [-298, -94, -31, 155, 115],
      [67, -141, -118, 219, 159],
      [284, -94, -55, 188, 103],
      [429, 19, 27, 134, 75],
      [614, 197, 157, 46, 33],
      [741, 297, 218, 7, 6],
    ],
    broadside,
  )
  spine.core(moon, 33, 20)
  spine.sheet(0.059, 0.971, 13, 143, 0x788ba4, 3, 27, 16, 8, -2)
  spine.clad([0.014, 0.27, 0.39, 0.58, 0.84, 0.994], 162, 219, [alabaster, china], 1, 9, 7)
  spine.pin(0.07, 0.939, 162, 4, leaf, 14)
  spine.windows(0.107, 0.928, 143, 158, 37, keel, ice, 7)
  spine.sheet(0.15, 0.84, 227, 336, 0x424479, 6, 29, 13, 6, -2)
  const p = spine.at(0.31, 292)
  // A pendulum holds the secondary laser at the far focus.
  const q = [p[0] - 40, p[1] + 61, -717]
  const f = rail(bow(p, [p[0] + 84, -113, -451], q), 14, (t) => 5 + 15 * t, silver, 18, white)
  seam(f, 0.04, -1.04, 0.66, -1.04, ice)
  beacons(f, 0.7, 1.04, ice, 2, 7)
  for (let j = -3; j <= 3; j++) {
    const tip = [q[0] + 33 * j, q[1] - 27 * j, q[2] + 13 * j * j]
    strut(f[14].p, tip, 6, moon)
    lamp(tip, j % 2 ? ice : day, 13)
  }
}

function tankFarm(c, { rail, strut, beacons, lamp }) {
  const tank = c(
    [
      [-755, 79, -5, 11, 8],
      [-660, 54, -1, 47, 51],
      [-551, 37, -5, 78, 89],
      [-390, 14, -14, 214, 193],
      [-153, -25, -21, 278, 224],
      [153, -88, -41, 251, 226],
      [308, -107, -63, 166, 143],
      [415, -116, -56, 52, 49],
    ],
    upright,
  )
  tank.core(navy, 21, 34)
  tank.sheet(0.391, 0.839, 0, 360, beryl, 6, 17, 32, 5, -3)
  tank.sheet(0.189, 0.42, 0, 360, silver, 3, 7, 34, 7, -6)
  for (let j = 0; j < 9; j++) {
    const p = (t) => tank.at(0.18 + 0.681 * t, 40 * j - 69 * t, 14)
    const h = rail(p, 7, 8, j % 3 ? glacier : china, 22, ice, { up: [0, 1, 0] })
    beacons(h, 0.2, 1.01, ice, 3, 6, true)
    if (j % 3) continue
    const a = (j * 2 * Math.PI) / 9
    const q = [453 * Math.sin(a), 453 * Math.cos(a), 260]
    strut(p(0.628), q, 31, teal)
    lamp(q, ice, 17)
  }
}

function keelPlates(c, { rail, seam, beacons, strut }) {
  // A cutaway in the long plate exposes the assembly ribs. The fore
  // and aft plates have different bevels and overlap across the break.
  for (const [i, knots] of [
    [
      [-904, -225, -122, 14, 11],
      [-841, -289, 19, 63, 51],
      [-714, -322, 48, 81, 117],
      [-541, -351, -16, 58, 172],
      [-303, -423, -138, 38, 119],
      [-132, -449, -213, 11, 21],
    ],
    [
      [-87, -449, -249, 14, 21],
      [33, -445, -204, 54, 53],
      [418, -426, -74, 74, 139],
      [579, -412, 63, 67, 107],
      [695, -362, 121, 46, 66],
      [789, -326, 151, 13, 21],
    ],
  ].entries()) {
    const blade = c(knots)
    blade.core(navy, 22, 16)
    blade.clad([0.024, 0.324, 0.61, 0.957], 82, 151, [silver, china, plate], 3, 4, 6)
    blade.sheet(0.126, 0.95, 151, 166, 0xdfc595, 2, 22, 3, 9, 0)
    blade.windows(0.067, 0.968, 166, 202, 36, dark, white)
    blade.clad([0.013, 0.19, 0.52, 0.71, 0.983], 204, 286, [moon, plate, silver], 3, 7, 8)
    const g = rail((t) => blade.at(0.07 + 0.87 * t, 155, 15), 5, 7, iron, 27, ice)
    seam(g, -0.17, 1.03, 0.16, 1.03, ice)
    beacons(g, 0.75, 1, day, 3, 9)
    for (let j = 1; j < 6; j++) {
      const p = blade.at(0.16 * j, 18, 0)
      strut(p, [p[0] + 45, p[1] + 231, p[2] - 76], 11, i ? plate : iron)
    }
  }
}

function polar(c, { strut, lamp, rail, beacons }) {
  // The main pair of cold pipes turns underneath the lower crown.
  for (let j = 0; j < 2; j++) {
    const start = [j * 92 - 343, -553, 231]
    const end = [j * 99 - 112, -891, -226]
    const elbow = rail(bow(start, [-304 + j * 109, -916, 148], end), 43, 28, teal, 23, ice)
    const back = rail(bow(end, [83, -551, -491], [192 + j * 42, -147, -218]), 32, 35, glacier, 23, ice)
    beacons(elbow, 0.83, -1.02, ice, 3, 11)
    beacons(back, 0.45, 1.02, ice, 5, 11)
    strut(elbow[14].p, [-121, -221, -241], 22, iron)
  }
  // Two elevated cryogenic chambers with the sensor mast in the gap.
  pair((s) => {
    const pod = c(
      [
        [-270, s * 162, -39, 48, 42],
        [-174, s * 226, -79, 118, 121],
        [57, s * 291, -111, 172, 167],
        [199, s * 298, -148, 157, 136],
        [312, s * 302, -124, 118, 108],
        [381, s * 268, -96, 78, 71],
        [412, s * 238, -68, 11, 9],
      ],
      upright,
    )
    pod.core(teal, 24, 32)
    pod.sheet(0.256, 0.832, 0, 360, beryl, 6, 16, 38, 7, -1)
    pod.sheet(0.84, 0.968, 0, 360, glacier, 1, 9, 36, 5, -3)
    for (let i = 0; i < 8; i++) {
      const stem = (t) => pod.at(0.078 + t * 0.82, i * 45 + 40 * t, 12)
      const row = rail(stem, 5, 7, iron, 21, ice, { up: [1, 0, 0] })
      beacons(row, 0.5, 1.05, mist, 4, 11)
      lamp(row[9].p, white, 12)
      strut(row[14].p, row[6].p, 4, teal)
    }
    strut(pod.at(0.64, s > 0 ? 180 : 0), [0, 15, 206], 41, teal)
  })
}

function sailMast({ rail, strut, beacons, lamp, spire }) {
  // A yard jutting out past the fabric, with three unfurled panels.
  const base = [-96, 387, -129]
  const head = [-127, 786, 475]
  const spar = rail(bow(base, [-51, 548, 341], head), 27, 41, brass, 27, day)
  beacons(spar, 0.47, 1.03, white, 3, 10)
  strut(head, [-116, 328, 242], 18, brass)
  strut(base, [0, 43, -116], 32, iron)
  spire(spar[19].p, [-138, 798, 483], 31, china, amber)
  for (let j = 0; j < 3; j++) {
    const p = spar[11 + j * 4].p
    const q = [p[0] + 268 - j * 44, p[1] - 81, p[2] + 71 - j * 17]
    rail(bow(p, [q[0], p[1] + 31, q[2] + 33], q), 12, 56, leaf, 14, amber)
    lamp(q, white, 14)
    strut(q, [-33, 286, 103], 9, bronze)
  }
}

function conveyor({ rail, strut, lamp, seam, beacons, barrel }) {
  for (let i = 0; i < 2; i++) {
    const offset = 145 * i
    const p = [44 + offset, -271, 113],
      q = [81 + offset, -648, 618]
    const deck = rail(bow(p, [175 + offset, -581, 247], q), 41, 23, iron, 27, amber)
    seam(deck, -0.43, 1.01, 0.15, 1.01, amber)
    beacons(deck, 0.34, 1.04, day, 3, 11)
    strut([110 + offset, -171, 367], q, 15, plate)
    for (let k = 2; k < 24; k += 3) {
      const a = deck[k].p
      strut(a, [a[0] + (i ? -1 : 1) * 81, a[1], a[2] - 15], 12, bronze)
      lamp(a, amber, 14)
    }
  }
  barrel(
    [9, -648, 618],
    [281, -648, 618],
    [
      [0, 49, brass],
      [0.16, 68, iron],
      [0.24, 67, bronze, true],
      [0.47, 63, brass],
      [0.77, 67, iron],
      [0.88, 59, bronze, true],
      [1, 51, brass],
    ],
    26,
  )
}
