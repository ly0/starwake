import assert from 'node:assert/strict'
import { passage, flyby, lerp, toLocal, toWorld } from '../web/pilotspace.js'
import { range3 } from '../web/spatial.js'
const p = (x, y, z = 0) => ({ x, y, z }),
  o = p(0, 0)
for (const [a, b, kind, distance, min] of [
  [p(-5, 1), p(5, 1), 'touch', 0, 1],
  [p(-5, 0, 0.6), p(5, 0, 0.6), 'through', 1.6, 0.6],
  [p(0, 0, -5), p(0, 0, 5), 'through', 2, 0],
  [p(-5, 0), o, 'enter', 1, 0],
  [o, p(5, 0), 'leave', 1, 0],
  [p(-5, 0), p(-2, 0), 'outside', 0, 2],
  [p(2, 0), p(5, 0), 'outside', 0, 2],
  [p(-1, 0), p(1, 0), 'inside', 2, 0],
  [p(0, 0.5), p(0, 0.5), 'inside', 0, 0.5],
  [p(0, -2), p(0, -2), 'outside', 0, 2],
  [p(-2, 0), p(-1, 0), 'touch', 0, 1],
  [p(-1, 0), p(-2, 0), 'touch', 0, 1],
  [p(0, 0, 5), p(0, 0, 7), 'outside', 0, 5],
]) {
  const cut = passage(a, b, o, 1)
  assert.equal(cut.kind, kind, JSON.stringify({ a, b, cut }))
  assert(Math.abs(cut.distance - distance) < 1e-7)
  assert(Math.abs(cut.closest - min) < 1e-7)
}
let deviation = 0,
  boundary = 0,
  hits = 0
const mix = (a, b, t) => toLocal(lerp(toWorld(a), toWorld(b), t))
for (let i = 0; i < 10000; i++) {
  const a = p(Math.sin(i) * 43, Math.cos(i * 3.29) * 47, Math.sin(i * 0.32) * 5)
  const c = p(25 * Math.sin(i * 8.35), 23 * Math.cos(i * 2.13), 2 * Math.sin(i * 3.56))
  const b = flyby(a, c),
    r = i % 2 ? 1 : 2.5
  assert(Math.max(Math.abs(b.x), Math.abs(b.y)) <= 192.00001)
  const cut = passage(a, b, c, r)
  const back = passage(b, a, c, r)
  deviation = Math.max(
    deviation,
    Math.abs(cut.closest - Math.abs(a.z - c.z)),
    Math.abs(cut.closest - back.closest),
    Math.abs(cut.distance - back.distance),
  )
  assert(cut.t >= 0 && cut.t <= 1)
  if (cut.entry == null) continue
  hits++
  assert(0 <= cut.entry && cut.entry <= cut.exit && cut.exit <= 1)
  for (const t of [cut.entry, cut.exit]) {
    if (t > 0 && t < 1) boundary = Math.max(boundary, Math.abs(range3(mix(a, b, t), c) - r))
  }
}
assert(hits > 1100)
assert(deviation < 1e-7 && boundary < 1e-7)
console.log({ segments: 10000, hits, deviation, boundary })
