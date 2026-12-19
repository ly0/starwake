// Independent heliocentric values use raw catalogue positions. The local
// position transmitted by the simulation is east/north/height in km.
import { referenceHost } from './referencehost.mjs'
import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { altitudeProfile, localMove, radialOps } from '../web/orbitalheight.js'
import { fitNadir, sag } from '../web/nadirplot.js'
import { serverBounds } from '../web/flightbounds.js'
let count = 0,
  ports = 0,
  gates = 0,
  deep = 0,
  moons = 0,
  checks = 0,
  miss = 0,
  curvature = 0
const length = (a) => Math.hypot(...a)
function verify(a, b, tolerance = 3e-5) {
  const d = Math.abs(a - b)
  miss = Math.max(miss, d)
  if (!(d < tolerance)) assert.fail([a, b, d, tolerance].join(' '))
}
function endpoint(body, w) {
  const b = body || [0, 0, 0]
  return [w[0] - b[0], b[1] - w[1], w[6] - b[2]]
}
for (const a of stars) {
  for (const [i, w] of a.ways.entries()) {
    const hub = { x: 6.74, y: -8.29, z: -1.34 }
    const p = [
      ((i * 73 + a.id * 59) % 151) - 75,
      ((i * 457 + a.id * 177) % 123) - 61,
      ((i * 76 + a.id * 433) % 167) - 83,
    ]
    const me = { x: hub.x + p[0], y: hub.y + p[1], z: hub.z + p[2] }
    const fix = localFix(fieldAt(a.id, i), p[0], -p[1], p[2])
    const q = altitudeProfile(fix)
    const b = w[2] ? a.bodies[referenceHost(a, w) - 5] : null
    const ab = endpoint(b, w)
    const ship = ab.map((v, j) => v + p[j])
    const R = b ? b[3] : 0
    assert.equal(q.deep, !b)
    verify(q.beacon, length(ab) - R)
    verify(q.vessel, length(ship) - R)
    verify(q.center, length(ship))
    verify(q.difference, length(ship) - length(ab))
    verify(q.range, length(p), 1e-9)
    verify(Math.hypot(q.z, q.run), length(p), 1e-9)
    verify(q.difference, q.z + sag(q.center, q.run), 1e-8)
    curvature = Math.max(curvature, Math.abs(q.z - q.difference))
    const gate = a.gates.includes(i)
    const f = fitNadir(q, gate ? 2.5 : w[5] ? 1 : 0, 8)
    assert(f.sy >= 26 && f.sy <= 80 && f.y >= 26 && f.y <= 80 && f.sx > 66 && f.x < 235)
    for (const op of radialOps) {
      const dest = localMove(q, me, hub, op, 8)
      if (!dest) {
        assert.equal(op, 'match')
        continue
      }
      const delta = [dest.x - hub.x, dest.y - hub.y, dest.z - hub.z]
      const residual = length(delta.map((v, k) => v + ab[k])) - length(ab)
      const shifts = {
        outer: 8,
        inner: -8,
        match: 0,
        raise: q.difference + 5,
        lower: q.difference - 5,
      }
      verify(residual, shifts[op])
      if (op === 'outer' || op === 'inner') {
        verify(length(delta), 8, 1e-9)
        for (let axis = 0; axis < 3; axis++)
          verify(delta[axis], (ab[axis] * shifts[op]) / length(ab), 1e-8)
      } else {
        verify(length(delta.map((v, k) => v - p[k])), Math.abs(shifts[op] - q.difference), 1e-8)
      }
      checks++
    }
    count++
    if (w[5]) ports++
    if (gate) gates++
    if (gate && !b) deep++
    if (w[3] && i < a.gates[0]) moons++
  }
}
assert.deepEqual([count, ports, gates, deep, moons], [115712, 15206, 11088, 2874, 55011])
assert(curvature > 1)
assert.equal(altitudeProfile(null), null)
assert.equal(sag(300, 301), null)
serverBounds({})
const q = altitudeProfile(localFix(fieldAt(0, 0), 0, 0))
const edge = { x: 47.5, y: 3, z: 0 }
assert.equal(localMove(q, edge, edge, 'raise'), null)
assert.equal(localMove(q, edge, edge, 'outer'), null)
assert.equal(localMove(q, edge, edge, 'bad'), null)
serverBounds({ outerRange: true })
assert(localMove(q, edge, edge, 'raise'))
assert(localMove(q, edge, edge, 'outer'))
console.log('PASS raw position vs true altitude, tangent reference, destinations and legacy bounds', {
  count,
  ports,
  gates,
  deep,
  moons,
  checks,
  miss,
  curvature,
})
