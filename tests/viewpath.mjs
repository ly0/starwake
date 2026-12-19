import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { hulls } = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8'))
import { timeAt } from '../web/foldspeed.js'
import { stars } from '../web/galaxy.js'
import { KM_AU, leg } from '../web/astrometry.js'
import { aimAt, transferAt, transferVisibility, flightField, sightKey } from '../web/sightline.js'
const close = (x, y, err = 0.00001) => assert(Math.abs(x - y) <= err, `expected ${y}, actual ${x}`)
const field = flightField()
let anchors = 0,
  legs = 0
for (const a of stars) {
  const id = a.id
  for (let way = 0; way < a.ways.length; way++) {
    const w = a.ways[way]
    assert.equal(transferVisibility(id, [w[0], w[6], w[1]]), 1)
    anchors++
    if (!w[5] && way < a.gates[0]) continue
    for (const gate of a.gates) {
      if (gate === way) continue
      const dir = aimAt(id, way, gate),
        back = aimAt(id, gate, way)
      close(dir.km, leg(id, way, gate).au * KM_AU)
      close(dir.pitch, -back.pitch)
      close(Math.cos(dir.yaw - back.yaw), -1)
      const spec = leg(id, way, gate, 0)
      const duration = spec.time - 2.6
      const t = timeAt(spec.au, duration, spec.rate, .5, spec.inbound)
      assert.ok(t < duration / 2)
      const half = transferAt(id, way, gate, 0, t / duration)
      close(half.fraction, 0.5)
      close(half.remaining, dir.km * 0.5, Math.max(.00001, Number.EPSILON * 24 * dir.km))
      for (let i = 0; i < 3; i++) close(dir.n[i], -back.n[i], 0.0000000001)
      legs++
    }
  }
}
for (const [from, to] of [
  [0, 7],
  [0, 18],
  [18, 0],
  [0, 34],
  [34, 35],
  [35, 0],
  [0, 4],
  [12, 6],
]) {
  for (let hull = 0; hull < hulls.length; hull++) {
    let last = Infinity
    for (let step = 0; step <= 100; step++) {
      const q = transferAt(0, from, to, hull, step * 0.01)
      const { fade, chart } = field(0, from, q)
      assert(fade >= 0 && fade <= 1)
      assert(q.remaining <= last && q.remaining >= 0)
      last = q.remaining
      if (!fade) continue
      for (const b of chart.discs) assert(Number.isFinite(b.half) && b.half > 0)
    }
    close(last, 0)
  }
}
assert.equal(sightKey(0, 0, 34), 'w34')
assert.equal(sightKey(0, 0, 18, 'sights'), 'b18')
assert.equal(sightKey(0, 0, 18, 'ports'), 'w18')
assert.equal(sightKey(0, 34, 0), 'w0')
assert.equal(sightKey(0, 0, 0), null)
console.log('PASS same-system bearings, transfer curves and entry visibility', {
  anchors,
  legs,
  hulls: hulls.length,
})
