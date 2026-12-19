// The sign of a gate normal matters. Reproduce the installation hierarchy
// and compare the actual local field axis to the kilometre chord directly.
import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, KM_UNIT } from '../web/galaxy.js'
import { linkAxis, mountGate } from '../web/gateaxis.js'
import { axisLight } from '../web/axislight.js'
import { relayPulse } from '../web/gateevents.js'
import { archAngles, objectScale } from '../web/proportions.js'
import { jumpRange } from '../web/fastest.js'

const canvas = { dataset: {} }
const effect = axisLight(canvas)
const root = new T.Group(),
  assembly = new T.Group(),
  camera = new T.PerspectiveCamera()
const wave = new T.Vector3(-1, -1, 0)
const disk = new T.Mesh(
  undefined,
  new T.ShaderMaterial({
    uniforms: {
      tone: { value: new T.Color(0xdeb882) },
      wave: { value: wave },
      flux: { value: 0.35 },
    },
  }),
)
root.add(assembly)
assembly.scale.setScalar(0.001)
assembly.add(disk)
disk.rotation.x = Math.PI / 2
let lamps = 0,
  worst = 0,
  extent = 0
const chord = new T.Vector3(),
  actual = new T.Vector3(),
  scale = new T.Vector3()
const tiers = new Set()
for (const a of stars) {
  for (const way of a.gates) {
    const link = linkAxis(a.id, way),
      { tier } = link
    const b = stars[link.dest],
      from = a.ways[way],
      to = b.ways[link.back]
    root.scale.setScalar(objectScale({ kind: 'gate' }, tier))
    root.position.set(-7.8, 0, -10.4)
    assembly.rotation.set(...archAngles(tier), 'XYZ')
    mountGate(root, link)
    disk.getWorldDirection(actual)
    chord
      .set(
        (b.x - a.x) * KM_UNIT + to[0] - from[0],
        (b.z - a.z) * KM_UNIT + to[6] - from[6],
        (b.y - a.y) * KM_UNIT + to[1] - from[1],
      )
      .normalize()
    worst = Math.max(worst, actual.distanceTo(chord))
    assert.ok(worst < 2e-12)
    disk.getWorldScale(scale)
    disk.localToWorld(camera.position.set(7.8 / scale.x, 0, 0))
    effect.draw(5, disk, camera)
    assert.equal(canvas.dataset.axisLight, 'true')
    assert.equal(disk.children.length, 1)
    const plasma = disk.children[0]
    const p = plasma.material.uniforms
    assert.equal(p.wave.value, wave)
    assert.equal(p.strength.value, 1)
    const z = p.extent.value * scale.z
    assert(Math.abs(z - (jumpRange - 0.09)) < 1e-9)
    if (!tiers.has(tier)) {
      tiers.add(tier)
      // Bound both sheets at every axial mesh section. A triangle between
      // these vertices remains in the same convex ball.
      for (const u of new Set(
        Array.from(plasma.geometry.attributes.position.array).filter((_, i) => i % 3 === 1),
      )) {
        const r =
          603 *
          scale.x *
          (0.062 +
            0.938 * Math.pow(1 - u, 1.34) +
            Math.sin(Math.PI * u) * (0.024 + (0.019 + 0.013) * 1.35) +
            0.000001)
        extent = Math.max(extent, Math.hypot(r, z * u))
      }
      assert(extent < jumpRange)
      assert.equal(relayPulse(5, wave, null, [{ at: 4.9 }]), 1)
      assert(wave.x > 0 && wave.y === -1)
      assert.equal(relayPulse(5, wave, null, [{ at: 4.9, arriving: true }]), 2)
      assert(wave.y > 0 && wave.x === -1)
      assert.equal(relayPulse(5, wave, null, [{ at: 4.9, arriving: true }, { at: 4.6 }]), 3)
      assert(wave.y > 0 && wave.x > wave.y)
      assert.equal(relayPulse(5, wave, null, [{ at: 3.9 }, { at: 4.9, quiet: true }]), 0)
      for (const d of [2.49, 48.01]) {
        disk.localToWorld(camera.position.set(d / scale.x, 0, 0))
        effect.draw(6, disk, camera)
        assert(!plasma.parent)
      }
    }
    disk.localToWorld(camera.position.set(0, 0, 7.8 / scale.z))
    effect.draw(7, disk, camera)
    assert(!plasma.parent)
    assert.equal(canvas.dataset.axisLight, undefined)
    lamps++
  }
}
assert.equal(tiers.size, 3)
assert.equal(lamps, 11088)
console.log('PASS signed transfer axes and side curtains within the activation sphere', {
  lamps,
  worst,
  extent,
})
