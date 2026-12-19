// Independent checks of every recharted harbour and ALL possible chords
// on the founding chart. Use actual grid origins, including any nonzero
// berth offset. No visibility flag from the production relocation solver.
import assert from 'node:assert/strict'
import { galaxy, stars, portList, gateDest } from '../web/galaxy.js'
import { berthLayout } from '../web/gridlayout.js'
import { beforeHubs, beforeFeeders } from '../tools/origin-chart.mjs'
import { deepRoute } from '../web/midcourse.js'
import { leg, orbitalAltitude, KM_AU } from '../web/astrometry.js'
import { distance, delta, dot, waypoint, unit, scale, sum } from '../web/orbitalframe.js'
import { fieldAt } from '../web/parallax.js'
const prior = beforeFeeders(galaxy)
const earlier = beforeHubs(galaxy)
const n100 = (x) => (Math.sign(x) * Math.round(Math.abs(x) * 100)) / 100
const station = (s, i) => {
  const [x, y, z] = waypoint(s.ways[i])
  const [u, v] = gateDest(s, i) != null ? [-7.8, 10.4] : berthLayout(s, i, galaxy.anchorages)
  return [x - n100(u), y + n100(v), z]
}
const d = (a, b) => distance(delta(a, b))
function closest(p, a, b) {
  const v = delta(b, a)
  return d(p, sum(a, scale(v, Math.max(0, Math.min(1, dot(delta(p, a), v) / dot(v, v))))))
}
let moved = 0,
  chords = 0,
  minimum = Infinity,
  pairs = 0,
  range = Infinity,
  maxError = 0,
  examples = 0,
  smallest,
  diff = 0,
  lower = 0
const heights = [],
  diameters = []
const noChange = (m) => !m.formerHub
for (const next of stars) {
  const id = next.id,
    old = earlier.stars[id]
  const center = waypoint(next.ways[0])
  for (const i of portList(id)) {
    for (const g of next.gates) {
      const r = leg(id, i, g).au
      assert.ok(r > 1)
      if (i === 0 && next.formerHub) assert.ok(r < 30 || r > 42)
      range = Math.min(range, r)
      pairs++
    }
    const w = next.ways[i]
    if (!w[3]) heights.push(orbitalAltitude(next, i).altitude)
  }
  const code = (b, h, t = 0) => 2 ** 25 + b * 8192 + h * 1024 + t
  const live = (b, h, t) => code(b, h, t) + 63 * 64 * 8192
  if (noChange(next)) {
    assert.equal(deepRoute(next, live(1, 0, 0), galaxy), undefined)
    continue
  }
  moved++
  const body = next.bodies[next.ways[0][2] - 1]
  const alt = orbitalAltitude(next, 0)
  assert.ok(alt.altitude >= 2299 && alt.altitude <= 1.61 * body[3] + 2)
  assert.ok(Math.abs(orbitalAltitude(old, 0).altitude - 32100) < 1)
  assert.equal(next.ways[0][5], 1)
  assert.equal(next.ways[0][3], 0)
  assert.deepEqual(waypoint(old.ways[0]), next.formerHub)
  const normal = (q) => dot(unit(delta(q, body)), unit(body))
  const error = Math.abs(normal(center) - normal(next.formerHub))
  assert.ok(error < 0.00016)
  maxError = Math.max(error, maxError)
  const oldSky = fieldAt(id, 0, undefined, 'port')
  const site = fieldAt(id, 0)
  const before = oldSky.byKey.get(oldSky.home),
    after = site.byKey.get(site.home)
  assert.ok(after.half > before.half)
  assert.ok(Math.abs(after.distance - alt.center) < 0.000005)
  diameters.push((360 * after.half) / Math.PI)
  if (alt.altitude < alt.radius) lower++
  const points = old.ways.map((_, i) => station(old, i))
  for (let j = 1; j < points.length; j++) {
    for (let k = 0; k < j; k++) {
      const gap = closest(center, points[k], points[j])
      if (gap < minimum) {
        minimum = gap
        smallest = [id, k, j]
      }
      chords++
      assert.ok(gap >= 3000, `${id} / ${k} → ${j} distance ${gap}`)
    }
  }
  // Use independent earlier/current objects without the history flag
  // as controls for each encoded source and hull. Technical addresses
  // must also remain within the same 26 bits on the wire.
  const test = { ...prior.stars[id] }
  delete test.formerHub
  const dated = { ...next }
  for (let j = 1; j < points.length; j++) {
    for (let h = 0; h < 8; h++) {
      const t = 1 + ((id * 31 + j * 5 + h) % 14)
      for (const key of h ? [t] : [0, t]) {
        const i = code(j, h, key),
          b = live(j, h, key)
        assert.ok(b < 2 ** 26)
        const a = deepRoute(old, i, earlier),
          c = deepRoute(dated, i, galaxy)
        const now = deepRoute(test, i, prior),
          fresh = deepRoute(dated, b, galaxy)
        if (a) {
          assert.ok(c?.historic)
          assert.deepEqual(c.point, a.point)
          assert.equal(c.frames, a.frames)
          assert.equal(c.u, a.u)
          examples++
        } else assert.equal(c, undefined)
        if (now) {
          assert.ok(fresh && !fresh.historic)
          assert.deepEqual(fresh.point, now.point)
          assert.equal(fresh.u, now.u)
          assert.equal(fresh.frames, now.frames)
          examples++
          if (c && Math.abs(d(c.point, fresh.point)) > 1) diff++
        } else assert.equal(fresh, undefined)
      }
    }
  }
}
const dist = (l) => {
  const b = l.sort((a, b) => a - b)
  return [b[0], b[(b.length - 1) >> 1], b.at(-1)]
}
console.log({
  pairs,
  range,
  moved,
  lower,
  heights: dist(heights),
  diameters: dist(diameters),
  chords,
  minimum,
  smallest,
  maxError,
  examples,
  diff,
})
assert.equal(moved, 2154)
assert.equal(pairs, 42990)
assert.equal(range.toFixed(6), '1.264328')
assert.equal(heights.length, 8645)
assert.ok(chords > 700000 && examples > 900000 && diff > 300000)
console.log(
  'PASS primary-port clearances, preserved midflight fixes, new flight markers and sky angles',
)
