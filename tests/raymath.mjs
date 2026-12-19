import assert from 'node:assert/strict'
import { critical, arcs, rays, pathAt, diskAxes, diskLatitude } from '../web/bentlight.js'
import {
  chooseProbe,
  fromObserver,
  eligible,
  lensTargets,
  holes,
  probe,
  rayFrame,
  sectionPath,
} from '../web/rayprobe.js'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { surveyStars } from '../web/triangulation.js'
import { opticsBox } from '../web/discviewer.js'
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const pi = Math.PI
// Independent first integral of the null geodesic. Locate the turning
// radius by bisection, remove the square-root singularity, integrate to
// the apsis on a uniform midpoint grid, and exploit orbital symmetry.
function reference(b, steps = 8192) {
  const e2 = 4 / (27 * b * b)
  let left = 0,
    right = 2 / 3
  for (let i = 0; i < 62; i++) {
    const u = 0.5 * (left + right)
    if (u * u * (1 - u) < e2) left = u
    else right = u
  }
  const a = (left + right) * 0.5
  let sum = 0
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    const u = a * (1 - t * t)
    sum += Math.sqrt(a / (a + u - (a * a + a * u + u * u)))
  }
  return { sweep: (4 * sum) / steps, apsis: a }
}
const table = rays()
assert(table.every(Number.isFinite))
assert.equal(table, rays())
assert(Math.abs(1 / (critical * critical) - 4 / 27) < 1e-13)
let deflect = 0,
  closest = 0,
  worst = 0,
  last = Infinity
for (let i = 0; i < 1537; i++) {
  const b = i === 1536 ? 9 : 1 + 10 ** (-7 + ((7 + Math.log10(8)) * i) / 1536)
  const q = pathAt(b),
    ref = reference(b)
  const error = Math.abs(q.end - ref.sweep)
  if (error > deflect) {
    deflect = error
    worst = b
  }
  assert(q.end > pi && q.end < last)
  last = q.end
  if (ref.apsis < 0.48) closest = Math.max(closest, Math.abs(q.sample(q.end * 0.5) - ref.apsis))
  if (i % 43 === 0) {
    for (let j = 1; j < 100; j++) {
      const phi = q.end * j * 0.01
      assert(Math.abs(q.sample(phi) - q.sample(q.end - phi)) < 1e-10)
    }
  }
}
console.log('sweep error', deflect, 'rad at b', worst, 'inverse apsis error', closest)
assert(deflect < 8e-6 && closest < 4e-5)
for (const b of [0, 0.00001, 0.01, 0.1, 0.5, 0.9, 1]) assert.equal(pathAt(b).end, 0)
assert.throws(() => pathAt(-1))
assert.throws(() => pathAt(9.001))
// Independent integration by the first-order energy law along the
// inbound branch. Restrict comparisons to the luminous part of the gas.
let deviations = 0,
  checks = 0
for (let i = 1; i <= 109; i++) {
  const b = 9 * (i / 109) ** 1.62
  const ray = pathAt(b)
  const step = pi / (arcs * 12)
  const scale = Math.min(1, b)
  const f = (u) => scale * Math.sqrt(Math.max(0, 4 / (27 * b * b) - u * u * (1 - u)))
  let u = 0
  for (let j = 1; j < arcs * 12; j++) {
    const phi = j * step * scale
    if (b > 1 && phi >= ray.end * 0.5 - 0.003) break
    const a = f(u),
      v = f(u + 0.5 * step * a),
      w = f(u + 0.5 * step * v),
      z = f(u + step * w)
    u += (step * (a + 2 * v + 2 * w + z)) / 6
    if (u > 1 / 3) break
    if (u < 0.045) continue
    deviations = Math.max(deviations, Math.abs(u - ray.sample(phi)))
    checks++
  }
}
console.log('luminous samples', checks, 'max inverse radius error', deviations)
assert(deviations < 0.00002)
assert.equal(holes.length, 90)
let count = 0,
  maxLat = 0
for (const id of holes) {
  const { right, up, pole } = diskAxes(id)
  for (const v of [right, up, pole])
    for (const w of [right, up, pole]) assert(Math.abs(dot(v, w) - Number(v === w)) < 1e-12)
  for (let i = 0; i < stars[id].ways.length; i++) {
    const ray = fieldAt(id, i).light.n
    const obs = fromObserver(id, ray)
    assert(Math.abs(obs.latitude - diskLatitude(id, ray)) < 1e-12)
    const frame = rayFrame(obs.latitude, obs.longitude)
    assert(Math.abs(dot(frame.eye, frame.up)) < 1e-12)
    for (const [k, v] of [right, up, pole].entries()) assert(Math.abs(dot(v, ray) + frame.eye[k]) < 1e-12)
    maxLat = Math.max(maxLat, Math.abs(obs.latitude))
    count++
  }
}
for (let j = -900; j <= 900; j++) {
  const latitude = (j / 900) * pi * 0.5
  for (const mode of ['blue', 'red', 'shadow', 'return']) {
    const point = chooseProbe(mode, latitude),
      q = probe(...point, latitude)
    if (mode === 'shadow') assert(q.captured && !q.images.length)
    else if (mode === 'return')
      assert(
        q.images.some((k) => k.order === 1 && Math.abs(k.u - 0.238) < 0.00001),
        'missing returning arc at ' + j,
      )
    else assert(q.images.length && q.images[0].order === 0)
    for (const hit of q.images) assert(hit.km > 57 && hit.km < 429 && hit.g > 0 && hit.g < 2)
  }
}
for (const b of [0.03, 0.13, 0.77, 0.999, 1.0001, 1.1, 1.47, 2, 3, 7.5, 8.99]) {
  const points = sectionPath(b)
  assert(points.flat().every(Number.isFinite))
  assert(b < 1 ? Math.hypot(...points.at(-1)) < 1.001 : Math.hypot(...points.at(-1)) > 20)
}
for (const [w, h] of [
  [299, 201],
  [850, 393],
  [1422, 809],
])
  for (const zoom of [0.72, 1, 2.75]) {
    const m = opticsBox(w, h, zoom)
    for (let i = -100; i <= 99; i++) {
      const [x, y] = m.hit(...m.screen(0.01 * i, -0.023 * i))
      assert(Math.abs(x - 0.01 * i) < 1e-11 && Math.abs(y + 0.023 * i) < 1e-11)
    }
  }
let surveys = 0
for (const a of stars) {
  const available = new Set(surveyStars(a.id))
  for (const id of holes) {
    assert.equal(eligible(a.id, id), available.has(id))
    surveys += Number(available.has(id))
  }
  if (a.id % 29 === 0 || a.star === 5) {
    const options = lensTargets(a.id)
    assert.equal(options.length, holes.length)
    if (a.star === 5) assert.equal(options[0].id, a.id)
    for (const q of options) {
      assert(q.legs >= 0 && q.hops >= 0 && eligible(q.entry, q.id))
      assert.equal(q.measure, available.has(q.id))
    }
  }
}
assert(eligible(0, 64) && lensTargets(0)[0].id === 64)
console.log(
  'PASS',
  holes.length,
  'black holes,',
  count,
  'waypoints,',
  surveys,
  'survey pairs, max latitude',
  (maxLat * 180) / pi,
  'deg',
)
