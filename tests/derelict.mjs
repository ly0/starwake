// Two independently drifting halves share their welded buffers across
// contacts. Cooling, visibility and salvage leases belong to one lot.
import assert from 'node:assert/strict'
import * as T from 'three'
import { anomaly } from '../web/anomalies.js'
import { playerWreck } from '../web/wreckage.js'
import { wovenKey } from '../web/vessels.js'

const meshKeys = new Set()
const normal = new T.Vector3()
for (let i = 0; i < 90; i++) {
  const id = 'lot-' + i
  const model = anomaly('wreck', id)
  assert.equal(model.children.length, 2)
  assert.equal(model.children[0].material, model.children[1].material)
  for (const part of model.children) {
    const g = part.geometry
    assert(part.isMesh && part.material.isMeshStandardMaterial)
    if (meshKeys.has(g)) continue
    meshKeys.add(g)
    const { position, color, uv, normal: normals, fracture } = g.attributes
    for (const stream of [position, color, uv, normals, fracture]) {
      assert.equal(stream.count, position.count)
      assert(stream.array.every(Number.isFinite))
    }
    assert(fracture.array.some((x) => x > 0.8))
    for (let k = 0; k < position.count; k++) {
      assert(Math.abs(normal.fromBufferAttribute(normals, k).length() - 1) < 1e-5)
      assert(normal.fromBufferAttribute(position, k).length() * part.scale.x + part.position.length() < 1)
    }
  }
  model.userData.release()
}
assert.equal(meshKeys.size, 6)
const id = 'field-12'
const fresh = anomaly('wreck', id),
  late = anomaly('wreck', id)
const [stern, bow] = fresh.children
assert.equal(stern.geometry, late.children[0].geometry)
assert.notEqual(stern.material, late.children[0].material)
assert(stern.rotation.equals(late.children[0].rotation))
const frame = new T.Group()
frame.scale.setScalar(0.27)
const impact = { type: 'ship', ignite: 5, size: 0.084, duration: 2 }
fresh.userData.salvage(frame, [
  { ...impact, wreck: id + '0' },
  { ...impact, wreck: id, type: 'scrap' },
])
assert.equal(frame.scale.x, 0.27)
fresh.userData.salvage(frame, [{ ...impact, wreck: id }])
assert(frame.scale.x > 0 && frame.scale.x < impact.size)

function heatOf(model) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} }
  model.children[0].material.onBeforeCompile(shader)
  assert(shader.uniforms.flashCount, 'reflected gunfire')
  return shader.uniforms.swSalvageHeat
}
const hot = heatOf(fresh),
  cold = heatOf(late)
fresh.userData.read({ ttl: 150 }, false)
fresh.userData.animate(5.1)
assert(!fresh.visible)
fresh.userData.animate(5.5)
assert(fresh.visible)
late.userData.read({ ttl: 40 }, false)
late.userData.animate(5.5)
assert(hot.value > 0.9 && cold.value < 0.001)
const frozen = [fresh, stern, bow].map((o) => o.rotation.clone())
fresh.userData.read({ ttl: 149 }, true)
fresh.userData.animate(5.6)
for (const [j, obj] of [fresh, stern, bow].entries()) assert(obj.rotation.equals(frozen[j]))
fresh.userData.read({ ttl: 148 }, false)
fresh.userData.animate(5.7)
assert(stern.rotation.x > frozen[1].x && bow.rotation.x < frozen[2].x)
let disposed = 0
stern.geometry.addEventListener('dispose', () => assert.fail('retired a shared hull'))
stern.material.addEventListener('dispose', () => disposed++)
fresh.userData.release()
assert.equal(disposed, 1)
assert(late.children[0].geometry.attributes.position.count > 0)
late.userData.release()
assert(!anomaly('echo').userData.salvage)
assert(playerWreck({ kind: 'wreck', livery: 64 }))
assert(wovenKey({ kind: 'wreck', livery: 12 }))
console.log('PASS split salvage geometry, independent cooling, exact receipt, quiet motion, retirement')
