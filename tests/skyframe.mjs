import assert from 'node:assert/strict'
import * as T from 'three'
import { stars } from '../web/galaxy.js'
import { angle, offset, fieldAt } from '../web/parallax.js'
import { director, flightDirector, openingSlew } from '../web/skyframe.js'
import { transferAt } from '../web/sightline.js'
import { dustBands, reach } from '../web/limb.js'

// Sweep every local anchor, including industrial platforms without a port.
// Independently build the celestial vectors from heliocentric km.
const full = process.argv.includes('--sweep')
let views = 0,
  discs = 0,
  installations = 0,
  ports = 0,
  gates = 0,
  deep = 0,
  hidden = 0
let maxAngle = 0,
  maxRadius = 0,
  maxNorm = 0,
  largestDeep = 0
const sites = []
const close = (test, want, limit = 1e-11) =>
  assert(Math.abs(test - want) <= limit, [test, want].join(' != '))
const q = new T.Vector3(),
  s = new T.Vector3()
for (const a of stars) {
  if (!full && ![0, 1, 5, 7, 9, 10, 16, 64, 224, 603, 4095].includes(a.id)) continue
  for (const [way, w] of a.ways.entries()) {
    const field = fieldAt(a.id, way)
    const rotation = director(field)
    close(rotation.length(), 1)
    views++
    const host = field.byKey.get(field.home)
    if (w[5]) ports++
    const gate = a.gates.includes(way)
    if (gate) gates++
    if (gate && !w[2]) {
      deep++
      assert.equal(host.type, 'star')
      largestDeep = Math.max(largestDeep, ...field.bodies.map((q) => 2 * q.half))
    }
    const sun = s.set(-w[0], -w[6], -w[1]).normalize().applyQuaternion(rotation)
    for (const obj of field.all) {
      const idx = obj.way
      const disc = obj.type === 'planet' || obj.type === 'moon'
      const anchor = obj.type === 'star' ? [0, 0, 0] : disc ? a.bodies[idx - 5] : a.ways[idx]
      const pos = q.set(anchor[0] - w[0], (anchor[6] ?? anchor[2]) - w[6], anchor[1] - w[1])
      const d = pos.length()
      close(d / obj.distance, 1)
      pos.normalize().applyQuaternion(rotation)
      const actual = pos.toArray()
      maxNorm = Math.max(maxNorm, Math.abs(pos.length() - 1))
      maxAngle = Math.max(
        maxAngle,
        Math.abs(offset(field.light.n, obj.n) - offset(sun.toArray(), actual)),
      )
      if (disc) {
        discs++
        if (obj.shadow?.full) hidden++
        const expected = Math.atan2(anchor[3], Math.sqrt(d * d - anchor[3] * anchor[3]))
        maxRadius = Math.max(maxRadius, Math.abs(expected - obj.half))
        const bands = dustBands(obj, true)
        assert.equal(dustBands(obj, false), 0)
        if (obj.type === 'moon') assert.equal(bands, 0)
        if (bands) assert(reach(obj, bands) >= Math.asin(Math.min(1, 2.21 * Math.sin(expected))))
      } else if (obj.type !== 'star') {
        installations++
        assert.equal(obj.radius, 0)
        assert.equal(obj.half, 0)
      }
    }
    if (a.id === 0 && [0, 1, 18, 20, 34, 35].includes(way))
      sites.push([
        way,
        host.key,
        angle(2 * host.half),
        angle(offset(host.n, field.light.n)),
        field.bodies.filter((q) => q.shadow?.full).map((q) => q.key),
      ])
  }
}
assert(maxNorm < 1e-12 && maxAngle < 1e-12 && maxRadius < 1e-12)
if (full) assert.deepEqual([views, ports, gates, deep], [115712, 15206, 11088, 2874])
const direct = flightDirector()
const stationary = direct(0, 0, false, null, 0, 0)
const f = fieldAt(0, 0)
const main = f.byKey.get('b7')
const moon = f.byKey.get('b18')
const independent = fieldAt(0, 18)
assert.equal(independent.byKey.get('b7').shadow?.disc.key, 'b18')
assert(independent.byKey.get('b7').shadow.full)
assert.equal(angle(offset(main.n, moon.n)), '91.09°')
close(stationary.local.determinant(), 1)
let warps = 0
for (const [id, origin, end] of [
  [0, 0, 18],
  [0, 34, 0],
  [0, 0, 35],
  [0, 35, 34],
  [0, 1, 4],
  [0, 12, 7],
  [16, 28, 0],
  [64, 4, 0],
]) {
  const start = director(fieldAt(id, origin)),
    stop = director(fieldAt(id, end))
  let previous
  for (let n = 0; n <= 250; n++) {
    const phase = n / 250
    const r = transferAt(id, origin, end, 0, phase)
    const f = direct(id, origin, false, r, end, phase)
    const v = new T.Vector3().fromArray(f.course.n)
    if (previous) assert(v.distanceTo(previous) < 0.04)
    previous = v.clone()
    if (!n || n === 250) close(v.distanceTo(q.fromArray(r.n).applyQuaternion(n ? stop : start)), 0)
    close(v.applyMatrix3(f.inertial).distanceTo(q.fromArray(r.n)), 0)
    const m = direct(id, origin, true, r, end, phase)
    assert.deepEqual(m.course.n, r.n)
    assert(m.local.equals(new T.Matrix3()))
    warps++
  }
}
console.log(
  'PASS sky projection',
  JSON.stringify({
    views,
    ports,
    gates,
    deep,
    largestDeep: angle(largestDeep),
    discs,
    hidden,
    installations,
    maxNorm,
    maxAngle,
    maxRadius,
    warps,
    sites,
  }),
)
// The worst-case turn back towards a gate stays under 172 degrees/s
// regardless of refresh rate, even as the target crosses the -pi seam.
for (const fps of [15, 24, 30, 60, 90, 120, 144]) {
  for (const [start, end] of [
    [0, Math.PI],
    [3.1, -3.1],
    [-0.64, 2.86],
    [0.44, -2.9],
  ]) {
    const swing = openingSlew(1, start, -0.14, end, 0.187)
    let last = start
    for (let i = 0; i <= 2 * fps; i++) {
      const q = swing(1 + i / fps)
      if (!q) {
        assert(Math.abs(Math.atan2(Math.sin(end - last), Math.cos(end - last))) * fps < 3)
        break
      }
      assert(Math.abs(q.yaw - last) * fps < 3)
      last = q.yaw
    }
    assert(!swing(3))
  }
}
