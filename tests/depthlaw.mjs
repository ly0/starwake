// Independent reference uses yaw, east, and an explicit camera normal
// in the stellar catalogue frame, then the hypotenuse of projected axes.
import assert from 'node:assert/strict'
import { stars, lyPerUnit } from '../web/galaxy.js'
import { depthFrame, starGap, sideAngles, depthTone } from '../web/viewdepth.js'
import { direction } from '../web/firmament.js'
const cases = [
  [0, 0],
  [0.28, 0.75],
  [-1.827, 0.84],
  [16.42, -1.18],
  [Math.PI / 2, Math.PI / 2],
  [0, -Math.PI / 2],
]
let residual = 0,
  sides = 0,
  edges = 0,
  worst = 0
const near = (x, y) => {
  residual = Math.max(residual, Math.abs(x - y))
  if (!(Math.abs(x - y) < 2e-11)) assert.fail(x + ' ' + y)
}
function check(a, b, distance) {
  for (const [spin, pitch] of cases) {
    const frame = depthFrame(spin, pitch)
    const v = starGap(a, b, frame)
    const at = (p) => [
      p.x * Math.cos(spin) - p.y * Math.sin(spin),
      (p.x * Math.sin(spin) + p.y * Math.cos(spin)) * Math.cos(pitch) - p.z * Math.sin(pitch),
    ]
    const [x, y] = at(a)
    const [u, w] = at(b)
    near((u - x) * lyPerUnit, v.across)
    near((w - y) * lyPerUnit, v.north)
    near(distance, v.distance)
    near(Math.hypot(v.depth, v.span), distance)
    near(starGap(b, a, frame).depth, -v.depth)
    assert.match(depthTone(v.depth, 1), /^#[0-9a-f]{6}$/)
    for (const aspect of [0.53, 1.61, 3.22]) {
      const turn = sideAngles(a, b, spin, pitch, aspect)
      assert(Math.abs(turn.pitch) <= Math.PI / 2)
      const direct = starGap(a, b, depthFrame(turn.spin, turn.pitch))
      near(direct.span, distance)
      near(direct.depth, 0)
      sides++
    }
  }
}
for (const s of stars) {
  if (s.id) check(stars[0], s, direction(0, s.id).distance)
  for (const j of s.links)
    if (j > s.id) {
      const d = direction(s.id, j).distance
      check(s, stars[j], d)
      const { span } = starGap(s, stars[j], depthFrame())
      worst = Math.max(worst, 1 - span / d)
      edges++
    }
}
for (const [x, y, z] of [
  [0, 0, 1],
  [0, 0, -1],
  [1, 0, 0],
  [0, -1, 0],
  [1, -1, 0.002],
])
  check({ x: 0, y: 0, z: 0 }, { x, y, z }, lyPerUnit * Math.hypot(x, y, z))
assert.equal(edges, 5544)
assert.equal(sideAngles(stars[0], stars[0], 2, 1), null)
assert(worst > 0.63 && worst < 0.64)
console.log(
  'PASS three-dimensional projection, all direct links and home rays, vertical and polar limits',
  { residual, edges, worst, sides },
)
