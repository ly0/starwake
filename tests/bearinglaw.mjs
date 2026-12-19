// Independent Cartesian projection and finite observer/door ray checks.
import assert from 'node:assert/strict'
import { stars, lyPerUnit, gateWay } from '../web/galaxy.js'
import { KM_UNIT } from '../web/astrometry.js'
import { fieldAt } from '../web/parallax.js'
import { sightPair, bearingMarks, traceSight, screenRay } from '../web/gatebearing.js'
const sub = (a, b) => a.map((x, i) => x - b[i])
const plus = (a, b, t = 1) => a.map((x, i) => x + b[i] * t)
const size = (n) => Math.hypot(...n)
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
const unit = (p) => p.map((x) => x / size(p))
const position = (w) => [w[0], w[6], w[1]]
function intercept(field, ray) {
  const len = size(ray),
    n = unit(ray)
  let first = null,
    front = len
  for (const disc of field.discs) {
    const delta = sub(disc.xyz, field.origin)
    const t = dot(delta, n)
    if (t <= 0) continue
    const h = size(plus(delta, n, -t))
    if (h >= disc.radius) continue
    const d = t - Math.sqrt((disc.radius - h) * (disc.radius + h))
    if (d < front) {
      first = disc
      front = d
    }
  }
  return first
}
let count = 0,
  stations = 0,
  gap = 0,
  blocked = 0,
  covered = 0,
  above = 0,
  low = 180,
  high = 0,
  firstShadow,
  minimum,
  maximum,
  highest,
  overlap
for (const star of stars) {
  for (const [i, w] of star.ways.entries()) {
    if (!w[5]) continue
    stations++
    const field = fieldAt(star.id, i)
    assert.equal(sightPair(field, star.id), null)
    const p = position(w)
    for (const id of star.links) {
      const far = stars[id]
      const g = gateWay(star.id, id)
      const door = sub(position(star.ways[g]), p)
      const remote = sub(
        [far.x - star.x, far.z - star.z, far.y - star.y].map((x) => x * KM_UNIT),
        p,
      )
      const sample = sightPair(field, id)
      assert.equal(sample.site, g)
      assert(size(sub(sample.door.n, unit(door))) < 1e-12)
      assert(size(sub(sample.start, unit(remote))) < 1e-12)
      assert(Math.abs(sample.sun.distance - (size(remote) / KM_UNIT) * lyPerUnit) < 1e-10)
      assert(Math.abs(sample.door.distance - size(door)) < 1e-5)
      const offset = 2 * Math.asin(Math.min(1, size(sub(unit(door), unit(remote))) / 2))
      gap = Math.max(gap, Math.abs(offset - sample.angle))
      const block = intercept(field, door)
      const line = intercept(field, remote)
      assert.equal(sample.door.blocker?.key, block?.key)
      const d = (sample.angle * 180) / Math.PI
      const row = [star.id, i, id, g, d, block?.key || '', line?.key || '']
      if (block) {
        blocked++
        if (!line) firstShadow ??= row
      }
      if (line) covered++
      if (d < low) {
        low = d
        minimum = row
      }
      if (d > high) {
        high = d
        maximum = row
      }
      if (!highest || Math.abs(sample.door.elevation) > Math.abs(highest[0]))
        highest = [sample.door.elevation, ...row]
      if (
        !overlap &&
        !block &&
        intercept(
          field,
          door.map((x) => x * 100),
        )
      )
        overlap = row
      if (d > 90) above++
      count++
    }
  }
}
console.log('Gate and primary angular separation (degrees)', {
  count,
  stations,
  gap,
  blocked,
  covered,
  above,
  firstShadow,
  minimum,
  maximum,
  highest,
  overlap,
})
assert.equal(count, 42990)
assert.equal(stations, 15206)
assert(gap < 2e-11)
assert(firstShadow && above && covered && blocked)
assert.equal(sightPair(fieldAt(0, 34), 16), null)
assert.equal(sightPair(fieldAt(0, 0), 26), null)
const box = { left: 25, right: 965, top: 20, bottom: 600 }
const m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const projection = [1.2, 0, 0, 0, 0, 2, 0, 0, 0.1, -0.03, -1, -1, 0, 0, -1, 0]
const lens = (n) => screenRay(n, m, projection, 1000, 640)
const good = ([x, y, z]) =>
  z > 0 && x / z >= box.left && x / z <= box.right && y / z >= box.top && y / z <= box.bottom
const expected = (n) => (n[2] < 0 ? [450 - (600 * n[0]) / n[2], 310.4 + (640 * n[1]) / n[2]] : null)
const center = [0, 0, -1]
assert.deepEqual(traceSight(lens([1, 1, 1]), lens([0, 0, 1]), box), null)
assert.deepEqual(traceSight(lens(center), lens([0, 0, -2]), box).from, expected(center))
let through = 0,
  marks = 0,
  sweeps = 0
for (let i = 0; i < 12000; i++) {
  const a = unit([Math.sin(i), Math.sin(i * 4.4), Math.cos(i * 1.01)]),
    b = unit([Math.cos(i), Math.cos(i * 4.4), Math.sin(i * 1.01)])
  const x = lens(a),
    y = lens(b)
  const result = traceSight(x, y, box)
  if (result) {
    for (const p of [result.from, result.to]) {
      assert(p[0] >= box.left - 1e-6 && p[0] <= box.right + 1e-6)
      assert(p[1] >= box.top - 1e-6 && p[1] <= box.bottom + 1e-6)
    }
    if (x[2] * y[2] < 0) through++
  }
  for (let j = 0; j <= 20; j++) {
    const t = j / 20
    assert.equal(good(lens(plus(a, sub(b, a), t))), !!result && t >= result.u && t <= result.v)
    sweeps++
  }
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  for (const [u, v, k] of bearingMarks(angle, x, y)) {
    const point = unit([(u - 450) / 600, (310.4 - v) / 640, -1])
    assert(Math.abs((Math.acos(dot(point, a)) * 180) / Math.PI - k) < 1e-7)
    marks++
  }
}
console.log(
  'PASS homogeneous projection, arbitrary horizons, finite occlusion and equiangular ticks',
  { sweeps, through, marks },
)
