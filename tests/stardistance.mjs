// Compute the line of sight in km using the navigation frame rather than
// the telescope frame. Against physical spheres, test the ray in Cartesian
// space before projecting it onto the camera's angular chart.
import assert from 'node:assert/strict'
import { stars, gateDest } from '../web/galaxy.js'
import { fieldAt, lens, radians, coversRay, stellarRadius, angle } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { KM_LY, location, relativeTo } from '../web/lightyear.js'
import { KM_AU } from '../web/astrometry.js'
import { direction, skyExposure } from '../web/firmament.js'
import {
  primary,
  neighbourField,
  stellarPair,
  baselineReadout,
  parallaxView,
  primaryView,
  alternative,
} from '../web/neighbours.js'

const size = (v) => Math.hypot(...v)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a) => a.map((v) => v / size(a))
const nav = (v) => [v[0], v[2], v[1]]
const angleBetween = (a, b) => Math.atan2(size(cross(a, b)), dot(a, b))
const near = (a, b, eps = 1e-10) => assert(Math.abs(a - b) < eps, `${a} expected ${b} tolerance ${eps}`)
const camera = ({ yaw, pitch, cone }) => lens(yaw, pitch, cone, 1120, 900)
function cover(ray, balls) {
  let best = Infinity,
    winner
  for (const { pos, rad, key } of balls) {
    const along = dot(ray, pos)
    if (along <= 0) continue
    const transverse = size(cross(ray, pos))
    if (transverse >= rad) continue
    const hit = along - Math.sqrt(rad * rad - transverse * transverse)
    if (hit < best) {
      best = hit
      winner = key
    }
  }
  return winner
}
function bodies(a, w) {
  return [[0, 0, 0, stellarRadius[a.star]], ...a.bodies].map(([x, y, z, rad], i) => ({
    pos: [x - w[0], y - w[1], z - w[6]],
    rad,
    key: i ? 'b' + (i + 4) : 'sun',
  }))
}
// The exact centre is covered even if the cosine rounds to unity.
const micro = { n: [1, 0, 0], half: 2e-10 }
assert.equal(coversRay(micro, { x: 1, y: 0, z: 0 }), true)
assert.equal(coversRay(micro, { x: 1, y: 2.1e-10, z: 0 }), false)
const full = process.argv.includes('--sweep')
const cases = [
  [0, 0],
  [0, 34],
  [0, 35],
  [1179, 33],
  [1509, 26],
  [2542, 36],
  [4077, 31],
]
const stats = {
  charts: 0,
  lines: 0,
  covered: 0,
  changed: 0,
  partial: 0,
  worst: 0,
  maxDirection: 0,
  maxKm: 0,
  reflex: 0,
}
const turns = []
function check(id, i, ref) {
  const a = stars[id],
    way = location(id, i),
    dots = bodies(a, a.ways[i])
  const field = neighbourField(i === 0 ? ref : fieldAt(id, i))
  assert.equal(field.far.length, a.links.length)
  stats.charts++
  for (const remote of a.links) {
    const q = field.suns.get(remote)
    const target = location(remote),
      vec = relativeTo(way, target),
      base = relativeTo(location(id), target)
    const dist = size(vec),
      n = unit(vec)
    const delta = size(q.n.map((d, j) => d - nav(n)[j]))
    const distError = Math.abs(dist - q.distance)
    stats.maxKm = Math.max(stats.maxKm, distError)
    stats.maxDirection = Math.max(stats.maxDirection, delta)
    assert(delta < 2e-15 && distError < dist * 1.25e-15)
    assert.equal(gateDest(a, q.way), remote)
    assert.equal(q.direct, true)
    assert.equal(field.byKey.get('r' + remote), q)
    if (q.way === i) assert.equal(q.gap, null)
    else {
      const g = relativeTo(way, location(id, q.way))
      near(angleBetween(g, vec), q.gap, 2e-15)
      near(size(g), q.gate.distance, 1e-4)
    }
    const c = cover(n, dots),
      without = cover(unit(base), dots)
    const ray = direction(id, remote, field.origin)
    assert.equal(field.bodies.some((b) => coversRay(b, ray)) || coversRay(field.light, ray), !!c)
    assert.equal(c, q.shadow?.center ? q.shadow.disc.key : undefined)
    stats.lines++
    if (c) stats.covered++
    if (q.shadow && !q.shadow.full) stats.partial++
    if (c !== without) stats.changed++
    const t = angleBetween(base, vec)
    near(t, q.turn, 1.3e-15)
    turns.push((t * 3600) / radians)
    near(q.half, Math.asin(stellarRadius[stars[remote].star] / dist), 2e-18)
    near(q.change, dist - size(base), dist * 9e-16)
    const pair = stellarPair(field, q, ref)
    const other = relativeTo(location(id, 0), target)
    near(pair.turn, angleBetween(other, vec), 1e-15)
    near(pair.change, dist - size(other), dist * 9e-16)
    near(pair.span, size(relativeTo(location(id, 0), way)), 0.0001)
    const view = camera(parallaxView(q, pair))
    for (const v of [pair.base, q.n]) {
      const p = view.project(v)
      assert(p && p.x > 260 && p.x < 860 && p.y > 150 && p.y < 750)
    }
    const first = camera(primaryView(field, q))
    const p = first.project(q.n)
    assert(p && p.x >= 0 && p.x < first.width && p.y >= 0 && p.y < first.height)
    if (q.gate && !q.dark && q.gap < 110 * radians) {
      const g = first.project(q.gate.n)
      assert(g && g.x > 0 && g.x < first.width && g.y > 0 && g.y < first.height)
    }
    const v = camera(q.fit),
      center = v.project(q.n)
    const err = Math.hypot(center.x - v.width / 2, center.y - v.height / 2)
    stats.worst = Math.max(stats.worst, err)
    assert(err < 0.8)
    if (q.gap > Math.PI / 2) stats.reflex++
  }
}
if (full) {
  for (const a of stars) {
    const ref = fieldAt(a.id, 0)
    for (let i = 0; i < a.ways.length; i++) check(a.id, i, ref)
  }
} else for (const [id, i] of cases) check(id, i, fieldAt(id, 0))
turns.sort((a, b) => a - b)
console.log(stats, {
  median: turns[Math.floor(turns.length / 2)],
  p95: turns[Math.floor(turns.length * 0.95)],
  max: turns.at(-1),
})
if (full) {
  assert.equal(stats.lines, 316296)
  assert.equal(stats.charts, 115712)
  assert.equal(stats.covered, 39612)
  assert.equal(stats.changed, 9)
}

