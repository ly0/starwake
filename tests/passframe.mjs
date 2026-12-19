import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { passFrame, passFar } from '../web/passframe.js'

const sizes = [
  [390, 844],
  [320, 568],
  [568, 320],
  [842, 422],
  [900, 540],
  [1300, 810],
  [1560, 900],
  [1900, 1020],
  [3440, 1440],
]
const lengths = [...catalog.hulls, ...catalog.npcHulls].map((h) => h.length / 1000)
assert.equal(catalog.hulls.length, 214)
assert.equal(catalog.npcHulls.length, 14)
assert(lengths.every((n) => n > 0))
let frames = 0,
  samples = 0,
  least = Infinity,
  depth = Infinity,
  furthest = 0
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const signs = [-1, 1]
const passes = [
  [
    [1, 0, 0],
    [0.75, 0, 0],
    [-0.75, 0, 0],
  ],
  [
    [0, 1, 0],
    [0, -0.25, 0],
    [0, 0.25, 0],
  ],
  [
    [1, 0, 1],
    [0, 0.52, 0],
    [0.52, 0.52, 0],
  ],
  [
    [0, 0, -1],
    [0, 0, 0.53],
    [0, 0, 0.55],
  ],
  [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
  [
    [1, 0.34, 0.1],
    [1.32, -0.53, -0.25],
    [0.12, 0.08, 0.73],
  ],
  [
    [-0.2, 0.78, -0.36],
    [0.42, 1.34, 0.89],
    [-0.32, -0.58, 0.73],
  ],
  [
    [1, 1, 1],
    [0.9, -0.9, -1],
    [-0.5, 0.2, 0.4],
  ],
]
for (const [w, h] of sizes)
  for (let i = 0; i < lengths.length; i++)
    for (let j = 0; j < lengths.length; j++) {
      const first = lengths[i],
        second = lengths[j]
      const size = [0, 0.025, 0.125, 0.7, 2, 5, 24, 92, 168, 252, 384][(i * 5 + j * 3 + w) % 11]
      for (const [axis, va, vb] of passes) {
        let fixed
        for (const side of signs) {
          const delta = axis.map((n) => n * size * side)
          const paths = [va, vb].map((v, k) =>
            Array.from({ length: 31 }, (_, t) =>
              v.map(
                (n, d) =>
                  delta[d] * signs[k] * 0.5 +
                  n * t * 0.2 +
                  (k === 0 && j % 5 === 0 && d === 1 ? 0.67 * Math.sin(t * 0.19) : 0),
              ),
            ),
          )
          const fov = w < 900 ? 73 : 52
          const pose = passFrame(delta, first, second, paths, { w, h, fov }, fixed)
          assert(pose.fov > 6.99 && pose.fov <= fov + 0.00001)
          if (fixed) {
            assert.equal(pose.yaw, fixed.yaw)
            assert.equal(pose.pitch, fixed.pitch)
          }
          fixed = pose.bearing
          // Reconstruct projection from returned lens, yaw, pitch and principal
          // point, without using the camera basis or the fit routine's bounds.
          const cp = Math.cos(pose.pitch),
            sp = Math.sin(pose.pitch),
            cy = Math.cos(pose.yaw),
            sy = Math.sin(pose.yaw)
          const f = (h * 0.5) / Math.tan((Math.PI * pose.fov) / 360)
          const sight = [sy * cp, -sp, -cy * cp]
          const far = passFar(
            ...signs.map((k) => Math.hypot(...sight.map((a, d) => pose.range * a + k * 0.5 * delta[d]))),
          )
          function verify(v) {
            const den = pose.range + dot(v, sight)
            assert(den < far)
            const x = pose.ox + (f * (v[0] * cy + v[2] * sy)) / den
            const y = pose.oy - (f * (v[0] * sy * sp + v[1] * cp - v[2] * cy * sp)) / den
            const { left, right, top, bottom } = pose.box
            least = Math.min(least, x - left, y - top, right - x, bottom - y)
            depth = Math.min(depth, den)
            furthest = Math.max(furthest, den)
            samples++
          }
          for (const path of paths) for (const v of path) verify(v)
          for (const k of [0, 1]) {
            const r = 0.625 * (k ? second : first)
            for (const a of signs)
              for (const b of signs)
                for (const c of signs) {
                  const center = delta.map((n) => n * 0.5 * signs[k])
                  const offset = [a, b, c]
                  const half = r / Math.sqrt(3)
                  verify(offset.map((n, d) => center[d] + n * half))
                }
            for (const d of [0, 1, 2])
              for (const sign of signs) {
                verify(delta.map((n, i) => n * 0.5 * signs[k] + (i === d ? r * sign : 0)))
              }
          }
          frames++
        }
      }
    }
console.log(
  'camera frames',
  frames,
  'projection samples',
  samples,
  'min margin',
  least.toFixed(2),
  'pixels, lens depth range',
  depth.toFixed(4),
  furthest.toFixed(2),
  'km',
)
assert(least > 0)
assert(depth > 0.003)
// Keep the diagonal stress case: the former clipping plane would hide it.
assert(furthest > 1200)
assert.equal(passFar(27, 52), 1200)
