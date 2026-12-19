import assert from 'node:assert/strict'
import { stars, warpSpeed } from '../web/galaxy.js'
import {
  courseFrame,
  coursePlot,
  coursePhase,
  graduations,
  timeAt,
  flightSegment,
  crossings,
  ledger,
} from '../web/course.js'
import { KM_AU, leg } from '../web/astrometry.js'
import { systemPlane, distance, delta, waypoint } from '../web/orbitalframe.js'
import { stellarRadius } from '../web/parallax.js'
const log = ledger()
log.update({ a: stars[0], from: 0, to: 34, aligning: true }, 1)
assert.equal(log.land(0, 0, 34), undefined)
log.update({ a: stars[0], from: 0, to: 34 }, 1)
assert.equal(log.land(16, 0, 28), undefined)
for (let i = 1; i <= 125; i++) {
  log.update({ a: stars[0], from: 0, to: 34 }, 1)
  assert.deepEqual(log.land(0, 0, 34), { id: 0, from: 0, to: 34, hull: 1, recorded: true, key: i })
}
assert.equal(log.read(5), undefined)
assert.equal(log.last().key, 125)
const changing = { a: stars[0], from: 0, to: 34, inbound: { ticks: 223, dock: true, order: 1017 } }
log.update(changing, 2)
changing.inbound = { ticks: 223, dock: false }
log.update(changing, 2)
const actual = log.land(0, 0, 34)
assert.deepEqual(actual.inbound, {ticks:223, dock:false})
assert.ok(Object.isFrozen(actual.inbound))
let slices = 0,
  blocked = 0,
  worstEdge = 0
const all = process.argv.includes('--sweep')
let count = 0,
  shortest = Infinity,
  longest = 0,
  least = 1,
  steep,
  minLeg,
  worstPx = 0,
  worstAxis = 0,
  worstTime = 0
for (const a of stars) {
  if (!all && a.id % 103 && ![0, 16, 224, 2296].includes(a.id)) continue
  const pole = systemPlane(a)
  for (let i = 0; i < a.ways.length; i++)
    for (let j = i + 1; j < a.ways.length; j++) {
      const c = courseFrame(a, i, j, 0.51, pole)
      const p = coursePlot(c, 320, 190)
      const x = p.point(c.a),
        y = p.point(c.b),
        m = p.point(c.at(0.27))
      const error = Math.max(
        Math.abs(x.x - p.left),
        Math.abs(y.x - p.right),
        Math.abs(x.y - y.y),
        Math.abs(m.x - p.x(0.27)),
        Math.abs(p.y - m.y),
      )
      worstPx = Math.max(worstPx, error)
      assert.ok(error < 0.00001)
      const check = leg(a.id, i, j, count % warpSpeed.length)
      worstAxis = Math.max(worstAxis, Math.abs(c.km - check.au * KM_AU))
      const d = delta(c.b, c.a)
      const ratio = Math.hypot(d[0], d[1]) / c.km
      if (ratio < least) {
        least = ratio
        steep = [a.id, i, j, c.km]
      }
      if (c.km < shortest) {
        shortest = c.km
        minLeg = [a.id, i, j]
      }
      longest = Math.max(longest, c.km)
      assert.ok(c.km > 0)
      if (count % 64 === 1 || a.id === 0 || a.id === 2296) {
        for (const part of ['depart', 'approach']) {
          const region = flightSegment(c, part)
          const sub = region.section
          const plot = coursePlot(sub, 1205, 200, 80)
          for (const x of [0, 0.5, 1]) {
            const f = region.station(x)
            assert.ok(Math.abs(x - region.position(f)) < 1e-8)
            const real = plot.point(c.at(f))
            const e = Math.hypot(real.x - plot.x(x), real.y - plot.y)
            assert.ok(e < 0.0005)
            worstEdge = Math.max(worstEdge, e)
          }
          slices++
        }
        const scale = graduations(c.km, p.span)
        assert.ok(scale.ticks.length > 0 && scale.ticks.length < 9)
        for (const tick of scale.ticks)
          assert.ok(Math.abs((p.x(tick.fraction) - p.left) / p.px - tick.km) < 0.0001)
        const seconds = check.time - 2.6
        for (const t of [0, 0.0001, 0.1, 0.39, 0.5, 0.73, 0.999, 1]) {
          const v = coursePhase(c, seconds, check.rate, t)
          const inv = timeAt(c.km / KM_AU, seconds, check.rate, v.fraction)
          worstTime = Math.max(worstTime, Math.abs(inv - seconds * t))
          assert.ok(Math.abs(distance(delta(c.b, v.xyz)) - c.km * (1 - v.fraction)) < 0.00005)
          assert.ok(v.speed >= 0 && v.speed <= check.rate + 1e-11)
        }
        const q = waypoint(a.ways[(j + 4) % a.ways.length])
        const s = c.range(q)
        assert.ok(Math.abs(distance(delta(q, c.at(s.along))) - s.offset) < 0.0001)
      }
      const cuts = crossings(c, stellarRadius[a.star])
      if (cuts.length) blocked++
      for (const z of cuts) {
        assert.ok(z.first > 0 && z.last < 1 && z.first < z.last)
        for (const t of [z.first, z.last]) {
          const r = distance(delta(c.at(t), z.point))
          assert.ok(Math.abs(r - z.radius) < 0.0001)
        }
      }
      count++
    }
  if (all && (a.id + 1) % 1024 === 0) console.log('projected', a.id + 1, count)
}
assert.ok(worstAxis < 0.0001 && worstTime < 1e-7)
if (all)
  assert.equal(
    count,
    stars.reduce((n, s) => n + (s.ways.length * (s.ways.length - 1)) / 2, 0),
  )
console.log({
  count,
  slices,
  blocked,
  worstEdge,
  shortest,
  minLeg,
  longest,
  least,
  steep,
  worstPx,
  worstAxis,
  worstTime,
})
console.log(
  'PASS trip chord and destination, independently measured length, scale marks, inversion of distance versus time',
)
