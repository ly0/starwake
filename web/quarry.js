// A cliff-cut ore terminal. The body of the station is an exhausted
// deposit. These faces are solid architecture, not a harvestable belt.
import { field } from './geology.js'
import { facades, broadside, upright, crosswise } from './facades.js'
import { landingWorks } from './landingworks.js'
import {
  loft,
  line,
  pair,
  bow,
  keel,
  iron,
  clay,
  copper,
  brass,
  warning,
  day,
  amber,
  fire,
} from './yardloft.js'

const rust = 0x934826,
  ferrite = 0x513125,
  slate = 0x342e2e,
  carbon = 0x181d23,
  nickel = 0x877567
const hot = 0xff8527,
  flare = 0xffdd7c
const strata = [0x494344, 0x464140, 0x534740, 0x4d4945, 0x4c4442, 0x574943]
const forges = [carbon, slate, copper, ferrite, rust, clay, nickel, iron]
const coating = (i, j) => (j % 4 === 0 ? 3 : j % 4 === 2)

// The six patches meet along exactly the same sample lines. Deform a
// cube projected onto a sphere to avoid a pinched fan at the poles.
function escarpment({ metal }) {
  const n = 39
  function knot(v) {
    const r = Math.hypot(...v)
    const [a, b, c] = v.map((x) => x / r)
    const grain = (s) => field(8 + s * (a + b * 0.46), -4 + s * b, 15 + s * (c - a * 0.23 + b * 0.26))
    const swell = grain(1.64) * 0.22 + grain(4.89) * 0.108 + grain(13.1) * 0.049 + grain(32) * 0.022
    const seam = 0.084 * Math.exp(-178 * (c + 0.38 * a - 0.35 * b + 0.22) ** 2)
    const e = (0.973 + swell - seam) / Math.hypot(a, b, c)
    const z = e * c
    const x = e * a - 0.33 * z
    const y = e * b
    const cliff = 38 * field(x * 8, y * 4, z * 5)
    // Three chisel cuts for the overhead cable, crusher and tram line.
    const u = Math.max(-778 + z * 52, Math.min(354 - 131 * z + 54 * y + cliff, -212 + 572 * x))
    const h = Math.min(443 + cliff + 94 * x, Math.max(-876 - 11 * y, 702 * z - 161))
    const w = Math.max(-344 + 44 * z - 60 * x + cliff, 141 + 476 * y)
    const length = Math.hypot(u, w, h)
    const scale = length > 854 ? (854 + 122 * Math.tanh((length - 854) / 122)) / length : 1
    return [u * scale, w * scale, h * scale]
  }
  for (let face = 0; face < 3; face++)
    pair((s) => {
      const rows = []
      for (let j = 0; j <= n; j++) {
        const row = []
        for (let i = 0; i <= n; i++) {
          const p = []
          p[face] = s
          p[(face + 1) % 3] = (i * 2 - n) / n
          p[(face + 2) % 3] = (s * (j * 2 - n)) / n
          const d = knot(p)
          row.push(d)
          if (!i || !j) continue
          const a = rows[j - 1][i - 1],
            b = rows[j - 1][i],
            c = d,
            e = row[i - 1]
          const k =
            Math.floor(Math.abs(a[2] * 0.012 + a[0] * 0.005 - a[1] * 0.004 + 0.3)) % strata.length
          metal.skin(a, b, c, e, strata[k], null, 5)
        }
        rows.push(row)
      }
    })
}

