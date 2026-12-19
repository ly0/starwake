// The pilot beacon is on the axis, outside the pressure sill. The bay is
// measured in metres even on terminals with very different superstructures.
// Everything is batched into the normal yard casting, including collision
// faces. No painted-on door or screen-space substitution for distant bays.
import { districtWorks } from './portcrowns.js'
import * as T from 'three'
import { stationFamilies, stationRadii, serviceBay } from './stationgauge.js'

const circle = Math.PI * 2
const { depth, bore, setback } = serviceBay
const sides = 48
const bronze = 0xa86132,
  dark = 0x162334,
  pier = 0x24364a,
  graphite = 0x101823
const ivory = 0xddd6bd,
  steel = 0x798e9f,
  brass = 0xcb944f
const fire = 0xffad47,
  ice = 0x6ce2ff,
  pearl = 0xeef5ff,
  red = 0xff482e
const badges = [
  brass,
  ivory,
  bronze,
  0x439b8b,
  steel,
  ivory,
  brass,
  bronze,
  0x7fcbd5,
  ivory,
  bronze,
  brass,
  steel,
]

function alignCore(yard, radius) {
  const { metal, light, assembly, points, loading } = yard
  const layers = [metal.pos, light.pos, points]
  const t = new T.Matrix4().makeRotationFromEuler(assembly.rotation)
  const v = new T.Vector3()
  let positive = 0,
    limit = 0,
    negative = 0
  for (const a of layers) {
    for (let i = 0; i < a.length; i += 3) {
      v.fromArray(a, i).applyMatrix4(t).toArray(a, i)
      positive = Math.max(positive, v.z)
      negative = Math.min(negative, v.z)
      limit = Math.max(limit, v.lengthSq())
    }
  }
  assembly.rotation.set(0, 0, 0)
  // Reserve a cylinder ahead of the main casting. A translation towards
  // the stern preserves the shape of existing windows, dishes and trusses.
  const aft = radius - setback - depth - 280
  const r = radius - 80
  let k = r / Math.sqrt(limit)
  const z = Math.min(0, aft - positive * k)
  if (z < 0) {
    const a = metal.pos
    for (let i = 0; i < a.length; i += 3) {
      const dz = a[i + 2] - positive
      const xy = a[i] * a[i] + a[i + 1] * a[i + 1]
      const d = xy + dz * dz
      if (d * k * k + 2 * dz * k * aft + aft * aft <= r * r) continue
      const b = dz * aft
      k = Math.min(k, (Math.sqrt(b * b + d * (r * r - aft * aft)) - b) / d)
    }
  }
  const shift = Math.min(0, aft - positive * k)
  const metres = 1000 / radius
  const scale = k * metres
  const origin = shift * metres
  for (const a of layers) {
    for (let i = 0; i < a.length; i += 3) {
      a[i] *= scale
      a[i + 1] *= scale
      a[i + 2] = a[i + 2] * scale + origin
    }
  }
  metal.scalePlates(scale)
  for (let i = 0; i < loading.length && loading[i].w; i += 2) {
    const source = loading[i]
    v.copy(source).applyMatrix4(t).multiplyScalar(scale)
    source.set(v.x, v.y, v.z + origin, source.w / (scale * scale))
  }
  return { rear: negative * k + shift, face: positive * k + shift }
}

