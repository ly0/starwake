import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { cross, unit, dot } from '../web/orbitalframe.js'
import { masks, transmission, solarExposure, shadowRing } from '../web/daylight.js'

const close = (a, b, tol = 2e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`)
function globe(half, theta = 0, azimuth = 0, distance = 1) {
  const v = Math.sin(theta)
  return {
    half,
    distance,
    n: [v * Math.cos(azimuth), v * Math.sin(azimuth), Math.cos(theta)],
    radius: distance * Math.sin(half),
  }
}
// Independent uniform sampling of the projected disk with a golden angle.
// A ray from its centre is intercepted iff the impact parameter to the
// candidate sphere is smaller than its radius, with positive depth.
function sample(light, bodies, n) {
  const x = unit(cross(light.n, Math.abs(light.n[0]) < 0.82 ? [1, 0, 0] : [0, 1, 0]))
  const y = cross(light.n, x)
  const size = light.radius / light.distance
  const masks = bodies
    .filter((b) => b.distance < light.distance)
    .map((d) => {
      return [dot(d.n, x), dot(d.n, y), dot(d.n, light.n), d.radius / d.distance]
    })
  const step = Math.PI * (3 - Math.sqrt(5))
  let visible = 0
  for (let i = 0; i < n; i++) {
    const rho = size * Math.sqrt((i + 0.5) / n),
      angle = step * i
    const a = rho * Math.cos(angle),
      b = rho * Math.sin(angle),
      c = Math.sqrt(1 - rho * rho)
    let hit = false
    for (const [u, v, w, s] of masks) {
      if (a * u + b * v + c * w <= 0) continue
      if ((b * w - c * v) ** 2 + (c * u - a * w) ** 2 + (a * v - b * u) ** 2 < s * s) {
        hit = true
        break
      }
    }
    if (!hit) visible++
  }
  return visible / n
}
for (const a of [1.4, 0.39, 0.0097, 1.74e-9]) {
  const s = globe(a, 0, 0, 100)
  assert.equal(transmission(a, []), 1)
  assert.equal(transmission(a, masks(s, [globe(a)])), 0)
  assert.equal(transmission(a, masks(s, [globe(a, 0, 0, 101)])), 1)
  for (const f of [0.003, 0.27, 0.444, 1, 1.1]) {
    const r = Math.min(Math.PI / 2, f * a)
    const b = globe(r)
    const expected = Math.max(0, 1 - Math.pow(Math.sin(r) / Math.sin(a), 2))
    close(transmission(a, masks(s, [b, b])), expected)
    close(transmission(a, masks(s, [b, globe(r * 0.24)])), expected)
    if (f < 1) assert.equal(shadowRing(0, masks(s, [b])), 1)
  }
}
for (const [a, group] of [
  [
    0.42,
    [
      [0.2, 0.25, -0.21],
      [0.19, 0.27, 0.39],
    ],
  ],
  [
    0.006,
    [
      [0.08, 0.078, 0],
      [0.002, 0.001, 1],
    ],
  ],
  [
    0.002,
    [
      [0.00187, 0.00143, -2.92],
      [0.00113, 0.00102, 2.7],
      [0.0007, 0.0003, 0.53],
    ],
  ],
  [
    0.365,
    [
      [0.279, 0.311, 0],
      [0.133, 0.252, 2.91],
    ],
  ],
  [1, [[1.418, 1.38, 0.53]]],
  [0.000000003, [[0.000000002, 0.0000000031, -1.38]]],
]) {
  const light = globe(a, 0, 0, 100),
    bodies = group.map((p) => globe(...p))
  const list = masks(light, bodies)
  const total = transmission(a, list)
  const expected = sample(light, bodies, 1_250_000)
  console.log('finite source', a, group.length, total, expected)
  close(total, expected, 5e-5)
  close(total, transmission(a, [...list].reverse()))
}

import { sunmarks } from '../web/sunmap.js'
const stats = { port: {}, companion: {}, gate: {}, other: {} }
const companions = []
let partial = 0,
  ambiguous = 0,
  largest = 0
for (const a of stars)
  for (const [i, w] of a.ways.entries()) {
    const f = fieldAt(a.id, i),
      q = solarExposure(f)
    const newPort = a.companion?.[1] === i
    if (newPort) {
      assert.ok(w[5])
      // Establish full illumination / full cover independently, using
      // measured angles with finite stellar radius at the new centre.
      const behind = f.bodies.filter(
        (b) =>
          b.distance < f.light.distance &&
          Math.hypot(...b.n.map((v, k) => v - f.light.n[k])) <
            2 * Math.sin((b.half + f.light.half) / 2),
      )
      if (f.light.spectral === 5) assert.equal(q.kind, 'dark')
      else if (!behind.length) assert.equal(q.kind, 'clear')
      else {
        const blocker = behind.find(
          (b) =>
            2 * Math.sin((b.half - f.light.half) / 2) >
            Math.hypot(...b.n.map((v, k) => v - f.light.n[k])),
        )
        assert.equal(q.kind, 'hidden')
        assert.ok(blocker)
        companions.push([a.id, blocker.way])
      }
    }
    const cases = newPort
      ? stats.companion
      : w[5]
        ? stats.port
        : a.gates.includes(i)
          ? stats.gate
          : stats.other
    cases[q.kind] = (cases[q.kind] || 0) + 1
    const entry = sunmarks(a.id).find((e) => e.way === i)
    if (
      q.kind === 'partial' ||
      q.kind === 'transit' ||
      (cases !== stats.other && q.kind === 'hidden')
    ) {
      assert.ok(entry, `${a.id}/${i} absent from catalogue`)
      assert.equal(entry.kind, q.kind)
      close(entry.fraction, q.fraction)
    } else assert.equal(entry, undefined)
    assert.ok(q.fraction >= 0 && q.fraction <= 1)
    assert.equal(q.list.length > 0, !!f.light.shadow)
    if (q.list.length > 1) ambiguous++
    if (q.kind === 'hidden') assert.equal(q.fraction, 0)
    if (q.kind === 'clear') assert.equal(q.fraction, 1)
    if (q.kind === 'partial' || q.kind === 'transit') {
      partial++
      const full = w[5] || a.gates.includes(i)
      const comparison = sample(
        f.light,
        q.list.map((m) => m.body),
        full ? 60000 : 6144,
      )
      largest = Math.max(largest, Math.abs(comparison - q.fraction))
      close(comparison, q.fraction, full ? 0.00095 : 0.006)
      if (a.id === 0 || a.id === 1718) console.log(a.name, i, q.kind, q.fraction, comparison)
    }
  }
console.log({ stats, partial, ambiguous, largest })
assert.deepEqual(stats.port, { clear: 10697, partial: 127, hidden: 3630, dark: 304 })
assert.deepEqual(stats.companion, { clear: 430, hidden: 11, dark: 7 })
assert.deepEqual(companions, [
  [351, 6],
  [468, 6],
  [693, 16],
  [2538, 8],
  [2547, 14],
  [2851, 7],
  [3180, 17],
  [3396, 8],
  [3398, 6],
  [3594, 7],
  [3790, 7],
])
assert.deepEqual(stats.gate, { clear: 10405, hidden: 447, dark: 225, transit: 2, partial: 9 })
assert.equal(ambiguous, 138)
assert.equal(partial, 1238)
