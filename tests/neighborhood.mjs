import assert from 'node:assert/strict'
import { closeTo, frameGroup, neighborhood, nearestTrip } from '../web/neighborhood.js'
import { stars, groups, regions, edgeLength, jumps, gateType } from '../web/galaxy.js'
assert.equal(neighborhood(4096), null)
assert.equal(neighborhood(0, 'system'), null)
assert.equal(closeTo(neighborhood(0), 1), null)
let rays = 0,
  err = 0,
  poses = 0,
  clipped = 0
for (const [scope, data] of [
  ['region', regions],
  ['group', groups],
]) {
  let inside = 0,
    outside = 0,
    observations = 0,
    nonstop = 0
  const seen = new Set()
  for (const t of data) {
    const ids = stars.filter((s) => s[scope] === t.id).map((s) => s.id)
    const sky = neighborhood(ids[0], scope)
    assert.equal(sky.subject, t)
    assert.deepEqual(new Set(sky.members), new Set(ids))
    const { a, b, ly } = sky.extent
    assert.equal(ly, edgeLength(stars[a], stars[b]))
    assert.ok(Math.abs(sky.points.get(a).x) < 1e-8 && Math.abs(sky.points.get(b).x - ly) < 1e-8)
    for (const n of [a, b]) assert.ok(Math.hypot(sky.points.get(n).y, sky.points.get(n).z) < 1e-8)
    let d = 0
    const edges = new Set()
    for (const [i, j, k] of sky.internal) {
      assert.ok(stars[i].links.includes(j) && stars[j].links.includes(i) && i < j)
      assert.equal(k, gateType(stars[i], stars[j]))
      assert.ok(sky.points.has(i) && sky.points.has(j))
      edges.add(i + ':' + j)
      edges.add(j + ':' + i)
    }
    for (const [i, j] of sky.outbound) {
      assert.ok(stars[i].links.includes(j) && stars[j].links.includes(i))
      assert.ok(sky.points.has(i) && !sky.points.has(j))
      edges.add(i + ':' + j)
    }
    assert.equal(edges.size, sky.internal.length * 2 + sky.outbound.length)
    for (const i of ids) {
      seen.add(i)
      assert.equal(neighborhood(i, scope), sky)
      for (const j of stars[i].links) assert.ok(edges.has(i + ':' + j))
      const n = closeTo(sky, i)
      let nearest = Infinity,
        to = -1
      for (const j of ids)
        if (i !== j) {
          const u = sky.points.get(i),
            v = sky.points.get(j)
          const len = edgeLength(stars[i], stars[j])
          const delta = Math.abs(len - Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z))
          err = Math.max(err, delta)
          d = Math.max(d, len)
          if (len < nearest) {
            nearest = len
            to = j
          }
          rays++
        }
      assert.deepEqual(n, { id: to, ly: nearest, direct: stars[to].links.includes(i) })
      const trip = nearestTrip(sky, i, 0)
      assert.equal(trip.id, to)
      assert.equal(trip.path.at(-1), to)
      assert.ok(trip.distance + 1e-10 >= trip.ly)
      assert.equal(trip.path.length === 1, n.direct)
      let from = i
      for (const step of trip.path) {
        assert.ok(stars[from].links.includes(step))
        from = step
      }
      const at = stars[i].gates[stars[i].links.indexOf(trip.path[0])]
      const gate = nearestTrip(sky, i, at)
      assert.ok(gate.au >= 0 && gate.au < trip.au)
      const first = stars[i].ways[at],
        port = stars[i].ways[0]
      const count =
        Math.hypot(first[0] - port[0], first[1] - port[1], first[6] - port[6]) / 149597870.7
      assert.ok(Math.abs(trip.au - gate.au - count) < 1e-9)
      if (n.direct) nonstop++
      observations++
    }
    assert.equal(d, ly)
    outside += sky.outbound.length
    inside += sky.internal.length
    if (scope !== 'group') continue
    for (const [w, h] of [
      [218, 154],
      [346, 219],
      [678, 346],
      [905, 695],
      [2100, 1410],
    ]) {
      for (const a of [0, 0.28, 1, 2.7, -0.8])
        for (const b of [0, 0.75, -1.18, 1.18]) {
          const project = ({ x, y, z }) => [
            x * Math.cos(a) - y * Math.sin(a),
            (y * Math.cos(a) + x * Math.sin(a)) * Math.cos(b) - z * Math.sin(b),
          ]
          const { x, y, k } = frameGroup(t, project, w, h)
          assert.ok(Number.isFinite(k) && k > 0)
          for (const i of ids) {
            const [u, v] = project(stars[i])
            if (Math.abs((u - x) * k) > w / 2 - 28 || Math.abs((v - y) * k) > h / 2 - 28) clipped++
            poses++
          }
        }
    }
  }
  assert.equal(seen.size, stars.length)
  assert.equal(inside * 2 + outside, jumps.length * 2)
  console.log(scope, data.length, { observations, nonstop, inside, outside })
}
assert.ok(err < 1e-10)
assert.equal(clipped, 0)
assert.equal(closeTo(neighborhood(0, 'region'), 0).direct, false)
assert.equal(closeTo(neighborhood(0, 'group'), 0).direct, true)
console.log('PASS orthogonal coordinates, baselines, gate routes and camera frames', {
  rays,
  err,
  poses,
  clipped,
})
