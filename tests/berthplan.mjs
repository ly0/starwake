// The shell is still the authoritative docking shape. Check every
// arm against the as-built lid, including the elevated and tilted yards.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { createStation } from '../web/architecture.js'
import { stationRadii } from '../web/stationgauge.js'
import { armLookout } from '../web/armviews.js'
import { berthPlan, coamings } from '../web/berthplan.js'
import { readArrestors } from '../web/berthworks.js'

const file = await readFile(new URL('../web/media/arrestors.bin', import.meta.url))
const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.length)
const pieces = readArrestors(bytes)
assert.equal(pieces.size, 16)
assert.throws(() => readArrestors(bytes.slice(0, -2)))
const bad = bytes.slice(0)
new DataView(bad).setInt16(8 + 36 + 4, 32760, true)
assert.throws(() => readArrestors(bad), /clearance/)

const V = () => new T.Vector3()
let wells = 0,
  cells = 0,
  photos = 0,
  traces = 0
const clearance = { min: Infinity, depth: Infinity }
for (const [n, radius] of stationRadii.entries()) {
  const hall = createStation(n)
  const shell = hall.children[0].children[0]
  hall.scale.setScalar(radius / 1000)
  hall.updateMatrixWorld()
  const { units, seats, scale } = berthPlan(hall, n)
  wells += seats.length
  cells += units.length
  const rim = coamings(seats)
  const normals = rim.attributes.normal
  for (let i = 0; i < normals.count; i++) assert(normals.getZ(i) > -0.00001, 'reversed reveal')
  let slot = 0
  for (const { outline, aperture, thick, depth, face, count } of seats) {
    const lid = shell.geometry.attributes.swCoat
    for (let k = 0; k < 12; k++) assert(lid.getX(face + k) >= 256)
    assert(thick > depth && depth > 0)
    clearance.depth = Math.min(clearance.depth, thick - depth)
    for (let k = 0; k < 8; k++) {
      const p = outline[k],
        tangent = V()
          .subVectors(outline[(k + 1) % 8], p)
          .normalize()
      // Half-plane test. The rectangular aperture is entirely inside
      // the real chamfered octagon, even at its farthest corners.
      for (const v of aperture) {
        const d = V().crossVectors(tangent, V().subVectors(v, p)).z
        clearance.min = Math.min(clearance.min, d)
        assert(d > 0)
      }
    }
    for (let i = 0; i < count; i++) {
      const { rig, bounds } = units[slot++]
      for (const [x, y, k] of [
        [-216, -140, 0],
        [216, -140, 1],
        [216, 140, 3],
        [-216, 140, 5],
      ]) {
        const pt = new T.Vector3(x, y, 0).applyMatrix4(rig)
        assert(bounds.containsPoint(pt))
        const f = (i + Number(x > 0)) / count
        const corner = aperture[y > 0 ? 5 : 0].clone().lerp(aperture[y > 0 ? 3 : 1], f)
        assert(pt.multiplyScalar(scale).distanceTo(corner) < 0.02, 'uncovered hole ' + n + ' ' + k)
      }
    }
  }
  assert.equal(slot, units.length)
  for (let index = 0; index < 4; index++) {
    const pose = armLookout(hall, n, index)
    assert(pose && pose.range > (index === 3 ? 0.025 : 0.13))
    const { offset, deckUp, yaw, pitch, range } = pose
    const dir = new T.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    )
    const eye = offset.clone().addScaledVector(dir, -range)
    const forward = new T.Vector3(0, 0, 1).applyQuaternion(hall.children[0].quaternion)
    const across = deckUp.clone().cross(forward).normalize()
    const cast = new T.Raycaster()
    const to = V()
    const unit = units.find(
      (row) =>
        row.bounds.center
          .clone()
          .multiplyScalar(scale / 1000)
          .applyQuaternion(hall.children[0].quaternion)
          .distanceTo(offset) <
        ((row.bounds.radius * scale) / 1000) * 0.56,
    )
    assert.equal(unit?.name, index >= 2 ? 'office' : 'hoist')
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        const d = unit.bounds.radius * scale * 0.000228
        to.copy(offset)
          .addScaledVector(deckUp, y * d)
          .addScaledVector(across, x * d)
        cast.set(eye, to.clone().sub(eye).normalize())
        cast.far = eye.distanceTo(to) - 0.00001
        assert(!cast.intersectObject(shell, false).length, 'arm obscured ' + [n, index, x, y])
        traces++
      }
    photos++
  }
  assert.equal(armLookout(hall, n, 4), null)
  rim.dispose()
}
console.log('PASS mooring dimensions, swept bounds and sight lines', {
  wells,
  cells,
  photos,
  traces,
  clearance,
})
