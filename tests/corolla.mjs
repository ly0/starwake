// Exercise the two meadow detail levels through the ordinary batch path.
// A change in focus alone must be sufficient to reassign a visible row.
import assert from 'node:assert/strict'
import * as T from 'three'
import { sprig } from '../web/sprigs.js'
import { gridBasis, fromPlane } from '../web/heightfield.js'
import { floorSampler, vergeCache, vergeSize } from '../web/stand.js'
import { chartMatrix } from '../web/underfoot.js'
import { meadowPlants } from '../web/sward.js'
import { flowerLens } from '../web/flowerlens.js'

const chart = {
  R: 5663500,
  seed: 4010286557,
  chart: { sites: [] },
  terrain: 7,
  height: (x, y, z) => 137 + 0.63 * Math.sin(0.13 * x - 0.15 * z) + Math.cos(0.142 * y),
}
let faces = 0,
  switches = 0,
  stems = 0
const p = new T.Vector3(),
  u = new T.Vector3(),
  v = new T.Vector3()
const normal = new T.Vector3(),
  extra = new T.Vector3()
function inspect(type, seed) {
  const base = sprig(type, seed)
  const fine = sprig(type, seed, true)
  assert.deepEqual(fine.userData.blooms, base.userData.blooms, 'Focus target moved')
  const { position, normal: lighting, color } = fine.attributes
  const block = position.count / 3
  assert.ok(Number.isInteger(block))
  assert.equal(fine.userData.blooms.length, 3)
  assert.ok(fine.index.count > base.index.count * 6 && fine.index.count <= 99000)
  const edges = new Set()
  const index = fine.index.array
  const used = new Set()
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    for (const [x, y] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const k = x * position.count + y
      assert.ok(!edges.has(k), 'Inconsistent seam')
      edges.add(k)
      used.add(x)
      assert.equal(Math.floor(x / block), Math.floor(y / block), 'Joined different stems')
    }
    p.fromBufferAttribute(position, a)
    u.fromBufferAttribute(position, b).sub(p)
    v.fromBufferAttribute(position, c).sub(p)
    assert.ok(u.cross(v).length() > 1e-8, 'Collapsed face')
    normal
      .fromBufferAttribute(lighting, a)
      .add(extra.fromBufferAttribute(lighting, b))
      .add(extra.fromBufferAttribute(lighting, c))
    assert.ok(u.normalize().dot(normal.normalize()) > 0.35, 'Inverted or folded face')
    faces++
  }
  assert.equal(used.size, position.count)
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.abs(u.fromBufferAttribute(lighting, i).length() - 1) < 1e-5)
    assert.ok(v.fromBufferAttribute(color, i).length() < 2.6)
  }
  for (let i = 0; i < 3; i++) {
    // Every third point on a fine stalk coincides with its old triangular rim.
    const start = i * block
    for (let j = 0; j < 12; j++) {
      u.fromBufferAttribute(position, start + 3 * j)
      v.fromBufferAttribute(base.attributes.position, (i * base.attributes.position.count) / 3 + j)
      assert.ok(u.distanceTo(v) < 1e-7, 'Moved stalk')
    }
    if (type === 5) {
      // Follow all sixteen rings from the top of the stalk, past the
      // leaf data. The neck tapers at the bend, widens near the petals.
      const rim = start + 27
      let ring = start + 36
      while (ring < start + block && !edges.has(rim * position.count + ring)) ring++
      assert.ok(ring + 16 * 9 <= start + block)
      let prev = rim
      for (let k = 1; k <= 16; k++, ring += 9) {
        p.set(0, 0, 0)
        for (let j = 0; j < 9; j++) {
          assert.ok(edges.has((prev + j) * position.count + ring + j), 'Open neck')
          p.add(u.fromBufferAttribute(position, ring + j))
        }
        p.divideScalar(9)
        const radius = 0.0031 + 0.0012 * Math.cos((k * Math.PI) / 8)
        for (let j = 0; j < 9; j++) {
          const r = u.fromBufferAttribute(position, ring + j).distanceTo(p)
          assert.ok(Math.abs(radius - r) < 1e-7, 'Broken neck profile')
        }
        prev = ring
      }
    }
    stems++
  }
  base.dispose()
  fine.dispose()
}
for (const seed of [chart.seed, ...Array.from({ length: 12 }, (_, i) => i * 11334523)])
  for (const type of [4, 5]) inspect(type, seed)
