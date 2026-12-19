import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { director, portraitWeight } from '../web/skyframe.js'
import { structure } from '../web/dimensions.js'
import { localOrbit, localBearing } from '../web/localorbit.js'
import { pairTitle } from '../web/worldframe.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const camera = new T.PerspectiveCamera()
const tmp = new T.Vector3()
const dir = new T.Matrix3()
const rot = new T.Matrix4()
const phi = (p) => (180 / Math.PI) * p
const stats = {
  gates: 0,
  ports: 0,
  angles: 0,
  models: 0,
  vertices: 0,
  failed: 0,
  clipped: 0,
  small: 0,
  edge: 0,
  behind: 0,
  offcentre: 0,
  maxangle: 0,
  minFacing: 1,
  minExtent: 1,
  maxError: 0,
  minMargin: Infinity,
}
const failures = []
const sizes = [
  [1920, 1080, false, false],
  [390, 844, false, false],
  [924, 465, true, true],
  [1280, 748, true, false],
]
const sample = process.argv.includes('--sample')
for (const star of stars) {
  if (sample && star.id % 37 !== 0) continue
  const id = star.id
  for (let i = 0; i < star.ways.length; i++) {
    const m = structure(id, i, catalog)
    if (!m) continue
    if (m.gate) stats.gates++
    else stats.ports++
    const f = fieldAt(id, i),
      home = f.byKey.get(f.home)
    const data = pairTitle(m, f)
    assert.equal(data.deep, star.ways[i][2] === 0)
    if (m.gate && !data.deep) assert(data.label.endsWith('高轨'))
    if (!m.gate) assert(!data.deep)
    assert(!JSON.stringify(data).includes('NaN'))
    stats.maxangle = Math.max(stats.maxangle, phi(home.half))
    for (const [w, h, trueSky, clear] of sizes) {
      const portrait = portraitWeight(w, h)
      const fov = w / h < 1.15 ? 65 + (trueSky ? 0 : portrait * 16) : 51
      const viewport = { w, h, clear, fov }
      if (!trueSky) dir.setFromMatrix4(rot.makeRotationFromQuaternion(director(f, portrait)))
      else dir.identity()
      const n = localBearing(home.n, dir)
      const shot = localOrbit(m, n, home.half, viewport)
      stats.angles++
      if (!shot) {
        stats.failed++
        if (failures.length < 9) failures.push([id, i, w, 'null'])
        continue
      }
      const { cx, cy, range, yaw, pitch, box } = shot
      assert([cx, cy, range, yaw, pitch].every(Number.isFinite))
      camera.fov = fov
      camera.setViewOffset(w, h, w / 2 - shot.ox, h / 2 - shot.oy, w, h)
      camera.position.set(
        -range * Math.sin(yaw) * Math.cos(pitch),
        range * Math.sin(pitch),
        range * Math.cos(yaw) * Math.cos(pitch),
      )
      camera.lookAt(0, 0, 0)
      camera.translateX(-range * shot.offX)
      camera.translateY(-range * shot.offY)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      tmp.set(0, 0, 0).project(camera)
      assert(Math.hypot((1 + tmp.x) * w * 0.5 - cx, (1 - tmp.y) * h * 0.5 - cy) < 1e-5)
      tmp
        .fromArray(home.n)
        .applyMatrix3(dir)
        .multiplyScalar(1e9)
        .add(camera.position)
        .project(camera)
      const x = (1 + tmp.x) * w * 0.5,
        y = (1 - tmp.y) * h * 0.5
      stats.maxError = Math.max(stats.maxError, Math.hypot(x - shot.x, y - shot.y))
      if (tmp.z < 0) stats.behind++
      if (home.half < 0.2 && (x < 0 || x > w || y < 0 || y > h)) stats.offcentre++
      let margin = Infinity,
        x0 = w,
        x1 = 0,
        y0 = h,
        y1 = 0
      for (const [e, s, u] of m.points) {
        tmp.set(e, u, s).project(camera)
        const px = ((1 + tmp.x) * w) / 2,
          py = ((1 - tmp.y) * h) / 2
        x0 = Math.min(x0, px)
        x1 = Math.max(x1, px)
        y0 = Math.min(y0, py)
        y1 = Math.max(y1, py)
        margin = Math.min(margin, px - box.left, box.right - px, py - box.top, box.bottom - py)
        if (tmp.z < 0) margin = -1
        stats.vertices++
      }
      const extent = Math.max(x1 - x0, y1 - y0) / Math.min(box.width, box.height)
      stats.models++
      stats.minFacing = Math.min(stats.minFacing, shot.opening)
      stats.minExtent = Math.min(stats.minExtent, extent)
      stats.minMargin = Math.min(stats.minMargin, margin)
      if (margin < 0) stats.clipped++
      if (extent < 0.32) stats.small++
      if (shot.opening < 0.19) stats.edge++
      if ((shot.opening < 0.19 || margin < 0 || extent < 0.32) && failures.length < 9)
        failures.push([id, i, w, margin.toFixed(2), shot.opening.toFixed(3), extent.toFixed(3)])
    }
  }
}
console.log('fit', stats, failures)
assert.equal(stats.failed + stats.behind + stats.clipped + stats.small + stats.offcentre, 0)
assert(stats.maxError < 1e-5)
if (!sample) {
  assert.equal(stats.gates, 11088)
  assert.equal(stats.ports, 15206)
}
