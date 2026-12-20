import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { squadronCount, squadronStations, squadronVisual } from '../web/fighterformation.js'
import { objectScale, isFighterWing, wingRange } from '../web/proportions.js'
import { unpackCasting, template, castingBounds } from '../web/partsweep.js'
import catalog from '../internal/sim/territory.json' with { type: 'json' }
const fighters = catalog.articles.filter((x) => x.branch === 'fighter')
const geometries = new Map()
const point = new T.Vector3()
let tightest = 1,
  extent = 0,
  samples = 0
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
  const meshes = [...unit.near.children, ...unit.middle.children, ...unit.far.children]
  assert.equal(unit.near.children.length, 2)
  assert.equal(unit.middle.children.length, 1)
  const bank = cast.flightMesh
  assert.equal(
    bank.hull.index.count,
    cast.geometries.reduce((n, g) => n + g.index.count, 0),
  )
  for (const key of ['position', 'paint', 'finish', 'normal']) {
    let start = 0
    for (const g of cast.geometries) {
      const expected = g.attributes[key].array
      const end = start + expected.length
      assert.deepEqual(bank.hull.attributes[key].array.subarray(start, end), expected)
      start = end
    }
  }
  assert(bank.reduced.index.count > 36 && bank.reduced.index.count < bank.hull.index.count / 4, [
    k,
    bank.reduced.index.count,
    bank.hull.index.count,
  ])
  assert.equal(bank.shape.index?.count || bank.shape.attributes.position.count, 36)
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
      for (const mesh of [...unit.middle.children, ...unit.far.children]) sweep(mesh, i, m)
      for (const mesh of unit.near.children.slice(0, -1)) {
        sweep(mesh, i, m)
        assert(c.distanceTo(cast.center.clone().applyMatrix4(m)) < 1e-6)
        assert(Math.abs(m.getMaxScaleOnAxis() * cast.radius - q.radius) < 1e-6)
        feet += mesh.geometry.getAttribute('position').count
      }
    }
    cases++
  }
  maneuver(cast, unit, type, member)
  unit.dispose()
  assert.equal(freed, meshes.length)
}
assert.equal(fighters.length, 94)
assert.equal(geometries.size, 20)
for (const v of geometries.values()) {
  let n = 0
  for (const m of Object.values(v.flightMesh)) m.addEventListener?.('dispose', () => n++)
  v.flightMesh.dispose()
  assert.equal(n, 3)
}
console.log('Maneuvering gap / outside radius, m', tightest * 82, extent * 82, 'poses', samples)
assert(maxRadius <= 1 && minGap > 0.02)
// Project a tangent to the measured flight envelope. A lens sized from
// half the radius will crop wings behind either the console or the tube row.
for (const [screen, opening] of [
  [1000, 820],
  [768, 630],
  [771, 381],
  [798, 287],
  [480, 155],
  [2160, 1720],
]) {
  const radius = objectScale({ kind: 'drone', variant: 6721 })
  const reach = wingRange(radius, screen, opening, 48)
  const focal = (screen * 0.5) / Math.tan((24 * Math.PI) / 180)
  const spread = radius * Math.max(extent, maxRadius)
  const pixels = (2 * focal * spread) / Math.sqrt(reach * reach - spread * spread)
  assert(pixels < opening * 0.94 && pixels > opening * 0.84, [pixels, opening])
}
for (const type of catalog.articles)
  assert.equal(isFighterWing({ kind: 'drone', variant: type.id }), type.branch === 'fighter')
assert(!isFighterWing({ kind: 'station', variant: 6721 }))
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

function maneuver(cast, unit, type, member) {
  const n = type.stats.count
  const [hull, plume] = unit.near.children
  const [mid] = unit.middle.children
  const [far] = unit.far.children
  const body = new T.Matrix4(),
    nozzle = new T.Matrix4(),
    view = new T.Matrix4(),
    outline = new T.Matrix4(),
    where = new T.Vector3(),
    port = new T.Vector3()
  const onGrip = (count) => {
    const layout = squadronStations(count, n)
    const centers = []
    for (let i = 0; i < count; i++) {
      hull.getMatrixAt(i, body)
      mid.getMatrixAt(i, view)
      far.getMatrixAt(i, outline)
      assert.deepEqual(outline.elements, view.elements)
      const station = layout[i],
        r = station.radius
      const center = cast.center.clone().applyMatrix4(body)
      const origin = new T.Vector3(station.x, station.y, station.z)
      assert(center.distanceTo(where.setFromMatrixPosition(view)) < 1e-6)
      assert(center.distanceTo(origin) < 0.0181)
      assert(Math.abs(r - body.getMaxScaleOnAxis() * cast.radius) < 1e-6)
      extent = Math.max(extent, center.length() + r)
      for (const other of centers) tightest = Math.min(tightest, other.distanceTo(center) - 2 * r)
      centers.push(center)
      for (let s = 0; s < 2; s++) {
        plume.getMatrixAt(i * 2 + s, nozzle)
        where.setFromMatrixPosition(nozzle)
        port.set(-1.353, s ? 0.179 : -0.179, 0).applyMatrix4(body)
        assert(where.distanceTo(port) < 1e-6)
      }
      samples++
    }
  }
  unit.read({ maxHp: n * member })
  unit.thrust(0.1, 0)
  const idle = hull.instanceMatrix.array.slice()
  for (let t = 1; t <= 48; t++) {
    const j = t / 20
    unit.thrust(t < 22 ? 1 : 0, j, 2.81 * Math.sin(3 * j), 1.29 * Math.sin(4 * j))
    if (t === 15) unit.read({ maxHp: (n - 1) * member })
    onGrip(t < 15 ? n : n - 1)
    if (t === 12) assert.notDeepEqual(hull.instanceMatrix.array, idle)
  }
  assert(tightest > 0 && extent < 1)
  unit.read({ maxHp: n * member })
  unit.thrust(0.64, 2.42, 2.7, 0.4, true)
  assert.deepEqual(hull.instanceMatrix.array, idle, 'reduced motion restores all stations')
  unit.thrust(0.2, 10, -2.1, 0.7)
  assert.deepEqual(hull.instanceMatrix.array, idle, 'do not extrapolate across a long pause')
}
