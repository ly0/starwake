// Check the real exported Blender mesh, the rail alignment and the worst
// clearance of every equipment model over moving and exploded poses.
import * as T from 'three'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { cast } from '../web/fitmedia.js'
import { mountPress, processPose } from '../web/pressrig.js'
import { unpackCasting, linkage, positionParts, template } from '../web/partsweep.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const read = (file, key) =>
  unpackCasting(Uint8Array.from(readFileSync(new URL('../web/' + file, import.meta.url))).buffer, key)
const packet = read('media/assembly/1.bin', 401)
const create = (p) =>
  new T.Mesh(
    template(p),
    new T.ShaderMaterial({
      uniforms: { load: { value: 0 }, mist: { value: 0 }, assembly: { value: new T.Vector4() } },
    }),
  )
const bench = mountPress(packet, create)
const [bed, disc, rails, port, starboard, left, right, spindleL, spindleR] = bench.group.children
assert.deepEqual(
  packet.parts.map((p) => p.role),
  ['基座', '分度盘', '横移轨道', '左立架', '右立架', '左滑台', '右滑台', '左伸缩头', '右伸缩头'],
)
const triangles = packet.parts.reduce((n, p) => n + p.indices / 3, 0)
assert.equal(triangles, 95704)
const top = Math.max(...[bed, disc, rails].map((m) => m.geometry.boundingBox.max.z))
const offset = spindleR.geometry.boundingBox.min.x
assert.ok(offset > 1.13 && offset < 1.15)
let least = Infinity,
  floor = Infinity,
  tests = 0,
  total = 0
const castings = new Set()
const identity = new T.Matrix4()
for (const [id, row] of catalog.pressPlans.entries()) {
  if (!row) continue
  total++
  const { model, whole } = cast(id)
  castings.add(model)
  const file = whole.replace(/(-whole)?\.webp$/, '.bin')
  const obj = read(file, model)
  const links = linkage(obj.parts)
  const meshes = obj.parts.map(create)
  let last = 1
  for (let tick = 0; tick <= 16; tick++) {
    const t = tick / 16
    const { cut, completion, apart } = processPose(10, 42, 10 + t * 32, 1)
    assert.equal(completion, t)
    assert.ok(apart <= last && apart >= 0 && cut >= 0 && cut <= 1)
    last = apart
    if (!tick || tick === 16) assert.equal(cut, 0)
    assert.equal(processPose(10, 42, 10 + t * 32, 0, true).cut, 0)
  }
  for (const spread of [0, 0.06, 0.19, 0.35, 0.54, 0.68, 0.84, 1]) {
    for (let tick = 0; tick < 10; tick++) {
      const t = tick * 1.829 + spread * 2.26
      const cut = Math.abs(Math.sin(t))
      positionParts(links, t, spread)
      for (const [i, m] of meshes.entries()) {
        const joint = links.get(obj.parts[i].role)
        m.position.copy(joint.offset)
        m.quaternion.copy(joint.q)
        m.updateMatrixWorld()
      }
      const { unit, bottom } = bench.pose(meshes, t * 0.68, t, cut, spread)
      assert.ok(Number.isFinite(unit) && unit >= 1.04)
      const toBase = identity.copy(bench.group.matrixWorld).invert()
      assert.equal(port.position.x, left.position.x)
      assert.equal(starboard.position.x, right.position.x)
      assert.equal(left.position.z, right.position.z)
      assert.equal(spindleR.position.z, right.position.z)
      assert.equal(spindleL.position.z, left.position.z)
      assert.ok(left.position.z + left.geometry.boundingBox.min.z > 0.14)
      assert.ok(left.position.z + left.geometry.boundingBox.max.z < 1.36)
      assert.ok(right.position.x - spindleR.position.x >= 0 && right.position.x - spindleR.position.x < 0.086)
      const eye = offset + spindleR.position.x
      const z = right.position.z * unit + bottom
      for (const mesh of meshes) {
        const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld).applyMatrix4(toBase)
        least = Math.min(least, eye - Math.max(Math.abs(box.min.x), Math.abs(box.max.x)))
        floor = Math.min(floor, box.min.z - top)
        const a = mesh.material.uniforms.assembly.value
        assert.ok(Math.abs(a.x - z) < 1e-6 && a.y === unit && a.z === cut && a.w === spread)
      }
      tests++
    }
  }
  for (const m of meshes) {
    m.geometry.dispose()
    m.material.dispose()
  }
}
assert.equal(total, 120)
assert.ok(least > 0.15 && floor > 0.06, JSON.stringify({ least, floor }))
bench.dispose()
console.log('PASS Blender workholding, slide and spindle travel, no intersection with equipment', {
  triangles,
  total,
  castings: castings.size,
  tests,
  least,
  floor,
})
