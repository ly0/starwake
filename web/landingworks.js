// Service piers are modelled in metres from the pilot sill, looking
// *into* the berth. Rotate each pier independently around the clear lane.
// The same pair of batches and light points also serves distant views.
import { landingBed } from './landingbed.js'
import { serviceBay } from './stationgauge.js'
import {
  loft,
  mix,
  iron,
  keel,
  silver,
  plate,
  copper,
  brass,
  ice,
  day,
  white,
  amber,
  warning,
  fire,
  line,
  bow,
  pair,
} from './yardloft.js'

const { depth, bore } = serviceBay
const limit = bore / 2
const rad = Math.PI / 180
const deck = depth + 160
const moon = 0x90b9d6
const basalt = 0x17222e

export function landingWorks(yard, { radius, sill, unit }) {
  const { metal, light, lamp, runner } = yard
  const kit = loft(yard)
  const cityLength = metal.pos.length
  const mesh = [metal.pos, light.pos, yard.points]
  const start = mesh.map((layer) => layer.length)
  let posted = true
  let enamel = 0xf4edda,
    glow = ice,
    lining = brass,
    rise = 1
  // A low gantry and a tall control wing share a guidance standard. Only
  // change the height above the loading deck. Never scale the clear width.
  function finish() {
    for (const [k, layer] of mesh.entries()) {
      for (let j = start[k] + 2; j < layer.length; j += 3) {
        const level = (sill - depth) * unit
        if (layer[j] > level) layer[j] = level + (layer[j] - level) * rise
      }
    }
  }
  function bearing(degrees) {
    const x = Math.cos(degrees * rad) * unit,
      y = Math.sin(degrees * rad) * unit
    return (r, v, d) => [r * x - v * y, r * y + v * x, (sill - d) * unit]
  }

  // Each section is [depth, near edge, far edge, lateral centre, half span].
  // The two coordinates at the near edge define a plane tangent to the
  // swept volume. A diagonal across the bevel cannot cut the turning circle.
  function cast(at, sections, finish, glass = false, chamfer = 0.21) {
    const section = ([d, l, r, y, h]) => {
      const b = Math.min((r - l) * 0.32, h) * chamfer
      const p = (a, c) => at(a, y + c, d)
      return [
        p(l + b, -h),
        p(r - b, -h),
        p(r, -h + b),
        p(r, h - b),
        p(r - b, h),
        p(l + b, h),
        p(l, h - b),
        p(l, -h + b),
      ]
    }
    const color = (i, j) => (typeof finish === 'function' ? finish(i, j) : finish)
    // The octagonal end is a fan of three quads. Its corners are
    // not rectangles. Give the entire end one chart, including each
    // shared diagonal, without changing the order of the baked vertices.
    function lid(p, paint, section, reverse = false) {
      const [, l, r, , h] = section
      const w = r - l
      const inset = Math.min(w * 0.32, h) * chamfer
      const u = inset / w, v = 360 * inset / (2 * h)
      // The rolled-plate stream stores U as a fraction and V in degrees.
      const chart = [
        [u, 0], [1 - u, 0], [1, v], [1, 360 - v],
        [1 - u, 360], [u, 360], [0, 360 - v], [0, v],
      ]
      if (reverse) chart.reverse()
      // Above the material codes, the two bytes are the logarithmic
      // span in metres, at sixteen steps per octave. See rolledplate.js.
      const extent = (metres) => Math.max(1, Math.min(255, Math.round(16 * (1 + Math.log2(metres)))))
      const code = extent(w) * 256 + extent(2 * h)
      for (let j = 1; j < 7; j += 2)
        metal.skin(p[0], p[j], p[j + 1], p[j + 2], paint, null, code, [
          chart[0], chart[j], chart[j + 1], chart[j + 2],
        ])
    }
    let a = section(sections[0])
    lid(a.slice().reverse(), color(0, 2), sections[0], true)
    for (let i = 1; i < sections.length; i++) {
      const b = section(sections[i])
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8
        // Keep the corner near the gauge as an exact contact. Recess
        // other walls only where the material has at least 200 m of depth.
        const lit = glass && (j & 1) === 0 && j !== 6
        const depth =
          j === 6
            ? 0
            : unit * Math.min(200, (sections[i][2] - sections[i][1]) * 0.28, sections[i][4] * 0.55)
        metal.face(
          a[j],
          a[k],
          b[k],
          b[j],
          color(i - 1, j),
          lit,
          0.87 + (0.13 * ((i * 3 + j * 7) % 5)) / 4,
          depth,
        )
      }
      a = b
    }
    lid(a, color(sections.length - 2, 4), sections[sections.length - 1])
  }
  // Record the two real cap indices at fabrication time. The vertical
  // scale is still changing here. The flight renderer reads the finished
  // geometry, including the final rise of each district.
  function rib(at, x, X, v, w, d, D, c, glass = false, fitting) {
    const back = metal.pos.length / 3
    cast(
      at,
      [
        [D, x, X, v, w],
        [d, x, X, v, w],
      ],
      c,
      glass,
    )
    if (fitting) {
      const mounts = (yard.assembly.userData.mounts ??= [])
      mounts.push({ back, face: metal.pos.length / 3 - 12, fitting })
    }
  }
  function stripe(at, x, X, v, w, d, color) {
    light.face(at(x, v - w, d), at(X, v - w, d), at(X, v + w, d), at(x, v + w, d), color)
  }
  function beam(a, b, w, c) {
    metal.beam(a, b, w * unit, c)
  }
  function mast(at, r, v, d, D, w, c, light) {
    kit.spire(at(r, v, D), at(r, v, d), unit * w, c, light)
  }

  function bed(type, height, angle, stretch, tint, signal) {
    posted = false
    rise = height
    enamel = tint
    glow = signal
    lining = signal === fire || signal === amber ? copper : moon
    landingBed(type, angle, stretch, {
      enamel,
      glow,
      lining,
      unit,
      sill,
      radius,
      kit,
      lamp,
      runner,
      metal,
      cityLength,
      bearing,
      rib,
      stripe,
      beam,
      cast,
    })
  }

  // Two signal strips and service access alternate along an inward face.
  // The guide shoes carry the certified 3,200 m half-width.
  function lane(at, head, lateral, half, color, sign = 1, fitting = 'guide') {
    const foot = depth + 207
    // The retractable service shoe on each track touches the gauge
    // even when the wall itself is entirely to one side of the lane.
    const stop = depth - 265
    const base = Math.max(222, Math.abs(lateral) * 0.5 + 83)
    rib(at, limit + 13, limit + 515, lateral * 0.5, base, stop - 41, deck + 112, plate, true)
    rib(at, limit, limit + 117, 0, 176, stop - 76, stop + 126, lining)
    stripe(at, limit + 23, limit + 93, 0, 104, stop - 79, color)
    const span = foot - head
    const n = Math.max(6, Math.ceil(span / 383))
    const w = Math.min(half * 0.66, 440)
    rib(at, limit + 94, limit + 532, lateral, w + 39, head + 68, foot, iron, true, fitting)
    // The first inhabited quay carries the local name, on an inward
    // facing wall. Fit between service shoes and compensate for the
    // height of the district so the sign keeps its real aspect ratio.
    const display = !posted
    const mid = head + span * 0.47
    const halfWidth = Math.min(1510, span * rise * 0.88, Math.max(756, half * 1.91))
    const height = (halfWidth * 0.15) / rise
    if (display) {
      posted = true
      rib(
        at,
        limit + 7,
        limit + 122,
        lateral,
        halfWidth + 56,
        mid - height - 17,
        mid + height + 17,
        lining,
      )
      const corner = (a, b) => at(limit + 2, lateral + a * halfWidth, mid + b * height)
      light.board(corner(1, 1), corner(-1, 1), corner(-1, -1), corner(1, -1))
    }
    for (let i = 0; i < n; i++) {
      const d = head + 112 + (i * (span - 170)) / n
      const h = (span - 170) / n
      if (display && d <= mid + height + 17 && d + h >= mid - height - 17) continue
      const m = i % 4 === 1
      const offset = lateral + sign * w * 0.43
      rib(at, limit + 28, limit + 175, lateral, w, d, d + h * 0.913, m ? lining : plate, true)
      rib(at, limit, limit + 88, offset, w * 0.24, d + 6, d + h * 0.85, m ? enamel : keel)
      const strip = (r, y, width, low, high, shade) => {
        light.face(
          at(r, y - width, low),
          at(r, y + width, low),
          at(r, y + width, high),
          at(r, y - width, high),
          shade,
        )
      }
      strip(limit - 1.5, offset, 16, d + 22, d + h * 0.78, m ? day : color)
      strip(limit + 26, lateral - sign * w * 0.55, 9, d + 12, d + h * 0.82, i % 5 ? ice : amber)
      runner(at(limit - 7, offset, d + 34), color, 13, (i + 0.5) / n)
      for (let j = 0; j < 5; j++) {
        const y = lateral - sign * w * (0.09 + 0.16 * j)
        lamp(at(limit + 19, y, d + h * 0.24), j % 4 ? white : color, 7.4)
      }
      if (m) {
        const v = lateral - sign * w * 0.37
        pair((t) => {
          const a = at(limit + 24, v, d + 0.153 * h)
          const b = at(limit + 24, v + t * w * 0.38, d + 0.429 * h)
          const c = at(limit + 24, v + t * w * 0.38, d + 0.56 * h)
          const e = at(limit + 24, v, d + 0.284 * h)
          if (t > 0) light.face(a, b, c, e, color)
          else light.face(e, c, b, a, color)
        })
      }
    }
  }

  // Stratified city blocks. One end carries a broad observation gallery
  // with a long illuminated line of windows cut under the cornice.
  function wall(angle, d, w, t, shift) {
    const at = bearing(angle)
    const h = deck - d
    const r = limit + 254
    const bands = [iron, plate, keel, enamel, iron, enamel, silver, basalt]
    const end = d + h * 0.18
    const datum = d + h * 0.56
    const shape = (u, delta, W, s) => [d + h * u, r + delta, r + t * W, shift * s, w * (0.67 + 0.42 * u)]
    cast(
      at,
      [
        shape(1.37, 110, 1.52, 1.2),
        shape(1, 0, 1.29, 1),
        shape(0.91, 0, 1.29, 0.93),
        shape(0.79, 18, 1.13, 0.78),
        shape(0.57, 44, 1.13, 0.45),
        shape(0.21, 92, 0.96, 0.24),
        shape(0.18, 39, 1.11, 0.18),
        shape(0.08, 39, 1.11, 0.18),
        shape(0.03, 190, 0.72, 0.16),
      ],
      (i, j) => (j & 1 ? lining : bands[i]),
      true,
      0.42,
    )
    const center = shift * 0.135
    const lip = r + 110
    rib(at, lip, r + t * 0.79, center, w * 0.69, d + 63, end, keel, true)
    const width = (w * 1.3) / 7
    for (let i = 0; i < 7; i++) {
      const y = center + (i - 3) * width
      const far = r + t * (i % 3 ? 0.84 : 0.72)
      const fitting = [null, 'drum', null, 'watch', null, null, 'lock'][i]
      rib(at, lip - 22, far, y, 0.47 * width, d, d + 112, i === 3 ? lining : enamel, true, fitting)
      stripe(at, lip + 17, lip + 78, y, width * 0.37, d - 3, i === 3 ? day : glow)
      if (i % 2 === 0) stripe(at, far - 102, far - 43, y, width * 0.31, d - 3, amber)
      for (let j = 0; j < 5; j++) lamp(at(lip + 48, y + (j - 2) * width * 0.14, d - 9), glow, 8)
    }
    lane(at, d + 80, center, w * 0.47, glow)
    pair((s) => {
      const a = at(r + t * 0.64, center + s * w * 0.61, end)
      const b = at(r + t * 1.29, shift + s * w, deck + 473)
      const row = kit.rail(line(a, b), w * 0.079 * unit, t * 0.122 * unit, lining, 13, glow, {
        up: [0, 1, 0],
      })
      for (let i = 1; i < 11; i += 2) {
        const u = i / 12
        beam(
          row[i].at(0, s),
          at(r + 39, center + s * w * (0.68 + 0.235 * u) + shift * u, d + h * u),
          53,
          i % 4 === 1 ? iron : plate,
        )
        beam(row[i + 1].p, at(r + t * 0.42, shift * u, d + h * u), 32, plate)
      }
      const q = center + s * w * 0.49
      rib(at, r - 67, r + 355, q, w * 0.139, end + 11, datum + 171, plate, true)
      for (let j = 0; j < 6; j++) {
        const k = mix(end, datum, j / 6) + 45
        rib(at, r - 92, r + 94, q, w * 0.11, k, k + 68, j === 1 ? enamel : silver)
        lamp(at(r - 98, q, k), j % 2 ? day : amber, 10)
      }
      mast(at, r + t * 0.89, q, end - 380, end + 289, 80, iron, warning)
    })
  }

  // Two rails over an open slot. Transverse ribs stop above the slot,
  // so the void under the crane is visible from the other side.
  function fork(angle, d, w, t, offset) {
    const at = bearing(angle),
      r = limit + 267
    pair((s) => {
      const head = d + (s === 1 ? 0 : 0.127 * (deck - d))
      const gap = w * 0.73 * s
      const h = deck - head
      const rail = bow(
        at(r + 210, gap, head + 14),
        at(r + t * 0.46, gap + offset * 0.27, head + h * 0.66),
        at(r + t * 1.53, gap * 1.43 + offset, deck + 2430),
      )
      const sections = kit.rail(
        rail,
        (u) => (250 + u * t * 0.53) * unit,
        (u) => (w * 0.214 + u * 61) * unit,
        enamel,
        26,
        glow,
        { up: [0, 0, 1], trim: silver },
      )
      kit.seam(sections, 0.24, 1.02, 0.43, 1.02, day, 0, 16)
      cast(
        at,
        [
          [deck + 1690, r - 14, r + t * 1.4, gap + offset, w * 0.47],
          [deck + 170, r - 70, r + t * 0.77, gap, w * 0.445],
          [head + 782, r - 70, r + t * 0.51, gap, w * 0.32],
          [head + 509, r - 70, r + t * 0.84, gap, w * 0.46],
          [head + 107, r - 70, r + t * 0.84, gap, w * 0.46],
          [head, r + 120, r + t * 0.58, gap, w * 0.32],
        ],
        (i, j) => (j & 1 ? lining : i === 3 ? enamel : iron),
        true,
      )
      lane(at, head + 141, gap, w * 0.39, glow, s)
      for (let i = 1; i < 24; i += 2) {
        const step = i / 26
        const q = at(r + 173, gap, head + h * step)
        const o = sections[i].p
        beam(q, o, 51, plate)
        beam(q, sections[i + 2].p, 32, silver)
        lamp(sections[i].at(0.09, 1.03), i % 6 === 1 ? day : glow, 13)
      }
      stripe(at, r + 175, r + t * 0.53, gap, w * 0.061, head - 3, s > 0 ? day : glow)
      mast(at, r + t * 0.84, gap, head + 43, head + 1470, 94, lining, warning)
    })
    for (let j = 0; j < 3; j++) {
      const h = mix(d, deck, 0.58 + j * 0.195)
      rib(at, r + 220, r + t * 0.59, 0, w, h, h + 184, j === 0 ? lining : iron, true)
      stripe(at, r + 252, r + t * 0.51, 0, w * 0.61, h - 5, glow)
      pair((s) => beam(at(r + 243, s * w * 0.67, h), at(r + t * 0.55, 0, h + 471), 54, silver))
    }
  }

  // A raked prow grows out of a curved bank of split galleries. The
  // outer ribs follow the long curve, the medical shuttle guide is flat.
  function sail(angle, d, w, t, s) {
    const at = bearing(angle)
    const h = deck - d
    const l = limit + 320
    const near = (u) => l + 133 * (1 - u) ** 2
    const y = (u) => s * w * (0.74 - 1.53 * u + 0.36 * u * u)
    const width = (u) => w * (0.142 + 0.878 * Math.sin(1.91 * u))
    const far = (u) => l + t * (0.21 + 1.26 * u) + 195
    const shape = (u) => [d + h * u, near(u), far(u), y(u), width(u)]
    const side = (u, k) => y(u) + k * width(u)
    const layers = Array.from({ length: 27 }, (_, i) => shape(((26 - i) * 1.25) / 26))
    cast(
      at,
      layers,
      (i, j) => (j & 1 ? silver : i % 6 === 2 ? lining : j === 2 ? enamel : plate),
      true,
      0.62,
    )
    lane(at, d + h * 0.247, s * w * 0.23, w * 0.54, glow)
    pair((k) => {
      const curve = (u) => at(far(u) - 154, side(u, k) * 0.974, d + h * u)
      const frame = kit.rail(
        curve,
        (u) => (78 + 217 * u) * unit,
        (u) => (82 + 199 * u) * unit,
        enamel,
        37,
        glow,
      )
      kit.beacons(frame, 0, 1.025, white, 2, 12)
      for (let i = 1; i < 17; i++) {
        const v = i / 18
        const p = at(near(v) + 23, side(v, k), d + h * v)
        beam(p, curve(v), i % 5 ? 59 : 102, i % 5 ? lining : enamel)
        beam(p, curve(v + 0.044), 29, iron)
        lamp(p, i % 4 ? day : ice, 8)
      }
    })
    // Narrow continuous hospital windows above a separate shadow gap.
    for (let j = 0; j < 5; j++) {
      const u0 = 0.136 + 0.124 * j
      const v = j % 2
      const h0 = d + h * u0
      const m = side(u0, -s) * 0.96
      const p = at(near(u0) - 32, m, h0)
      const q = at(far(u0) + 62, y(u0), h0)
      const f = bow(p, at(far(u0) + 164, m - s * w * 0.14, h0), q)
      const roof = kit.rail(f, 89 * unit, 96 * unit, v ? silver : enamel, 19, glow)
      kit.seam(roof, -0.42, 1.04, 0.4, 1.04, v ? white : glow, 1, 18)
      kit.beacons(roof, -0.14, 1.072, day, 2, 9)
    }
    stripe(at, near(0) + 72, far(0) - 81, y(0), w * 0.062, d - 3, glow)
    mast(at, far(0.14) - 66, y(0.14), d + 88, d + h * 0.33, 108, enamel, warning)
  }

  // Cantilever crane. Counterweights and cables are rigid and use the
  // same positions for the pilot, the collision service and the workshop.
  function crane(angle, d, w, s) {
    const at = bearing(angle)
    const x = limit + 685
    const lineOf = (u) => at(x + u * 559, w * s * (0.19 - u * 0.67), d + (deck - d) * u)
    const ribbing = kit.rail(lineOf, 244 * unit, 198 * unit, plate, 18, glow)
    const base = deck + 1380
    cast(
      at,
      [
        [base, x - 501, x + 1395, -w * s * 0.5, w * 0.75],
        [deck - 176, x - 518, x + 828, -w * s * 0.28, w * 0.62],
        [d + 1220, x - 449, x + 336, 0, w * 0.29],
        [d + 300, x - 420, x + 98, 0, w * 0.21],
      ],
      (i, j) => (i === 1 && j % 2 === 0 ? enamel : iron),
      true,
    )
    lane(at, d + 429, 0, w * 0.278, glow)
    const hook = at(x, -s * w * 1.47, d + 1618)
    const butt = at(x, w * s, d + 1020)
    const pivot = lineOf(0)
    const jib = kit.rail(line(hook, butt), 171 * unit, 118 * unit, enamel, 16, glow)
    rib(at, x - 294, x + 267, s * w, w * 0.236, d + 768, d + 1578, lining, true, 'watch')
    for (let j = 0; j < 17; j++) {
      const q = jib[j]
      const p = jib[Math.max(0, j - 1)]
      pair((k) => {
        const anchor = q.at(k * 0.87, 0.64)
        beam(anchor, p.at(k * 0.87, -0.53), 28, k === s ? silver : plate)
        if (j % 4 === 0) beam(pivot, anchor, 16, iron)
      })
      lamp(q.at(0, 1.21), j % 4 ? glow : amber, 12.4)
    }
    pair((k) => {
      beam(ribbing[4].at(k, 0), jib[k > 0 ? 0 : 16].p, 47, enamel)
      const end = at(x + 128 * k, -s * w * 1.47, d + 2440)
      beam(jib[0].at(k, 0), end, 17, plate)
      lamp(end, warning, 8, 1)
    })
    rib(at, x - 238, x + 238, -s * w * 1.47, 103, d + 2410, d + 2670, brass, false, 'drum')
    rib(at, x - 262, x + 356, 0, 392, d + 28, d + 555, enamel, true)
    stripe(at, x - 191, x + 203, 0, 37, d + 22, amber)
    mast(at, x + 32, 173, d + 39, d + 684, 69, lining, warning)
  }

  function beacon(angle, d, count) {
    const at = bearing(angle)
    const l = limit + 557
    for (let i = 0; i < count; i++) {
      const v = (i - (count - 1) * 0.5) * 441
      const tip = d + i * 521
      mast(at, l, v, tip, deck + 593, 174, i % 2 ? plate : enamel, i ? warning : glow)
      const join = mix(tip, deck, 0.57)
      pair((s) => {
        const a = at(l, v, join)
        const b = at(l + 417, v + s * 522, deck + 100)
        beam(a, b, 45, lining)
        beam(at(l, v, join + 611), b, 26, iron)
      })
      lamp(at(l, v, tip), glow, 13, 1)
    }
    rib(at, limit + 297, l + 512, 0, count * 279, mix(d, deck, 0.69), deck + 490, enamel, true)
    lane(at, mix(d, deck, 0.7), 0, 309, glow)
  }

  // Swept lines from the landing sill into the district below it. Reach
  // and rake follow each building's actual clear span, not a common ring.
  function bridge(sign, angle, reach, rake) {
    const at = bearing(sign < 0 ? angle + 180 : angle)
    const root = at(3480, 0, deck + 731)
    const far = Math.max(radius * reach, 6860)
    const tip = at(far, 0, sill - radius * (0.23 - rake))
    const middle = at(far * 0.82 + 1110, 0, deck + 674)
    const path = bow(root, middle, tip)
    const row = kit.rail(
      path,
      (t) => unit * (640 + 948 * Math.sin(t * 3.037)),
      (t) => unit * (310 + 584 * Math.sin(t * 2.09)),
      enamel,
      29,
      glow,
      { trim: lining },
    )
    pair((s) => {
      const way = (t) =>
        [...path(t)].map((x, i) => x + at(0, s * (875 + 1548 * Math.sin(t * 2.74)), sill + 247)[i])
      const brace = kit.rail(way, 224 * unit, 201 * unit, plate, 29, glow)
      for (let i = 1; i < 29; i++) {
        const a = brace[i].p
        beam(a, row[i].p, i % 4 === 1 ? 178 : 104, i % 4 === 1 ? enamel : iron)
        beam(a, row[i - 1].p, 56, lining)
        lamp(brace[i].at(0, 1.024), i % 4 ? white : glow, 9)
        if (i % 6 === 4) {
          const b = row[i].at(0, -0.93)
          const c = at(2320, s * 1320, Math.max(sill, deck + 4031))
          beam(b, c, 192, plate)
          beam(a, c, 80, iron)
        }
      }
      kit.seam(row, 0.54 * s, 1.021, 0.61 * s, 1.021, glow)
    })
  }

  return { bed, wall, crane, fork, sail, beacon, bridge, finish, bearing, lane, rib, stripe, cast }
}
