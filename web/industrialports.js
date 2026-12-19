// Seven original districts. Sharing a reference gauge does not imply the
// same traffic pattern, massing, silhouettes, or foreground structures.
import {
  tau,
  across,
  radial,
  add,
  mix,
  line,
  bow,
  dial,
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

export function industrialPort(id, kit, gauge, collar) {
  const { top, base, lip } = gauge
  const { sweep, rail, hoop, strut, spire, barrel, seam, beacons, flood, lamp } = kit
  if (id === 18) {
    // Molten ore circulates in a continuous raceway beneath six feed
    // bridges. Light from the channel escapes through the segmented cowl.
    collar(31, 6, fire, clay, 0, 0.13, 310, 356)
    barrel(
      [0, 0, -681],
      [0, 0, 605],
      [
        [0, 54, keel],
        [0.15, 148, iron],
        [0.17, 143, brass],
        [0.22, 163, copper],
        [0.38, 166, keel, true],
        [0.47, 237, copper],
        [0.68, 214, plate],
        [0.82, 356, iron, true],
        [1, 127, copper],
      ],
      36,
    )
    for (const z of [-172, -54, 145]) {
      hoop(773, z, 84, 21, iron, z > 0 ? amber : fire, 96)
      hoop(880, z, 22, 8, copper, fire, 96)
    }
    const furnace = sweep(
      dial(778, 0),
      106,
      151,
      (i, j) => (i % 6 === 0 ? brass : j % 4 === 2 ? clay : copper),
      96,
      { open: true, round: 16, windows: (i, j) => i % 6 === 2 && j % 2 === 1 },
    )
    beacons(furnace, -1.02, 0, fire, 1, 29)
    series(6, (a) => {
      const p = radial(a, 139, -447),
        q = radial(a + 0.24, 96, -733)
      barrel(
        q,
        p,
        [
          [0, 18, copper],
          [0.12, 27, clay],
          [0.75, 33, iron, true],
          [0.9, 44, brass],
          [1, 32, iron],
        ],
        10,
      )
      lamp(q, fire, 24, 0.6)
    })
    hoop(143, -548, 17, 13, copper, fire)
    series(24, (a, i) => {
      const step = tau / 24,
        arc = dial(797, 3, a + 0.019, step - 0.038)
      const c = i % 4 === 0
      const plates = rail(arc, c ? 151 : 128, 112, i % 3 ? iron : copper, 8, fire)
      seam(plates, -1.013, 0.32, -1.013, 0.14, c ? amber : fire)
      seam(plates, -1.013, -0.18, -1.013, -0.27, fire)
      for (let k = 2; k < 8; k += 2) {
        const v = plates[k]
        strut(v.at(-1.027, 0.73), v.at(-1.027, -0.73), 7.3, k % 4 === 0 ? brass : iron)
        lamp(v.at(-1.04, -0.61), day, 12)
      }
      const j = a + step / 2
      const p = (r, z, x = 0) => radial(j, r, z, x)
      pair((s) => {
        const b = p(709, s * 166),
          d = p(921, s * 131)
        rail(line(b, d), 46, 28, c ? copper : iron, 4, amber)
        strut(p(827, s * 159, -91), p(936, s * 125, 34), 12, plate)
        lamp(p(952, s * 133), s === 1 ? fire : day, 27)
      })
      const spike = p(781, 312 + (i % 3) * 39)
      barrel(
        p(781, 141),
        spike,
        [
          [0, 60, iron],
          [0.22, 66, copper],
          [0.74, 52, clay, true],
          [0.86, 39, keel],
          [1, 39, brass],
        ],
        12,
      )
      lamp(spike, fire, 24, 0.72)
      if (!c) return
      const apron = bow(p(152, top - 108), p(528, 598), p(759, 149))
      const freight = rail(apron, (t) => 26 + 52 * t, 38, copper, 27, fire)
      for (let k = 3; k < 26; k += 2) {
        const v = freight[k]
        pair((s) => strut(v.at(s, -0.5), p(148 + 20 * k, 32, s * 57), 7.7, iron))
        strut(v.at(-0.8, 1.11), v.at(0.8, 1.11), 5.2, plate)
        lamp(v.at(0, 1.03), amber, 14)
      }
      rail(line(p(133, 24), p(765, 31)), 46, 39, clay, 22, amber)
      rail(bow(p(101, -418), p(545, -398), p(734, -146)), 32, 24, iron, 19, fire)
      flood(p(591, 212), 437, fire, 3)
    })
    return
  }
  if (id === 19) {
    // Twin induction stacks cant away from the shaft. The two clinkers
    // are connected by hot headers and a swinging polar crane.
    collar(26, 4, amber, brass, 0.35, -0.39, 149, 249)
    barrel(
      [0, 0, -734],
      [0, 0, 512],
      [
        [0, 37, iron],
        [0.22, 79, copper],
        [0.38, 121, keel],
        [0.47, 149, plate, true],
        [0.64, 163, copper],
        [1, 127, keel],
      ],
      22,
    )
    pair((s) => {
      const foot = [s * 359, s * 108, -826],
        head = [s * 517, s * 108, 656 + (s < 0 ? 64 : 0)],
        axisAt = line(foot, head)
      const vessel = barrel(
        foot,
        head,
        [
          [0, 93, brass],
          [0.06, 111, clay],
          [0.11, 99, iron],
          [0.18, 163, clay],
          [0.24, 191, keel, true],
          [0.31, 189, copper],
          [0.46, 229, iron],
          [0.62, 225, copper, true],
          [0.72, 193, clay],
          [0.81, 192, brass, true],
          [0.87, 149, copper],
          [0.9, 145, iron],
          [0.94, 160, clay],
          [1, 80, keel],
        ],
        32,
      )
      for (let j = 1; j < 13; j++) {
        const v = vessel[j]
        const ring = (t) => v.at(Math.cos(tau * t) * 1.06, Math.sin(tau * t) * 1.06)
        rail(ring, 12, 10, j % 2 === 0 ? brass : iron, 36, j === 9 ? amber : fire, { open: true })
        if (j % 3 === 0 && j < 12) {
          const q = [0, 0, v.p[2] + 74]
          rail(line(q, v.p), 44, 31, iron, 14, amber)
          strut(q, axisAt(j / 12), 17, plate)
        }
      }
      series(12, (a, j) => {
        const cover = (t) =>
          add(axisAt(0.12 + t * 0.71), radial(a, 163 + 101 * Math.sin(Math.PI * t), 0))
        const row = rail(cover, 25, 21, j % 3 ? iron : brass, 18, j % 3 ? fire : day, {
          up: radial(a, 1, 0),
        })
        if (j % 3 === 0) {
          const f = bow(cover(0.9), add(axisAt(0.64), radial(a, 484, 0)), cover(0.19))
          rail(f, 18, 36, copper, 19, amber, { up: radial(a, 1, 0) })
          strut(f(0.47), cover(0.52), 17, plate)
        }
        const p = add(foot, radial(a, 85, 0))
        strut(p, add(p, [0, 0, 142]), 8, copper)
        lamp(p, fire, 22, 1)
        beacons(row, 0, 1.11, amber, 3, 19)
      })
      const upper = [s * 172, s * 34, 785]
      rail(bow(upper, [s * 258, s * 97, 569], head), 33, 41, brass, 20, day)
      for (let j = 0; j < 6; j++) {
        const p = add(axisAt(0.31 + 0.058 * j), [0, 173, 0]),
          q = add(p, [0, -587, 27])
        const path = bow(p, add(q, [213 * s, 174, 63]), q)
        rail(path, 19, 19, j % 2 ? copper : iron, 11, fire)
        strut(q, [0, 0, p[2]], 8.7, plate)
        lamp(q, warning, 14, 0.7)
      }
      flood(add(axisAt(0.42), [s * 231, -131, -41]), 437, fire, 3.2)
      flood(add(foot, [0, 0, -49]), 281, fire, 5)
    })
    return
  }
  if (id === 20) {
    // Curved crane claws along a continuous keel, open at both ends.
    collar(19, 6, ice, china, 0.19, 0.56, 157, 257)
    const station = (t, y = 0, z = 0) => [mix(-825, 826, t), y, z - 349 + 201 * (2 * t - 1) ** 2]
    const length = (y, z) => (t) => station(t, y, z)
    for (let j = -2; j <= 2; j++) {
      rail(length(j * 61, -54), 33, 59, j % 2 ? china : iron, 56, j % 2 ? day : ice)
      rail(length(j * 61, 24), 13, 11, plate, 56, ice)
    }
    for (let j = 0; j <= 16; j++) {
      const t = j / 16,
        w = 0.64 + 0.39 * Math.sin(t * Math.PI)
      const root = station(t, 0, -74),
        large = j % 4 === 0
      pair((s) => {
        const arc = (u) =>
          add(root, [
            (t - 0.5) * u * 103,
            s * 372 * w * Math.sin(2.47 * u),
            399 * w * (1 - Math.cos(2.47 * u)),
          ])
        const row = rail(
          arc,
          (u) => (large ? 51 : 32) * (1 - 0.54 * u),
          (u) => (1.17 - 0.7 * u) * 39,
          large ? brass : china,
          19,
          ice,
          { up: [1, 0, 0] },
        )
        seam(row, -0.5, 1.02, 0.5, 1.02, large ? day : ice)
        const tip = row.at(-1).p
        rail(line(tip, add(tip, [-43, -67 * s, -81])), 18, 22, iron, 5, amber)
        lamp(tip, amber, 18, 0.65)
        for (const i of [3, 6, 9, 12, 15]) {
          const blade = row[i].p
          strut(blade, add(blade, [0, s * 54, -19]), 4, iron)
          lamp(row[i].at(-1, 0.45), ice, 14)
        }
        if (large && j > 0 && j < 16) {
          const track = bow(tip, [root[0] * 0.82, s * 364, 504], [0, s * 166, base - 8])
          rail(track, 28, 33, silver, 18, day)
          strut(track(0.49), station(t, 27 * s, -61), 15, iron)
        }
      })
    }
    pair((s) => {
      const f = (t) => [
        mix(-826, 832, t),
        s * (243 + 117 * Math.sin(Math.PI * t)),
        112 + 109 * Math.cos(6 * t),
      ]
      rail(f, 21, 26, iron, 47, day)
      for (let j = 0; j <= 16; j++) {
        const u = j / 16,
          p = f(u)
        strut(p, station(u, s * 64, -47), 8.4, plate)
        if (j % 3 === 1) spire(p, add(p, [18, 0, 81]), 12, silver, warning)
      }
      flood([s * 434, 0, 102], 559, 0x69baff, 2.2)
    })
    barrel(
      [0, 0, -583],
      [0, 0, 452],
      [
        [0, 46, iron],
        [0.13, 93, china],
        [0.36, 87, keel],
        [0.69, 147, iron, true],
        [0.82, 175, silver],
        [1, 134, keel],
      ],
      24,
    )
    pair((s) => {
      const path = bow([s * 28, 0, -559], [s * 538, 0, -542], [s * 827, 0, -212])
      rail(path, 47, 28, iron, 37, ice)
      for (let i = 1; i < 13; i++) {
        const p = path(i / 13)
        strut(p, station(0.5 + (s * i) / 26, 74, -57), 13, silver)
        lamp(add(p, [0, -61, 0]), day, 14)
      }
    })
    return
  }
  if (id === 21) {
    // Cantilever yard. Three unequal masts, inset landing strips and
    // suspended stays leave one full side open for a hull in refit.
    collar(18, 3, white, china, 0.33, -0.16, 198, 271)
    const ends = [
      [-661, 86, 618],
      [-346, 210, 826],
      [239, 196, 811],
    ]
    const feet = [
      [-525, 116, -589],
      [-164, 191, -824],
      [535, 184, -622],
    ]
    const decks = [
      [-601, -87, 202],
      [69, -304, 265],
      [477, -412, 214],
    ]
    for (let i = 0; i < 3; i++) {
      const head = ends[i],
        foot = feet[i],
        between = decks[i]
      const f = bow(foot, between, head)
      const rows = rail(
        f,
        (t) => 51 + 62 * Math.sin(t * Math.PI),
        (t) => 18 + 69 * (1 - t),
        i === 1 ? copper : china,
        43,
        i === 1 ? amber : ice,
        { up: across, twist: (t) => 0.53 * t },
      )
      seam(rows, -0.65, 1.016, -0.28, 1.016, day)
      beacons(rows, 0.41, 1.04, day, 1, 11)
      const extension = add(head, [31, 28, 48])
      spire(head, extension, 17, silver, warning)
      const knee = [-683 + i * 564, -79, -223 + i * 48]
      rail(line(foot, knee), 37, 44, iron, 12, day)
      for (let j = 0; j < 12; j++) {
        const q = f(0.16 + j * 0.064)
        const v = [mix(knee[0], 774, j / 13), -165, 12]
        strut(q, v, j === 11 ? 7 : 3.6, j % 5 === 0 ? brass : iron)
        const girder = rows[j + 9]
        strut(girder.at(1, 0), girder.at(-1, 0.44), 9, brass)
        lamp(girder.at(-1.12, 0), ice, 15)
      }
      const p = [i < 2 ? -181 : 181, 0, top - 117]
      rail(line(head, p), 18, 18, silver, 15, amber)
      rail(line(f(0.58), [0, 0, -108]), 45, 39, plate, 19, day)
      flood(add(f(0.41), [40, -81, 0]), 491, 0xffab63, 1.8)
    }
    const berth = (t) => [mix(-793, 915, t), -212 - 64 * Math.sin(t * 2), -82 + 147 * Math.sin(2.3 * t)]
    const slip = rail(berth, 81, 41, china, 53, ice)
    seam(slip, -0.36, 1.01, 0.39, 1.01, ice)
    for (let i = 0; i < 25; i++) {
      const v = berth(i / 25)
      const tip = add(v, [-37, -91, 63 + (i % 3) * 18])
      strut(v, tip, 12, iron)
      strut(tip, add(tip, [14, 76, 0]), 9, brass)
      lamp(tip, warning, 14, 0.93)
      if (i % 3 === 1) strut(v, add(berth((i + 1) / 25), [0, 0, -81]), 17, iron)
    }
    barrel(
      [0, 0, -492],
      [0, 0, 391],
      [
        [0, 19, iron],
        [0.14, 81, plate],
        [0.41, 143, silver],
        [0.67, 205, keel, true],
        [0.75, 187, brass],
        [1, 110, iron],
      ],
      18,
    )
    return
  }
  if (id === 22) {
    // Tall insulated columns lean out from the coolant manifold. Their
    // half-shells reveal the turquoise conduits along their inner faces.
    collar(24, 11, ice, glacier, 0.3, 0.68, 298, 339)
    const cold = 0x4df3e4
    barrel(
      [0, 0, -942],
      [0, 0, base - 17],
      [
        [0, 56, iron],
        [0.11, 103, tide],
        [0.18, 91, china],
        [0.35, 216, teal, true],
        [0.41, 261, glacier],
        [0.48, 287, keel],
        [0.56, 275, glacier],
        [0.64, 239, tide, true],
        [1, 170, china],
      ],
      32,
    )
    for (let i = 0; i < 7; i++) hoop(127 + 24 * i, -608 + i * 79, 22, 22, i % 2 ? china : tide, ice)
    series(9, (a, i) => {
      const q = radial(a, 68, -879)
      rail(bow(q, radial(a, 198, -558), radial(a, 301, -158)), 12, 17, i % 3 ? teal : glacier, 14, ice, {
        up: radial(a + 1.57, 1, 0),
      })
      lamp(q, ice, 16)
    })
    hoop(108, -744, 14, 11, plate, ice, 36)
    series(11, (a, j) => {
      const r = j % 4 === 0 ? 534 : j % 3 === 2 ? 809 : 689
      const foot = radial(a - 0.4, 208, -343 - (j % 3) * 103)
      const peak = radial(a + 0.26, r, r < 600 ? 728 : r < 800 ? 531 : 346)
      const f = bow(foot, radial(a - 0.04, r * 0.89, -13), peak)
      const facing = radial(a, 1, 0),
        up = radial(a + 1.57, 1, 0)
      const w = (t) => 21 + 65 * Math.sin(Math.PI * t)
      const row = sweep(
        f,
        w,
        (t) => w(t) * 1.44,
        (i, k) => (k === 6 ? tide : k === 2 ? teal : k === 0 ? plate : i % 11 === 0 ? glacier : china),
        28,
        { up: facing, windows: (i, k) => k % 4 === 2 && i % 5 === 1 },
      )
      seam(row, -1.02, 0.41, -1.02, 0.25, cold)
      seam(row, -1.02, 0.13, -1.02, -0.12, teal)
      seam(row, 1.02, -0.18, 1.02, 0.01, ice)
      beacons(row, -0.7, 1.06, white, 2, 17)
      for (let i = 3; i <= 23; i += 5) {
        const v = row[i],
          q = row[i + 2]
        strut(v.at(-1, 0.57), q.at(-1, 0.48), 4, iron)
        strut(v.at(-0.72, 1.01), v.at(0.72, 1.01), 6, i % 3 ? teal : iron)
        strut(v.at(0, -0.8), radial(a, 136, v.p[2] - 79), 9, plate)
        lamp(v.at(0.55, 1.06), cold, 13)
      }
      const crown = add(peak, radial(a + 0.26, 32, 46))
      spire(peak, crown, 21, glacier, ice, up)
      strut(f(0.69), radial(a, 203, base - 88), 14, teal)
      if (j % 3 === 0) flood(add(row[15].p, facing, -103), 393, cold, 2.51)
    })
    return
  }
  if (id === 23) {
    // Armoured promontory. An extended beak, radar wings swept back
    // from a forward-heavy keel, and a recessed axial service gallery.
    collar(41, 4, amber, brass, 0.71, 0.18, 223, 234)
    const beak = bow([-827, 0, 163], [122, 0, -296], [972, 0, 38])
    const body = sweep(
      beak,
      (t) => 26 + 271 * Math.sin(t * Math.PI),
      (t) => 35 + 184 * Math.sin(t * Math.PI),
      (i, j) => (j === 0 ? charcoal : j % 4 === 2 ? iron : i % 11 === 0 ? brass : keel),
      54,
      { windows: true },
    )
    seam(body, 1.015, 0.04, 1.015, 0.13, amber)
    seam(body, -1.015, 0.23, -1.015, 0.12, fire)
    for (let i = 5; i < 54; i += 4) {
      const p = body[i]
      pair((s) => {
        const x = p.at(s, 0.39)
        const q = add(x, [-138, s * 12, 44])
        rail(line(x, q), 24, 47, i % 3 ? plate : brass, 6, amber)
        lamp(p.at(s * 1.06, 0), warning, 14, 1)
      })
    }
    pair((s) => {
      const outside = bow([471, 117 * s, 29], [-510, 284 * s, 28], [-628, 641 * s, -258])
      for (let j = 0; j < 5; j++) {
        const path = (t) => add(outside(t), [j * 17, -s * 19 * j, 72 * j])
        const row = rail(
          path,
          (t) => 129 - 97 * t,
          36,
          j === 3 ? brass : iron,
          31,
          j === 1 ? fire : amber,
        )
        if (!j) beacons(row, 0, 1.13, white, 2)
      }
      const buttress = bow([0, s * 154, top - 189], [77, 527 * s, 609], outside(0.68))
      const foot = rail(
        buttress,
        (t) => 47 + 71 * t,
        (t) => 23 + 53 * t,
        iron,
        24,
        fire,
      )
      for (let j = 1; j < 23; j += 2) {
        const v = foot[j]
        strut(v.at(-0.89, 0.73), v.at(0.89, 0.73), 7, iColor(j))
        strut(v.at(-0.51, 0), [0, s * 127, 144], 13, keel)
        lamp(v.at(0.94, 0.55), amber, 17)
      }
      for (let j = 0; j < 6; j++) {
        const p = add(outside(0.48 + j * 0.071), [4, 0, 227])
        spire(p, add(p, [-26, 0, 184 + j * 16]), 23, iColor(j), warning)
      }
      rail(line([s * 147, 0, top - 158], [s > 0 ? 812 : -737, 0, 125]), 64, 51, keel, 27, amber)
      flood(add(outside(0.62), [0, s * 154, 144]), 429, fire, 1.86)
    })
    function iColor(i) {
      return i % 3 === 1 ? brass : plate
    }
    barrel(
      [0, 0, -696],
      [0, 0, 733],
      [
        [0, 37, iron],
        [0.13, 99, brass],
        [0.38, 148, keel],
        [0.67, 174, iron, true],
        [0.81, 206, charcoal],
        [1, 107, plate],
      ],
      16,
    )
    pair((s) => {
      for (let j = 0; j < 5; j++) {
        const p = [0, s * 62, -624 + j * 68]
        rail(line(p, [606 - j * 106, s * (65 + 41 * j), -122]), 26, 23, j % 3 ? iron : brass, 11, fire)
        const tip = [-568 + j * 43, s * (127 + 76 * j), -11 - 31 * j]
        strut(p, tip, 15, plate)
      }
    })
    hoop(126, -482, 23, 16, brass, amber)
    return
  }
  // Dish field. A descending spiral of faceted silver heliostats sends
  // light up to the boiler, with the gold backing truss visible below.
  collar(19, 6, day, brass, 0.16, -0.23, 231, 309)
  barrel(
    [0, 0, -811],
    [0, 0, 506],
    [
      [0, 59, copper],
      [0.14, 92, iron],
      [0.33, 162, brass],
      [0.47, 105, plate],
      [0.6, 131, iron, true],
      [0.84, 243, brass],
      [0.87, 247, plate],
      [1, 142, silver],
    ],
    28,
  )
  const rim = (a, r, i) => radial(a, r, -264 + 268 * (r / 918) ** 2 - 117 * i + 122 * Math.sin(a - 0.51))
  for (let i = 0; i < 3; i++) {
    const outside = 925 - 153 * i
    const inner = 476 - 132 * i
    const pieces = 18 - 3 * i
    series(pieces, (a, j) => {
      const angle = a + 0.189 * i
      const step = tau / pieces
      const arc = (r) => (t) => rim(angle + (0.042 + 0.916 * t) * step, r, i)
      rail(arc(outside), 11, 15, brass, 11, amber)
      rail(arc(inner), 21, 21, indigo, 11, ice)
      for (let k = 0; k < 6; k++) {
        const mean = inner + ((outside - inner) * (k + 0.5)) / 6
        const row = sweep(
          arc(mean),
          (outside - inner) / 12.35,
          8,
          (s, f) =>
            f === 4
              ? j % 6 === 0
                ? glacier
                : k % 3 === 0
                  ? 0xb4cff0
                  : 0x728fc2
              : f === 0
                ? copper
                : indigo,
          9,
          { twist: -0.095 - (0.385 * mean) / outside },
        )
        seam(row, -0.63, 1.05, -0.57, 1.05, k % 3 ? 0x3961a2 : white)
        lamp(row[4].at(0, 1.07), white, 9)
      }
      const t = angle + step * 0.51
      const tip = rim(t, outside, i)
      const tip2 = add(rim(t, inner, i), [0, 0, -9])
      strut(tip, tip2, 11, brass)
      strut(tip2, radial(t, 83, -397), 13, plate)
      if (j % 3 === 0 && i === 0) {
        const p = radial(t, lip, top - 149)
        rail(bow(tip, radial(t, 445, 132), p), 19, 22, china, 29, day)
        strut(add(tip, [0, 0, -4]), radial(t, 177, -489), 11, copper)
        spire(tip, add(tip, [0, 0, 138]), 18, silver, amber)
        flood(radial(t, 425, 91), 512, amber, 1.43)
      }
    })
  }
}