// Report the first differing scalar instead of formatting whole buffers
// in an assertion failure on a large, differently indexed surface.
function matches(actual, expected, name) {
  assert.equal(actual.length, expected.length, name)
  const i = actual.findIndex((value, k) => value !== expected[k])
  assert.equal(i, -1, name + ' mismatch at ' + i)
}
const yard = meadowPlants(chart, { value: 0 }, { value: new T.Vector4() })
const camera = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
const frame = new T.Matrix4()
const day = new T.Vector3(1, 0.1, 0).normalize()
const near = () => yard.root.children.filter((q) => q.name.endsWith(' close'))
const layers = yard.root.children.length
const detailTypes = new Set()
function rows() {
  const all = []
  for (const mesh of yard.root.children) {
    assert.equal(mesh.visible, mesh.count > 0)
    if (!mesh.visible || !mesh.geometry.userData.blooms) continue
    for (let i = 0; i < mesh.count; i++) {
      const m = new T.Matrix4()
      mesh.getMatrixAt(i, m)
      m.elements[12] += mesh.position.x
      m.elements[14] += mesh.position.z
      const color = new T.Color()
      mesh.getColorAt(i, color)
      all.push(m.elements.concat(color.toArray()).join(' '))
    }
  }
  return all.sort()
}
for (const origin of [
  [0.43, 1.28],
  [Math.PI * 0.5, 0, -1.28],
]) {
  const basis = gridBasis(origin)
  const floor = floorSampler(chart, basis, false)
  const tiles = vergeCache(chart, origin, 1).update(0, 0).cells
  for (const x of [0, vergeSize * 0.5 - 0.1, vergeSize * 0.5 + 0.1]) {
    const z = x * 0.439
    const height = floor.at(x, z, 2)
    const at = fromPlane(basis, chart.R, x, z)
    chartMatrix(frame, chart, at, origin, height)
    yard.update(origin, x, z, height, tiles)
    yard.trim(frame, camera, day)
    if (!switches) assert.equal(near().length, 0)
    const plain = rows()
    const field = yard.blooms(frame)
    if (!field) continue
    const lens = flowerLens(field, { id: 1, at, height })
    for (const item of field.options) {
      assert.equal(lens.selected, item)
      camera.userData.bloom = lens.selected
      yard.trim(frame, camera, day)
      const visible = near().filter((q) => q.visible)
      assert.equal(visible.length, 1)
      const detail = visible[0]
      assert.equal(detail.count, 1)
      assert.equal(detail.instanceMatrix.count, 1)
      assert.ok(detail.castShadow && detail.receiveShadow)
      const parent = yard.root.children[item.type]
      assert.equal(detail.material, parent.material)
      assert.equal(detail.customDepthMaterial, parent.customDepthMaterial)
      assert.deepEqual(detail.geometry.userData.blooms, parent.geometry.userData.blooms)
      if (!detailTypes.has(item.type)) {
        const expected = sprig(item.type, chart.seed, true)
        matches(detail.geometry.index.array, expected.index.array, 'index')
        for (const name of ['position', 'color', 'normal']) {
          matches(detail.geometry.attributes[name].array, expected.attributes[name].array, name)
        }
        expected.dispose()
      }
      const m = new T.Matrix4()
      detail.getMatrixAt(0, m)
      m.elements[12] += detail.position.x
      m.elements[14] += detail.position.z
      assert.ok(m.premultiply(frame).equals(item.matrix), 'Wrong clump selected')
      assert.deepEqual(rows(), plain, 'Lost or duplicated a flower')
      detailTypes.add(item.type)
      assert.equal(yard.root.children.length, layers + detailTypes.size)
      lens.step(1)
      switches++
    }
    delete camera.userData.bloom
    yard.trim(frame, camera, day)
    assert.deepEqual(rows(), plain)
    assert.ok(near().every((mesh) => !mesh.visible))
  }
}
assert.equal(detailTypes.size, 2)
assert.ok(switches >= 24)
let released = 0
for (const mesh of near()) {
  for (const part of [mesh, mesh.geometry]) part.addEventListener('dispose', () => released++)
}
yard.dispose()
assert.equal(released, 4)
assert.equal(yard.root.children.length, 0)
console.log('PASS close flower geometry, batch replacement and disposal', {
  faces,
  stems,
  switches,
  released,
})
