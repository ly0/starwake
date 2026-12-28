// Load transfer behind the berth. Most of the floor in a truss yard is
// open to space. A narrow arrestor, a rail shuttle, a greenhouse roof or
// a furnace bulkhead crosses the centreline at the same certified depth.
import { serviceBay } from './stationgauge.js'
import {
  pair,
  mix,
  line,
  bow,
  iron,
  plate,
  keel,
  silver,
  brass,
  copper,
  amber,
  day,
  white,
  ice,
  fire,
  warning,
} from './yardloft.js'

const { depth } = serviceBay
const deck = depth + 160
const night = 0x0e1b2a

// Attach the back of a strut to an actual facade. Restrict bearings to
// the original city and choose by distance to the architect's preferred
// abutment. Integer ranking avoids a renderer-dependent tie break.
function attachment({ metal, cityLength, unit, sill }, target) {
  const p = metal.pos
  let index = -1,
    score = Infinity
  for (let i = 0; i < cityLength; i += 12) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2]
    if (z > (sill - depth - 1890) * unit || x * x + y * y + z * z > 902 * 902) continue
    const span = (p[i + 6] - x) ** 2 + (p[i + 7] - y) ** 2 + (p[i + 8] - z) ** 2
    if (span < 14 ** 2) continue
    const d = (target[0] - x) ** 2 + (target[1] - y) ** 2 + (target[2] - z) ** 2
    const rank = Math.round((d + 1731 / (1 + span * 0.00018)) * 16)
    if (rank >= score) continue
    score = rank
    index = i
  }
  if (index < 0) throw Error('No bearing surface')
  return p.slice(index, index + 3)
}

function foundation(type, angle, span, tools) {
  const { bearing, unit, sill, radius, beam, kit, enamel, glow, lining, lamp, rib } = tools
  const width = type === 'rail' || type === 'dry' ? 485 : 692
  const branching = type === 'garden' || type === 'array'
  // Two braced cantilevers or a three-point cradle. The trusses reach
  // separate city districts. There is no central pedestal underneath.
  for (let j = 0; j < (branching ? 3 : 2); j++) {
    const at = bearing(angle + j * (branching ? 120 : 180))
    const shift = j === 0 ? 1 : -1
    const r = branching ? 3070 : Math.min(span - 550, 4090)
    const y = (branching ? 410 : 792) * shift
    const origin = at(r, y, deck + 442)
    const foot = attachment(
      tools,
      at(radius * (j % 2 ? 0.28 : 0.376), radius * 0.091 * shift, Math.max(deck + 3010, sill * 0.783)),
    )
    const dip = deck + Math.min(3720, (sill - foot[2] / unit - deck) * 0.58)
    const elbow = at(r * 1.28, y * 1.66, dip)
    const q = bow(origin, elbow, foot)
    const main = kit.rail(
      q,
      (t) => (width + 228 * Math.sin(t * 3.1)) * unit,
      (t) => unit * (534 - 177 * t),
      j === 0 ? enamel : plate,
      19,
      glow,
      { trim: lining },
    )
    kit.beacons(main, 0.2, 1.04, day, 2, 11)
    rib(at, r - 790, r + 449, y, 1155, deck + 117, deck + 1137, enamel, true)
    pair((s) => {
      const a = at(r - 1859, y + 1030 * s, deck + 378)
      const road = kit.rail(
        bow(a, at(r - 385, y + s * 2700, dip + 740), foot),
        213 * unit,
        146 * unit,
        lining,
        19,
        glow,
      )
      for (let i = 0; i < 18; i++) {
        beam(road[i].p, main[i + 1].p, i % 4 ? 51 : 94, i % 4 ? plate : iron)
        if (i % 3 === 1) beam(road[i + 1].p, main[i].p, 52, enamel)
        lamp(road[i].at(s, 0.56), i % 4 ? day : glow, 10)
      }
      // A tension bar joining opposing guides behind the arrestor.
      beam(at(3500, s * 1770, deck + 435), main[6].p, 203, s < 0 ? plate : lining)
    })
  }
}

