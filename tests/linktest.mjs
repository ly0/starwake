// Recompute the closest installation from the integer catalogue. Opposite
// directions have different candidate sets, so both are verified.
import { strict as assert } from 'node:assert'
import { localLink } from '../web/linkcard.js'
import { stars, portList } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { beginPass, takePass } from '../web/passscan.js'
import { passageBox } from '../web/radiogram.js'
import { waypoint, delta, scale, sum } from '../web/orbitalframe.js'
import { sampling } from '../web/beam.js'
let ports = 0,
  gates = 0,
  comparisons = 0,
  frames = 0,
  largestDrift = 0
for (const a of stars) {
  const id = a.id
  const docks = portList(id)
  const point = (i) => waypoint(a.ways[i])
  const km = (i, j) => Math.hypot(...delta(point(i), point(j)))
  for (const [sources, targets, kind] of [
    [docks, a.gates, 'station'],
    [a.gates, docks, 'gate'],
  ]) {
    for (const i of sources) {
      const tag = localLink(id, i, kind)
      assert.equal(localLink(id, i, 'asteroid'), null)
      assert.equal(localLink(id, i, kind === 'gate' ? 'station' : 'gate'), null)
      const order = targets.map((j) => ({ j, d: km(i, j) })).sort((a, b) => a.d - b.d || a.j - b.j)
      comparisons += order.length
      assert.ok(tag)
      const { chart, row } = tag
      assert.equal(chart.anchor, i)
      assert.equal(chart.way, order[0].j)
      assert.equal(chart.sheet, kind === 'station' ? 'gates' : 'ports')
      assert.ok(Math.abs(row.au * KM_AU - order[0].d) < 0.0001)
      if (kind === 'station') {
        ports++
        const buoy = localLink(id, i, i ? 'ferry' : 'beacon')
        assert.deepEqual(buoy.chart, tag.chart)
        assert.ok(!buoy.note.includes('undefined'))
        if (id === 0 && i === 0) assert.match(buoy.note, /11\.55 AU/)
      } else gates++
      const pass = beginPass({ a, from: i, to: chart.way })
      const [u, v] = pass.ends.map((e) => e.point)
      const direction = delta(v, u)
      const view = { turn: -Math.atan2(direction[1], direction[0]) - 0.21, tilt: 0.72, zoom: 1 }
      const w = 320 + (id % 7) * 111,
        h = 167 + (id % 13) * 31
      let last
      for (const t of [0, 0.07, 0.41, 0.77, 1]) {
        const eye = sum(u, scale(direction, t))
        const r = Math.round(Math.min(12 * KM_AU, pass.km * 0.42))
        const d = {
          eye,
          ride: { fraction: t, to: chart.way },
          frame: ++frames,
          system: id,
          way: i,
          beacons: [],
          rangeKm: r,
          angle: 3600,
        }
        const beam = sampling(eye, [1, 0, 0], r, 3600)
        d.beacons = pass.ends.filter((e) => beam.measure(e.point).active).map((e) => e.i)
        assert.ok(takePass(pass, d))
        assert.ok(!takePass(pass, d))
        const box = passageBox(w, h, beam, view, pass)
        const ends = [u, v].map((pt) => box.position(delta(pt, eye)))
        const { ox, oy, r: radius } = box
        assert.ok(
          ox - radius >= 0 && ox + radius <= w && oy - radius >= 21 && oy + radius <= h - 21,
        )
        for (const [k, x] of ends.entries()) {
          assert.ok(x.x > 0 && x.y > 22 && x.x < w && x.y < h - 24)
          if (last)
            largestDrift = Math.max(largestDrift, Math.hypot(last[k].x - x.x, last[k].y - x.y))
          assert.equal(pass.rows[0].ends[k].heard, d.beacons.includes(pass.ends[k].i))
        }
        last = ends
      }
      pass.done = true
      assert.ok(!takePass(pass, { ...pass.rows[0].data, frame: frames + 1 }))
    }
  }
}
assert.ok(largestDrift < 1e-4)
assert.equal(ports, 15206)
assert.equal(gates, 11088)
assert.equal(comparisons, 2 * 42990)
console.log('PASS', { ports, gates, comparisons, frames, largestDrift })
