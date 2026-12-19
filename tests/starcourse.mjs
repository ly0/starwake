import assert from 'node:assert/strict'
import { stars, groups, gateDest, KM_LY, KM_UNIT } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { observer } from '../web/orbitalframe.js'
import { safeFrame } from '../web/atlasfocus.js'
import { makeCourse, starPlot, courseSide, projection, crossingFrame } from '../web/starcourse.js'
const norm = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
const position = (i) => [stars[i].x, stars[i].y, stars[i].z]
const ly = (a, b) => (norm(position(a), position(b)) * KM_UNIT) / KM_LY
const way = (a, i) => [a.ways[i][0], a.ways[i][1], a.ways[i][6]]
const almost = (a, b) =>
  assert.ok(Math.abs(a - b) <= Math.max(Math.abs(b) * 2e-12, 1e-5), a + ' vs ' + b)
const boxes = [safeFrame(298, 258), safeFrame(378, 386), safeFrame(820, 618)]
let measured = 0,
  passes = 0
function sight(plot, box) {
  const side = courseSide(plot, box)
  const { flat, depth } = projection(plot, side)
  almost(flat, plot.kv)
  assert.ok(depth / plot.kv < 1e-12)
  const normal = courseSide(plot, box, false)
  for (const frame of [side, normal, observer(1.24, -0.7)]) {
    const m = projection(plot, frame)
    almost(Math.hypot(m.flat, m.depth), plot.kv)
    const shot = crossingFrame(plot, frame, box)
    const center = frame.project(shot.center),
      k = box.min / shot.span
    const include = (p, r = 0) => {
      const [x, y] = frame.project(p)
      const u = (x - center[0]) * k + box.cx,
        v = (y - center[1]) * k + shot.cy
      assert.ok(u >= r * k && u <= box.w - r * k && v >= r * k && v <= box.h - r * k, [
        u,
        v,
        k,
        r,
        box.w,
        box.h,
      ])
    }
    if (plot.twins) {
      include(plot.twins.center, plot.twins.radius)
      include(plot.p)
      include(plot.q)
    } else plot.points.forEach((p) => include(p))
    passes++
  }
  measured++
}
const hops = new Map([[0, 0]])
for (const [id, dist] of hops) {
  for (const j of stars[id].links) if (!hops.has(j)) hops.set(j, dist + 1)
}
assert.equal(hops.size, 4096)
let lanes = 0,
  paths = 0,
  maxDetour = 0
for (const [to, n] of hops) {
  if (!n) continue
  const c = makeCourse({ from: 0, to, origin: 0, arrival: 0 })
  assert.equal(c.count, n)
  almost(c.direct, ly(0, to))
  let total = 0,
    local = 0
  for (const r of c.rows) {
    const a = stars[r.id]
    if (r.n) assert.equal(gateDest(a, r.entry), r.prev)
    if (r.n < c.count) {
      assert.equal(gateDest(a, r.exit), r.next)
      total += ly(r.id, r.next)
      lanes++
    }
    local += norm(way(a, r.entry), way(a, r.exit)) / KM_AU
  }
  almost(total, c.alongStars)
  let physical = 0
  for (const r of c.rows) {
    if (r.next == null) continue
    const a = stars[r.id],
      b = stars[r.next]
    const start = way(a, r.exit),
      end = way(b, c.rows[r.n + 1].entry)
    const u = position(r.id),
      v = position(r.next)
    const km = norm(
      u.map((x, i) => x * KM_UNIT + start[i]),
      v.map((x, i) => x * KM_UNIT + end[i]),
    )
    almost(r.axis.km, km)
    physical += km
  }
  almost(physical / KM_LY, c.alongGates)
  almost(local, c.au)
  assert.ok(c.direct <= total + 1e-10)
  maxDetour = Math.max(maxDetour, total / c.direct)
  const g = starPlot(c, 0, 'stars')
  sight(g, boxes[paths++ % 3])
}
let members = 0,
  twins = 0,
  min = Infinity
for (const g of groups) {
  const from = g.members[0],
    to = g.members[1]
  const c = makeCourse({ from, to })
  const plot = starPlot(c, 0, 'group')
  let longest = 0
  for (const id of g.members) {
    for (const j of g.members) longest = Math.max(longest, ly(id, j))
    if (id !== from) {
      const pair = starPlot(c, 0, 'group', id)
      almost(pair.kv, ly(from, id) * KM_LY)
      members++
    }
  }
  almost(plot.kv, longest * KM_LY)
  for (const box of boxes) sight(plot, box)
}
// Find same-planet gates directly from catalogue fields. Compare the
// closest height with the minimum of an independent line segment search.
for (const a of stars)
  for (const i of a.gates)
    for (const j of a.gates) {
      if (i >= j || !a.ways[i][2] || a.ways[i][2] !== a.ways[j][2]) continue
      const from = gateDest(a, i),
        to = gateDest(a, j)
      const c = makeCourse({ from, to, path: [a.id, to] })
      const plot = starPlot(c, 1, 'fold')
      const p = way(a, i),
        q = way(a, j)
      const body = a.bodies[a.ways[i][2] - 1],
        r = body[3]
      const h = (t) =>
        norm(
          p.map((n, k) => n + (q[k] - n) * t),
          body,
        ) - r
      let left = 0,
        right = 1
      for (let k = 0; k < 65; k++) {
        const u = (2 * left + right) / 3,
          v = (left + 2 * right) / 3
        if (h(u) < h(v)) right = v
        else left = u
      }
      almost(plot.twins.clearance, h((left + right) * 0.5))
      min = Math.min(min, plot.twins.clearance)
      const f = courseSide(plot, boxes[0])
      const d = (p) => Math.hypot(...f.project(p.map((x, k) => x - body[k])).slice(0, 2))
      almost(d(p), plot.twins.start)
      almost(d(q), plot.twins.end)
      for (const box of boxes) sight(plot, box)
      twins++
    }
assert.equal(twins, 1651)
assert.ok(min > 678)
for (const probe of [
  { from: -1, to: 0 },
  { from: 0, to: 0 },
  { from: 0, to: 16, origin: 488 },
  { from: 0, to: 16, arrival: -1 },
  { from: 0, to: 16, path: [1] },
  { from: 0, to: 3999, path: [3999] },
])
  assert.equal(makeCourse(probe), null)
console.log('PASS per-leg separation, graph and cameras', {
  paths,
  lanes,
  maxDetour,
  groups: groups.length,
  members,
  twins,
  min,
  measured,
  passes,
})