export function landingBed(type, angle, stretch, tools) {
  const { kit, enamel, glow, lining, bearing, rib, stripe, beam, cast, unit, lamp, runner } = tools
  const at = bearing(angle)
  const span = 4480 * stretch
  foundation(type, angle, span, tools)
  // The arrestor uses a pair of rack guides, an inner shoe and a
  // protected stop. The aft guard remains solid on every model.
  function shutter(w, h) {
    rib(at, -w, w, 0, h, depth + 74, deck + 482, iron, true)
    rib(at, -w * 0.928, w * 0.928, 0, h * 0.93, depth + 41, depth + 98, night)
    rib(at, -99, 99, 0, h * 0.97, depth, depth + 143, plate, false, 'sill')
    const n = Math.max(2, Math.round(h / 278))
    const step = (h * 0.886) / n
    pair((s) => {
      const f = bearing(angle + (s === 1 ? 0 : 180))
      rib(f, w * 0.8, w * 0.966, 0, h * 0.91, depth + 6, depth + 124, lining)
      for (let j = -n; j <= n; j++) {
        const v = j * step
        const d = j % 3 === 0 ? day : glow
        rib(f, 144, w * 0.81, v, step * 0.423, depth + 28, depth + 89, j % 3 === 0 ? plate : iron)
        rib(f, 184, w * 0.712, v, step * 0.17, depth + 19, depth + 46, keel)
        stripe(f, w * 0.82, w * 0.88, v, step * 0.36, depth + 3, d)
        stripe(f, 254, Math.min(512, w * 0.57), v, 16, depth + 14, d)
        if (j % 3 === 0) runner(f(w * 0.875, v, depth - 1), d, 11, (n + j) / (n * 2))
      }
    })
  }
  // Hooded balconies. Bands are actual cut metal with window rows,
  // mooring lamps and a rail on either side of the load surface.
  function gallery(p, q, w, h, color) {
    const a = kit.rail(line(p, q), w * unit, h * unit, color, 15, glow)
    kit.seam(a, -0.41, 1.012, 0.33, 1.012, glow, 1, 14)
    kit.beacons(a, 0, 1.027, day, 2, 11)
    for (let i = 2; i < 14; i += 3) {
      const r = a[i]
      beam(r.at(0.92, 0.71), r.at(-0.92, 0.71), 39, silver)
      lamp(r.at(0.91, 0.79), amber, 9)
    }
    return a
  }
  if (type === 'rail') {
    shutter(span * 0.53, 1280)
    pair((s) => {
      const y = 2220 * s
      const start = -span * (s > 0 ? 1 : 0.75),
        end = span * (s > 0 ? 0.77 : 1)
      const bridge = gallery(at(start, y, deck + 616), at(end, y, deck + 429), 1011, 463, enamel)
      const edge = gallery(
        at(start * 1.06, 3440 * s, deck + 573),
        at(end * 0.96, 3440 * s, deck + 573),
        413,
        376,
        lining,
      )
      for (let j = 1; j < 15; j++) {
        const row = bridge[j]
        const x = mix(start, end, j / 15)
        const brand = j % 5 === 2
        beam(row.p, edge[j].p, 153, brand ? lining : plate)
        if (j % 2 === 1) beam(row.p, at(x * 0.8, 0, deck + 423), 159, iron)
        rib(at, x - 254, x + 247, y, 766, depth + 91, deck + 615, brand ? lining : plate, true)
        stripe(at, x - 59, x + 58, y, 597, depth + 85, brand ? day : glow)
      }
      const f = bearing(angle + (s > 0 ? 0 : 180))
      rib(f, span * 0.49, span * 0.957, 0, 2480, deck + 113, deck + 1152, iron, true)
      for (let i = 0; i < 5; i++) {
        const x = span * (0.56 + i * 0.073)
        const u = 1372 - i * 89
        rib(f, x - 141, x + 110, 0, u, deck - 36, deck + 225, i % 3 ? enamel : lining)
        stripe(f, x - 64, x, 0, u * 0.61, deck - 38, i % 2 ? glow : day)
      }
    })
    return
  }
  if (type === 'dry') {
    shutter(1020, 3660)
    // Gantries, with clear cutaways all the way through the slip.
    pair((s) => {
      const f = bearing(angle + (s > 0 ? 0 : 180))
      const rail = gallery(f(3170, -4520, deck + 660), f(3170, 4520, deck + 660), 784, 491, plate)
      for (let n = 0; n < 15; n++) {
        const y = (n - 7) * 585
        const big = n % 3 === 1
        const length = big ? span : 2990
        const start = big ? 944 : 1495
        const top = deck + (big ? 27 : 241)
        rib(f, start, length, y, big ? 176 : 91, top, deck + 892, big ? enamel : lining, true)
        stripe(f, start + 137, length - 34, y, 21, top - 4, big ? glow : amber)
        if (!big) beam(f(start, y, top + 103), rail[n].p, 59, plate)
        if (big) {
          rib(f, length - 531, length - 79, y, 219, depth + 20, top + 70, brass, false, 'lock')
          for (let i = 0; i < 11; i++) lamp(f(1275 + 315 * i, y, top - 6), i % 4 ? glow : amber, 8.5)
        }
      }
      gallery(at(-4160, 3500 * s, deck + 456), at(4160, 3500 * s, deck + 456), 341, 339, lining)
    })
    return
  }

  if (type === 'garden') {
    // A fan of layered, glazed leaves. Each extends over the city to
    // a different distance with a separate illuminated ventral spine.
    shutter(1840, 1510)
    const count = stretch > 1 ? 5 : 4
    for (let j = 0; j < count; j++) {
      const f = bearing(angle + (j * 360) / count)
      const x = span * (1.27 - 0.142 * (j % 3))
      const path = bow(f(653, 0, deck + 611), f(3207, -904, deck + 443), f(x, 711, deck + 1217))
      const pod = kit.sweep(
        path,
        (t) => (440 + 1340 * Math.sin(t * Math.PI)) * unit,
        (t) => (229 + 298 * Math.sin(t * Math.PI)) * unit,
        (i, k) => (k === 4 ? enamel : k < 3 ? iron : i % 7 === 1 ? lining : plate),
        18,
        { round: 14, windows: (i, k) => k > 1 && k < 6 && i % 5 !== 0 },
      )
      pair((s) => {
        const leaf = (u) => {
          const a = path(u)
          const v = f(0, s * (402 + 1410 * Math.sin(u * Math.PI)), tools.sill + 55)
          return a.map((x, k) => x + v[k])
        }
        const branch = kit.rail(leaf, 84 * unit, 107 * unit, lining, 18, glow)
        for (let n = 1; n < 17; n++) {
          beam(branch[n].p, pod[n].at(0, 0.79), n % 4 ? 31 : 79, n % 4 ? lining : enamel)
          lamp(branch[n].at(0.1, 1.04), n % 6 ? glow : day, 8)
        }
      })
      kit.seam(pod, -0.16, 1.014, 0.16, 1.014, glow, 1, 17)
      kit.beacons(pod, 0.03, 1.032, white, 2, 10)
    }
    return
  }
  if (type === 'foundry') {
    shutter(2230, 2580)
    // Chamfered furnace doors and through-vents over the tapping floor.
    const rows = [
      [deck + 2090, -span * 0.67, span * 0.74, 298, 3710],
      [deck + 1260, -span, span, 0, 4720],
      [deck + 717, -span, span, 0, 4720],
      [deck + 352, -span * 0.84, span * 0.86, -128, 4175],
    ]
    cast(at, rows, (i, j) => (j & 1 ? brass : i === 1 ? night : iron), true, 0.81)
    pair((s) => {
      const f = bearing(angle + (s > 0 ? 0 : 180))
      rib(f, 1970, span * 0.88, 0, 3000, deck + 56, deck + 473, copper, true)
      for (let i = -4; i <= 4; i++) {
        const y = i * 596
        const x = span * (0.927 - 0.023 * Math.abs(i))
        rib(f, 2160, x, y, 249, depth + 107, deck + 163, i % 3 === 0 ? lining : iron)
        rib(f, 3020, x - 106, y, 147, depth + 48, deck + 24, i % 2 ? enamel : plate, true)
        stripe(f, 2310, 2895, y, 126, depth + 99, glow)
        stripe(f, 3071, x - 188, y, 17, depth + 41, fire)
        for (let j = 0; j < 5; j++) {
          const r = 2380 + j * 111
          rib(f, r, r + 47, y, 169, depth + 41, deck, keel)
        }
      }
      const r = bearing(angle + 90 * s)
      gallery(r(3460, -3710, deck + 598), r(3460, 3710, deck + 598), 684, 460, enamel)
    })
    return
  }
  if (type !== 'array') throw Error('Unknown landing bed')
  // Receiver banks are suspended between three long radial fins.
  shutter(1270, 2230)
  for (let j = 0; j < 3; j++) {
    const f = bearing(angle + 120 * j)
    const x = span * (j === 2 ? 1.33 : 0.96)
    const center = gallery(f(611, 0, deck + 719), f(x, 0, deck + 719), 437, 419, enamel)
    pair((s) => {
      const track = bow(
        f(1087, s * 198, deck + 641),
        f(2555, 2510 * s, deck + 487),
        f(x * 0.93, s * 470, deck + 626),
      )
      const rail = kit.rail(track, 257 * unit, 307 * unit, s > 0 ? lining : plate, 22, glow)
      for (let i = 2; i < 21; i++) {
        const n = rail[i]
        const p = center[Math.round((i * 15) / 22)]
        beam(n.p, p.p, 69, i % 3 ? iron : lining)
        beam(n.at(0, 0.79), p.at(0, 0.68), 23, plate)
        if (i % 4 === 0) lamp(n.at(0, 1.03), i % 3 ? white : warning, 12, 1)
      }
      beam(f(x * 0.66, 0, deck + 832), f(x * 0.27, s * 2726, deck + 619), 258, iron)
    })
    rib(f, 1500, x * 0.88, 0, 279, depth + 126, deck + 446, night)
    stripe(f, 1650, x * 0.84, 0, 39, depth + 119, glow)
    stripe(f, 1760, x * 0.73, 162, 26, depth + 119, ice)
  }
}
