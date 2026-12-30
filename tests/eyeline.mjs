// Drive actual skinned eye surfaces and compare their camera-space
// depths to the focal plane. Include juveniles and both sides of a turn.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { eyeLens } from '../web/eyeline.js'
import { articulate, faunaMesh } from '../web/naturalist.js'
import { readSuit, marshal } from '../web/marshal.js'
async function binary(name) {
  const b = await readFile(new URL('../web/media/descent/' + name + '.bin', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const cam = new T.PerspectiveCamera(48, 16 / 9, 0.33, 460000)
const lens = eyeLens()
const middle = new T.Vector3()
const points = [new T.Vector3(), new T.Vector3()]
const world = new T.Group()
const film = new Set()
let visits = 0, error = 0, offAxis = 0
function meter(angle) {
  cam.position.set(11 * Math.cos(angle), 2.9, 11 * Math.sin(angle)).add(middle)
  cam.lookAt(middle)
  cam.rotateY(0.125)
  cam.rotateZ(angle * 0.53)
  cam.updateMatrixWorld()
  const plate = lens.expose(cam)
  assert(plate && plate.mode === 1 && plate.fNumber < 1.8)
  film.add(plate)
  const depth = Math.min(...points.map((p) => -p.clone().applyMatrix4(cam.matrixWorldInverse).z))
  const delta = Math.abs(depth - plate.plane)
  error = Math.max(error, delta)
  offAxis = Math.max(offAxis, Math.abs(cam.position.distanceTo(middle) - plate.plane))
  visits++
  return delta
}
for (const [kind, [name, x, y, z]] of [
  ['windray', 2.09, 0.55, -4.87],
  ['pennant', 0.69, 0.25, -3.27],
  ['baleen', 4.82, -0.02, -8.44],
  ['tine', 0.35, 4.79, -3.18],
  ['bristle', 0.34, 2.7, -2.88],
  ['pinion', 0.45, 0.25, -2.2],
].entries()) {
  const model = faunaMesh(await binary(name), name)
  const pos = model.geometry.attributes.position
  const ids = [-1, 1].map((side) => {
    const pupil = new T.Vector3(x * side, y, z)
    const q = new T.Vector3()
    let best = Infinity, at
    for (let i = 0; i < pos.count; i++) {
      const d = q.fromBufferAttribute(pos, i).distanceTo(pupil)
      if (d < best) { best = d; at = i }
    }
    assert(best < 0.035, name + ' pupil ' + best)
    return at
  })
  for (const small of [false, true]) {
    const { rig, bones, dispose } = articulate(model, new T.MeshStandardMaterial(), small)
    const node = new T.Group()
    node.add(rig)
    world.add(node)
    const unit = { node, bones }
    for (let i = 0; i < 64; i++) {
      const t = i * Math.PI / 32
      node.position.set(516.13 * Math.cos(t), -31, 42)
      node.rotation.set(0.18, 0.13 * t, 0.27)
      const head = bones.poll || bones.mask || bones.cowl || bones.heart
      head.rotation.set(0.68 * Math.sin(t), 0.29 * Math.cos(t), 0.29)
      assert(lens.animal(unit, kind, middle, 4))
      world.updateMatrixWorld(true)
      ids.forEach((j, side) =>
        rig.applyBoneTransform(j, points[side].fromBufferAttribute(pos, j)).applyMatrix4(rig.matrixWorld),
      )
      const miss = meter(t)
      assert(miss < 0.015, name + ' depth ' + miss)
    }
    // Centre both eyes even in a narrow phone gate. At large scale
    // verify against the actual animated surface rather than the anchor.
    for (const aspect of [16 / 9, 1, 390 / 844]) {
      cam.aspect = aspect
      const d = [17, 8, 28, 9, 8, 11][kind] * Math.max(1, 0.886 / aspect)
      cam.position.copy(middle)
      cam.position.z += d
      cam.lookAt(middle)
      cam.updateMatrixWorld()
      cam.zoom = lens.framing(cam, 5)
      cam.updateProjectionMatrix()
      assert(cam.zoom >= 1 && cam.zoom <= 5)
      for (const pt of points) {
        const projected = pt.clone().project(cam)
        assert(Math.max(Math.abs(projected.x), Math.abs(projected.y)) < 0.8)
      }
    }
    cam.aspect = 16 / 9
    cam.zoom = 1
    cam.updateProjectionMatrix()
    node.visible = false
    assert(!lens.animal(unit, kind, middle, 4))
    world.remove(node)
    dispose()
  }
  for (const geometry of model.levels) geometry.dispose()
}
const crew = marshal(readSuit(await binary('marshal')))
world.add(crew.mesh)
for (let i = 0; i < 96; i++) {
  const t = i * Math.PI / 48
  crew.spine.rotation.y = 0.75 * Math.sin(t)
  crew.head.rotation.set(0.43 * Math.cos(t), t, -0.14)
  assert(lens.helmet(crew.head))
  points.forEach((p, j) => crew.head.localToWorld(p.set(j ? 0.032 : -0.032, 0.128, -0.177)))
  middle.lerpVectors(...points, 0.5)
  assert(meter(t * 1.76) < 1e-6)
}
// During a shuttle arrival the camera crosses the gap between the
// attendant and rider. Hold both heads still to isolate the focus pull.
const arrival = new T.Object3D()
const attendant = new T.Object3D()
arrival.position.set(0, -0.128, -2)
attendant.position.set(0, -0.128, -6)
cam.position.set(0, 0, 0)
cam.quaternion.identity()
cam.updateMatrixWorld()
let last = Infinity
for (let i = 0; i <= 100; i++) {
  assert(lens.helmet(attendant, arrival, i / 100))
  const { plane } = lens.expose(cam)
  assert(plane <= last && (i === 0 || last - plane < 0.08))
  last = plane
}
assert(Math.abs(last - 2.177) < 1e-5)
assert.equal(film.size, 1)
assert(offAxis > 0.15)
lens.toggle()
assert(!lens.expose(cam))
lens.toggle()
assert(lens.expose(cam))
cam.rotateY(Math.PI)
cam.updateMatrixWorld()
assert(!lens.expose(cam))
assert(!lens.helmet(null))
cam.quaternion.identity()
cam.updateMatrixWorld()
const setting = lens.expose(cam)
setting.failed = true
setting.mode = 0
assert.equal(lens.active, null)
assert(!lens.expose(cam))
lens.retry()
assert.equal(lens.expose(cam).mode, 1)
crew.dispose()
console.log('PASS eye planes on animated joints', { visits, error, offAxis })
