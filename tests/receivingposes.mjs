// Exercise the same lens on all server receiving directions, all
// hull sizes and the three gate classes. A standalone Three camera projects
// each support vertex. This is a geometric bound, not a GPU screenshot.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { inflateRawSync } from 'node:zlib'
import * as T from 'three'
import { gateWay } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { capsuleHull } from '../web/capspec.js'
import { frameOffset, localFrame } from '../web/flyby.js'
import { portraitWeight } from '../web/skyframe.js'

const catalog = JSON.parse(await readFile('internal/sim/catalog.json', 'utf8'))
const solids = inflateRawSync(await readFile('internal/sim/solids.bin'))
const hulls = [...catalog.hulls, capsuleHull].map((h, i) => {
  const length = h.length / 1000
  const shape = i < 8 ? solids.readUInt32LE(i * 4) : h.radiusMM
  const offset = Math.ceil((h.radiusMM || 0) / 1000) / 1000
  const radius = shape / 1e6 + 0.002
  // Keep the full 2 m camera buffer in the projection, including on the
  // short shuttles. Bound the unpadded hull separately from that buffer.
  if (i < 200) assert(radius <= 0.64 * length)
  assert(shape > 0 && shape / 1e6 <= 0.671 * length)
  return { length, radius, offset, id: i }
})
const screens = [
  [1920, 1080],
  [1170, 950],
  [1366, 768],
  [1024, 768],
  [900, 661],
  [1280, 720],
  [844, 390],
  [768, 1024],
  [390, 844],
  [320, 745],
]
const camera = new T.PerspectiveCamera()
const vertex = new T.Vector3()
const origin = new T.Vector3()
const vp = new T.Matrix4()
const forward = new T.Vector3()
const eye = new T.Vector3()
const stride = process.argv.includes('--smoke') ? 58 : 1
let tested = 0,
  points = 0,
  clearance = Math.PI / 2,
  edge = 1,
  maxPitch = 0
for (const [to, rim] of [
  [16, 1.333],
  [64, 2.085],
  [1, 2.287],
]) {
  const way = gateWay(0, to)
  const g = structure(0, way, catalog)
  for (let i = 0; i < 1392; i += stride) {
    const u = 1 - ((i + 0.5) * 2) / 1392,
      phi = i * Math.PI * (3 - Math.sqrt(5))
    const v = Math.sqrt(1 - u * u) * Math.cos(phi),
      z = Math.sqrt(1 - u * u) * Math.sin(phi)
    for (const { length, radius, offset, id } of hulls) {
      const dist = 12 + rim + offset
      const ship = {
        x: -7.8 + dist * (0.6 * u - 0.8 * v),
        y: 10.4 + dist * (-0.8 * u - 0.6 * v),
        z: dist * z,
      }
      ship.rimM = Math.round(offset * 1000)
      const arrival = localFrame({
        id: 'observer', me: ship, self: { class: id }, catalog,
        scene: { reception: { observer: true } },
      }, 0, way)
      const dx = -7.8 - ship.x,
        dy = -ship.z,
        dz = ship.y - 10.4
      for (const [w, h] of screens) {
        const small = w / h < 1.15,
          cx = w * (small ? 0.505 : 0.463),
          cy = h * (small ? 0.523 : 0.626)
        const fov = small ? 65 + 16 * portraitWeight(w, h) : 51
        camera.fov = fov

        const ratio = (length / 0.164) * (small ? Math.max(1, (0.88 * h) / w) : 1)
        const pose = arrival.pose({ cx, cy, w, h, ratio, fov })
        const { yaw, pitch, range, slide, shoulder } = pose
        assert(
          Number.isFinite(slide + shoulder + range + yaw + pitch),
          [id, w, h, to, i, JSON.stringify(pose)].join('/'),
        )
        maxPitch = Math.max(maxPitch, Math.abs(pitch))
        forward.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
        camera.position.copy(forward).multiplyScalar(-range * ratio)
        camera.lookAt(origin)
        camera.setViewOffset(w, h, w / 2 - cx - slide * h, h / 2 - cy + frameOffset(w, h, shoulder), w, h)
        camera.updateMatrixWorld(true)
        vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        // Two disjoint cones cannot paint on top of one another.
        eye.set(dx, dy, dz).sub(camera.position)
        const gap =
          forward.angleTo(eye) - Math.asin(radius / camera.position.length()) - Math.asin(rim / eye.length())
        clearance = Math.min(gap, clearance)
        for (const p of g.points) {
          vertex.set(dx + p[0], dy + p[2], dz + p[1]).applyMatrix4(vp)
          edge = Math.min(edge, (1 - Math.max(Math.abs(vertex.x), Math.abs(vertex.y))) / 2)
          if (!(Math.abs(vertex.z) < 1)) throw Error('gate behind camera')
          points++
        }
        tested++
      }
    }
  }
}
console.log({ tested, points, clearance, edge, maxPitch })
assert.equal(tested, (1392 / stride) * 3 * hulls.length * screens.length)
assert(clearance > 0.02 && edge > 0.025 && maxPitch < 1.5)
console.log('PASS separated receivers, no clipped gate support vertices')
