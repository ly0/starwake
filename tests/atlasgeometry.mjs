import { referenceHost } from './referencehost.mjs'
import { receivingEnd } from '../web/atlasprofile.js'
import { stars, gateDest, gateWay, portList } from '../web/galaxy.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { leg } from '../web/astrometry.js'
import {
  atlasChord,
  solarGuide,
  solarModel,
  atlasName,
  framesFor,
  solarScreen,
  safeFrame,
  atlasView,
  chooseFrame,
  rotatedCamera,
  scaleRule,
} from '../web/atlasfocus.js'
import { location, move } from '../web/lightyear.js'
import { sideView, observer, waypoint, distance, delta } from '../web/orbitalframe.js'
import assert from 'node:assert/strict'
const summary = { families: 0, systems: 0, high: 0, deep: 0, ports: 0, points: 0, courses: 0 }
let drift = 0,
  error = 0,
  bad = []
const sample = (w, h, [x, y, k]) => ({
  width: w,
  height: h,
  x,
  y,
  k,
  project: (u, v) => [(u - x) * k + w / 2, (v - y) * k + h / 2],
})
const small = safeFrame(304, 233),
  big = safeFrame(1094, 651)
const flat = observer()
for (const a of stars) {
  const s = solarModel(a)
  summary.systems++
  summary.families += s.family.length
  const id = a.id
  assert.deepEqual(
    s.order.slice().sort((a, b) => a - b),
    a.ways.map((_, i) => i),
  )
  const angle = observer(id * 0.483, Math.sin(id) * 1.1)
  const box = id % 2 ? big : small
  const z = solarGuide(id, id, 0, [], null)
  assert.equal(z.anchor, 0)
  assert.equal(gateDest(a, z.way) != null, true)
  assert.equal(leg(id, 0, z.way).au, Math.min(...a.gates.map((i) => leg(id, 0, i).au)))
  for (const [i, w] of a.ways.entries()) {
    const gate = gateDest(a, i)
    if (w[5]) summary.ports++
    if (gate != null) {
      const back = gateWay(gate, id)
      const from = solarGuide(gate, id, 0, [gate], null)
      const opposite = receivingEnd(a, i)
      assert.deepEqual(opposite, { id: gate, back, port: from.way })
      const diff = (j) =>
        Math.hypot(...[0, 1, 6].map((k) => stars[gate].ways[j][k] - stars[gate].ways[back][k]))
      assert.equal(gateDest(stars[gate], back), id)
      assert.equal(diff(opposite.port), Math.min(...portList(gate).map(diff)))
      assert.equal(from.anchor, back)
      assert.equal(!!stars[gate].ways[from.way][5], true)
      const next = stars[gate].links[0]
      assert.equal(solarGuide(gate, id, 0, [gate, next], 0).way, gateWay(gate, next))
      assert.equal(solarGuide(gate, id, 0, [gate], 0).way, 0)
      assert.equal(solarGuide(gate, id, 0, [gate], { orbit: back }).way, back)
      assert.equal(solarGuide(id, id, 0, [gate], null).way, i)
      if (w[2]) summary.high++
      else summary.deep++
      summary.courses++
    }
    assert.doesNotMatch(atlasName(a, i), /undefined|NaN|—/)
    summary.points++
    if (i !== z.anchor) {
      const shot = atlasChord(s, z.anchor, i, angle, box)
      const across = sideView(s.points[z.anchor], s.points[i])
      const edge = atlasChord(s, z.anchor, i, across, box)
      assert(Math.abs(edge.km - edge.visible) <= edge.km * 1e-12)
      assert(shot.visible <= shot.km * (1 + 1e-12))
      const test = solarScreen(sample(box.w, box.h, atlasView(box, angle, shot)), angle, [0, 0])
      const x = test.local(s.points[z.anchor]),
        y = test.local(s.points[i])
      for (const u of [x, y]) {
        assert(u.x >= 16 && u.x < box.w - 34 && u.y > 70 && u.y < box.h - 68)
      }
      assert(Math.abs(Math.hypot(x.x - y.x, x.y - y.y) / test.k - shot.visible) < 0.001)
    }
    const frames = framesFor(s, i, catalog)
    const loc = frames.find((f) => f.kind === 'local')
    assert.equal(!!loc, !!w[2])
    if (loc) {
      const host = a.bodies[referenceHost(a, w) - 5]
      assert.deepEqual(loc.center, host.slice(0, 3))
      assert(distance(delta(waypoint(w), loc.center)) < loc.span / 2)
    }
    for (const [j, shot] of frames.entries()) {
      if (!(shot.span > 0 && (!j || shot.span < frames[j - 1].span))) {
        if (bad.length < 10) bad.push([id, i, frames.map((f) => [f.kind, f.span])])
        continue
      }
      assert.equal(chooseFrame(frames, shot.span), j)
      const at = atlasView(box, angle, shot)
      const v = sample(box.w, box.h, at)
      const field = solarScreen(v, angle, [0, 0])
      const pos = field.local(shot.center)
      const swing = rotatedCamera(v, shot.center, angle, flat)
      const other = solarScreen(sample(box.w, box.h, swing), flat, [0, 0]).local(shot.center)
      drift = Math.max(
        drift,
        Math.abs(pos.x - box.cx),
        Math.abs(pos.y - box.cy),
        Math.abs(other.x - pos.x),
        Math.abs(other.y - pos.y),
      )
      if (shot.kind === 'model') {
        const p = location(id, i)
        const m = field.project(p),
          n = field.project(move(p, angle.world([0.001, 0, 0])))
        error = Math.max(error, Math.abs((n.x - m.x) / field.k - 0.001))
      }
    }
  }
}
for (let log = -15; log <= 4; log += 0.005) {
  const rule = scaleRule(10 ** log, 600)
  assert.ok(rule.length >= 20 && rule.length <= 105)
  assert.doesNotMatch(rule.text, /undefined|NaN|^0 /)
}
console.log('geometry', summary, 'peak drift (px)', drift, '1 m step error (m)', error * 1000)
assert.deepEqual(bad, [])
assert.equal(summary.ports, 15206)
assert.equal(summary.high, 8214)
assert.equal(summary.deep, 2874)
assert.equal(summary.points, 115712)
assert.ok(drift < 0.01)
assert.ok(error < 0.00001)
console.log('PASS physical zoom frames')