const a = fieldAt(0, 0),
  b = fieldAt(0, 35)
const f = neighbourField(a, 26)
const q = f.suns.get(16),
  p = primary(b, 16)
near(q.gap / radians, 41.031209, 1e-6)
assert.equal((q.gate.distance / KM_AU).toFixed(2), '11.55')
assert.equal((q.distance / KM_LY).toFixed(6), '0.893905')
assert.equal((q.stellar / KM_LY).toFixed(6), '0.893900')
assert.equal(f.suns.get(26).direct, false)
assert.equal(f.suns.get(26).dark.key, 'b7')
assert.equal(alternative(a, 26), 5)
assert(!primary(fieldAt(0, 5), 26).shadow)
assert.equal(neighbourField(a, 0).far.length, stars[0].links.length)
assert.equal(neighbourField(a, 16).far.length, stars[0].links.length)
assert.equal(direction(0, 0), null)
assert.equal(primary(a, 0), null)
assert.equal(primary(fieldAt(1179, 33), 1131).dark.key, 'b13')
assert.equal(primary(fieldAt(1179, 33, undefined, true), 1131).dark, null)
assert.equal(primary(fieldAt(1509, 26), 1269).dark.key, 'b26')
assert(Math.round((primary(fieldAt(2542, 36, undefined, true), 2590).turn * 3600) / radians) === 642)
assert(Math.round((primary(fieldAt(2542, 33), 2590).turn * 3600) / radians) === 570)
const par = stellarPair(b, p, a),
  other = stellarPair(a, q, b)
near((par.turn * 3600) / radians, 144.811196, 1e-6)
near(par.turn, other.turn, 1e-15)
near(par.change, -other.change, 1e-4)
assert.deepEqual(baselineReadout(par), { span: '39.71 AU', delta: '+1.3355 AU' })
const eye = localFix(a, 0.1, -0.16).eye
const here = stellarPair(eye, primary(eye, 16), a)
const representation = baselineReadout(here)
assert.equal(representation.span, '190 m')
assert(!representation.delta.includes('km'))
assert.equal(angle(here.turn).includes('nas'), true)
assert.equal(baselineReadout(stellarPair(a, q, a)).span, '0 m')
// The broad sky is a fixed-size angular texture. Read its luminous
// centroid at the station with the largest heliocentric correction.
function centroid(origin) {
  const width = 4096,
    id = 2542,
    to = 2590
  const d = direction(id, to, origin)
  const plane = new Uint8ClampedArray(width * width * 2)
  skyExposure(id, plane, width, origin)
  const x0 = ((d.yaw + Math.PI) * width) / (2 * Math.PI) - 0.5,
    y0 = ((d.latitude + Math.PI / 2) * width) / (2 * Math.PI) - 0.5
  let x = 0,
    y = 0,
    weight = 0
  for (let i = Math.round(y0) - 3; i <= Math.round(y0) + 3; i++)
    for (let j = Math.round(x0) - 3; j <= Math.round(x0) + 3; j++) {
      const k = (width * i + j) * 4
      const flux = plane[k] + plane[k + 1] + plane[k + 2]
      x += j * flux
      y += i * flux
      weight += flux
    }
  assert(weight > 3000)
  near(x / weight, x0, 0.24)
  near(y / weight, y0, 0.24)
  return [x / weight, y / weight]
}
const first = centroid(),
  second = centroid(fieldAt(2542, 36, undefined, true).origin)
const revised = centroid(fieldAt(2542, 33).origin)
assert(revised[0] - first[0] > 1.8 && Math.abs(first[1] - revised[1]) < 0.1)
assert(second[0] - first[0] > 1.8 && first[1] - second[1] > 0.4)
console.log(
  'PASS actual local-to-galactic rays, foreground spheres, differential distance, parallax, angular extent and starfield texture',
)
