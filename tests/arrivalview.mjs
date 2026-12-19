// Verify each integer lane stop against a Cartesian ray and the same
// origin a pilot would get on a new server snapshot. No render helpers.
import assert from 'node:assert/strict'
import { arrivalPoint } from '../web/clearray.js'
import { stars, portList } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'
import { arrivalSurvey, arrivalPose, nearestClear, transmitted, intervals } from '../web/arrivalview.js'
import { stellarRadius, lens } from '../web/parallax.js'
import { sightline } from '../web/baseline.js'
import { KM_UNIT } from '../web/astrometry.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const make = (id, way, pilot = 'p1') => finalApproach(id, way, pilot, catalog)
assert.equal(transmitted(-8.055), -8.06)
assert.equal(transmitted(1.625), 1.63)
assert.equal(transmitted(-2.135), -2.13) // binary64 value immediately below the rounding boundary
const sample = arrivalSurvey(make(403, 19), 0)
assert.equal(sample.initial.key, 'w33')
assert.deepEqual(sample.initial.runs, [
  { first: 1, last: 11, code: 'clear', screen: '' },
  { first: 12, last: 100, code: 'hidden', screen: 'b19' },
])
assert.equal(nearestClear(sample.initial, 40), 11)
assert.equal(nearestClear(sample.initial, 3), 3)
assert.equal(nearestClear(arrivalSurvey(make(1571, 12), 0).initial, 4), 19)
assert.equal(nearestClear(arrivalSurvey(make(403, 19, 'p500'), 0).initial, 40), 9)
assert.equal(nearestClear({ runs: [{ first: 1, last: 40, code: 'hidden' }] }, 40), null)
assert.equal(
  intervals([
    { km: 1, code: 'clear' },
    { km: 3, code: 'clear' },
  ]).length,
  2,
)

function photometry(balls, x, y, z, point, ex) {
  const X = point[0] - x,
    Y = point[1] - y,
    Z = point[2] - z
  const length = Math.sqrt(X * X + Y * Y + Z * Z)
  const i = X / length,
    j = Y / length,
    k = Z / length
  let blocker = '',
    best = Infinity
  for (const d of balls) {
    if (d.key === ex) continue
    const u = d.x - x,
      v = d.y - y,
      w = d.z - z
    const along = i * u + j * v + k * w
    if (along <= 0) continue
    const m = v * k - w * j,
      n = w * i - u * k,
      p = u * j - v * i
    const intersect = d.r * d.r - m * m - n * n - p * p
    if (intersect <= 0) continue
    const front = along - Math.sqrt(intersect)
    if (front < best && front < length) {
      best = front
      blocker = d.key
    }
  }
  return { blocker, length }
}
function fixed(a, q) {
  if (q.remote != null) {
    const b = stars[q.remote]
    return [(b.x - a.x) * KM_UNIT, (b.y - a.y) * KM_UNIT, (b.z - a.z) * KM_UNIT]
  }
  if (q.type === 'star') return [0, 0, 0]
  if (q.radius) return a.bodies[q.way - 5].slice(0, 3)
  const w = a.ways[q.way]
  return [w[0], w[1], w[6]]
}
const full = process.argv.includes('--sweep')
let places = 0,
  stops = 0,
  lines = 0,
  obscured = 0,
  total = 0,
  partial = 0,
  disagreements = 0,
  windows = 0
let busy = 0,
  variable = 0,
  safeNear = 0,
  safeFar = 0
