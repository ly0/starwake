import { stationDesignCount as yardCount } from '../web/harbours.js'
// Independent ray intersection against the unaltered, double-sided meshes.
// Pick the closest exterior contact from each direction and attempt to
// put the camera *behind* it. The corrected camera must still frame the
// same point at the same scale. A view facing away must not move.
import * as T from 'three'
import assert from 'node:assert/strict'
import { createStation, createGate } from '../web/architecture.js'
import { objectScale } from '../web/proportions.js'
import { followBoom } from '../web/clearboom.js'
const lens = followBoom()
const view = new T.PerspectiveCamera(45, 16 / 9, 0.002, 1500)
view.setViewOffset(1920, 1080, -183, 80, 1920, 1080)
const ray = new T.Raycaster()
const goal = new T.Vector3()
const p = new T.Vector3()
const timings = []
let tests = 0,
  turned = 0,
  blocked = 0
for (let hull = 0; hull < yardCount + 3; hull++) {
  const root = new T.Group(),
    all = []
  root.position.set(-6.6, 0.25, 3.3)
  root.rotation.set(hull * 0.08, 0.62 * hull, hull * 0.13)
  root.scale.setScalar(objectScale({ kind: hull < yardCount ? 'station' : 'gate' }, hull < yardCount ? hull : hull - yardCount))
  root.userData.solid = hull < yardCount ? createStation(hull) : createGate(hull - yardCount)
  root.add(root.userData.solid)
  root.updateMatrixWorld(true)
  root.traverse((obj) => {
    if (obj.isMesh && obj.material?.isMeshStandardMaterial) {
      const exact = new T.Mesh(obj.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }))
      exact.matrixWorld.copy(obj.matrixWorld)
      all.push(exact)
    }
  })
  const cast = (a, unit, d) => {
    ray.set(a, unit)
    ray.far = d
    return ray.intersectObjects(all, false)[0]
  }
  let found = 0
  for (let i = 0; i < 160 && found < 24; i++) {
    const n = i * 2.3999632297 + hull,
      y = ((i % 24) + 0.5) / 12 - 1,
      s = Math.sqrt(1 - y * y)
    const dir = new T.Vector3(Math.sin(n) * s, y, Math.cos(n) * s)
    const extent = Math.max(6, root.scale.x + 2)
    const start = root.position.clone().addScaledVector(dir, -extent)
    // Aim at the middle of a gate arm instead of passing down the bore.
    if (hull >= yardCount) start.addScaledVector(new T.Vector3(0.92, 0, 0).applyQuaternion(root.quaternion), 1)
    const plate = cast(start, dir, 2 * extent)
    if (!plate) continue
    found++
    const [length, r] = [
      [0.128, 0.0683],
      [0.164, 0.089],
      [0.694, 0.3772],
    ][i % 3]
    const range = length * 2.34
    goal.copy(plate.point).addScaledVector(dir, -r)
    const pose = (axis) => {
      view.position.copy(goal).addScaledVector(axis, range)
      view.lookAt(goal)
      view.updateMatrixWorld()
    }
    const reverse = dir.clone().negate()
    lens.reset()
    pose(reverse)
    const clear = view.position.clone()
    const fov = view.fov
    const center = goal.clone().project(view)
    const touched = lens.frame(view, goal, root, length, 0.016, true)
    if (!touched) assert.deepEqual(view.position, clear)
    lens.reset()
    pose(dir)
    const t = performance.now()
    const action = lens.frame(view, goal, root, length, 0.016, true)
    timings.push(performance.now() - t)
    if (action) turned++
    assert.equal(view.fov, fov)
    assert(Math.abs(view.position.distanceTo(goal) - range) < 1e-7)
    view.updateMatrixWorld()
    assert(goal.clone().project(view).distanceTo(center) < 1e-6)
    const stray = cast(goal, p.subVectors(view.position, goal).normalize(), range)
    if (stray) {
      if (blocked < 7) console.log('blocked', hull, i, action, stray.distance)
      blocked++
    }
    tests++
  }
  console.log('model', hull, found, 'shots')
}
timings.sort((a, b) => a - b)
console.log({
  tests,
  turned,
  blocked,
  median: timings[tests >> 1],
  p95: timings[Math.floor(0.95 * tests)],
  max: timings.at(-1),
})
assert(tests >= 300 && tests === turned && blocked === 0)

const bulkhead = new T.Group()
bulkhead.add(new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshStandardMaterial()))
const fixed = new T.Vector3(0, 0, 0.11)
const eye = new T.Vector3()
const axis = new T.Vector3()
const last = new T.Vector3()
for (const fps of [30, 60, 120]) {
  let maxShift = 0,
    maxJump = 0
  for (const x of [-0.132, -0.155, -0.186, -0.21, -0.28, -0.37, -0.55, -0.92]) {
    lens.reset()
    axis.set(Math.sqrt(1 - x * x), 0, x)
    for (let f = 0; f < fps * 3; f++) {
      view.position.copy(fixed).addScaledVector(axis, 0.42)
      view.lookAt(fixed)
      lens.frame(view, fixed, bulkhead, 0.164, 1 / fps, false)
      eye.subVectors(view.position, fixed).normalize()
      if (f > fps) maxShift = Math.max(maxShift, last.angleTo(eye))
      last.copy(eye)
      assert(view.position.z > 0.061)
    }
    axis.set(0.86, 0.12, 0.45).normalize()
    for (let f = 0; f < fps * 3; f++) {
      view.position.copy(fixed).addScaledVector(axis, 0.42)
      view.lookAt(fixed)
      lens.frame(view, fixed, bulkhead, 0.164, 1 / fps, false)
      eye.subVectors(view.position, fixed).normalize()
      maxJump = Math.max(maxJump, last.angleTo(eye))
      last.copy(eye)
    }
    assert(axis.angleTo(last) < 1e-4)
  }
  console.log(
    'steady view',
    fps,
    'fps, residual',
    (maxShift * 180) / Math.PI,
    'degrees, return peak',
    (maxJump * 180) / Math.PI,
  )
  assert(maxShift < 0.0001 && maxJump < 0.12)
}
