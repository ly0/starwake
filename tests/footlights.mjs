import assert from 'node:assert/strict'
import * as T from 'three'
import { createGate } from '../web/architecture.js'
import { gateType, gateDest, portList, stars, gateWay } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { objectScale } from '../web/proportions.js'
import { stripCommand, stripChoices, turnStrip } from '../web/flightstrip.js'
import { KM_AU } from '../web/astrometry.js'
import { relayPulse } from '../web/gateevents.js'
import { jumpRange } from '../web/fastest.js'
const wave = new T.Vector3()
assert.equal(relayPulse(3, wave, null, []), 0)
assert.deepEqual(wave.toArray(), [-1, -1, 1])
assert.equal(relayPulse(3, wave, null, [{ at: 3, quiet: true }, { at: 1 }, { at: 6 }]), 0)
const events = [
  { at: 2.84 },
  { at: 2.93, arriving: true },
  { at: 2.66 },
  { at: 2.42, arriving: true },
]
assert.equal(relayPulse(3, wave, null, events), 3)
const counts = wave.clone()
assert.equal(relayPulse(3, wave, null, events.reverse()), 3)
assert.deepEqual(wave, counts)
assert.equal(relayPulse(3, wave, { at: 2 }, []), 2)
assert.equal(relayPulse(4.2, wave, null, events), 0)

const stats = []
for (const tier of [0, 1, 2]) {
  const model = createGate(tier)
  const scale = objectScale({ kind: 'gate' }, tier) * 0.001
  let rmin = Infinity,
    rmax = 0,
    markers = 0,
    triangles = 0,
    draws = 0,
    far = 0
  model.traverse((node) => {
    if (!node.geometry) return
    draws++
    if (node.isPoints) {
      const s = node.geometry.attributes.signal
      for (let i = 0; i < s.count; i++) {
        if (s.getY(i) < 2) continue
        const d = s.getY(i) - 2
        assert.ok(d <= 1)
        markers++
        far = Math.max(far, d)
      }
      return
    }
    triangles += node.geometry.index.count / 3
    if (node.material.transparent) return
    const p = node.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i)
      rmin = Math.min(rmin, Math.hypot(x, z) * scale)
      rmax = Math.max(rmax, Math.hypot(x, y, z) * scale)
    }
  })
  const m = structure(0, 34 - tier, {})
  assert.ok(rmin > 0.74 && rmax < jumpRange - 0.16)
  assert.ok(markers >= 180 && far > 0.86)
  // Aperture, structural metal, cable trays and lights stay in four draws.
  assert.equal(triangles, [56568, 65188, 72186][tier])
  assert.equal(draws, 4)
  assert.ok(Math.abs(rmax - Math.max(...m.points.map((v) => Math.hypot(...v)))) < 3e-7)
  assert.equal(m.style, tier)
  assert.ok(tier === 0 || m.span - stats.at(-1).span > 0.36)
  stats.push({ tier, span: m.span, rmin, rmax, triangles, markers })
}
console.log(stats)
let legs = 0,
  locations = 0,
  stationGate = 0
const countsByType = [0, 0, 0]
for (const a of stars) {
  const id = a.id,
    ports = portList(id)
  const all = ports.concat(a.gates)
  for (const w of all) {
    const menu = stripChoices(id, w)
    assert.equal(menu.first, a.gates.includes(w) ? 'ports' : 'gates')
    assert.equal(menu.ports.length + menu.gates.length, all.length - 1)
    const used = new Set()
    for (const lane of ['ports', 'gates']) {
      let last = 0
      for (const { other, au, gate } of menu[lane]) {
        assert.ok(!used.has(other) && all.includes(other) && other !== w)
        used.add(other)
        assert.equal(gate, gateDest(a, other) != null)
        const p = a.ways[w],
          q = a.ways[other]
        const r = Math.hypot(q[0] - p[0], q[1] - p[1], q[6] - p[6])
        assert.ok(Math.abs(r / KM_AU - au) < 1e-10 && r >= last)
        last = r
        if (ports.includes(w) && gate) stationGate++
        legs++
      }
    }
    const dest = gateDest(a, w)
    if (dest != null) {
      const end = stars[dest]
      const side = gateWay(dest, id)
      assert.equal(gateDest(end, side), id)
      countsByType[gateType(a, end)]++
    }
    locations++
  }
}
assert.deepEqual(countsByType, [9594, 1370, 124])
assert.equal(stationGate, 42990)
console.log(
  'PASS sorted 3D legs',
  legs,
  'at',
  locations,
  'installations, including',
  stationGate,
  'station-gate pairs',
)
const sent = []
let active = false
const route = {
  active: () => active,
  interrupt: () => {},
  useGate: (id) => sent.push(['jump', id]),
}
const ctx = { send: (...m) => sent.push(m), route, toast: () => {} }
const s = {
  route,
  me: {},
  scene: { sector: { id: 0, orbit: 0 } },
  self: { energy: 100, action: 'idle' },
  entities: [],
}
const cmd = (op, orbit, other) =>
  stripCommand(s, { op, system: '0', orbit: String(orbit), other: String(other) }, ctx)
turnStrip(s, 'prev')
cmd('next', 0, 34)
assert.deepEqual(sent, [])
cmd('next', 0, 37)
assert.equal(sent[0][1].value, 37)
s.scene.sector.orbit = 34
s.entities = [{ kind: 'gate', distance: 7.8 }]
cmd('next', 0, 37)
cmd('link', 34, 64)
turnStrip(s, 'gates')
cmd('link', 34, 16)
assert.equal(sent.length, 1)
active = true
assert.equal(turnStrip(s, 'ports'), false)
cmd('next', 34, 33)
assert.equal(sent.length, 1)
active = false
turnStrip(s, 'ports')
cmd('link', 34, 16)
assert.deepEqual(sent[1], ['jump', 16])
s.self.action = 'cross'
cmd('brake', 34, 16)
assert.equal(sent.length, 2)
console.log(
  'PASS stale controls, wrong side, alternate gates, active route and committed transfers',
)
