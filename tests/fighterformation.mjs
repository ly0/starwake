import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { squadronCount, squadronStations, squadronVisual } from '../web/fighterformation.js'
import { objectScale } from '../web/proportions.js'
import { unpackCasting, template, castingBounds } from '../web/partsweep.js'
import catalog from '../internal/sim/territory.json' with { type: 'json' }
const fighters = catalog.articles.filter((x) => x.branch === 'fighter')
const geometries = new Map()
const point = new T.Vector3()
let across = 0,
  height = 0,
  length = 0
// The same rigid launch envelope used by launchports.mjs. Measure the
// visible squadron in local ship coordinates, including the distant LOD.
function sweep(mesh, instance, m) {
  mesh.getMatrixAt(instance, m)
  const verts = mesh.geometry.getAttribute('position')
  for (let n = 0; n < verts.count; n++) {
    point.fromBufferAttribute(verts, n).applyMatrix4(m).applyQuaternion(mesh.parent.quaternion)
    across = Math.max(across, Math.abs(point.z) * 82)
    height = Math.max(height, Math.abs(point.y) * 82)
    length = Math.max(length, Math.abs(point.x) * 82)
  }
}
let maxRadius = 0,
  minGap = Infinity,
  cases = 0,
  feet = 0
for (const type of fighters) {
  const k = type.art,
    max = type.stats.count,
    member = type.stats.hp + (type.stats.armor || 0)
  assert.equal(objectScale({ kind: 'drone', variant: type.id }), 0.082)
  if (!geometries.has(k)) {
    const b = await readFile('web/art/mill/' + k + '.bin')
    const { parts } = unpackCasting(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 10000 + k)
    for (const part of parts) {
      assert(!part.motion && !part.spin && !part.travel.some(Boolean))
    }
    const meshes = parts.map(template)
    geometries.set(k, { geometries: meshes, ...castingBounds(meshes) })
  }
  const cast = geometries.get(k)
  const unit = squadronVisual(cast, new T.MeshBasicMaterial(), type)
  let freed = 0
  const meshes = [...unit.near.children, ...unit.far.children]
  for (const mesh of meshes) mesh.addEventListener('dispose', () => freed++)
  for (let n = max; n >= 0; n--) {
    const e = { maxHp: n * member, hp: Math.max(0, n * member - member + 1) }
    assert.equal(squadronCount(e, type), n)
    unit.read(e)
    assert.equal(unit.size(), n)
    for (const mesh of meshes) assert.equal(mesh.count, mesh === unit.near.children.at(-1) ? 2 * n : n)
    const pattern = squadronStations(n, max)
    assert.equal(pattern.length, n)
    for (const [i, q] of pattern.entries()) {
      const c = new T.Vector3(q.x, q.y, q.z)
      maxRadius = Math.max(maxRadius, c.length() + q.radius)
      for (const a of pattern.slice(0, i)) {
        minGap = Math.min(minGap, c.distanceTo(new T.Vector3(a.x, a.y, a.z)) - a.radius - q.radius)
      }
      const m = new T.Matrix4()
      for (const mesh of unit.far.children) sweep(mesh, i, m)
      for (const mesh of unit.near.children.slice(0, -1)) {
        sweep(mesh, i, m)
        assert(c.distanceTo(cast.center.clone().applyMatrix4(m)) < 1e-6)
        assert(Math.abs(m.getMaxScaleOnAxis() * cast.radius - q.radius) < 1e-6)
        feet += mesh.geometry.getAttribute('position').count
      }
    }
    cases++
  }
  unit.dispose()
  assert.equal(freed, meshes.length)
}
assert.equal(fighters.length, 94)
assert(maxRadius <= 1 && minGap > 0.02)
console.log('Maximum extents in metres', { length, across, height })
assert(across < 62 && height < 22 && length < 82)
console.log(
  'PASS',
  fighters.length,
  'fighters',
  geometries.size,
  'castings',
  cases,
  'states',
  feet,
  'vertex instances, radius',
  (maxRadius * 82).toFixed(2),
  'm, minimum gap',
  (minGap * 82).toFixed(2),
  'm',
)
