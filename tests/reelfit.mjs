// Rebuild both the physical installation and the perspective matrix
// independently of the WebGL scene. Check complete projected envelopes.
import * as T from 'three'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { laneEndpoint } from '../web/flyby.js'
import { director, portraitWeight } from '../web/skyframe.js'
import { localBearing } from '../web/localorbit.js'
import { fieldAt } from '../web/parallax.js'
import {
  windowOf,
  dolly,
  chooseView,
  arcView,
  shoulder,
  shoulderMount,
  radiusOf,
} from '../web/apertureview.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const sample = process.argv.includes('--sample')
const camera = new T.PerspectiveCamera()
const probe = new T.Vector3()
const basis = new T.Matrix3(),
  rot = new T.Matrix4()
const stats = {
  gates: 0,
  ports: 0,
  wide: 0,
  tight: 0,
  corners: 0,
  smallestFace: 1,
  faceError: 0,
  smallestGap: 1e8,
  minFov: 180,
  maxFov: 0,
  minMargin: 1e8,
  maxMismatch: 0,
  minSize: 1,
  near: 0,
  beyond: 0,
  bad: 0,
}
const sizes = [
  [1920, 1080, true],
  [390, 844, true],
  [932, 420, false],
  [320, 568, false],
]
const fail = []
const shipRadius = 0.164 * 0.67
const eye = (p, box, delta, m, close, length) => {
  if (close) stats.tight++
  else stats.wide++
  const { w, h, r, l, top, bottom } = box
  stats.minFov = Math.min(stats.minFov, p.fov)
  stats.maxFov = Math.max(stats.maxFov, p.fov)
  assert(p.fov > 6 && p.fov < 172 && p.distance > 0 && p.depth > length)
  camera.fov = p.fov
  camera.near = 0.003
  camera.far = 420
  camera.setViewOffset(w, h, w / 2 - p.ox, h / 2 - p.oy, w, h)
  camera.position.fromArray(p.v).multiplyScalar(-p.distance)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  let edge = 1e8
  function check(x, y, z, ex, ey) {
    probe.set(x, y, z).project(camera)
    const u = w * (1 + probe.x) * 0.5,
      q = h * (1 - probe.y) * 0.5
    if (ex != null) stats.maxMismatch = Math.max(stats.maxMismatch, Math.hypot(ex - u, ey - q))
    if (probe.z <= -1) stats.near++
    if (probe.z >= 1) stats.beyond++
    edge = Math.min(edge, u - l, r - u, q - top, bottom - q)
    stats.corners++
  }
  check(0, 0, 0, p.ox, p.oy)
  check(...delta, p.x, p.y)
  for (const [x, y, z] of m.points) check(x, z, y)
  for (let k = 0; k < 3; k++)
    for (const side of [length, -length]) {
      const x = delta.slice()
      x[k] += side
      check(...x)
    }
  if (!(edge >= -1e-6)) {
    stats.bad++
    if (fail.length < 4) fail.push([w, h, m.id, m.way, close, edge])
  }
  stats.minMargin = Math.min(stats.minMargin, edge)
}
const dot = (a, b) => a.reduce((q, x, i) => q + x * b[i], 0)
for (const a of stars) {
  if (sample && a.id % 31) continue
  a.ways.forEach((w, i) => {
    const m = structure(a.id, i, catalog)
    if (!m) return
    if (m.gate) stats.gates++
    else stats.ports++
    const f = fieldAt(a.id, i),
      body = f.byKey.get(f.home)
    const normal = m.axis?.n
    const radius = radiusOf(m.points)
    for (const [idx, [width, height, caption]] of sizes.entries()) {
      const box = windowOf(width, height, caption)
      const lane = idx === 3 ? (i % 2 ? 2 : 3) : idx === 2 ? 4 : 0
      const length = idx === 2 ? (catalog.hulls.at(-1).length / 1000) * 0.67 : shipRadius
      const plan = laneEndpoint(
        a.id,
        i,
        'u' + a.id,
        catalog,
        null,
        idx === 1 ? 12 : idx === 2 ? 24 : 7.8,
        0,
        lane,
      )
      const delta = plan.delta.map((d) => -d)
      if (idx === 2) basis.identity()
      else
        basis.setFromMatrix4(
          rot.makeRotationFromQuaternion(director(f, portraitWeight(width, height))),
        )
      const sky = { n: localBearing(body.n, basis), half: body.half }
      const v = chooseView({
        normal,
        delta,
        radius,
        ship: length,
        box,
        body: sky,
        heading: [1, 0, 0],
      })
      const face = m.gate ? Math.abs(dot(v, normal)) : 1
      const mount = shoulderMount(delta, normal, v)
      for (const time of [0, 7.66, 22.99]) {
        const n = arcView(v, normal || [0, 1, 0], time)
        assert(Math.abs(Math.hypot(...n) - 1) < 1e-7)
        if (m.gate) {
          const open = Math.abs(dot(n, normal))
          stats.smallestFace = Math.min(stats.smallestFace, open)
          stats.faceError = Math.max(stats.faceError, Math.abs(face - open))
        }
        const wide = dolly(n, delta, radius, length, box)
        if (!time) {
          stats.minSize = Math.min(stats.minSize, (wide.extent * 2) / box.side)
          stats.smallestGap = Math.min(stats.smallestGap, wide.gap)
        }
        eye(wide, box, delta, m, false, length)
      }
      const near = m.gate ? delta.map((d, j) => d * (j === 1 ? 0.3 : 0.49)) : delta
      const aim = shoulder(near, mount, length, box, idx * 0.8)
      eye(dolly(aim, near, radius, length, box, true), box, near, m, true, length)
    }
  })
}
console.log('reel fit', stats, fail)
if (!sample) assert.deepEqual([stats.gates, stats.ports], [11088, 15206])
assert.equal(stats.bad + stats.near + stats.beyond, 0)
assert(stats.smallestFace >= 0.52 && stats.faceError < 1e-8)
assert(stats.maxMismatch < 1e-5)
console.log('PASS optical axes, aperture visibility, volume, HUD reserve and camera reprojection')