export function fitTerminal(yard, profile) {
  const design = stationFamilies[profile]
  const { metal, light, lamp, runner, loading } = yard
  const radius = stationRadii[profile]
  const core = yard.metal.pos.length ? alignCore(yard, radius)
    : { rear: -radius, face: radius - setback - depth - 300 }
  // The approach deck faces the system plane. A vessel crosses above
  // the city, then enters vertically between the two traffic galleries.
  yard.assembly.rotation.x = -Math.PI / 2
  const unit = 1000 / radius
  const sill = radius - setback
  const finish = badges[design]
  const beacon = [1, 3, 5, 8, 12].includes(design) ? ice : fire
  const step = circle / sides
  const throat = (bore * 0.5) / Math.cos(step * 0.5)
  const point = (a, r, d) => [Math.cos(a) * r * unit, Math.sin(a) * r * unit, (sill - d) * unit]
  // The section is ordered from the throat outwards as seen from space.
  // Rings share corners with the side of the next bay without duplicating
  // their end caps. The loading collar is open down its entire length.
  function sweep(path, color, from = 0, to = circle, count = sides, emissive = false, close = false) {
    const layer = emissive ? light : metal
    const band = (a) => path.map(([r, d]) => point(a, r, d))
    let near = band(from)
    for (let i = 0; i < count; i++) {
      const far = band(from + ((to - from) * (i + 1)) / count)
      for (let k = 1; k < path.length; k++) {
        const paint = Array.isArray(color) ? color[k - 1] : color
        if (paint != null)
          layer.face(
            near[k - 1],
            near[k],
            far[k],
            far[k - 1],
            paint,
            !emissive && paint === steel,
            0.85 + 0.15 * Math.cos(i * 2.317),
          )
      }
      if (close && path.length === 5) {
        if (i === 0) layer.face(near[0], near[3], near[2], near[1], pier)
        if (i === count - 1) layer.face(far[0], far[1], far[2], far[3], pier)
      }
      near = far
    }
  }
  const band = (r, w, d, h, color, a = 0, b = circle, count = sides) =>
    sweep(
      [
        [r, d + h],
        [r, d],
        [r + w, d],
        [r + w, d + h],
        [r, d + h],
      ],
      color,
      a,
      b,
      count,
      false,
      b - a < circle - 0.001,
    )
  const paint = (r, w, d, a, b, n, c) =>
    sweep(
      [
        [r, d],
        [r + w, d],
      ],
      c,
      a,
      b,
      n,
      true,
    )
  // The load paths continue beyond the inner chamber to the civic hub.
  // Rear straps terminate inside the original bearing instead of floating
  // just ahead of unusually thin, swept-back designs.
  const rear = Math.min(sill - 550, Math.max(0, core.rear * 0.3))
  const anchor = Math.max(depth + 1000, sill - rear)
  const seat = Math.min(sill - core.face + 3200, anchor)
  // The moving clamp carriages are stowed behind a faceted liner.
  // Keep the inscribed circle of all 48 facets at least 3,200 metres.
  const liner = throat + 228
  const panel = (r, front, back, a, b, n, color) =>
    sweep(
      [
        [r, back],
        [r, front],
      ],
      color,
      a,
      b,
      n,
      true,
    )
  const rail = (left, right, floor, roof, span, breadth, angle, color, glazing = false) => {
    const chord = (r, d, w) => [
      point(angle - Math.atan2(w, r), Math.hypot(r, w), d),
      point(angle + Math.atan2(w, r), Math.hypot(r, w), d),
    ]
    const [a, b] = chord(left, floor, span),
      [c, d] = chord(right, roof, breadth)
    const [e, f] = chord(left + span * 1.08, floor, span * 0.85),
      [g, h] = chord(right + breadth * 1.08, roof, breadth * 0.85)
    metal.face(a, c, d, b, pier, glazing)
    metal.face(e, f, h, g, color, glazing)
    metal.face(c, g, h, d, brass)
    metal.face(a, b, f, e, dark)
    metal.face(a, e, g, c, color)
    metal.face(b, d, h, f, steel, glazing)
  }
  const ray = (a, r, d, R, D, width, shade) => metal.beam(point(a, r, d), point(a, R, D), width * unit, shade)
  const cobalt = 0x283e53,
    cold = 0x6d9eb6,
    sodium = 0xffad5d
  // Pressure doors in the rear bulkhead. Distinct iris segments and
  // converging light strips give the eye a stationary depth reference.
  const floor = depth + 138
  sweep(
    [
      [0, floor + 28],
      [485, floor + 28],
      [530, floor],
      [1170, floor],
      [1390, depth + 20],
      [1530, depth + 76],
      [2700, depth + 76],
      [2850, depth],
      [liner, depth],
    ],
    [graphite, brass, steel, dark, finish, cobalt, steel, pier],
  )
  paint(544, 29, floor - 3, 0, circle, sides, ice)
  paint(2840, 34, depth - 3, 0, circle, sides, ice)
  for (let j = 0; j < 24; j++) {
    const a = j * step * 2
    band(1510, 1110, depth + 23, 55, j % 2 === 0 ? steel : cold, a + 0.009, a + 2 * step - 0.009, 2)
    paint(1550, 536, depth + 17, a + 0.01, a + 0.023, 1, j % 2 ? beacon : sodium)
    paint(2655, 43, depth + 56, a + 0.03, a + step * 2 - 0.03, 2, ice)
    if (j % 3 === 0) paint(674, 378, floor - 5, a + 0.05, a + 0.115, 1, sodium)
  }
  // Continuous guide vanes between the service galleries. Lights are on
  // the inside of each gallery fascia. Nothing intrudes into the bore.
  for (let k = 0; k < 6; k++) {
    const d = 725 + k * 1260
    sweep(
      [
        [liner, d + 387],
        [throat + 16, d + 276],
        [throat + 16, d + 83],
        [liner, d],
      ],
      [graphite, k % 3 ? cobalt : brass, steel],
    )
    panel(throat + 8, d + 182, d + 213, 0, circle, sides, k === 5 ? sodium : 0x89c7d6)
    for (let i = 0; i < 12; i++) {
      const a = i * step * 4,
        b = a + step * 4
      const mark = i % 3 === 0
      const amber = mark ? sodium : ice
      band(throat + 86, 228, d + 420, 730, mark ? steel : pier, a + 0.074, b - 0.074, 3)
      panel(throat + 63, d + 784, d + 824, a + 0.134, b - 0.134, 2, mark ? ice : 0x436b7b)
      panel(throat + 63, d + 858, d + 875, a + 0.134, b - 0.134, 2, amber)
      for (let j = 0; j < 7; j++) {
        const theta = a + 0.112 + j * 0.049
        lamp(point(theta, throat + 51, d + 480), j % 3 ? ice : sodium, j % 2 ? 11 : 6)
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = i * step * 4,
      tone = i % 3 ? ice : fire
    band(throat + 8, 271, 566, depth - 610, i % 3 ? finish : steel, a - 0.046, a + 0.046, 2)
    for (const face of [-1, 1]) {
      const t = a + 0.025 * face
      panel(throat + 2, 602, depth - 78, t - 0.0034, t + 0.0034, 1, tone)
      for (let j = 0; j < 16; j++) runner(point(t, throat - 2, 602 + j * 466), tone, 14, (j + 0.5) / 16)
    }
    for (let k = 0; k < 4; k++) {
      const d = 1720 + 1620 * k
      for (const sign of [-1, 1]) {
        const edge = a + sign * 0.038
        light.face(
          point(edge, throat + 2, d + 171),
          point(a, throat + 2, d + 40),
          point(a, throat + 2, d - 42),
          point(edge, throat + 2, d + 89),
          tone,
        )
      }
    }
    // Load markings and a deck of floodlights along the raised lip.
    const head = a + step * 2
    for (let j = 0; j < 10; j++) {
      const t = a + 0.06 + j * 0.044
      const foot = 3510 + (j % 2) * 42
      paint(foot, 107, 111, t, t + 0.008, 1, j % 5 === 0 ? fire : 0x97b6c5)
      lamp(point(t, 3655, 47), j % 5 ? pearl : fire, 8.5, j % 5 === 0 ? 0.75 : 0)
    }
    for (let k = 0; k < 4; k++) {
      let t = head - 0.057 + k * 0.038
      band(3806, 236, 186, 215, steel, t - 0.012, t + 0.012, 1)
    }
  }

  const barrel = [
    [liner, depth],
    [liner, 550],
    [throat, 488],
    [throat, 371],
    [throat + 260, 145],
    [3570, 80],
    [3730, 80],
    [3840, 205],
    [4230, 205],
    [4360, 370],
    [4360, 1160],
    // The district lifts seat against a continuous casing. Fill the old
    // recess between the lining and the shafts so that a small hull
    // cannot enter a dead-end pocket behind an air bridge on restore.
    [profile ? 4240 : 4040, 1620],
    [profile ? 4140 : 3940, depth - 630],
    [4450, depth + 270],
    [4280, seat],
    [1900, anchor],
    [0, anchor],
  ]
  sweep(barrel, [
    pier,
    steel,
    cobalt,
    steel,
    ivory,
    graphite,
    bronze,
    finish,
    steel,
    dark,
    pier,
    dark,
    steel,
    graphite,
    steel,
    pier,
  ])
  band(3620, 52, 63, 31, bronze)
  for (let i = 0; i < 12; i++) {
    const a = i * 4 * step,
      b = a + 4 * step,
      mid = a + 2 * step
    const edge = i % 3 === 0
    const nose = edge ? 0 : 92
    band(3820, edge ? 735 : 536, nose, 1100, edge ? finish : steel, a + 0.015, b - 0.015, 4)
    band(4070, edge ? 520 : 360, nose + 1420, 420, edge ? brass : pier, a + 0.042, b - 0.042, 4)
    band(3910, 680, depth - 920, 1190, i % 2 ? pier : steel, a + 0.017, b - 0.017, 4)
    paint(3628, 36, 58, a + 0.035, b - 0.035, 4, edge ? fire : beacon)
    paint(3860, 330, nose - 2, mid - 0.014, mid + 0.014, 2, pearl)
    paint(4150, 84, nose - 3, a + 0.05, mid - 0.04, 3, edge ? fire : ice)
    for (let l = 0; l < 4; l++) {
      const angle = a + l * step
      sweep(
        [
          [throat + 2, depth - 90],
          [throat + 2, 640],
        ],
        l === 2 ? fire : ice,
        angle - 0.0025,
        angle + 0.0025,
        1,
        true,
      )
      for (let j = 0; j < 14; j++) {
        const d = 630 + j * 540
        runner(point(angle, throat - 3, d), l === 2 ? fire : ice, 6.7, (j + 1) / 15)
      }
      lamp(point(angle + 0.037, 3730, 66), l ? pearl : red, l ? 8 : 16, l === 0 ? 0.8 : 0)
    }
    if (profile !== 0) continue
    // Broad tapering ribs with spaced service catwalks, inset guideway
    // lamps and running numbers made from an ordered row of light bars.
    sweep(
      [
        [3910, 6800],
        [4140, 1650],
        [4380, 1210],
        [4770, 7030],
        [3910, 6800],
      ],
      [graphite, steel, edge ? finish : pier, bronze],
      a + 0.112,
      b - 0.112,
      3,
      false,
      true,
    )
    for (const d of [1980, 4110, 6320]) {
      band(3990, 486, d, 370, dark, a + 0.028, b - 0.028, 4)
      paint(4270, 100, d - 3, mid - 0.13, mid + 0.13, 4, beacon)
    }
    for (const sign of [-1, 1]) {
      const t = mid + 0.15 * sign
      metal.beam(point(t, 4300, 1380), point(t, 4700, depth + 240), 82 * unit, brass)
      metal.beam(point(t, 4420, depth + 50), point(t, 1920, anchor - 50), 133 * unit, pier)
      for (let j = 0; j < 22; j++) {
        lamp(point(t, 4440 + j * 16, 1650 + j * 290), j % 6 ? pearl : fire, 4 + (j % 2), j % 6 ? 0 : 1)
      }
    }
    if (edge) {
      for (let j = 0; j < 5; j++) {
        const t = mid - 0.153 + j * 0.057
        paint(4310, 134, -3, t, t + 0.018, 1, fire)
        lamp(point(t, 4440, -6), beacon, 18, j === 0 ? 1 : 0)
      }
    }
  }
  if (profile !== 0) {
    districtWorks(profile, yard, { lip: 4360*unit, top: sill*unit, base: (sill-depth)*unit, unit })
    chamberLights(loading, sill, unit)
    return
  }
  // The orbital interchange links the airlock to the old city. Model
  // full-height transit spans, suspended galleries and their support
  // webs, all rigidly attached to the installation. Different offices
  // have different pier counts, cooling wings and occupancies.
  const spread = Math.min(15500, radius * 0.409)
  const transit = Math.min(17100, Math.max(depth + 1720, anchor * 0.465))
  const feet = Math.min(anchor - 1200, transit + Math.min(4300, anchor * 0.31))
  const piers = [6, 5, 4, 4, 6, 3, 5, 4, 4, 6, 5, 3, 3][design]
  const outer = spread
  const lift = (u) => depth + (anchor - depth) * u
  const trunk = (d) =>
    d <= seat
      ? 4450 - ((d - depth - 270) * 170) / Math.max(100, seat - depth - 270)
      : 4280 - (2380 * (d - seat)) / Math.max(100, anchor - seat)
  const floors = Math.min(12, Math.max(2, Math.floor((anchor - depth - 500) / 1740)))
  for (let i = 0; i < floors; i++) {
    const at = lift((i + 0.32) / floors),
      r = trunk(at) - 160
    const width = Math.min(667, ((anchor - depth) / floors) * 0.37)
    const district = i % 3 === 1
    const face = district ? finish : i % 2 ? graphite : cold
    band(r, district ? 881 : 489, at, width, face)
    band(r + 344, district ? 563 : 219, at + width * 0.82, width * 0.125, dark)
    for (let j = 0; j < 12; j++) {
      const a = step * j * 4,
        b = a + step * 4
      const R = r + (district ? 886 : 496)
      if ((j + 3 * design + i) % 5 !== 0) {
        sweep(
          [
            [R, at + 16],
            [R, at + 48],
          ],
          (i + j) % 4 ? 0x74b4c9 : fire,
          a + 0.06,
          b - 0.01,
          4,
          true,
        )
        sweep(
          [
            [R, at + 73],
            [R, at + 86],
          ],
          (i + j) % 5 ? 0x668d9e : pearl,
          a + 0.164,
          b - 0.04,
          3,
          true,
        )
      }
      for (let k = 0; k < 6; k++) {
        const ang = a + 0.015 + k * 0.081
        lamp(
          point(ang, R + 17, at + width * 0.67),
          k % 4 === 0 ? ice : pearl,
          9 + (k % 3),
          k === 0 ? 0.38 : 0,
        )
      }
    }
  }
  // Stepped freight rails support a suspended half-ring on either side
  // of each slip. The sky is visible between every pair of main arches.
  for (let j = 0; j < piers; j++) {
    const a = ((j + 0.11) * circle) / piers + design * 0.527
    const theta = Math.PI / piers
    const r = outer * (j % 2 ? 0.88 : 1)
    const d = transit + (j % 2 ? 700 : 0)
    const accent = j % 3 ? beacon : fire
    const tint = j % 2 ? steel : finish
    const arcA = a - theta * 0.855,
      arcB = a + theta * 0.855
    const shell = Math.max(6, Math.ceil((arcB - arcA) / step))
    const x0 = 4100,
      x1 = Math.max(4400, r * 0.77)
    band(x1, r - x1 + 380, d + 130, 843, tint, arcA, arcB, shell)
    band(x1 - 143, r - x1 + 1048, d + 972, 505, cobalt, arcA, arcB, shell)
    band(r + 600, 590, d + 637, 340, steel, arcA, arcB, shell)
    band(r + 362, 422, d + 93, 588, dark, arcA + 0.05, arcB - 0.05, shell)
    sweep(
      [
        [r + 809, d + 210],
        [r + 809, d + 321],
      ],
      accent,
      arcA + 0.06,
      arcB - 0.06,
      shell,
      true,
    )
    paint(r + 796, 133, d + 620, arcA + 0.09, arcB - 0.09, shell, 0x5ca5bb)
    // Rail ties give the ring a sense of scale even at long range.
    for (let k = 0; k < shell; k++) {
      const t = arcA + ((k + 0.5) * (arcB - arcA)) / shell
      ray(t, x1, d + 116, r + 484, d + 24, 68, pier)
      ray(t, r + 435, d + 22, r + 1166, d + 844, 64, tint)
      lamp(point(t, r + 1188, d + 882), k % 3 === 1 ? pearl : ice, 17.7, k % 6 === 0 ? 0.41 : 0)
      // Recessed bays between paired pressure bulkheads.
      for (let n = 0; n < 13; n++) {
        const u = t + (n - 6) * 0.0074
        lamp(point(u, r + 810, d + 430), n % 4 ? pearl : ice, 8 + (n % 4))
      }
    }
    for (const sign of [-1, 1]) {
      const t = a + sign * theta * 0.32
      const root = Math.min(5310, r * 0.79)
      const off = theta * 0.067
      rail(x0, r * 0.75, d - 210, depth + 1620, 593, 465, t, tint, true)
      ray(t, x0, d - 90, r + 628, d + 920, 255, steel)
      ray(t, r * 0.695, d + 455, root, depth - 65, 143, finish)
      // Suspended arcs tie the elevated ring to the pressurised
      // section. Each deck is supported by an independent arch.
      const slots = 9
      for (let i = 0; i < slots; i++) {
        const rib = (u) => [
          x0 + (r + 300 - x0) * (u * u * 0.8 + u * 0.2),
          depth - 282 + (d - depth + 724) * (u * (1.9 - 0.9 * u)),
        ]
        const [a0, b0] = rib(i / slots),
          [a1, b1] = rib((i + 1) / slots)
        for (const side of [-1, 1]) {
          ray(t + side * off, a0, b0, a1, b1, 108, tint)
          ray(t + side * off, a0 + 301, b0 + 75, a1 + 301, b1 + 75, 53, dark)
        }
        metal.beam(point(t - off, a0, b0), point(t + off, a1, b1), 61 * unit, i % 2 ? brass : steel)
        metal.beam(point(t + off, a0, b0), point(t - off, a1, b1), 61 * unit, i % 2 ? steel : brass)
        runner(point(t, a0 + 418, b0), accent, 29, (i + 1) / 10)
      }
      const bottom = Math.max(feet + 400, anchor - 2000)
      rail(1870, r * 0.842, bottom, d + 1222, 471, 710, t, tint, true)
      ray(t, 2460, bottom, r + 700, d + 1432, 148, finish)
      ray(t, 2490, bottom, r - 400, d + 1420, 112, steel)
      for (let k = 0; k < 8; k++) {
        const a = t + (k - 3.5) * 0.042
        const w = (k + design + j) % 3
        const tower = r * (0.82 + 0.04 * w)
        const h = Math.min(4930, (d - depth + 2300) * 0.8) * (k === 3 ? 1.04 : 0.39 + 0.22 * w)
        const high = d + 660 - h
        rail(tower, tower + 280, d + 740, high, 188, 93, a, w ? steel : finish, true)
        ray(a, tower + 285, high + 220, tower + 302, high - 145, 42, bronze)
        lamp(point(a, tower + 320, high - 180), k === 3 ? red : pearl, 27, k === 3 ? 0.7 : 0)
        for (let f = 0; f < 18; f++) {
          const u = f / 18
          lamp(point(a + 0.009, tower + 460 - u * 228, high + h * u), f % 5 ? ice : fire, 8.7)
        }
      }
      // Ribs just under the docking ring. A ship is never directed into
      // these slits. The usable approach remains the centre cylinder.
      const flank = a + sign * theta * 0.59
      rail(4360, 4260, depth + 280, 2370, 270, 84, flank, tint)
      ray(flank, 4450, depth - 82, 4750, 5102, 73, steel)
    }
    // Cross-ties to the centre hub and a narrow ring of rail windows.
    for (let k = 0; k < 4; k++) {
      const dir = a + theta * (k / 3 - 0.5) * 1.47
      ray(dir, 3400, d + 484, r + 250, d + 530, 133, graphite)
      ray(dir, 3520, d + 420, r, d + 240, 78, steel)
      for (let i = 0; i < 20; i++)
        lamp(point(dir, 3590 + ((r - 3700) * i) / 20, d + 172), i % 6 ? pearl : ice, 11.4)
    }
  }

  chamberLights(loading, sill, unit)
}

function chamberLights(loading, sill, unit) {
  // A soft pool on the interior responds to the same timer as the traffic
  // lights. The normal yard shader has a fixed six-emitter budget.
  for (let i = 0; i < 2; i++) {
    const k = loading.findIndex((v, j) => j % 2 === 0 && !v.w)
    if (k < 0) break
    loading[k].set(0, 0, (sill - 1400 - i * 4250) * unit, 1 / (5850 * unit) ** 2)
    loading[k + 1].set(0.28, 0.63, 1, 0)
  }
}
