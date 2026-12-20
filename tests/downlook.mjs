// Numerical checks for the advisory readout. No flight commands or world
// mutation are needed. The last part uses the same surveys as the worker.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import {
  Crust,
  offsetPoint,
  unitPoint,
  flightSpan,
  skidHeight,
  headingDelta,
  rangeBearing,
} from '../web/crust.js'
import { forestCache, surveyRadius } from '../web/stand.js'
import { groundCourse, steering, surveyTrack, landingChecks } from '../web/downlook.js'

const R = 6300000,
  angle = Math.PI / 180
const plain = { R, chart: { air: 1 }, solid: true, level: () => 20 }
const same = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + ' ≠ ' + b)
const flight = {
  phase: 'air',
  at: [0, 0],
  height: skidHeight + 99,
  skids: 79,
  speed: 100,
  side: 0,
  vs: 0,
  groundSpeed: 100,
  yaw: 0,
  pitch: 0,
  bank: 0,
  wind: [0, 0],
  focus: { at: offsetPoint([0, 0], 0, 1000, R) },
  surface: { ceiling: 20 },
}
const pose = (overrides) => ({ ...flight, ...overrides })
function seen(s, items = []) {
  const points = []
  for (const [along, across, top = 150, width = 4, kind = 1] of items) {
    const a = groundCourse(s, plain)
    const at = offsetPoint(
      s.at,
      Math.sin(a) * along + Math.cos(a) * across,
      Math.cos(a) * along - Math.sin(a) * across,
      R,
    )
    points.push(...unitPoint(at, R), top, width, kind)
  }
  return { at: s.at, points: new Float64Array(points) }
}
for (const s of [
  flight,
  pose({ yaw: Math.PI / 2, at: [0, Math.PI - 0.00001] }),
  pose({ yaw: 0, at: [Math.PI / 2 - 0.00003, 1.1] }),
  pose({ yaw: Math.PI, at: [-Math.PI / 2 + 0.00003, 1.1] }),
  pose({ speed: -100 }),
  pose({ speed: 0, side: -100 }),
  pose({ speed: 98, wind: [12, -7], yaw: 1.2, side: 31 }),
]) {
  const field = seen(s, [
    [286, flightSpan + 1],
    [87, flightSpan + 6],
    [450, -1, 248, 12, 5],
    [-68, 2],
    [640, 1],
  ])
  const q = surveyTrack(plain, s, field)
  assert.ok(q.complete)
  same(q.duration, 6)
  same(q.distance, 600)
  assert.ok(q.step <= 14)
  assert.equal(q.samples[q.hit].kind, 1)
  assert.equal(q.samples[q.closest].kind, 5)
  assert.ok(q.hit * q.step > 255 && q.hit * q.step < 286)
  same(q.least, -149)
  assert.equal(q.samples.at(-1).ceiling, 20)
  assert.equal(q.samples[0].ceiling, 20)
}
const flat = surveyTrack(plain, flight, seen(flight))
same(flat.least, 79)
assert.equal(flat.hit, -1)
const dive = surveyTrack(plain, pose({ vs: -20 }), null)
same(dive.least, -41)
assert.ok(!dive.complete && dive.hit * dive.dt >= 3.95 && dive.hit * dive.dt < 4.1)
const old = seen(flight, [[150, 0]])
old.at = offsetPoint(flight.at, surveyRadius - 535, 0, R)
const fallback = surveyTrack(plain, flight, old)
assert.equal(fallback.complete, false)
assert.equal(fallback.hit, -1)
const ridge = surveyTrack(
  { ...plain, level: (p) => (p[1] * R > 18 && p[0] * R > 410 ? 183 : 22) },
  flight,
  null,
)
same(ridge.least, -84)
assert.ok(ridge.hit * ridge.step >= 410)
const sprint = surveyTrack(plain, pose({ groundSpeed: 680 }), null)
same(sprint.distance, 3400)
same(sprint.duration, 5)
const narrow = surveyTrack(plain, flight, seen(flight, [[300, flightSpan + 0.009, 100, 0.01, 2]]))
assert.equal(narrow.samples[narrow.hit].kind, 2)
for (const s of [
  pose({ phase: 'orbit' }),
  pose({ groundSpeed: 3 }),
  pose({ height: 6001 }),
  pose({ phase: 'settle' }),
])
  assert.equal(surveyTrack(plain, s, null), null)
