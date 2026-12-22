// The wood, foliage and shadow must use the same joints on both sides
// of a stand update. An old stand may be offset or facing the other way.
import assert from 'node:assert/strict'
import * as T from 'three'
import { conifer } from '../web/evergreen.js'
import { inCrown, nearCrown } from '../web/closeboughs.js'

let stems = 0,
  triangles = 0,
  joins = 0
for (const terrain of [0, 7]) {
  for (let v = 0; v < (terrain === 7 ? 10 : 6); v++) {
    const levels = [0, 1, 3].map((lod) => conifer({ terrain }, lod, v))
    const extra = levels[2]
    const { position, normal, color, uv, bough, spine } = extra.attributes
    for (const attr of Object.values(extra.attributes)) {
      assert.equal(attr.count, position.count)
      assert.ok(attr.array.every(Number.isFinite))
    }
    const points = new Set()
    const at = (a, i) => [a.getX(i), a.getY(i), a.getZ(i)]
    for (let i = 0; i < position.count; i++) {
      for (const p of [position, spine]) {
        const [x, y, z] = at(p, i)
        assert.ok(Math.hypot(x, z) <= 1.000001 && y >= 0 && y <= 1)
      }
      assert.ok(Math.hypot(...at(normal, i)) > 0.6 && Math.min(...at(color, i)) >= 0)
      assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1)
      if (uv.getX(i) < 0.47 && uv.getY(i) < 0.47) {
        points.add([bough.getX(i), ...at(spine, i)].join('/'))
      }
    }
    assert.ok(points.size >= 200)
    assert.ok(extra.index.array.every((v) => v < position.count))
    assert.ok(extra.index.count / 3 < 9000)
    triangles += extra.index.count / 3
    for (const { attributes: large } of levels.slice(0, 2)) {
      const seen = new Set()
      for (let i = 0; i < large.bough.count; i++) {
        const phase = large.bough.getX(i)
        if (phase === -2 || seen.has(phase)) continue
        seen.add(phase)
        const origin = [phase, ...at(large.spine, i)].join('/')
        assert.ok(points.has(origin), 'Missing joint ' + origin)
        joins++
      }
    }
    levels.forEach((l) => l.dispose())
    stems++
  }
}

// Instance selection tests the exact metre coordinates after a change
// of chart. Check copying, ordering, growing and retiring the buffers.
const geo = new T.BufferGeometry(),
  count = 91
const attr = (n) => new T.InstancedBufferAttribute(new Float32Array(n * count), n)
geo.setAttribute('lowerRoot', attr(3))
geo.setAttribute('upperRoot', attr(4))
const material = new T.MeshBasicMaterial(),
  shadow = new T.MeshDepthMaterial()
const source = new T.InstancedMesh(geo, material, count)
const radii = new Float32Array(count).fill(47)
const group = nearCrown(conifer({ terrain: 7 }, 3, 0), material, shadow)
const { layer } = group
const probe = new T.Matrix4()
for (let j = 0; j < count; j++) {
  source.setMatrixAt(j, new T.Matrix4().makeTranslation(4 * j, 0, 0))
  source.setColorAt(j, new T.Color(j / count, 1, 1))
  geo.attributes.lowerRoot.setXYZ(j, j + 1, j + 2, j + 3)
  geo.attributes.upperRoot.setXYZW(j, j + 4, j + 5, j + 6, 0)
}
group.align(source, radii)
let checks = 0
for (const x of [0, 176, 300, 417, -50, 173, -700, 172]) {
  for (const y of [0, 161, 180]) {
    const matrix = probe.makeRotationY(Math.PI / 2).setPosition(0, y, x)
    group.update(matrix)
    let visible = 0
    for (let j = 0; j < count; j++) {
      const vertex = new T.Vector3(4 * j, 0, 0).applyMatrix4(matrix)
      const keep = Math.max(Math.hypot(vertex.x, vertex.z), Math.abs(vertex.y) * 0.71) <= 119
      assert.equal(inCrown(4 * j, 0, 0, matrix.elements), keep)
      if (keep) {
        const i = visible++
        assert.equal(layer.instanceMatrix.array[16 * i + 12], j * 4)
        assert.equal(layer.instanceColor.getX(i), source.instanceColor.getX(j))
        assert.equal(layer.geometry.attributes.lowerRoot.getY(i), j + 2)
        assert.equal(layer.geometry.attributes.upperRoot.getY(i), j + 5)
        assert.equal(layer.geometry.attributes.upperRoot.getW(i), 6)
        assert.equal(geo.attributes.upperRoot.getW(j), 0)
      }
      checks++
    }
    assert.equal(layer.count, visible)
    assert.equal(layer.visible, visible > 0)
    const version = layer.instanceMatrix.version
    group.update(matrix)
    assert.equal(layer.instanceMatrix.version, version)
  }
}
group.update(probe.identity())
source.instanceColor.setX(0, 0.25)
group.align(source, radii)
group.update(probe)
assert.equal(layer.instanceColor.getX(0), 0.25)
group.align()
group.update(probe)
assert.equal(layer.visible, false)
assert.equal(layer.count, 0)
group.dispose()
source.dispose()
geo.dispose()
material.dispose()
shadow.dispose()
console.log({ stems, triangles, joins, checks })
