import { stationDesignCount as yardCount } from '../web/harbours.js'
// The UI's own project() is never used as the visibility oracle.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { stars, portList } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { quayHull } from '../web/quayframe.js'
import { longGlass } from '../web/longglass.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const camera = new T.PerspectiveCamera(40, 1, 0.009, 1200)
const q = new T.Vector3()
const screens = [
  [1920, 1080],
  [390, 844],
  [3440, 1440],
  [844, 390],
  [320, 568],
]
let frames = 0,
  hubs = 0,
  count = 0,
  worst = 0,
  mismatch = 0,
  gates = 0,
  inside = 0
const types = new Set()
function sensor(w, h) {
  const small = h < 450
  return {
    w,
    h,
    left: w * 0.05,
    right: w * 0.95,
    top: small ? 90 : 145,
    bottom: h - (small ? 104 : 160),
  }
}
function mount(f) {
  camera.position.fromArray(f.eye)
  camera.up.fromArray(f.Y)
  camera.lookAt(...f.aim)
  camera.fov = f.fov
  camera.setViewOffset(f.w, f.h, f.w * 0.5 - f.ox, f.h * 0.5 - f.oy, f.w, f.h)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  frames++
}
function probe(eye, hub, box, close) {
  const v = longGlass(eye, hub, box)
  assert.equal(v.eye, eye)
  if (v.limited && close) inside++
  else assert(!v.limited)
  mount(v)
  let outside = false
  let a = Infinity,
    b = -Infinity,
    c = Infinity,
    e = -Infinity
  const angle = (u) => (Math.atan(u / v.focal) * 180) / Math.PI
  for (const { p, r: margin = 0 } of hub.points) {
    q.fromArray(p).project(camera)
    const x = (q.x + 1) * v.w * 0.5,
      y = (1 - q.y) * v.h * 0.5
    assert(Number.isFinite(x + y))
    const r = v.project(p)
    if (r.z < v.near) {outside = true;continue}
    const error = Math.hypot(x - r.x, y - r.y)
    worst = Math.max(worst, error)
    const mx = Math.min(x - box.left, box.right - x)
    const my = Math.min(y - box.top, box.bottom - y)
    const sideGap = (m, span) => (m * r.z) / Math.hypot(v.focal, span / 2)
    outside ||= Math.min(sideGap(mx, box.right - box.left),sideGap(my,box.bottom-box.top),r.z-v.near) < margin
    if (!v.limited)
      assert(
        x >= box.left && x <= box.right && y >= box.top && y <= box.bottom && q.z < 1 && q.z >= -1,
      )
    a = Math.min(a, x)
    b = Math.max(b, x)
    c = Math.min(c, y)
    e = Math.max(e, y)
    count++
  }
  // A large installation may subtend more than the full sensor even
  // at 100 km from the docking light. Verify that a reported crop is real.
  if (v.limited) assert(outside)
  if (v.width != null)
    mismatch = Math.max(
      mismatch,
      Math.abs(v.width - (angle(b - v.ox) - angle(a - v.ox))),
      Math.abs(v.height - (angle(e - v.oy) - angle(c - v.oy))),
    )
}
const wide = process.argv.includes('--sweep')
for (const star of stars) {
  const list = [...portList(star.id), ...star.gates]
  for (const way of wide ? list : [list[star.id % list.length]]) {
    const site = structure(star.id, way, catalog)
    const h = quayHull({ id: 'target', ...site.e }, site)
    hubs++
    if (h.gate) gates++
    const k = star.id * 23 + way
    const clear = !types.has(site.key)
    types.add(site.key)
    const angles = [
      [0, 100, 0],
      [0, -100, 0],
      [100 * Math.cos(k), 0, 100 * Math.sin(k)],
      [0, 0, -7.8],
      [0.1, 0.2, 0.3],
      [0, 0, 0],
      [0, -250, 0],
      [0, 250, 0],
    ]
    const [X, Y, Z] = h.p
    for (let i = 0; i < angles.length; i++) {
      if (!wide && !clear && i !== k % 5) continue
      const [x, y, z] = angles[i]
      const planes = clear ? screens : [screens[(i + k) % screens.length]]
      for (const s of planes) probe([X + x, Y + y, Z + z], h, sensor(...s), i < 6 && (!site.gate || i >= 4))
    }
    if (!clear) continue
    let east
    for (let i = -25; i <= 25; i++) {
      const cameraAt = [h.center[0] + i, h.center[1] + 100, h.center[2]]
      const f = longGlass(cameraAt, h, sensor(1920, 1080), { east }, 1)
      assert(Math.abs(f.fov - 50) < 1e-9)
      if (east) assert(new T.Vector3(...east).dot(new T.Vector3(...f.east)) > 0.999)
      east = f.east
      for (const power of [0.5, 1, 7, 50, 512]) {
        const g = longGlass(
          cameraAt,
          h,
          sensor(1920, 1080),
          { east, yaw: 0.18, pitch: -0.2 },
          power,
        )
        assert.equal(g.eye, cameraAt)
        assert(Math.abs(g.focal / f.focal - power) < 1e-8)
        mount(g)
        const expected = g.project(h.center)
        q.fromArray(h.center).project(camera)
        const delta = Math.hypot(expected.x - (1 + q.x) * 960, expected.y - (1 - q.y) * 540)
        assert(delta < 1e-6)
      }
    }
  }
}
console.log({ hubs, gates, types: types.size, frames, count, worst, mismatch, inside })
if (wide) {
  assert.equal(gates, 11088)
  assert.equal(hubs, 26294)
}
assert.equal(types.size, yardCount + 3)
assert(worst < 0.00002 && mismatch < 1e-6)
console.log('PASS fixed origin, angular bounds, independent perspective and polar transport')
