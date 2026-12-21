// Walk through the join between meadow cells, over a hill and across a
// change of camera direction. No sky or shader fixtures are needed here.
import assert from 'node:assert/strict'
import * as T from 'three'
import { meadowPlants } from '../web/sward.js'
import { sprig, meadowTypes } from '../web/sprigs.js'
import { grassTuft } from '../web/meadow.js'
import { gridBasis, fromPlane } from '../web/heightfield.js'
import { vergeCache, floorSampler, vergeSize } from '../web/stand.js'
import { chartMatrix } from '../web/underfoot.js'

let triangles = 0,
  sampled = 0,
  plants = 0,
  visible = 0,
  outside = 0
assert.equal(meadowTypes.length, 6)
for (const seed of [1, 2384272628, 782912408]) {
  for (const i of meadowTypes.keys()) {
    const g = sprig(i, seed)
    const { position: p, normal: n, color: c } = g.attributes
    assert.equal(n.count, p.count)
    assert.equal(c.count, p.count)
    assert.ok(c.array.every((v) => Number.isFinite(v) && v >= 0))
    assert.ok(p.array.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
    for (let j = 0; j < p.count; j++)
      assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(n, j).length() - 1) < 1e-6)
    assert.ok(g.index.array.every((v) => v < p.count))
    assert.equal(g.index.count % 3, 0)
    const q = sprig(i, seed)
    assert.deepEqual(p.array, q.attributes.position.array)
    assert.deepEqual(c.array, q.attributes.color.array)
    triangles += g.index.count / 3
    g.dispose()
    q.dispose()
  }
  const far = grassTuft(seed)
  const pos = far.attributes.position
  for (let k = 0; k < pos.count; k += 4) {
    const a = new T.Vector3().fromBufferAttribute(pos, k)
    const b = new T.Vector3().fromBufferAttribute(pos, k + 1)
    a.sub(new T.Vector3().fromBufferAttribute(pos, k + 2))
    b.sub(new T.Vector3().fromBufferAttribute(pos, k + 3))
    assert.ok(a.distanceTo(b) < 1e-6, 'Sheared texture strip')
  }
  far.dispose()
}
const c = {
  R: 5663500,
  seed: 26571231,
  chart: { sites: [] },
  height: (x, y, z) => 137 + 1.81 * Math.sin(0.116 * x - 0.17 * z) + Math.cos(0.14 * y),
}
const yard = meadowPlants(c, { value: 0 }, { value: new T.Vector4() })
// On a sphere with constant altitude the far edge is tilted in
// chart space but has no inclination relative to the local vertical.
for (const p of [[0.1, 1.4], [1.568, 3.1, -2]]) {
  const terrain = vergeCache({ ...c, height: () => 63 }, p, 1)
  const { cells } = terrain.update(-53952, 14144)
  assert.ok(cells.every((tile) => tile.inclines.length > 200 && tile.inclines.every((v) => v === 0)))
}
const matrix = new T.Matrix4()
const sun = new T.Vector3(1, 2, 1).normalize()
const camera = new T.PerspectiveCamera(48, 1.6, 0.01, 300)
const projection = new T.Matrix4(),
  scope = new T.Frustum()
