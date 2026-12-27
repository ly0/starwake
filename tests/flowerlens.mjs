// Real meadow batches on both sides of a grid line, also with a rotated
// polar chart. A close view must stay with its patch as the herd walks on.
import assert from 'node:assert/strict'
import * as T from 'three'
import { gridBasis, fromPlane } from '../web/heightfield.js'
import { vergeCache, floorSampler, vergeSize } from '../web/stand.js'
import { chartMatrix } from '../web/underfoot.js'
import { meadowPlants } from '../web/sward.js'
import { flowerLens } from '../web/flowerlens.js'

const c = {
  R: 5663500,
  seed: 4010286557,
  chart: { sites: [] },
  terrain: 7,
  height: (x, y, z) => 137 + 0.63 * Math.sin(0.13 * x - 0.15 * z) + Math.cos(0.142 * y),
}
const yard = meadowPlants(c, { value: 0 }, { value: new T.Vector4() })
const cam = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
const target = new T.Vector3()
const count = [0, 0]
let patches = 0,
  poses = 0,
  minimum = Infinity,
  peak = 0
assert.equal(flowerLens(null), undefined)
assert.equal(flowerLens(yard.blooms(new T.Matrix4())), undefined)
const frame = new T.Matrix4()
const roots = new T.Matrix4()
function attached(item) {
  for (const layer of yard.root.children) {
    if (!layer.visible || !layer.geometry.userData.blooms?.includes(item.point)) continue
    for (let i = 0; i < layer.count; i++) {
      layer.getMatrixAt(i, roots)
      roots.elements[12] += layer.position.x
      roots.elements[14] += layer.position.z
      const expected = 3.02 * roots.elements[0] + 4.27 * roots.elements[2]
      if (roots.premultiply(frame).equals(item.matrix)) {
        assert.equal(item.phase, expected, 'Wrong instance wind phase')
        return true
      }
    }
  }
  return false
}
function check(item, field, lens) {
  assert.equal(lens.status.type, item.type)
  assert.ok(attached(item), 'Cannot see the selected matrix in the untrimmed meadow')
  const start = new T.Vector3().fromArray(item.point)
  const home = start.clone().applyMatrix4(item.matrix)
  const z = lens.frame(cam, target, 0, 0)
  const eye = cam.position.clone()
  const aim = target.clone()
  // Every new patch starts looking back towards the herd's observation axis.
  const root = new T.Vector3().setFromMatrixPosition(item.matrix)
  root.y = 0
  root.setLength(0.88 * Math.cos(item.type === 4 ? 0.47 : 0.13))
  assert.ok(Math.hypot(eye.x - aim.x - root.x, eye.z - aim.z - root.z) < 1e-6, 'Initial orbit')
  for (let k = 0; k < 36; k++) {
    cam.aspect = [1.6, 0.49, 2.37][k % 3]
    const time = 133 + 0.46 * k
    const wet = Number(k >= 18)
    lens.drag(0.346, Math.cos(k) * 0.834)
    lens.zoom(k % 2 ? 12 : 0.02)
    const zoom = lens.frame(cam, target, time, wet)
    assert.ok(Number.isFinite(zoom) && zoom > 0)
    const margin = cam.position.y - field.ground(cam.position)
    minimum = Math.min(margin, minimum)
    assert.ok(margin >= 0.28999, 'Lens below soil')
    const plane = lens.portrait.plane
    assert.ok(plane > cam.near && plane < 4)
    // A mechanical orbit over a moving corolla retains a fraction
    // of the motion. Compute its physical depth independently.
    const phase = 1.47 * time + item.phase
    const rain = wet * (0.76 + 0.24 * Math.sin(0.79 * phase + 0.1 * time))
    const wind = Math.sin(phase) + 0.37 * Math.sin(2.33 * phase + 6 * start.x)
    const bloom = new T.Vector3(
      (0.15 + 0.173 * rain) * wind + 0.257 * rain,
      -rain * 0.101,
      0.082 * Math.cos(phase * 1.61) + rain * 0.09,
    )
    bloom
      .multiplyScalar(start.y ** 2)
      .add(start)
      .applyMatrix4(item.matrix)
    assert.ok(target.distanceTo(home.clone().lerp(bloom, 0.72)) < 1e-6, 'Flower lost in the wind')
    const view = target.clone().sub(cam.position).normalize()
    const depth = bloom.sub(cam.position).dot(view)
    peak = Math.max(peak, Math.abs(depth - plane))
    assert.ok(Math.abs(depth - plane) < 1e-6, 'Focus plane')
    poses++
  }
  cam.aspect = 1.6
  lens.reset()
  assert.equal(z, lens.frame(cam, target, 0, 0))
  assert.ok(cam.position.equals(eye) && target.equals(aim))
}
for (const origin of [
  [0.43, 1.28],
  [0, Math.PI - 0.00001],
  [Math.PI * 0.5, 0, -1.28],
]) {
  const basis = gridBasis(origin)
  const floor = floorSampler(c, basis, false)
  const tiles = vergeCache(c, origin, 1).update(0, 0).cells
  for (const x of [0, vergeSize * 0.5 - 0.1, vergeSize * 0.5 + 0.1, -35]) {
    const z = x * 0.439
    const height = floor.at(x, z, 2)
    const at = fromPlane(basis, c.R, x, z)
    chartMatrix(frame, c, at, origin, height)
    const anchor = { id: 24, at: at.slice(), height }
    yard.update(origin, x, z, height, tiles)
    yard.trim(frame)
    const field = yard.blooms(frame)
    if (!field) continue
    patches++
    const lens = flowerLens(field, anchor)
    anchor.at[0] += 0.001
    anchor.height += 20
    assert.deepEqual(lens.anchor, { id: 24, at, height })
    assert.ok(lens.status.count > 0 && lens.status.count <= 8)
    lens.step(-1)
    assert.equal(lens.status.current, field.options.length)
    lens.step(1)
    for (const [index, item] of field.options.entries()) {
      count[item.type - 4]++
      assert.equal(lens.status.current, index + 1)
      check(item, field, lens)
      lens.step(1)
    }
    assert.equal(lens.status.current, 1)
  }
}
yard.dispose()
assert.ok(patches >= 8 && count.every((total) => total >= 8))
console.log('PASS flower lens', { patches, count, poses, minimum, peak })
