// Inspect the actual metal triangles, not just the visible endpoints of
// each beam. Clip against the back of the service cylinder, then compute
// the minimum radius in the projected polygon, including its interior.
import assert from 'node:assert/strict'
import { createStation } from '../web/architecture.js'
import { stationRadii, stationFamilies, serviceBay } from '../web/stationgauge.js'
import { stars, portList } from '../web/galaxy.js'
import { silhouettes } from '../web/dockplans.js'
import { structureType } from '../web/dimensions.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

function clearance(vertices, plane, scale) {
  const poly = []
  let a = vertices.at(-1)
  for (const b of vertices) {
    if (a[2] < plane !== b[2] < plane) {
      const t = (plane - a[2]) / (b[2] - a[2])
      poly.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
    if (b[2] >= plane) poly.push(b)
    a = b
  }
  if (!poly.length) return Infinity
  a = poly.at(-1)
  let positive = true,
    negative = true,
    best = Infinity
  for (const b of poly) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1]
    const side = a[0] * b[1] - a[1] * b[0]
    positive &&= side > 0
    negative &&= side < 0
    const t = Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(a[0] + t * dx, a[1] + t * dy))
    a = b
  }
  if (positive !== negative) return 0
  return best * scale
}
assert.equal(
  clearance(
    [
      [-1, 0, 1],
      [1, 0, 1],
      [0, 2, 1],
    ],
    0,
    1,
  ),
  0,
)
assert.equal(
  clearance(
    [
      [1, 2, 0],
      [-1, 2, 0],
      [1, 2, 2],
    ],
    1,
    1,
  ),
  2,
)
assert.equal(
  clearance(
    [
      [3, 2, -1],
      [4, 1, -1],
      [0, 2, -1],
    ],
    0,
    1,
  ),
  Infinity,
)

assert.equal(stationRadii.length, 25)
assert.equal(silhouettes.length, stationRadii.length)
let failures = 0
for (const [id, radius] of stationRadii.entries()) {
  const root = createStation(id)
  const scale = radius / 1000
  const plane = (radius - serviceBay.setback - serviceBay.depth + 0.01) / scale
  let best = Infinity,
    nearest,
    faces = 0
  root.traverse((o) => {
    if (!o.geometry) return
    const { position } = o.geometry.attributes
    const p = position.array
    for (let j = 0; j < p.length; j += 3) {
      const r = Math.hypot(p[j], p[j + 1], p[j + 2])
      assert(Number.isFinite(r), 'nonfinite vertex at ' + id)
      if (o.isMesh) assert(r <= 1000, 'oversized ' + id + ' ' + r)
    }
    if (!o.material.isMeshStandardMaterial) return
    assert.equal(o.geometry.userData.panels, 336)
    const indices = o.geometry.index.array
    const vertex = (i) => [p[i], p[i + 1], p[i + 2]]
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * indices[i],
        b = 3 * indices[i + 1],
        c = 3 * indices[i + 2]
      if (p[a + 2] < plane && p[b + 2] < plane && p[c + 2] < plane) continue
      const tri = [vertex(a), vertex(b), vertex(c)]
      const r = clearance(tri, plane, scale)
      if (r < best) {
        best = r
        nearest = tri
      }
      faces++
    }
  })
  if (Math.abs(best - serviceBay.bore * 0.5) > 0.01) {
    failures++
    console.error(
      id,
      best,
      nearest.map((v) => v.map(Math.round)),
    )
  }
  assert(faces > 1000)
}
assert.equal(failures, 0, 'obstruction in the approach tunnel')

const assigned = stars.map((s) => portList(s.id).map((way) => structureType(s.id, way, catalog).style))
const counts = stationRadii.map(() => 0)
let before = 0,
  after = 0,
  total = 0
const prior = assigned.map((list) => list.map((k) => (k < 18 ? k : stationFamilies[k])))
for (const star of stars) {
  const list = assigned[star.id]
  assert.equal(new Set(list).size, list.length, 'duplicate at ' + star.id)
  for (const id of list) counts[id]++
  for (const j of star.links) {
    if (j < star.id) continue
    if (list.some((k) => assigned[j].includes(k))) after++
    if (prior[star.id].some((k) => prior[j].includes(k))) before++
    total++
  }
}
assert.equal(
  counts.reduce((a, b) => a + b),
  15206,
)
assert(Math.max(...counts) < 0.09 * 15206)
assert(Math.min(...counts) > 0)
assert.deepEqual({ before, after, total }, { before: 5356, after: 2008, total: 5544 })
console.log('PASS district coverage, same-system uniqueness, bay walls and gate neighbours', {
  before,
  after,
  total,
})