assert.equal(surveyTrack({ ...plain, solid: false }, flight, null), null)
same(groundCourse(pose({ wind: [11, 2], height: 0 }), plain), Math.atan2(11, 102))
same(groundCourse(pose({ wind: [11, 2], auto: true }), plain), 0)
same(groundCourse(pose({ side: 100, speed: 0 }), plain), Math.PI / 2)
same(steering(pose({ speed: -100 }), plain).closing, -100)
for (const sign of [-1, 1]) {
  const yaw = sign * 179 * angle
  const focus = { at: offsetPoint([0, 0], 1000 * Math.sin(-yaw), 1000 * Math.cos(yaw), R) }
  const turn = steering(pose({ yaw, focus }), plain)
  same(turn.angle, sign * 2 * angle)
  assert.equal(turn.degrees, 2)
  same(turn.closing, 100 * Math.cos(2 * angle))
}
for (const k of [{ phase: 'ground' }, { legs: 3 }, { recall: true }, { focus: { at: [0, 0] } }])
  assert.equal(steering(pose(k), plain), null)
const all = (s) => landingChecks(s).map((q) => q[1])
assert.ok(all(pose({ skids: 180, groundSpeed: 150, bank: -0.37, pitch: 0.33, vs: -22 })).every(Boolean))
assert.ok(
  !all(
    pose({ skids: 180.1, groundSpeed: 150.1, bank: -0.371, vs: 22.1, surface: { block: '地面占用' } }),
  ).some(Boolean),
)
assert.equal(all(pose({ pitch: -0.331 }))[3], false)

const charts = await chartworld('terrainProof')
const types = new Set()
let tracks = 0,
  scanned = 0,
  obstacles = 0
const times = []
for (const [chart] of charts) {
  const c = new Crust(chart)
  if (!c.solid || types.has(chart.terrain)) continue
  types.add(chart.terrain)
  const home = chart.sites[0].at,
    cache = forestCache(c, home)
  const { soundings } = cache.update(0, 0)
  assert.ok(soundings.points instanceof Float64Array)
  assert.equal(cache.update(160, 0).soundings, null)
  assert.equal(soundings.points.length % 6, 0)
  obstacles += soundings.points.length / 6
  assert.ok(soundings.points.some((v, i) => i % 6 === 5 && v === 5))
  for (let i = 0; i < 18; i++) {
    const yaw = (2 * Math.PI * i) / 18
    const s = pose({
      at: home,
      height: chart.sites[0].h + 94,
      groundSpeed: 587,
      speed: 587,
      yaw,
      surface: {},
    })
    const start = performance.now()
    const result = surveyTrack(c, s, soundings)
    times.push(performance.now() - start)
    assert.ok(result.complete && Number.isFinite(result.least))
    const end = offsetPoint(home, result.distance * Math.sin(yaw), result.distance * Math.cos(yaw), c.R)
    assert.ok(result.samples.at(-1).surface + 1e-6 >= c.level(end))
    same(headingDelta(rangeBearing(home, end, c.R).az, result.course), 0)
    for (const q of result.samples) {
      assert.ok(q.ceiling >= q.surface && Number.isFinite(q.clearance))
      if (q.kind >= 0) scanned++
    }
    tracks++
  }
  const moved = cache.update(800, 0).soundings
  assert.ok(moved && moved !== soundings)
}
assert.equal(types.size, 6)
assert.ok(scanned > 0)
times.sort((a, b) => a - b)
console.log({
  tracks,
  types: types.size,
  obstacles,
  scanned,
  p50: times[Math.floor(times.length * 0.5)].toFixed(2),
  p95: times[Math.floor(times.length * 0.95)].toFixed(2),
})
