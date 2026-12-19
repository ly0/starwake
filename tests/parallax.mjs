// Geometry-only validation. Full survey also checks each centre ray against
// independent perpendicular distances to the physical spheres in km.
import { strict as assert } from 'node:assert'
import {
  fieldAt,
  angle,
  offset,
  heading,
  lens,
  radians,
  framing,
  maxCone,
  illuminated,
  minCone,
} from '../web/parallax.js'
import { stars, gateWay } from '../web/galaxy.js'
import { leg, KM_AU } from '../web/astrometry.js'

const near = (actual, expected, bound = 1e-9) =>
  assert(Math.abs(actual - expected) < bound, `expected ${expected}, received ${actual}`)
function testOrigin(id, way, all) {
  const f = fieldAt(id, way)
  assert(f.byKey.has(f.home))
  assert.equal(f.byKey.size, f.all.length)
  assert.equal(f.byKey.has('w' + way), false)
  for (const q of f.all) {
    assert(q.distance > q.radius)
    near(Math.hypot(...q.n), 1)
    near(Math.sin(q.half) * q.distance, q.radius, 1e-6)
    assert(!q.parent || f.byKey.has(q.parent))
    if (q.radius === 0) {
      near(leg(id, way, q.way).au * KM_AU, q.distance, 0.0001)
      assert(['gate', 'port'].includes(q.type))
    }
    assert(!q.shadow || q.shadow.disc.distance < q.distance)
    if (!all && way !== 0) continue
    const { yaw, pitch, cone } = framing(f, q)
    assert(cone >= minCone && cone <= maxCone)
    const m = lens(yaw, pitch, cone, 1440, 900)
    const p = m.project(q.n)
    if (p && p.x >= 0 && p.y >= 0 && p.x <= m.width && p.y <= m.height) {
      near(offset(m.unproject(p.x, p.y), q.n), 0, 2e-14)
    } else if (!q.shadow?.full) throw Error(`missed ${id}/${way}/${q.key}`)
    if (!all) continue
    // Compare the projected chord with the nearest line/sphere hit.
    let nearest = null,
      distance = q.distance - q.radius
    const [x, y, z] = q.n
    for (const d of f.discs) {
      if (d === q) continue
      const dx = d.xyz[0] - f.origin[0],
        dy = d.xyz[1] - f.origin[1],
        dz = d.xyz[2] - f.origin[2]
      const t = dx * x + dy * y + dz * z
      if (t < 0 || t - d.radius > distance) continue
      const e = d.radius ** 2 - ((dx - x * t) ** 2 + (dy - y * t) ** 2 + (dz - z * t) ** 2)
      if (e <= 0) continue
      const front = t - Math.sqrt(e)
      if (front < distance) {
        nearest = d
        distance = front
      }
    }
    if (nearest !== (q.shadow?.center ? q.shadow.disc : null))
      throw Error(
        `obstruction mismatch at ${id}/${way}/${q.key} hit ${nearest?.key} predicted ${q.shadow?.disc.key}`,
      )
  }
  return f
}
const f = fieldAt(0, 0)
const q = (key) => f.byKey.get(key)
near((q('b7').half * 2) / radians, 17.25456, 0.00001)
assert.equal(heading(q('b7').yaw), '270.00°')
assert.equal(Math.round(q('b7').distance - q('b7').radius), 32100)
assert.equal(Math.round(q('b18').distance), 175491)
assert.equal(q('w18').shadow.disc, q('b18'))
assert(q('w18').shadow.full)
assert.equal(Math.round(q('w18').distance), 179311)
assert.equal(angle(q('b10').half * 2), '8.78″')
assert.equal(angle(offset(q('b10').n, q('w34').n)), '15.15″')
assert.equal(Math.round(q('w34').distance), 1727292779)
near(illuminated(q('b7').half, q('b7').phase), 0.03242, 0.0002)
assert(fieldAt(0, gateWay(0, 16)).byKey.has('w0'))
assert(fieldAt(0, 18).byKey.get('w0').shadow.full)
assert(fieldAt(0, 7).byKey.get('w35').shadow.full)
const transit = fieldAt(30, 0).byKey.get('b10')
assert.equal(transit.shadow.full, false)
assert.equal(transit.shadow.disc.key, 'b22')
for (const d of [0.000001, 0.01, 0.3, 0.8, 1.2, 1.5]) {
  near(illuminated(d, -1), 0)
  near(illuminated(d, 0), 0.5)
  near(illuminated(d, 1), 1)
  for (const c of [-0.94, -0.42, 0.06, 0.87]) near(illuminated(d, c) + illuminated(d, -c), 1)
}
for (const pitch of [-Math.PI / 2, -1, 0, 0.7, Math.PI / 2])
  for (const yaw of [-Math.PI, -1, 1, Math.PI])
    for (const cone of [minCone, 0.001, 0.65, 1, maxCone]) {
      const v = lens(yaw, pitch, cone, 560, 950)
      for (const [x, y] of [
        [1, 2],
        [250, 310],
        [531, 915],
      ]) {
        const ray = v.unproject(x, y),
          pos = v.project(ray)
        near(pos.x, x, 0.008)
        near(pos.y, y, 0.008)
      }
      near(offset(v.unproject(0, 475), v.unproject(560, 475)), cone)
    }
// Pinning a different body should frame the pair without losing either edge.
for (const a of f.all)
  for (const b of f.all) {
    if (a === b || a.half + b.half + offset(a.n, b.n) >= maxCone) continue
    const { yaw, pitch, cone } = framing(f, a, b)
    const axis = lens(yaw, pitch, cone, 901, 902).f
    for (const item of [a, b]) assert(offset(axis, item.n) + item.half <= cone / 2 + 1e-9)
  }
const full = process.argv.includes('--sweep')
let sights = 0,
  observers = 0,
  blocked = 0,
  gates = 0,
  transits = 0
for (const a of stars) {
  for (let j = 0; j < a.ways.length; j++) {
    if (!full && j && a.id % 211) continue
    const f = testOrigin(a.id, j, full)
    observers++
    sights += f.all.length
    for (const t of f.all)
      if (t.shadow) {
        if (t.shadow.full) {
          blocked++
          if (t.type === 'gate') gates++
        } else transits++
      }
  }
}
console.log('PASS', { observers, sights, blocked, gates, transits, independentChordSweep: full })
