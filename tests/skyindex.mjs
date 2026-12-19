import assert from 'node:assert/strict'
import { stars, groups, gateDest, portList, gateWay, edgeLength } from '../web/galaxy.js'
import { waypoint, distance, delta } from '../web/orbitalframe.js'
import { indexView, indexFacts } from '../web/skyindex.js'
import { KM_LY } from '../web/astrometry.js'
import { location, relativeTo } from '../web/lightyear.js'
const dawn = indexView(0, 0)
const moon = dawn.entries('ports').find((r) => r.id === 18)
assert.equal(moon.text, '179,311 km')
assert.equal(dawn.entries('gates')[0].id, 34)
assert.equal(dawn.entries('gates')[0].text, '11.55 AU')
assert.equal(dawn.entries('gates').find((r) => r.id === 35).base, '深空')
assert.deepEqual(
  dawn
    .entries('planets', 7)
    .filter((r) => r.kind === 'port')
    .map((r) => r.id),
  [0, 18],
)
assert.equal(dawn.entries('planets', 7).filter((r) => r.kind === 'gate').length, 0)
assert.equal(dawn.entries('planets', 10).filter((r) => r.kind === 'gate')[0].id, 34)
assert.equal(dawn.entries('stars').length, 9)
assert.throws(() => indexView(0, -1))
let families = 0,
  gates = 0,
  deep = 0,
  ports = 0,
  comparisons = 0,
  indirect = 0,
  observations = 0
for (const a of stars) {
  const x = indexView(a.id, 0)
  const members = x.entries('stars')
  assert.equal(members.length, groups[a.group].members.length)
  assert.equal(members[0].id, a.id)
  for (const r of members) {
    const goal = stars[r.id]
    assert.equal(goal.group, a.group)
    assert.equal(r.d, edgeLength(a, goal))
    assert.equal(r.path.length === 1, r.way != null)
    if (r.path.length > 1) indirect++
    let h = a
    for (const i of r.path) {
      assert(h.links.includes(i))
      h = stars[i]
    }
    assert.equal(h.id, r.id)
    const facts = indexFacts(x, r).join(' ')
    if (r.way != null) {
      const baseline = relativeTo(location(a.id, r.way), location(r.id, gateWay(r.id, a.id)))
      assert(facts.includes((Math.hypot(...baseline) / KM_LY).toFixed(6)))
    }
  }
  const bodySites = new Set()
  for (const planet of x.entries('planets')) {
    const group = x.entries('planets', planet.id)
    const host = a.ways[planet.id][2]
    assert(group.length)
    for (const q of group) {
      assert(!bodySites.has(q.id))
      assert.equal(a.ways[q.id][2], host)
      assert.equal(q.host, planet.id)
      bodySites.add(q.id)
      families++
    }
  }
  for (const q of x.all) {
    const w = a.ways[q.id]
    assert.equal(bodySites.has(q.id), !!w[2])
    assert(
      !/undefined|NaN|null/.test(
        [q.name, q.base, q.sub, q.color, q.text, ...indexFacts(x, q)].join(' '),
      ),
    )
    observations++
  }
  assert.equal(x.entries('ports').length, portList(a.id).length)
  assert.equal(x.entries('gates').length, a.gates.length)
  for (const p of x.entries('ports')) {
    const targets = (p.id === 0 ? x : indexView(a.id, p.id)).entries('gates')
    ports++
    let last = 0
    for (const t of targets) {
      assert(t.d >= last)
      last = t.d
      assert.equal(t.exit, gateDest(a, t.id))
      const d = distance(delta(waypoint(a.ways[p.id]), waypoint(a.ways[t.id])))
      assert(Math.abs(d - t.d) < 1e-4)
      comparisons++
    }
  }
  for (const w of a.gates) {
    if (!bodySites.has(w)) deep++
    gates++
  }
}
assert.deepEqual([ports, gates, deep, comparisons], [15206, 11088, 2874, 42990])
console.log('PASS star-system context hierarchy', {
  ports,
  gates,
  deep,
  families,
  comparisons,
  indirect,
  observations,
})
