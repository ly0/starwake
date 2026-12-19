import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { offset, radians } from '../web/parallax.js'
import { sightPair } from '../web/gatebearing.js'
import { equator } from '../web/panoramic.js'
import { dot } from '../web/orbitalframe.js'
let plots = 0,
  pointers = 0,
  error = 0
function check(u, v, w, h, wide = false) {
  const l = equator(u, v, w, h, wide)
  const a = l.project(u),
    b = l.project(v)
  const x = w * (wide ? 0.5 - l.angle / (2 * 300 * radians) : 0.176)
  assert(Math.abs(a.x - x) < 1e-6)
  assert(Math.abs(w - b.x - x) < 1e-6)
  assert(Math.abs(a.y - l.height / 2) < 1e-6 && Math.abs(b.y - l.height / 2) < 1e-6)
  assert(l.height <= h && l.height > 10)
  assert(Math.abs(dot(l.u, l.r)) < 1e-10 && Math.abs(dot(l.f, l.u)) < 1e-10)
  assert(Math.abs((b.x - a.x) / l.focal - offset(u, v)) < 1e-10)
  for (const [x, y] of [
    [0, 0],
    [w, l.height],
    [a.x, a.y],
    [b.x, b.y],
    [w * 0.707, l.height * 0.184],
  ]) {
    const p = l.project(l.ray(x, y))
    error = Math.max(error, Math.abs(p.x - x), Math.abs(p.y - y))
    pointers++
  }
  plots++
}
for (const star of stars) {
  for (const [i, w] of star.ways.entries()) {
    if (!w[5]) continue
    const observer = { id: star.id, way: i, origin: [w[0], w[6], w[1]] }
    for (const id of star.links) {
      const { start, end } = sightPair(observer, id)
      check(start, end, 1260, 597)
      check(start, end, 305, 460)
      check(start, end, 342, 612, true)
    }
  }
}
assert.equal(plots, 42990 * 3)
check([1, 0, 0], [-1, 0, 0], 1200, 600)
check([0, 1, 0], [0, -1, 0], 320, 511)
assert(error < 1e-6)
console.log(
  'PASS every local gate aligned with paired primary, full circle, portable and wide sky scales',
  { plots, pointers, error },
)