const changes = {}
const examples = []
const round = (n) => ((n < 0 ? -1 : 1) * Math.floor(Math.abs(n) * 100 + 0.5)) / 100
function inspect(id, to, from) {
  const a = stars[id]
  const balls = [[0, 0, 0, stellarRadius[a.star]], ...a.bodies].map(([x, y, z, r], i) => ({
    x,
    y,
    z,
    r,
    key: i ? 'b' + (i + 4) : 'sun',
  }))
  const t = performance.now()
  const plan = make(id, to)
  const survey = arrivalSurvey(plan, from)
  busy += performance.now() - t
  const w = a.ways[to]
  places++
  assert.equal(survey.read(survey.initial.key, 0).field.way, to)
  if (survey.changes.length) variable++
  const points = new Map()
  // The square inscribed in the view bounds every aspect ratio.
  const cameras = new Map(
    survey.targets.map(({ key, sky }) => [key, lens(sky.yaw, sky.pitch, sky.cone, 400, 400)]),
  )
  for (let km = plan.min; km <= plan.max; km++) {
    const p = arrivalPoint(plan, km)
    const x = w[0] + (round(p.x) - round(plan.hub.x)),
      y = w[1] + (round(plan.hub.y) - round(p.y)),
      z = w[6] + round(p.z || 0)
    const f = survey.read(survey.initial.key, km).field
    assert(f.origin[0] === x && f.origin[1] === z && f.origin[2] === y)
    stops++
    for (const q of f.all) {
      const pt = cameras.get(q.key).project(q.n)
      if (!(pt && pt.x > 0 && pt.x < 400 && pt.y > 0 && pt.y < 400))
        throw Error('outside field ' + [id, to, q.key, km, pt?.x, pt?.y])
      if (!points.has(q.key)) points.set(q.key, fixed(a, q))
      const { blocker, length } = photometry(balls, x, y, z, points.get(q.key), q.key)
      const wall = q.shadow?.center ? q.shadow.disc.key : ''
      if (blocker !== wall) throw Error([id, to, km, q.key, blocker, wall].join(' '))
      assert(Math.abs(length - q.distance) < 1e-5 + length * 2e-15)
      if (wall) obscured++
      if (q.shadow && !q.shadow.full) partial++
      lines++
    }
  }
  for (const row of survey.targets) {
    assert.equal(row.runs[0].first, plan.min)
    assert.equal(row.runs.at(-1).last, 100)
    windows += row.runs.length
    const obs = survey.read(row.key, 10)
    const pose = arrivalPose(obs, 'sky')
    const cam = lens(pose.yaw, pose.pitch, pose.cone, 480, 250)
    const point = cam.project(obs.target.n)
    if (!(point && point.x > 0 && point.y > 0 && point.x < cam.width && point.y < cam.height))
      throw Error('framing ' + [id, to, row.key, point?.x, point?.y])
    if (!row.variable) continue
    changes[row.q.type] = (changes[row.q.type] || 0) + 1
    if (row.runs[0].code === 'clear') safeNear++
    if (row.runs.at(-1).code === 'clear') safeFar++
    total++
    for (let d = plan.min; d <= plan.max; d++) {
      const actual = survey.read(row.key, d)
      const tick = row.runs.find((g) => g.first <= d && d <= g.last)
      assert.equal(tick.code, actual.code)
      assert.equal(tick.screen, actual.screen)
      const match = nearestClear(row, d)
      if (match !== null) assert.equal(survey.read(row.key, match).code, 'clear')
      if (row.beacon) {
        const site = sightline(actual.field, actual.target, catalog)
        if (!!site.dark !== (actual.code === 'hidden') || (!site.dark && site.masks.length)) {
          disagreements++
          if (examples.length < 18)
            examples.push([id, to, row.key, d, actual.code, site.dark?.key, site.masks.length])
        }
      }
    }
  }
}
if (full) {
  for (const a of stars) {
    if (a.id % 512 === 0) console.log('system', a.id, { places, stops, lines, changes })
    for (const to of [...portList(a.id), ...a.gates]) inspect(a.id, to, to ? 0 : a.gates[0])
  }
} else
  for (const [i, w] of [
    [403, 19],
    [0, 0],
    [0, 34],
    [0, 35],
    [0, 18],
    [1571, 12],
    [1533, 12],
    [209, 12],
    [3435, 20],
    [2864, 9],
    [19, 17],
    [3243, 18],
  ])
    inspect(i, w, w ? 0 : 34)
console.log({
  places,
  stops,
  lines,
  obscured,
  partial,
  windows,
  variable,
  total,
  changes,
  safeNear,
  safeFar,
  disagreements,
  examples,
  ms: busy / places,
})
if (full) {
  assert.equal(places, 26294)
  assert.equal(stops, 15206 * 100 + 11088 * 99)
}
console.log(
  'PASS per-pilot arrival, local coordinate quantisation, ray to sphere intersections and clear stop suggestions',
)