export function quarry(yard, gauge) {
  const { lamp } = yard
  const { strut, rail, beacons, sweep, seam, barrel, spire, flood } = loft(yard)
  const { course, strip, fascia, windows } = facades(yard)
  escarpment(yard)
  // Drill head below the exposed fault and its two return pipes.
  const bore = [-362, 271, -864]
  barrel(
    [-268, 208, -541],
    bore,
    [
      [0, 116, ferrite],
      [0.5, 94, slate],
      [0.69, 98, nickel],
      [0.8, 77, carbon, true],
      [0.89, 75, clay],
      [0.97, 61, iron],
      [1, 57, rust],
    ],
    28,
  )
  pair((s) => {
    const main = rail(
      bow([-371 + s * 68, 249, -814], [-563 + s * 102, 384, -671], [-493 + s * 117, 292, -264]),
      15,
      19,
      copper,
      23,
      amber,
    )
    beacons(main, 0.21, 1.03, amber, 5, 9)
  })
  // The transverse refinery follows the fault. A sunken train bay and a
  // continuous maintenance gallery sit between two casting levels.
  const beam = course(
    broadside,
    [
      [-815, -166, 287, 54, 37],
      [-731, -211, 269, 98, 91],
      [-512, -253, 208, 126, 107],
      [-134, -306, 155, 121, 120],
      [180, -318, 98, 159, 149],
      [366, -299, 73, 189, 172],
      [603, -298, 80, 153, 139],
      [719, -285, 106, 73, 71],
    ],
    (i, j) => [ferrite, rust, slate, iron, i % 3 ? nickel : rust, slate, keel, clay][j],
    coating,
  )
  const sill = course(
    broadside,
    [
      [-830, -169, 274, 46, 27],
      [-642, -289, 227, 89, 46],
      [-183, -366, 118, 119, 59],
      [318, -398, 54, 128, 62],
      [628, -394, 49, 115, 48],
      [789, -300, 72, 53, 25],
    ],
    (i, j) => [rust, carbon, slate, ferrite, iron, nickel, keel, rust][j],
    coating,
  )
  for (const [k, row] of sill.entries()) {
    const f = row[6]
    strip(f, 0.85, 0.04, 0.033, 0.91, amber)
    if (k === 2) {
      // A long elevation is read along the x axis of the railway.
      fascia((u, v, h) => f(1 - v, u, h), 0.08, 0.24, 0.82, 0.516)
    } else {
      windows(f, [0.45, 0.04], [0.45, 0.95], 17, day, 0.061, true)
      for (let j = 0; j < 9; j++) {
        const t = (j + 0.4) / 9
        strut(f(0.12, t, 4), f(0.78, t, 7), 4, j % 3 ? iron : rust)
      }
    }
  }
  // Mineral wagons, separated by open spans. Both furnace mouths
  // face down and have a thick brick lining and an overhanging ledge.
  const kiln = (x, y, top, bottom, r, scale) => {
    const a = [x, y, top],
      b = [x + scale * 36, y - 20, bottom]
    const rows = barrel(
      a,
      b,
      [
        [0, r * 0.43, iron],
        [0.16, r * 0.58, keel, true],
        [0.23, r * 0.88, rust],
        [0.28, r * 0.91, ferrite],
        [0.45, r * 0.97, iron, true],
        [0.51, r, clay],
        [0.63, r, carbon],
        [0.79, r * 0.78, ferrite],
        [0.825, r * 0.81, copper],
        [0.86, r * 0.88, iron, true],
        [0.94, r * 0.78, carbon],
        [1, r * 0.76, ferrite],
      ],
      24,
    )
    for (let j = 0; j < 12; j++) {
      const t = (Math.PI * j) / 6
      const p = (k, s) => rows[k].at(Math.cos(t) * s, Math.sin(t) * s)
      const t0 = p(0, 0.92),
        t1 = p(4, 1.06),
        t2 = p(7, 1.09),
        t3 = p(10, 1)
      sweep(line(t0, t1), r * 0.062, r * 0.081, j % 3 ? iron : rust, 2, { up: [0, 1, 0] })
      strut(t1, t2, r * 0.084, j % 2 ? nickel : slate)
      strut(t2, t3, r * 0.086, iron)
      lamp(p(5, 1.13), j % 2 ? flare : hot, 16)
      if (j % 2 === 0) strut(p(2, 0.93), [x - 35, y + r * 1.2, top], 9, carbon)
    }
    const rim = rows.at(-1)
    for (let j = 0; j < 24; j++) {
      const q = (n, d) => rim.at(Math.cos((n * Math.PI) / 12) * d, Math.sin((n * Math.PI) / 12) * d)
      const p = (n, d) => {
        const u = q(n, d)
        u[2] -= 1.2
        return u
      }
      yard.light.face(p(j, 0.72), p(j + 1, 0.72), p(j + 1, 0.43), p(j, 0.43), j % 4 ? hot : flare)
      strut(q(j, 0.86), p(j + 0.88, 0.86), r * 0.069, iron)
      if (j % 3 === 0) lamp(p(j, 0.54), hot, 26)
    }
  }
  kiln(536, -228, 284, -274, 146, 0.64)
  kiln(266, -269, 129, -370, 93, -0.27)
  kiln(680, 41, 243, -191, 68, 0.33)
  const crown = course(
    upright,
    [
      [-207, 527, 99, 96, 162],
      [-76, 492, 82, 179, 292],
      [157, 497, 51, 186, 269],
      [239, 472, 36, 158, 222],
      [372, 433, 47, 114, 143],
      [413, 451, 61, 106, 94],
    ],
    (i, j) => forges[(i + j) % 8],
    (i, j) => (i % 3 ? j % 4 === 2 : 3),
  )
  for (let j = 0; j < 8; j += 2) {
    windows(crown[1][j], [0.07, 0.7], [0.9, 0.7], 13, day, 0.028)
    for (let i = 0; i < 3; i++) {
      const t = 0.12 + i * 0.37
      const a = crown[1][j](t, 0.03, 5)
      const b = crown[1][j](t, 0.86, 8)
      strut(a, b, 9, rust)
    }
  }
  for (const [k, x] of [279, 401, 504].entries()) {
    const p = [x, 74 - k * 31, 265]
    const q = [x + 69, p[1], k === 1 ? 704 : 591 - 18 * k]
    spire(p, q, k === 1 ? 69 : 44, k % 2 ? copper : rust, amber)
    const v = q.slice()
    v[0] -= 41
    strut(p, v, 5, iron)
    lamp(v, warning, 18, 0.4)
  }
  for (let j = 0; j < 9; j++) {
    const [x, y, z] = beam[1 + Math.floor(j / 3)][4](0.9, ((j % 3) + 0.48) / 3, 2)
    const p = [x, y, z]
    const q = [x - 24, y - 110, z + 55 + (j % 3) * 35]
    barrel(
      p,
      q,
      [
        [0, 31, slate],
        [0.31, 38, iron],
        [0.63, 36, rust],
        [0.81, 33, carbon],
        [1, 23, brass],
      ],
      12,
    )
    lamp(q, day, 15)
  }
  // Stacked brace tracks enter the rock independently. The overhead
  // viaduct crosses a gap and ends in the tailings chute.
  for (const s of [-1, 1]) {
    const brace = rail(
      bow([532, 88, 262], [689, 456, 96], [148, 657, -261 + s * 61]),
      29,
      22,
      rust,
      22,
      amber,
    )
    seam(brace, -0.66, -1.02, 0.04, -1.02, hot)
    beacons(brace, 0.11, 1.1, day, 1, 13, true)
    for (let j = 3; j < 22; j += 2) {
      const p = brace[j].p
      strut(p, [p[0] - 219, p[1] - 197, p[2] - 126], 17, j % 4 === 1 ? nickel : iron)
    }
    for (let j = 0; j < 4; j++) {
      const x = 113 * j - 375 + s * 17
      const k = rail(
        bow([x, -266, 215], [x + 121, 36, 708 - j * 32], [x + 86, 554, 361]),
        10,
        12,
        slate,
        22,
        amber,
      )
      strut(k[4].p, k[15].p, 6, iron)
      if (j % 2) beacons(k, 0.13, 1.04, warning, 4, 10)
    }
    const stack = course(
      crosswise,
      [
        [-294, -175, 335 + s * 34, 72, 60],
        [-114, -241, 458 + s * 51, 92, 104],
        [236, -247, 491 + s * 57, 71, 87],
        [591, -271, 453 + s * 34, 42, 51],
      ],
      (i, j) => (j % 2 ? iron : rust),
      coating,
    )
    for (const f of stack) windows(f[2], [0.29, 0.13], [0.29, 0.94], 17, amber, 0.043)
  }
  for (let j = 0; j < 11; j++) {
    const x = -528 + j * 77
    const start = [x, -217, -38 + j * 4]
    const end = [x + 77, -354, -246 - (j % 4) * 51]
    const loader = sweep(line(start, end), 17, 29, j % 4 ? iron : rust, 3, {
      windows: true,
      up: [0, 1, 0],
    })
    strut(loader[2].p, [x + 63, -368, 152], 10, carbon)
    lamp(end, amber, 16)
  }
  flood([343, -521, -223], 393, hot, 1.68)
  flood([-481, -402, 134], 292, amber, 1.2)
  flood([484, 445, 312], 324, hot, 1.3)
  flood([-214, 146, 545], 271, day, 1.12)
  const { bed, wall, crane, bridge, finish } = landingWorks(yard, gauge)
  bed('foundry', 0.33, 0, 1.25, copper, fire)
  wall(11, 370, 2060, 2020, 281)
  wall(184, 3370, 1070, 1690, -770)
  crane(219, 980, 1230, 1)
  crane(250, 1995, 940, 1)
  bridge(1, 0, 0.69, 0.41)
  finish()
}
