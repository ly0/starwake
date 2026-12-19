// Validate the actual camera, GPU uniforms and the independent astronomical
// chart coordinates, including inter-region routes and very oblique views.
import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, gateWay, lyPerUnit } from '../web/galaxy.js'
import { KM_LY, KM_AU } from '../web/astrometry.js'
import { linkAxis } from '../web/gateaxis.js'
import { cloudFields, sightUV, plateTransform, clouds } from '../web/clouds.js'
import { pairView, transit } from '../web/cloudpass.js'
import { lens, angle, fieldAt, offset } from '../web/parallax.js'
import { dot, unit, distance, delta } from '../web/orbitalframe.js'
import { director } from '../web/skyframe.js'
const exhaustive = process.argv.includes('--sweep')
const stats = { systems: 0, frames: 0, clouds: 0, sights: 0, transfers: 0, pixels: 0 }
const worst = {
  location: 0,
  projection: 0,
  angular: 0,
  rotation: 0,
  ray: 0,
  aperture: 0,
  span: 0,
  center: 0,
}
const check = (k, e) => (worst[k] = Math.max(worst[k], Math.abs(e)))
let near = Infinity,
  far = 0,
  largest = 0,
  largestLink
const gpu = new Float32Array(16 * 16)
const fixture = (id, i) => {
  const a = stars[id],
    w = a.ways[i]
  const origin = [w[0], w[6], w[1]]
  const fs = cloudFields(id, origin)
  const rotation = director(fieldAt(id, i), 0)
  const eye = [
    a.x * lyPerUnit + w[0] / KM_LY,
    a.z * lyPerUnit + w[6] / KM_LY,
    a.y * lyPerUnit + w[1] / KM_LY,
  ]
  plateTransform(gpu, fs)
  for (const f of fs) {
    const off = f.id * 16
    assert.equal(gpu[off + 15], f.id)
    const right = gpu.subarray(off, off + 3),
      up = gpu.subarray(off + 4, off + 7),
      n = gpu.subarray(off + 8, off + 11)
    check('projection', dot(f.n, n) - 1)
    check('projection', dot(f.r, right) - 1)
    check('projection', dot(f.u, up) - 1)
    check('projection', dot(f.u, right))
    const cloud = clouds[f.id]
    const v = delta(
      cloud.point.map((x) => x * lyPerUnit),
      eye,
    )
    const d = distance(v)
    near = Math.min(near, d)
    far = Math.max(far, d)
    check('location', d - f.distance)
    check('angular', offset(unit(v), f.n))
    const tilde = new T.Vector3(...f.n).applyQuaternion(rotation)
    const ref = tilde.applyQuaternion(rotation.clone().invert()).toArray()
    check('rotation', offset(f.n, ref))
    const xy = sightUV(f, f.n)
    check('center', xy[0] - 0.49)
    check('center', xy[1] - 0.6)
    assert.equal(
      sightUV(
        f,
        f.n.map((x) => -x),
      ),
      null,
    )
    const theta = f.angular * 0.315
    const side = f.n.map((x, j) => x * Math.cos(theta) + f.r[j] * Math.sin(theta))
    const uv = sightUV(f, side)
    check('aperture', uv[0] - (0.49 + 0.315))
    check('aperture', uv[1] - 0.6)
    stats.sights++
    if (i === 0) stats.clouds++
  }
  stats.frames++
  return fs
}
const table = new Map()
const gate = (id, way) => {
  const k = id * 256 + way
  if (!table.has(k)) table.set(k, fixture(id, way))
  return table.get(k)
}
for (const a of stars) {
  if (!exhaustive && ![0, 1, 16, 224, 1181, 3661, 3102, 4079].includes(a.id)) continue
  stats.systems++
  const port = fixture(a.id, 0)
  for (const id of a.links) {
    const start = gateWay(a.id, id),
      end = gateWay(id, a.id)
    const entry = gate(a.id, start),
      exit = gate(id, end)
    const span = linkAxis(a.id, start)
    const sample = transit(a.id, 0, undefined, id, a.region)
    check('location', sample.span.ly - span.ly)
    check('angular', sample.span.gap - offset(entry[a.region].n, exit[a.region].n))
    check('angular', sample.intra.gap - offset(port[a.region].n, entry[a.region].n))
    const p = a.ways[0],
      w = a.ways[start]
    check('location', sample.intra.au - Math.hypot(w[0] - p[0], w[1] - p[1], w[6] - p[6]) / KM_AU)
    for (const c of clouds) {
      const q = entry[c.id],
        r = exit[c.id]
      const arrow = q.n.map((n, j) => n * q.distance - r.n[j] * r.distance)
      check('span', distance(arrow) - span.ly)
      check('ray', offset(unit(arrow), span.n))
      const gap = offset(q.n, r.n)
      if (gap > largest) {
        largest = gap
        largestLink = [a.id, id, c.id]
      }
      const { yaw, pitch, cone } = pairView({ a: { q }, b: { q: r }, gap })
      const camera = lens(yaw, pitch, cone, 278, 112)
      const x = camera.project(q.n),
        y = camera.project(r.n)
      assert(x && y)
      for (const p of [x, y]) assert(p.x > 6 && p.x < 272 && p.y > 6 && p.y < 106)
      const px = 2 * camera.focal * Math.tan(gap * 0.5)
      const sep = Math.hypot(x.x - y.x, x.y - y.y)
      check('angular', offset(camera.unproject(x.x, x.y), q.n))
      assert(Math.abs(px - sep) < 1e-8)
      stats.pixels++
    }
    stats.transfers++
  }
}
if (exhaustive)
  assert.deepEqual(
    [stats.systems, stats.frames, stats.transfers, stats.pixels],
    [4096, 15184, 11088, 177408],
  )
const at = transit(0, 0, undefined, 16, 0)
assert.equal(angle(at.intra.gap), '1.29″')
assert.equal(angle(at.span.gap), '3.20°')
assert.equal(at.span.ly.toFixed(6), '0.894041')
console.log({ stats, worst, near, far, angle: angle(largest), largestLink })
for (const [key, e] of Object.entries(worst))
  assert(e < (key === 'projection' ? 1e-7 : 1e-10), key + ' ' + e)
console.log(
  'PASS common physical cloud anchors, local bearings, right-handed orientation and reciprocal rays',
)
