import assert from 'node:assert/strict'
import { stars, groups, KM_UNIT, KM_LY } from '../web/galaxy.js'
import { fieldAt, offset, radians } from '../web/parallax.js'
import { cross, dot } from '../web/orbitalframe.js'
import { skyEllipse, skyArc, skyAnchor } from '../web/hammer.js'
import { skyTable, skySelection } from '../web/skytable.js'
import { spread, sigma, lattice } from '../web/stardust.js'
let max = 0,
  fixed = 0,
  systems = 0,
  points = 0,
  error = 0,
  arcs = 0,
  seams = 0,
  blocked = 0
for (const a of stars)
  for (const w of a.ways)
    if (w) {
      max = Math.max(max, Math.hypot(w[0], w[1], w[6]) / KM_LY)
      fixed++
    }
assert.equal(fixed, 115712)
assert.ok(max / spread < 0.003 && max / sigma < 0.0011)
assert.ok(Math.hypot(...lattice.size) * lattice.cell < 160 * 2.5 + 0.066 * 159 * 80)
console.log(
  'PASS',
  fixed,
  'waypoints',
  'maximum',
  max,
  'ly',
  max / spread,
  'cells',
  max / sigma,
  'smoothing radii',
)
const frame = skyEllipse(0, 1000)
assert.equal(frame.ray(0, 0), null)
assert.equal(frame.ray(1000, 500), null)
assert.ok(offset(frame.ray(500, 0), [0, 1, 0]) < 1e-7)
assert.ok(offset(frame.ray(500, 500), [0, -1, 0]) < 1e-7)
assert.equal(frame.project([0, 0, -1]).x, 500)
assert.ok(frame.project([1, 0, 0]).x > 500)
assert.ok(frame.project([-1, 0, 0]).x < 500)
assert.ok(frame.project([0, 1, 0]).y < 1e-5)
assert.ok(frame.project([0, -1, 0]).y > 500 - 1e-5)
const ray = (a, b) => [Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)]
// Check areas through the Jacobian, independently of inverse projection.
let maxArea = 0
for (let a = -176; a <= 176; a += 3)
  for (let b = -86; b <= 86; b += 4) {
    const h = 1e-5,
      A = a * radians,
      B = b * radians
    const xs = [frame.project(ray(A - h, B)), frame.project(ray(A + h, B))]
    const ys = [frame.project(ray(A, B - h)), frame.project(ray(A, B + h))]
    const area =
      Math.abs(
        (xs[1].x - xs[0].x) * (ys[1].y - ys[0].y) - (xs[1].y - xs[0].y) * (ys[1].x - ys[0].x),
      ) /
      (2 * h * frame.focal) ** 2
    maxArea = Math.max(maxArea, Math.abs(area - Math.cos(B)))
  }
assert.ok(maxArea < 2e-8)
for (const a of stars) {
  const eye = fieldAt(a.id, 0)
  const grouped = skySelection(eye, a.links[0], 'home')
  const peers = groups[a.group].members
  assert.equal(grouped.peers.length, peers.length - 1)
  const links = skySelection(eye, a.links[0], 'links')
  assert.equal(links.links.length, a.links.length)
  const adjacent = peers.reduce(
    (t, n) => t + stars[n].links.filter((j) => peers.includes(j)).length,
    0,
  )
  assert.equal(2 * grouped.links.length, adjacent)
  assert.equal(links.path.length, 1)
  assert.equal(links.first, a.links[0])
  const lens = skyEllipse((a.id % 79) * 0.107, 1452)
  for (const [i, j] of grouped.links) {
    const n = i === a.id ? eye.light.n : grouped.field.suns.get(i).n
    const m = j === a.id ? eye.light.n : grouped.field.suns.get(j).n
    const parts = skyArc(lens, n, m)
    const gap = offset(n, m)
    let total = 0
    for (const part of parts) {
      const first = part[0],
        end = part.at(-1)
      assert.ok(part.every((p, k) => !k || Math.abs(p.lon - part[k - 1].lon) < Math.PI))
      total += offset(lens.ray(first.x, first.y), lens.ray(end.x, end.y))
    }
    assert.ok(Math.abs(total - gap) < 3e-7)
    arcs++
    seams += parts.length - 1
  }
  systems++
}
for (const [id, way] of [
  [0, 0],
  [0, 5],
  [0, 34],
  [0, 37],
  [80, 29],
  [2300, 39],
  [453, 5],
  [606, 12],
  [2465, 12],
  [3525, 31],
  [4095, 0],
]) {
  const eye = fieldAt(id, way)
  const table = skyTable(eye)
  const home = stars[id]
  for (const q of table) {
    const b = stars[q.id]
    const delta = [
      (b.x - home.x) * KM_UNIT - eye.origin[0],
      (b.z - home.z) * KM_UNIT - eye.origin[1],
      (b.y - home.y) * KM_UNIT - eye.origin[2],
    ]
    assert.ok(Math.abs(Math.hypot(...delta) / q.distance - 1) < 1e-12)
    if (q.id !== id) {
      const range = Math.hypot(...delta)
      const n = delta.map((t) => t / range)
      const hit = eye.discs.some(
        (d) => dot(n, d.n) > 0 && Math.hypot(...cross(n, d.n)) * d.distance < d.radius,
      )
      assert.equal(!!q.cover, hit)
      if (hit) blocked++
    }
  }
  for (const [yaw, z, p] of [
    [0, 1, 0],
    [Math.PI / 2, 1, 0],
    [1.41, 16, -1.22],
    [-2.93, 8, 0.32],
    [-4.1, 64, 1.57],
  ]) {
    const lens = skyEllipse(yaw, 1756, z, p)
    for (const q of table) {
      const pos = lens.project(q.n)
      if (z === 1)
        assert.ok(
          pos.x >= -1e-7 &&
            pos.x <= lens.width + 1e-7 &&
            pos.y >= -1e-7 &&
            pos.y <= lens.height + 1e-7,
        )
      const d = offset(lens.ray(pos.x, pos.y), q.n)
      error = Math.max(error, d)
      points++
    }
  }
}
assert.ok(seams > 1000 && blocked > 100 && error < 1e-9)
console.log(
  'PASS Hammer area, inverse rays, meridian splits, links and independent foreground disks',
  { systems, maxArea, arcs, seams, points, error, blocked },
)

let gestures = 0,
  worst = 0
for (let i = 0; i < 5000; i++) {
  const zoom = 1 + (i % 8)
  const aim = { yaw: i * 0.127, pitch: Math.sin(i) * 0.91 }
  const surface = skyEllipse(aim.yaw, 1024, zoom, aim.pitch)
  const p = [512 + ((i % 37) - 18) * 9, 256 + (((i * 79) % 31) - 15) * 4]
  const n = surface.ray(...p)
  // Resolve an independently reachable target ray. The camera must
  // reproduce the sky coordinates it was given, away from the roll limit.
  const next = skyAnchor(n, ...p, 1024, zoom, { yaw: aim.yaw + 0.05, pitch: aim.pitch - 0.16 })
  const q = skyEllipse(next.yaw, 1024, zoom, next.pitch).ray(...p)
  if (zoom > 1) {
    gestures++
    worst = Math.max(worst, offset(n, q))
  } else assert.equal(next.pitch, 0)
}
assert.ok(worst < 1e-12)
console.log('PASS', gestures, 'anchored camera orientations, worst angular error', worst)
