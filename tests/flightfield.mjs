import assert from 'node:assert/strict'
import { stars, portList, samePlanetGates } from '../web/galaxy.js'
import { leg, profile, KM_AU } from '../web/astrometry.js'
import { dot, distance } from '../web/orbitalframe.js'
import { tacticalField, barLength } from '../web/flightfield.js'
const close = (x, y, tol = 1e-8) => assert(Math.abs(x - y) <= tol, x + ' vs ' + y)
let tests = 0,
  ports = 0,
  pairs = 0,
  same = 0,
  bodies = 0,
  peak = 0,
  most = 0
const bounds = (v, p, r = 0) => {
  assert(
    p.x - r >= 0.0999 * v.w &&
      p.y - r >= 0.0999 * v.h &&
      p.x + r <= 0.9001 * v.w &&
      p.y + r <= 0.9001 * v.h,
  )
}
function run(a, from, to, extended = false) {
  const { time, rate, au } = leg(a.id, from, to, a.id % 5)
  const field = tacticalField(a, from, to),
    { km } = field.leg
  close(km, au * KM_AU, 1e-4)
  const w = [412, 480, 791, 1920][(a.id + from) % 4],
    h = [465, 300, 460, 540][(a.id + from) % 4]
  const stationary = field.view(0, 0, w, h, true)
  bounds(stationary, stationary.start)
  bounds(stationary, stationary.end)
  const steps = extended ? 180 : 12
  let prev
  for (let i = 0; i <= steps; i++) {
    const phase = i / steps
    const { fraction } = profile(au, time - 2.6, rate, phase)
    const view = field.view(fraction, phase, w, h)
    const { start, end, point, px, ship, frame, near, mix } = view
    const scale = Math.hypot(end.x - start.x, end.y - start.y) / km
    peak = Math.max(peak, Math.abs(scale / px - 1))
    most = Math.max(most, px / stationary.px)
    assert(Math.abs(scale / px - 1) < 1e-10)
    bounds(view, ship)
    if (mix === 1) {
      bounds(view, start)
      bounds(view, end)
    } else if (mix === 0) {
      bounds(view, point(a.bodies[near]), a.bodies[near][3] * px)
    }
    const center = point(field.leg.at(fraction))
    assert(Math.hypot(center.x - ship.x, center.y - ship.y) < 0.0005)
    if (i === steps || extended) {
      const fixed = field.view(fraction, phase, w, h, true)
      assert(fixed.px === stationary.px && fixed.roll === stationary.roll)
      assert(fixed.start.x === stationary.start.x && fixed.start.y === stationary.start.y)
      for (const v of [frame.right, frame.down, frame.toward]) close(distance(v), 1)
      close(dot(frame.right, frame.down), 0)
      const bar = barLength(px, 96)
      close(bar.km * px, bar.width)
      assert(bar.width >= 38.39 && bar.width <= 96.01)
    }
    if (extended && prev) assert(Math.abs(Math.log(prev.px / px)) < 1.1)
    prev = view
    tests++
  }
}
for (const a of stars) {
  for (const gate of a.gates) {
    for (const port of portList(a.id)) {
      run(a, port, gate)
      ports++
    }
    for (const other of a.gates)
      if (gate < other) {
        run(a, gate, other)
        pairs++
        if (samePlanetGates(a, gate, other)) same++
      }
  }
  if (a.id % 32 === 0) {
    for (let i = 1; i < a.ways.length; i++) {
      run(a, i, 0)
      bodies++
    }
  }
}
for (const [id, a, b] of [
  [0, 0, 18],
  [0, 0, 34],
  [0, 34, 0],
  [0, 35, 34],
  [0, 0, 35],
  [160, 19, 20],
  [160, 20, 0],
  [0, 0, 6],
])
  run(stars[id], a, b, true)
assert.equal(ports, 42990)
assert.equal(same, 1651)
assert.equal(tacticalField(stars[0], 0, 0), null)
console.log('PASS linear fold camera', { ports, pairs, same, bodies, tests, peak, most })
