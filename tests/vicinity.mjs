import assert from 'node:assert/strict'
import { stars, portList, gateDest, edgeLength } from '../web/galaxy.js'
import { vicinityLeg } from '../web/vicinity.js'
import { separation, KM_AU } from '../web/astrometry.js'
import { courseFrame, coursePlot } from '../web/course.js'
const delta = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[6] - b[6])
let total = 0,
  gates = 0,
  ports = 0,
  remote = 0,
  near = Infinity,
  far = 0,
  moon = 0
for (const a of stars) {
  const stations = portList(a.id)
  for (const [i, w] of a.ways.entries()) {
    const d = gateDest(a, i)
    const options = d == null ? a.gates : stations
    const o = vicinityLeg(a.id, i)
    const endpoint = options.reduce((p, q) => (delta(a.ways[q], w) < delta(a.ways[p], w) ? q : p))
    const dist = delta(a.ways[endpoint], w)
    assert.equal(o.options.way, endpoint)
    assert.equal(o.options.anchor, i)
    assert.equal(o.options.system, a.id)
    assert.equal(o.range, separation(dist / KM_AU))
    assert.equal(o.options.sheet, d != null ? 'ports' : 'gates')
    assert.equal(o.options.exit, d != null ? null : gateDest(a, endpoint))
    assert.ok(!o.tip.includes('undefined') && !o.tip.includes('NaN'))
    if (d != null) {
      gates++
      const jump = vicinityLeg(a.id, i, null, true)
      assert.equal(jump.range, edgeLength(a, stars[d]).toFixed(3) + ' 光年')
      assert.equal(jump.options.item, d)
      assert.equal(jump.options.tab, 'planner')
    }
    if (w[5]) {
      ports++
      if (w[3]) moon++
      near = Math.min(near, dist / KM_AU)
      far = Math.max(far, dist / KM_AU)
      assert(!a.ways[endpoint][2] || w[2] !== a.ways[endpoint][2])
    }
    const frame = courseFrame(a, i, endpoint)
    const p = coursePlot(frame, 330, 164, 0)
    assert(Math.abs(frame.km - dist) < 0.0001)
    assert(p.x(0) >= 0 && p.x(1) > p.x(0) && p.x(1) <= 330)
    if (i) {
      const v = vicinityLeg(a.id, 0, i)
      assert.equal(v.options.way, i)
      assert.equal(v.label, '航段全长')
      assert.equal(v.range, separation(delta(a.ways[0], w) / KM_AU))
      remote++
    }
    total++
  }
}
assert.deepEqual([ports, gates, total, remote], [15206, 11088, 115712, 111616])
assert.equal(vicinityLeg(0, 0).options.way, 34)
assert.equal(vicinityLeg(0, 34).options.way, 20)
assert.equal(vicinityLeg(0, 35).range, '21.26 AU')
assert.equal(vicinityLeg(0, 0, 0), null)
assert.equal(vicinityLeg(0, 0, 700), null)
assert.equal(vicinityLeg(0, 0, 18).options.sheet, 'ports')
assert.equal(vicinityLeg(0, 0, 1).options.sheet, 'survey')
assert.equal(vicinityLeg(0, 0, 6).options.sheet, 'ports')
assert.equal(vicinityLeg(0, 0, 7).options.sheet, 'sights')
assert.equal(vicinityLeg(0, 0, 35).options.exit, 224)
console.log('PASS cockpit distances, nearest site, actual 3D chord and selected leg', {
  total,
  remote,
  ports,
  gates,
  moon,
  near,
  far,
})
