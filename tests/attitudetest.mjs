import assert from 'node:assert/strict'
import { Quaternion, Vector3, Euler, Group } from 'three'
import { readFileSync } from 'node:fs'
import { banking, attitudeRate } from '../web/banking.js'
import { trimJets, bodyDemand } from '../web/trimjets.js'
import { resolveDrive } from '../web/propulsion.js'
const { hulls, modules, npcHulls } = JSON.parse(readFileSync('internal/sim/catalog.json'))
const pi = Math.PI
let trials = 0
const reverse = []
for (const [id, h] of hulls.entries()) {
  const fit = (slots) => resolveDrive(h.drive, h.speed, slots, modules, [])
  const free = fit([]),
    armour = fit([5]),
    fin = fit([17])
  assert(attitudeRate(free) > attitudeRate(armour))
  assert(attitudeRate(free) < attitudeRate(fin))
  assert(attitudeRate(free) > attitudeRate(free, true))
  for (const d of [free, armour, fin])
    for (const hot of [false, true]) {
      const omega = attitudeRate(d, hot)
      // Closed-form step residual is (1 + omega*t)*exp(-omega*t).
      // Check the first sample within 5 degrees independently at each Hz.
      const residual = (t) => (1 + omega * t) * Math.exp(-omega * t)
      assert(Number.isFinite(omega) && omega > 0)
      for (const hz of [10, 24, 30, 60, 90, 120, 240]) {
        const rig = banking(),
          dt = 1 / hz
        let y = 0,
          arrived = 0
        for (let i = 1; i <= Math.ceil((7 / omega) * hz); i++) {
          const a = rig.step(y, 0, pi, 0, d, hot, dt)
          const scaled = (omega * i) / hz
          assert(Math.abs(a.yaw - pi * (1 - (1 + scaled) * Math.exp(-scaled))) < 2e-11)
          assert(a.yaw >= y - 1e-12)
          assert(Math.abs(a.bank) <= 0.54)
          y = a.yaw
          if (!arrived && pi - y <= pi / 36) arrived = i / hz
        }
        assert(arrived > 0 && arrived <= (id < 8 ? 4 : 16))
        assert(residual(arrived) <= 1 / 36 + 1e-12)
        assert(residual(arrived - dt) > 1 / 36 - 1e-12)
        if (!hot && d === free && hz === 240) reverse.push([h.name, arrived.toFixed(2)])
        rig.reset()
        assert(rig.step(0, 0, pi, pi / 2, d, hot, dt).yaw === 0)
        rig.reset()
        const wrap = rig.step(pi - 0.03, 0, -pi + 0.02, 0, d, hot, dt)
        assert(wrap.yaw > pi - 0.03 && wrap.yaw < pi + 0.02)
        trials++
      }
    }
}
const out = new Vector3(),
  inv = new Quaternion()
for (let i = 0; i < 512; i++) {
  const rotation = new Quaternion().setFromEuler(new Euler(i * 0.339, i * 0.781, i * 0.333, 'YZX'))
  for (const dir of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
    [0, -1, 0],
    [5, 4, 3],
  ]) {
    const expected = new Vector3(...dir).normalize()
    const w = expected.clone().applyQuaternion(rotation)
    bodyDemand(out, rotation, [w.x, -w.z, w.y], 0.7, inv)
    assert(out.distanceTo(expected.multiplyScalar(0.7)) < 1e-12)
  }
}
const parent = new Group()
let prepared = 0
const jets = trimJets(parent, parent, 1, (mesh) => {
  prepared++
  assert.equal(mesh, parent.children[1])
  assert(mesh.geometry.attributes.exhaust.count > 0 && !mesh.visible)
})
const fleetSize = hulls.length + npcHulls.length
for (let i = 0; i < fleetSize; i++) {
  for (const command of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, -1],
    [0, 0, 1],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 0],
  ]) {
    let power
    for (let n = 0; n < 50; n++) power = jets.step(i, command, 1, n / 60, 1 / 60, false)
    assert(Math.abs(power - Math.max(0, command[0])) < 1e-5)
    const plume = parent.children[1]
    const level = plume.material.uniforms.force.value
    let fired = 0
    const axes = plume.geometry.attributes.exhaust
    for (let n = 0; n < axes.count; n += 8)
      if (new Vector3().fromBufferAttribute(axes, n).dot(level) < -0.01) fired++
    assert.equal(fired, command[0] < 0 || command[1] || command[2] ? 2 : 0)
    assert.equal(plume.visible, fired > 0)
  }
}
assert.equal(prepared, 1)
const frame = new Group()
const art = new Group()
art.scale.setScalar(0.1)
frame.add(art)
const companion = trimJets(frame, frame, art.scale.x)
companion.step(10, [-1, 0, 0], 1, 2, 1, false)
art.clear()
assert.equal(frame.children.length, 3)
assert(frame.children[2].visible)
assert.equal(frame.children[2].scale.x, 0.1)
companion.dispose()
assert.deepEqual(frame.children, [art])
const times = reverse.map(([, sec]) => Number(sec))
assert(Math.max(...times) > 10)
assert.equal(trials, hulls.length * 42)
console.log('turn response within 5 degrees, seconds', Math.min(...times), Math.max(...times))
console.log('PASS', trials, 'attitude runs, 3584 vector transforms,', fleetSize, 'complete jet sets')
