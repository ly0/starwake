import * as T from 'three'
import assert from 'node:assert/strict'
import { bladeRows, standRows, standBounds, surveyViews } from '../web/woodline.js'
import { conifer } from '../web/evergreen.js'
import { grassTuft, grassCell } from '../web/meadow.js'
import { packStand } from '../web/standbuffer.js'
import { treeStride } from '../web/stand.js'

const R = 2420000
const project = surveyViews()
const camera = new T.PerspectiveCamera(48, 1.602, 0.33, 460000)
const beam = new T.DirectionalLight()
beam.castShadow = true
Object.assign(beam.shadow.camera, { left: -175, right: 175, bottom: -175, top: 175, near: 1, far: 780 })
beam.shadow.camera.updateProjectionMatrix()
const matrix = new T.Matrix4(),
  sky = new T.Matrix4()
const clip = new T.Frustum(),
  disk = new T.Sphere()
const root = new T.Vector3(),
  post = new T.Vector3()
function view(k) {
  matrix
    .makeRotationX(0.092 * Math.cos(0.417 * k))
    .setPosition(217 * Math.sin(k * 0.19), -44 + 29 * Math.cos(k * 0.172), 104 * Math.sin(k * 0.913))
  camera.position.set(-29 * Math.sin(k * 0.514), 10, 3)
  camera.lookAt(274 * Math.sin(k * 1.782), 65 * Math.sin(k * 0.75) - 71, 334 * Math.cos(k * 1.782))
  camera.zoom = k % 3 === 1 ? 1.7 : 1
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  beam.position
    .set(380 * Math.cos(k * 0.21), 92 + 186 * Math.sin(k * 0.37), 202 * Math.sin(k * 0.21))
    .normalize()
    .multiplyScalar(355)
  const v = project(matrix, camera, beam)
  // Cross-check in world coordinates, with no local clip transform.
  clip.setFromProjectionMatrix(sky.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  return v
}
function attribute(raw, n) {
  return new T.InstancedBufferAttribute(new Float32Array(raw), n)
}
function same(dst, src, out, index) {
  const n = dst.itemSize
  for (let j = 0; j < n; j++) assert.equal(dst.array[out * n + j], src[index * n + j])
}
function draw(geometry, count) {
  const o = new T.InstancedMesh(geometry, new T.MeshBasicMaterial(), count)
  o.setColorAt(0, new T.Color(1, 1, 1))
  return o
}
const rows = []
for (let i = 0; i < 1200; i++) {
  const x = 768 * Math.sin(i * 5.32),
    z = 711 * Math.cos(i * 0.873),
    y = 37 * Math.sin(i * 0.71)
  const id = rows.length
  rows.push(x, y, z, 1, 28, 14, 0.061)
  for (let k = 7; k < treeStride; k++) rows.push(y + 22 * Math.sin(k + i * 0.76))
  assert.equal(rows.length - id, treeStride)
}
const data = packStand(R, [0.217, 0.312], new Float32Array(rows), 0, 0, 411)
let tested = 0,
  selected = 0,
  casts = 0,
  cycles = 0,
  reset = 0
const history = []
for (const batch of data.layers) {
  if (batch.lod === 2) continue
  const geom = conifer({ terrain: 7 }, batch.lod, 0)
  const tree = draw(geom, batch.count)
  tree.castShadow = true
  tree.instanceMatrix.array.set(batch.matrix)
  tree.instanceColor.array.set(batch.color)
  geom.setAttribute('lowerRoot', attribute(batch.lower, 3))
  geom.setAttribute('upperRoot', attribute(batch.upper, 4))
  const bounds = batch.bounds.slice()
  const live = standRows(R, tree, batch, bounds)
  const radii = standBounds(R, geom, batch)
  assert(radii.every((r) => Number.isFinite(r) && r > 22))
  const positions = geom.attributes.position
  // Check every vertex in selected storms on the highest and lowest
  // supports. A trunk rooted on a blend of levels must also fit.
  for (let j = 0; j < 24; j++) {
    const instance = new T.Matrix4().fromArray(batch.matrix, j * 16)
    root.setFromMatrixPosition(instance)
    const heights = [...batch.lower.subarray(j * 3, j * 3 + 3), ...batch.upper.subarray(j * 4, j * 4 + 3)]
    const alt = Math.max(...heights.map((y) => Math.abs(y - root.y)))
    for (let k = 0; k < positions.count; k++) {
      post.fromBufferAttribute(positions, k).applyMatrix4(instance)
      assert(post.distanceTo(root) + alt < radii[j])
    }
  }
  for (let k = 0; k < 147; k++) {
    const v = view(k)
    const before = tree.instanceMatrix.version
    if (live(matrix, v)) reset++
    const slots = []
    for (let i = 0; i < batch.count; i++) {
      tested++
      disk.center.fromArray(batch.matrix, 16 * i + 12).applyMatrix4(matrix)
      disk.radius = radii[i]
      const visible = clip.intersectsSphere(disk)
      const sun = beam.shadow.getFrustum().intersectsSphere(disk)
      if (visible || sun) slots.push(i)
      if (sun && !visible) casts++
    }
    assert.equal(tree.count, slots.length)
    assert.equal(tree.visible, slots.length > 0)
    assert.equal(live(matrix, v), false)
    assert(tree.instanceMatrix.version - before <= 1)
    for (let j = 0; j < slots.length; j++) {
      const i = slots[j]
      same(tree.instanceMatrix, batch.matrix, j, i)
      same(tree.instanceColor, batch.color, j, i)
      same(geom.attributes.lowerRoot, batch.lower, j, i)
      same(geom.attributes.upperRoot, batch.upper, j, i)
      assert.equal(bounds[j], batch.bounds[i])
    }
    cycles++
    history.push(tree.count)
    selected += tree.count
  }
  live(matrix, null)
  assert.equal(tree.count, batch.count)
  assert.deepEqual(tree.instanceMatrix.array, batch.matrix)
  assert.deepEqual(bounds, batch.bounds)
}
assert(
  casts > 100 &&
    cycles > 200 &&
    reset > 200 &&
    tested > 100000 &&
    selected > 0.029 * tested &&
    selected < 0.78 * tested,
)
console.log({ tested, casts, cycles, reset, selected })

let fans = 0,
  kept = 0,
  hidden = 0
for (const lush of [true, false]) {
  const size = 1701
  const grass = draw(grassCell(grassTuft(313, lush), size), size)
  const far = (grass.field = draw(new T.PlaneGeometry(), size))
  grass.geometry.setAttribute('pasture', attribute(3 * size, 3))
  far.geometry.setAttribute('pasture', attribute(3 * size, 3))
  const blade = bladeRows(grass)
  const near = grass.geometry.attributes
  const point = new T.Matrix4()
  for (let k = 0; k < 42; k++) {
    // The same buffers are borrowed from the pool for a different
    // cell. Check that no stale roots survive a shorter active range.
    far.count = k % 3 === 0 ? size : Math.floor(size / ((k % 6) + 1))
    far.position.set(Math.sin(k * 3.1) * 22, 0, Math.cos(k * 0.97) * 24)
    let source = []
    for (let i = 0; i < far.count; i++) {
      const x = 31 * Math.sin(5.877 * i),
        y = 3 * Math.cos(4.019 * i),
        z = 31 * Math.sin(0.863 * i)
      point.makeRotationY(i * 0.349).setPosition(x, y, z)
      far.setMatrixAt(i, point)
      far.instanceColor.setXYZ(i, i, k, 1)
      far.geometry.attributes.pasture.setXYZ(i, k, i, 1)
      for (const f of [near.footA, near.footB, near.footC]) f.setXYZW(i, i * 0.0001, k * 0.001, 0, 1)
    }
    source = far.instanceMatrix.array.slice()
    blade.reset()
    for (let loop = 0; loop < 13; loop++) {
      const frustum = view(k * 13 + loop)
      blade.trim(loop === 12 ? null : frustum.view)
      let prior = -1
      for (let j = 0; j < grass.count; j++) {
        const i = grass.instanceColor.getX(j)
        assert(i > prior)
        prior = i
        same(grass.instanceMatrix, source, j, i)
        same(near.pasture, far.geometry.attributes.pasture.array, j, i)
        for (const f of [near.footA, near.footB, near.footC]) {
          assert.equal(f.getX(j), Math.fround(i * 0.0001))
          assert.equal(f.getY(j), Math.fround(k * 0.001))
        }
      }
      if (loop === 12) assert.equal(grass.count, far.count)
      if (!grass.count) hidden++
      fans += far.count
      kept += grass.count
      assert.deepEqual(source, far.instanceMatrix.array)
    }
  }
}
console.log({ fans, kept, hidden })
assert(kept > 10000 && kept < fans * 0.6 && hidden > 10)