function rows() {
  const result = new Set()
  for (const layer of yard.root.children) {
    assert.equal(layer.visible, !!layer.count)
    assert.ok(layer.count <= layer.instanceMatrix.count)
    assert.equal(layer.instanceMatrix.count, layer.instanceColor.count)
    for (let j = 0; j < layer.count; j++)
      result.add(layer.name + ':' + layer.instanceMatrix.array.subarray(j * 16 + 12, j * 16 + 15).join('/'))
  }
  return result
}
const position = new T.Vector3()
for (const origin of [
  [0.83, 2.2, 1.54],
  [0, Math.PI - 0.00001],
  [Math.PI * 0.5, 0, -1.28],
]) {
  const frame = gridBasis(origin)
  const surface = floorSampler(c, frame, false)
  const grass = vergeCache(c, origin, 1)
  const batch = grass.update(0, 0)
  const tiles = new Map()
  for (const tile of batch.cells) {
    assert.equal(tile.inclines.length, tile.instances.length / 3)
    const v = tile.instances
    for (let i = 0; i < v.length; i += 54) {
      const s = c.R / (c.R + v[i + 1])
      const u = (v[i] + tile.x) * s,
        w = (v[i + 2] + tile.z) * s
      const k = Math.floor(0.5 * u) * 2,
        l = Math.floor(0.5 * w) * 2
      const d = u - k < w - l
      if (Math.abs(u - k - w + l) < 0.00003) continue
      const east = surface.at(k + 2, l + (d ? 2 : 0), 2) - surface.at(k, l + (d ? 2 : 0), 2)
      const south = surface.at(k + (d ? 0 : 2), l + 2, 2) - surface.at(k + (d ? 0 : 2), l, 2)
      const tilt = (c.R + v[i + 1]) / (c.R * c.R + u * u + w * w)
      assert.ok(Math.abs((east * 0.5 + tilt * u) * 12288 - tile.inclines[i / 3]) < 0.501)
      assert.ok(Math.abs((south * 0.5 + tilt * w) * 12288 - tile.inclines[i / 3 + 1]) < 0.501)
      sampled++
    }
    tiles.set([tile.x, tile.z].join('/'), tile)
  }
  let first
  for (const x of [0, vergeSize * 0.5 - 0.1, vergeSize * 0.5 + 0.1, -44, 0]) {
    const z = x * 0.781
    const level = surface.at(x, z, 2) + 6.627
    const at = fromPlane(frame, c.R, x, z)
    chartMatrix(matrix, c, at, origin, level)
    yard.update(origin, x, z, level, tiles)
    yard.trim(matrix)
    const full = rows()
    assert.ok(full.size > 1500)
    if (!first) first = full
    else if (!x) assert.deepEqual(full, first)
    const points = new Map()
    for (const layer of yard.root.children) {
      for (let i = 0; i < layer.count; i++) {
        const a = layer.instanceMatrix.array,
          j = 16 * i
        position.fromArray(a, j + 12).add(layer.position)
        const s = c.R / (c.R + position.y)
        const bed = surface.at(position.x * s, position.z * s, 2)
        const depth = bed - position.y
        assert.ok(depth > 0.0018 && depth < 0.0102, [depth, i, origin].join())
        points.set(
          layer.name + ':' + a.subarray(j + 12, j + 15).join('/'),
          position.clone().applyMatrix4(matrix),
        )
        plants++
      }
    }
    for (const theta of [-1.181, 0, Math.PI, Math.PI * -0.5, 1.19, 0]) {
      camera.position.set(0, -5.18, 0)
      camera.lookAt(8 * Math.sin(theta), -6.7, 8 * Math.cos(theta))
      camera.updateMatrixWorld()
      scope.setFromProjectionMatrix(
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      yard.trim(matrix, camera, sun)
      const leaves = rows()
      assert.ok(leaves.size > 80 && leaves.size < full.size * 0.82)
      for (const id of leaves) assert.ok(full.has(id))
      for (const [id, p] of points) {
        if (scope.containsPoint(p)) {
          assert.ok(leaves.has(id))
          visible++
        } else if (!leaves.has(id)) outside++
      }
      const versions = yard.root.children.map((o) => o.instanceMatrix.version)
      yard.trim(matrix, camera, sun)
      assert.deepEqual(
        yard.root.children.map((o) => o.instanceMatrix.version),
        versions,
      )
    }
  }
  yard.update(origin, 0, 0, 396, tiles)
  chartMatrix(matrix, c, origin, origin, 396)
  yard.trim(matrix, camera, sun)
  assert.equal(rows().size, 0)
}
yard.dispose()
assert.equal(yard.root.children.length, 0)
console.log({ triangles, sampled, plants, visible, outside })
