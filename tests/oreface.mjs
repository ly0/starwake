import assert from 'node:assert/strict'
import * as T from 'three'
import { createBelt } from '../web/belt.js'
import { contactPoint } from '../web/oreface.js'
import { collectors } from '../web/collectors.js'
import { plates } from '../web/collectorplates.js'
import { vesselID } from '../web/vessels.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

// The local model is ten units long, while ships observed in the field are
// unit length. Both views must start a beam at the same physical aperture.
{
  const scene = new T.Scene()
  const arms = collectors(scene, 2)
  const frame = new T.Object3D()
  const aim = new T.Vector3(33, 108, -58)
  const models = new Set()
  for (const [id, hull] of catalog.hulls.entries()) {
    const model = vesselID({ kind: 'player', class: id })
    assert(!models.has(model) && (model < 8 || model > 21))
    models.add(model)
    const length = hull.length / 1000
    frame.position.set(-13, 7, 12)
    frame.rotation.set(id * 0.35, id * 1.3, -0.6)
    arms.begin()
    for (const sign of [1, -1]) {
      const plate = plates[model][sign > 0 ? 0 : 1]
      assert(plate.every(Number.isFinite) && sign * plate[2] > 0)
      const pivot = new T.Vector3().fromArray(plate)
      pivot.y += 0.204
      pivot.multiplyScalar(length / 10).applyQuaternion(frame.quaternion).add(frame.position)
      const expect = aim.clone().sub(pivot).setLength((0.293 * length) / 10).add(pivot)
      for (const local of [true, false]) {
        frame.scale.setScalar(local ? length / 10 : length)
        const lens = arms.mount(new T.Vector3(), frame, model, local, sign, aim, local)
        assert(lens.distanceTo(expect) < 1e-9, 'collector origin for ' + id)
      }
    }
    arms.end()
    assert(scene.children.every((mesh) => mesh.visible && mesh.count === 2))
  }
  assert.equal(models.size, catalog.hulls.length)
  for (let i = 8; i < 22; i++) assert.equal(plates[i], null)
  const tender = vesselID({ kind: 'trader', variant: 2 })
  assert.equal(tender, 16)
  arms.begin()
  for (const sign of [1, -1]) {
    assert(arms.mount(new T.Vector3(), frame, tender, false, sign, aim, true).toArray().every(Number.isFinite))
  }
  arms.end()
  assert(scene.children.every((mesh) => !mesh.visible && mesh.count === 0))
  console.log('PASS both apertures for local and observed hulls, dedicated tender', models.size)
}

const temp = new T.Vector3()
const target = new T.Vector3()
const hit = contactPoint()
const reference = new T.Raycaster()
let total = 0,
  ice = 0,
  crystals = 0,
  worst = 0,
  castTime = 0,
  count = 0
for (let ore = 0; ore < 4; ore++) {
  for (const seed of [43, 47, 53]) {
    const belt = createBelt(seed, ore)
    const asteroid = new T.Group()
    asteroid.add(belt)
    asteroid.scale.setScalar(0.63)
    asteroid.position.set(-27 + 1.81 * ore, seed * 0.271, 24.11 - 1.64 * ore)
    asteroid.rotation.set(0, 0.65, 0)
    const core = belt.children.find((o) => o.isMesh)
    for (let n = 0; n < 80; n++) {
      belt.userData.animate(62 + n * 49.872)
      const angle = n * 2.399963
      const u = (2 * (n + 0.5)) / 80 - 1
      const v = Math.sqrt(1 - u * u)
      temp.set(Math.sin(angle) * v, u, Math.cos(angle) * v)
      temp.multiplyScalar(1.08 + (0.91 * (n % 7)) / 6).add(asteroid.position)
      target.set(0.205 * Math.cos(n), 0.11 * Math.cos(n * 2.083), 0.204 * Math.sin(n)).add(asteroid.position)
      const start = performance.now()
      assert.ok(belt.userData.face.strike(temp, target, hit))
      if (n > 0) {
        castTime += performance.now() - start
        count++
      }
      asteroid.updateMatrixWorld()
      reference.set(temp, target.sub(temp).normalize())
      const expected = reference.intersectObject(core, true)[0]
      assert(expected)
      const delta = hit.point.distanceTo(expected.point)
      worst = Math.max(worst, delta)
      assert(delta < 0.00001, 'contact diverged by ' + delta * 1000 + ' m')
      assert.equal(hit.crystal, !!expected.object.isInstancedMesh)
      assert.ok(hit.normal.dot(reference.ray.direction) < 0)
      assert(Math.abs(hit.normal.length() - 1) < 1e-7)
      if (hit.crystal) {
        if (ore === 2) ice++
        crystals++
      }
      total++
    }
    assert.equal(belt.userData.face.strike(temp, target.copy(temp), hit), false)
  }
}
assert(ice > 0 && crystals > ice)
console.log({ total, crystals, ice, worstMM: worst * 1e6, us: (1000 * castTime) / count })
