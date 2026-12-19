// Five orbital campuses, each with its own pressure vessels and frames.
import {
  tau,
  axis,
  across,
  radial,
  add,
  mix,
  line,
  bow,
  series,
  pair,
  charcoal,
  keel,
  iron,
  plate,
  silver,
  china,
  brass,
  copper,
  amber,
  clay,
  teal,
  glacier,
  tide,
  indigo,
  day,
  white,
  fire,
  warning,
  ice,
} from './yardloft.js'

export function satelliteWorks(id, kit, gauge, collar) {
  const { base, top } = gauge
  const { sweep, rail, hoop, strut, spire, seam, beacons, barrel, flood, lamp } = kit
  if (id === 13) {
    // An inhabited planetarium. A pair of inclined survey circles,
    // gilded meridian scales and equatorial walkways surround the globe.
    collar(23, 12, day, china, 0.19, 0.41, 213, 428)
    const levels = Array.from({ length: 25 }, (_, j) => {
      const a = 0.075 + (2.99 * j) / 24
      return [
        (1 - Math.cos(a)) * 0.5,
        375 * Math.sin(a),
        j % 6 === 0 ? brass : j % 3 === 1 ? glacier : tide,
        j % 3 !== 1,
      ]
    })
    barrel([0, 0, -474], [0, 0, 272], levels, 48)
    for (let j = 1; j < 8; j++) {
      const q = (j * Math.PI) / 8,
        z = -101 + 374 * Math.cos(q)
      hoop(Math.sin(q) * 385, z, 17, 8, j % 2 ? brass : china, j % 2 ? amber : ice)
    }
    series(18, (a) => {
      const f = (t) => radial(a, 391 * Math.sin(0.32 + 2.57 * t), -101 + 393 * Math.cos(0.32 + 2.57 * t))
      rail(f, 10, 6, china, 24, day, { up: radial(a + 1.571, 1, 0) })
    })
    pair((s) => {
      const r = s > 0 ? 895 : 757,
        angle = s * 0.935
      const sine = Math.sin(angle),
        cosine = Math.cos(angle)
      const point = (a, radius, z = 0) => [
        Math.cos(a) * radius,
        Math.sin(a) * radius * cosine - z * sine,
        Math.sin(a) * radius * sine + z * cosine,
      ]
      const plane = [0, -sine, cosine]
      for (const dz of [-39, 0, 39]) {
        const orbit = (t) => point(tau * t, r, dz)
        const row = rail(orbit, dz ? 17 : 53, dz ? 9 : 29, dz ? china : brass, 108, dz ? amber : ice, {
          up: plane,
          open: true,
        })
        if (!dz) seam(row, -0.52, 1.03, 0.52, 1.03, day)
      }
      series(72, (a, i) => {
        const big = i % 6 === 0
        const p = point(a, r + 16),
          q = point(a, r + (big ? 92 : 62))
        strut(p, q, big ? 8 : 4, big ? brass : china)
        strut(point(a, r, -44), point(a, r, 44), big ? 8 : 3.5, big ? copper : silver)
        lamp(q, big ? day : ice, big ? 21 : 10, big ? 0.67 : 0)
        if (i % 18 === 0) {
          rail(line(point(a, 316), point(a, r - 3)), 16, 23, brass, 16, day, { up: plane })
          strut(point(a - 0.067, 371), point(a, r - 26), 5, china)
          strut(point(a + 0.067, 371), point(a, r - 26), 5, china)
        }
        if (i % 24 === 6) {
          const p = point(a, r, 44)
          spire(p, add(p, plane, 78), 24, silver, ice, [1, 0, 0])
          flood(p, 342, 0x79dfff, 1)
        }
      })
    })
    hoop(580, -30, 32, 19, china, ice, 72)
    series(12, (a) => strut(radial(a, 322, -19), radial(a, 589, -30), 8, brass))
    spire([0, 0, -401], [0, 0, -721], 101, brass, ice)
    return
  }
  if (id === 14) {
    // Open sextant on two bearings. The longer horn carries a split
    // optical head, and the opposing shoe carries the calibration light.
    collar(29, 5, ice, silver, 0.52, -0.34, 172, 452)
    const start = 2.33,
      arc = 4.59
    const arm = (a, r, y = 0) => [r * Math.cos(a), y, r * Math.sin(a)]
    const curve =
      (r, y = 0) =>
      (t) =>
        arm(start + arc * t, r, y)
    for (const y of [-122, 122]) {
      const limb = rail(curve(805, y), (t) => 37 + 62 * Math.sin(t * Math.PI), 48, china, 80, ice, {
        up: across,
      })
      beacons(limb, 1.1, 0.3, white, 3)
      rail(curve(935, y), 19, 11, brass, 80, day, { up: across })
    }
    const inner = rail(curve(705), (t) => 38 + 53 * Math.sin(t * Math.PI), 73, indigo, 96, ice, {
      up: across,
    })
    seam(inner, 0.51, 1.03, -0.51, 1.03, ice)
    for (let i = 0; i <= 60; i++) {
      const a = start + (i * arc) / 60,
        b = start + ((i === 60 ? 59 : i + 1) * arc) / 60
      const r = i % 5 === 0 ? 537 : 621
      strut(arm(a, 816, -136), arm(a, 816, 136), i % 5 === 0 ? 15 : 7, iron)
      strut(arm(a, 681), arm(a, r), 7, brass)
      lamp(arm(a, r), i % 5 ? ice : day, i % 5 ? 9 : 17)
      pair((s) => {
        strut(arm(a, 935, s * 122), arm(a, 790, s * 122), 6, plate)
        strut(arm(a, 724), arm(b, 815, s * 122), 7, brass)
        strut(arm(a, 811, 122 * s), arm(b, 818, 0), 4, iron)
      })
      if (i % 15 === 0 && i > 0 && i < 60) {
        rail(line([0, 0, -106], arm(a, 730)), 37, 34, silver, 14, ice, { up: across })
      }
    }
    pair((s) => {
      const a = s < 0 ? start : start + arc
      const p = arm(a, 791)
      barrel(
        add(p, [0, -286, 0]),
        add(p, [0, 242, 0]),
        [
          [0, 76, tide],
          [0.1, 92, brass],
          [0.14, 116, china],
          [0.31, 122, plate, true],
          [0.41, 142, china],
          [0.65, 142, tide],
          [0.77, 120, brass],
          [1, 80, china],
        ],
        24,
        axis,
      )
      pair((u) =>
        rail(
          bow(add(p, [0, u * 166, 0]), [s * 427, u * 272, 118], [0, u * 159, -75]),
          22,
          41,
          indigo,
          18,
          ice,
        ),
      )
      const src = add(p, [0, -318, 0])
      series(16, (a) => lamp(add(src, [68 * Math.cos(a), 22, 68 * Math.sin(a)]), ice, 16))
      flood(src, 310, ice, 2.8)
    })
    barrel(
      [0, 0, -499],
      [0, 0, 185],
      [
        [0, 82, china],
        [0.1, 124, brass],
        [0.4, 201, iron],
        [0.57, 282, glacier],
        [0.64, 288, tide, true],
        [0.77, 224, china],
        [1, 180, keel],
      ],
      32,
    )
    hoop(278, -88, 34, 25, china, day)
    series(12, (a, i) => {
      const p = radial(a, 104, -427)
      const q = radial(a, 298, -81)
      rail(line(p, q), 12, 11, i % 3 ? china : brass, 10, ice)
      if (i % 2 === 0) spire(p, radial(a, 121, -567), 17, china, day)
    })
    for (const z of [-383, -318, -237]) hoop(139 + (z + 383) * 0.46, z, 12, 7, brass, ice, 32)
    return
  }
  if (id === 15) {
    // A copper blast furnace vents through the long slotted skirt. The
    // four masonry fins, clinker galleries and descending tapholes remain
    // readable from the night side, where the pouring outlets are lit.
    collar(39, 8, fire, copper, 0.25, 0.32, 253, 419)
    const sections = [
      [0, 102, keel],
      [0.06, 114, copper],
      [0.11, 138, clay],
      [0.19, 147, iron, true],
      [0.21, 226, copper],
      [0.26, 252, keel],
      [0.36, 258, clay],
      [0.38, 287, iron, true],
      [0.44, 292, brass],
      [0.49, 278, copper],
      [0.69, 357, keel],
      [0.8, 366, plate, true],
      [0.84, 396, clay],
      [0.89, 398, copper],
      [0.91, 380, charcoal],
      [0.99, 197, iron],
      [1, 167, copper],
    ]
    barrel([0, 0, -956], [0, 0, 382], sections, 48)
    for (const z of [-851, -692, -480, -386, -221, 47, 143, 228, 279]) {
      const r = z < -750 ? 135 : z < -550 ? 219 : z < -314 ? 297 : z < -35 ? 321 : 392
      hoop(r, z, 19, 16, z > 100 ? brass : charcoal, fire, 56)
      hoop(r + 3, z + 26, 14, 5, copper, amber, 56)
    }
    series(20, (a, i) => {
      const at = (r, z, x = 0) => radial(a + 0.09, r, z, x)
      const furnace = bow(at(169, -831), at(564, -323), at(402, 223))
      const row = rail(furnace, 21, 32, i % 5 ? copper : charcoal, 24, fire, { up: radial(a, 1, 0) })
      seam(row, -0.39, 1.015, 0.39, 1.015, i % 5 ? fire : day)
      beacons(row, 0.6, 1.07, fire, 1, 25)
      for (let j = 2; j <= 22; j += 4) {
        const p = row[j].p
        strut(p, at(101, p[2]), 9.4, plate)
        strut(row[j].at(1, -0.5), row[j + 1].at(-1, 0.5), 5.8, brass)
      }
      const end = at(161, -882)
      strut(row[2].p, end, 9, copper)
      lamp(end, fire, 38, 0.4)
      if (i % 5 !== 0) return
      // The four turns have separate curved heat shields with dark
      // recessed radiator ribs under a fired ceramic surface.
      const fin = bow(at(196, top - 129), at(987, 338), at(574, -569))
      const wing = sweep(
        fin,
        (t) => 46 + 98 * Math.sin(Math.PI * t),
        (t) => 42 + 48 * t,
        (k, j) => (j === 2 || j === 6 ? keel : j === 4 ? clay : k % 5 ? copper : brass),
        32,
        { up: radial(a + 0.09, 1, 0), windows: true },
      )
      for (let j = 1; j < 31; j++) {
        const p = wing[j]
        const deep = j % 6 === 0
        strut(p.at(-0.72, 1), p.at(0.72, 1), deep ? 8 : 3, deep ? brass : iron)
        pair((s) => {
          const q = p.at(s, 0.4)
          if (deep) strut(q, at(213, p.p[2] - 46), 14, iron)
          lamp(q, j % 5 ? fire : day, 17)
        })
      }
      pair((s) => seam(wing, s, s * 0.26, s, s * -0.26, fire))
      spire(at(522, 399), at(546, 626), 33, copper, warning)
      rail(line(at(551, 411), at(213, 205)), 19, 23, brass, 12, day)
      flood(at(490, -239), 524, 0xff5924, 3.5)
    })
    return
  }
  if (id === 16) {
    // Two long keel beds, swept aft into an offset saddle. The negative
    // space between beds remains open to the sky and the slipway floor.
    collar(31, 6, ice, china, 0.3, -0.28, 173, 359)
    pair((s) => {
      const path = (y, z) => (t) => [
        mix(-839, 846, t),
        s * (267 + y) + 28 * Math.sin(4 * t),
        -182 + z + 88 * Math.cos(5 * t),
      ]
      const bed = rail(path(0, 0), (t) => 76 + 85 * Math.sin(t * Math.PI), 67, iron, 44, ice)
      for (let j = -1; j <= 1; j++) {
        const line = path(j * 82, -59)
        const tray = rail(line, 31, 41, j ? china : keel, 38, amber)
        beacons(tray, 0.37, 1.11, day, 1, 15)
      }
      for (let j = 0; j <= 12; j++) {
        const t = 0.021 + j * 0.078
        const p = bed[Math.round(t * 44)].p
        const height = 113 + Math.sin(t * Math.PI) * 186 + (j % 3 === 0 ? 81 : 0)
        const q = add(p, [-70, s * 124, height])
        const c = add(q, [0, s * -92, 12])
        rail(line(p, q), 29, 21, j % 3 ? china : brass, 9, ice)
        strut(q, c, 15, brass)
        strut(q, add(p, [63, s * 71, -21]), 9, plate)
        strut(c, add(c, [0, 0, -42]), 5, iron)
        lamp(c, day, 19, 0.5)
        if (j > 0) {
          const prev = path(73, 0)(t - 0.078)
          strut(prev, add(p, [0, s * 87, 79]), 7, iron)
          strut(p, add(prev, [0, s * 87, 81]), 7, brass)
        }
      }
      const boom = bow([s * 36, s * 253, base - 24], [-268, s * 561, 345], [-695, s * 267, -153])
      const rows = rail(boom, 51, 47, china, 26, ice)
      for (let i = 1; i < 25; i += 2) {
        const p = rows[i]
        strut(p.p, path(23, 0)(0.51 - i * 0.016), 8.9, i % 4 === 1 ? brass : plate)
        lamp(p.at(0, 1.08), day, 15)
      }
      const nacelle = path(0, -101)(0.43)
      barrel(
        add(nacelle, [-360, 0, 0]),
        add(nacelle, [312, 0, 0]),
        [
          [0, 40, keel],
          [0.1, 72, china],
          [0.3, 94, iron, true],
          [0.68, 94, plate],
          [0.84, 75, brass],
          [1, 55, silver],
        ],
        16,
        axis,
      )
      rail(line([0, s * 151, 229], path(0, 0)(0.83)), 67, 47, iron, 22, ice)
      flood(add(nacelle, [197, -s * 32, 298]), 521, ice, 2)
    })
    for (let j = 0; j < 4; j++) {
      const p = [-530 + j * 291, -293, -312]
      rail(line(p, add(p, [0, 586, 0])), 53, 49, plate, 13, amber)
    }
    barrel(
      [0, 0, -667],
      [0, 0, 241],
      [
        [0, 80, keel],
        [0.12, 141, iron],
        [0.22, 199, silver],
        [0.31, 239, plate],
        [0.73, 226, tide, true],
        [0.82, 239, china],
        [1, 202, iron],
      ],
      32,
    )
    pair((s) => {
      for (let j = 0; j < 5; j++) {
        const p = [s * (84 + j * 39), -55, -623 + j * 54]
        const q = [s * (378 + j * 83), -55, -287]
        rail(bow(p, add(p, [s * 138, 0, 34]), q), 12, 17, j % 2 ? iron : plate, 9, white)
        strut(q, add(q, [0, -197, 33]), 9, iron)
      }
    })
    return
  }
  // Ice storage. Three fluted, scalloped fans step across one another
  // like a camera iris. Their far edges are supported by a common truss.
  collar(26, 9, ice, glacier, 0.4, 0.82, 164, 402)
  barrel(
    [0, 0, -742],
    [0, 0, 258],
    [
      [0, 81, iron],
      [0.06, 132, teal],
      [0.33, 232, glacier, true],
      [0.71, 282, tide],
      [0.79, 305, china],
      [0.83, 316, plate, true],
      [1, 218, keel],
    ],
    36,
  )
  series(3, (a) => {
    const sample = (v, t) =>
      radial(
        a + 0.24 + 0.54 * t + v * (0.37 + 1.34 * t),
        mix(227, 845 + 52 * Math.sin(v * Math.PI), t),
        mix(174, -235, t) + 239 * Math.sin(3.35 * t) + v * 502 * t,
      )
    for (let i = 0; i <= 18; i++) {
      const v = (i - 9) / 18
      const leaf = (t) => sample(v, t)
      const skin = rail(
        leaf,
        (t) => 14 + 26 * t,
        (t) => 16 + 9 * t,
        i % 4 ? glacier : china,
        21,
        i % 3 ? ice : white,
        { trim: glacier, windows: false, twist: (t) => 0.16 - t * 0.43 },
      )
      seam(skin, -0.42, 1.015, 0.01, 1.015, i % 5 ? 0x4a9ccc : ice)
      for (let j = 5; j < 20; j += 4) {
        const p = skin[j].p,
          q = add(p, [0, 0, -36])
        if (i < 18) strut(q, sample(v + 1 / 18, (j + 1) / 21), 3, plate)
        lamp(skin[j].at(0, 1.05), white, 10)
      }
      if (i % 6 === 0) {
        const tip = leaf(0.94)
        rail(line(tip, radial(a, 111, -473)), 15, 21, tide, 19, ice)
        strut(leaf(0.69), radial(a, 202, 133), 13, silver)
      }
    }
    rail((t) => sample(t - 0.5, 0.94), 21, 31, china, 40, ice)
    rail((t) => sample(-0.5 + 0.98 * t, 0.65), 16, 17, teal, 31, ice)
    const ref = a + 0.41
    for (let i = 0; i < 5; i++) {
      const h = 136 + 126 * Math.cos(i - 2)
      const z = radial(ref + 0.309 * (i - 2), 337, -525)
      const p = add(z, [0, 0, -h * 0.61]),
        q = add(z, [0, 0, h + 139])
      barrel(p, q, [
        [0, 15, tide],
        [0.12, 48, glacier],
        [0.26, 56, china],
        [0.32, 58, teal],
        [0.71, 54, china],
        [0.86, 42, glacier],
        [1, 16, keel],
      ])
      strut(q, radial(ref, 133, -106), 14, plate)
      lamp(p, ice, 19)
    }
    flood(radial(ref, 410, -233), 528, ice, 2.5)
  })
}
