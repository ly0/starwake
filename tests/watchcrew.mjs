// Exercise the packed production kit and the same transforms sampled by
// the colour and shadow passes. All positions and tolerances are metres.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { watchEquipment } from '../web/watchfloor.js'
import { watchCrew } from '../web/watchcrew.js'
import { watchPlan } from '../web/galleryframe.js'
import { finishPixels } from '../web/bridgefinish.js'
import { bridgeOcclusion, bridgePartsFrom } from '../web/bridgeinlay.js'

const stockFile = async (name) => {
  const b = await readFile(new URL('../web/media/' + name + '.bin', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const stock = await stockFile('watchfloor')
const kit = watchEquipment(stock)
assert.throws(() => watchEquipment(stock.slice(0, -2)))
for (const [name, part] of kit) {
  const { index, code } = part
  const joints = new Set()
  for (let i = 0; i < index.length; i += 3) {
    const tag = code[2 * index[i] + 1]
    assert(tag < 1024 && (tag & 31) < 19)
    assert.equal(tag, code[2 * index[i + 1] + 1])
    assert.equal(tag, code[2 * index[i + 2] + 1])
    joints.add(tag & 31)
  }
  if (name.endsWith('Far')) {
    assert(index.length < kit.get(name.slice(0, -3)).index.length * 0.38)
  }
  if (['operator', 'officer'].includes(name)) {
    assert(index.length > 30000)
    assert.equal(joints.has(4), name === 'officer')
    for (const n of [1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) assert(joints.has(n))
  } else if (/^(headset|comms)/.test(name)) assert.deepEqual([...joints], [3])
}
const packed = await stockFile('bridgefinish')
const pixels = await finishPixels(packed)
const span = 256 * 256 * 4
assert.equal(pixels.length, 6 * span)
const samples = new Set()
for (let k = 0; k < 6; k++) {
  const channels = [0, 1, 2, 3].map(() => new Set())
  for (let i = 0; i < span; i++) channels[i % 4].add(pixels[i + k * span])
  assert(channels.every((colors) => colors.size > 6))
  samples.add(pixels.slice(k * span, k * span + 64).join(','))
}
assert.equal(samples.size, 6)
await assert.rejects(finishPixels(packed.slice(0, 18)))
const broken = packed.slice(0)
new Uint8Array(broken)[6] = 3
await assert.rejects(finishPixels(broken))
const podium = await bridgeOcclusion(await stockFile('bridgepodium'))
assert.equal(podium.image.width, 4096)
podium.dispose()
const inlay = await stockFile('bridgeinlay')
for (const wide of [true, false]) {
  const [solid, lights] = bridgePartsFrom(inlay, wide)
  assert(solid.index.count / 3 > 70000)
  assert(lights.index.count > 2000)
  solid.dispose()
  lights.dispose()
}
console.log('PASS Blender bridge kit, distinct finishes, podium occlusion and distant geometry')

const v = (x, y, z) => new T.Vector3(x, y, z)
const plan = watchPlan(5)
const { people, poses, update, dispose } = watchCrew(plan.stations)
const data = poses.image.data
assert.equal(people.filter((o) => o.officer).length, 43)
assert.equal(people.filter((o) => !o.officer).length, 51)
assert.equal(people.filter((o) => o.aisle).length, 2)
assert.equal(people.filter((o) => o.route).length, 1)
assert(people.filter((o) => o.partner).length > 0)
assert.equal(poses.image.width, 38)
assert.equal(poses.image.height, 94)
for (const tier of [1, 2, 3, 4, 5]) {
  const { wells, tubes } = watchPlan(tier)
  assert(tubes.length > 300 && tubes.every((m) => m.placement.elements.every(Number.isFinite)))
  assert(wells.length >= 4 && wells.length <= 6)
  assert(wells.every((w) => w.reach > 0 && w.y > w.y - w.reach))
}
function transform(row, k, pt) {
  const i = (poses.image.width * row + 2 * k) * 4
  return pt.applyQuaternion(new T.Quaternion().fromArray(data, i)).add(v().fromArray(data, i + 4))
}
const state = {
  id: 43,
  self: { shield: 800 },
  scene: { frame: 0, siege: { order: 'siege', wave: 1, ordered: 8 }, signals: [] },
}
const last = new Map()
let steps = 0,
  minX = Infinity,
  maxX = -Infinity,
  minTap = Infinity,
  keys = Infinity
let grip = 0,
  slip = 0,
  radio = Infinity,
  contact = 0
for (let frame = 0; frame < 1400; frame++) {
  const t = frame / 50
  state.scene.frame = Math.floor(t * 5)
  if (frame === 400) state.self.shield -= 12
  if (frame === 700) state.scene.siege.ordered++
  update(state, t)
  for (const { row, officer, near, aisle, route } of people) {
    if (!near) continue
    const move = (k, pt) => transform(row, k, pt)
    const y = officer ? 1.02 : 0.551
    const close = (a, b, p) => assert(move(a, p.clone()).distanceTo(move(b, p)) < 0.00001)
    const pad = (pt) => pt.applyAxisAngle(v(1, 0, 0), -0.9).add(v(0, y + 0.34, -0.52))
    assert(move(3, v()).distanceTo(move(2, v(0, y + 0.542, -0.055))) < 0.00001)
    if (officer) {
      const hand = move(7, v(-0.227, y + 0.28, -0.367))
      grip = Math.max(grip, move(4, pad(v(-0.24, -0.13, 0))).distanceTo(hand))
    }
    if (route) {
      const location = move(1, v(0, y, 0))
      const x = location.x * people[row].cosine + location.z * people[row].sine
      minX = Math.min(x, minX)
      maxX = Math.max(x, maxX)
    }
    for (const s of [-1, 1]) {
      const k = s < 0 ? 5 : 12
      const wrist = v(s * 0.227, y + 0.28, -0.367)
      close(2, k, v(s * 0.208, y + 0.458, -0.047))
      close(k, k + 1, v(s * 0.267, y + 0.198, -0.114))
      close(k + 1, k + 2, wrist.clone())
      close(k + 2, k + 3, wrist.clone().add(v(0, 0, -0.084)))
      close(1, k + 4, v(s * 0.095, y - 0.02, 0))
      close(k + 4, k + 5, officer ? v(s * 0.124, 0.533, -0.05) : v(s * 0.135, 0.444, -0.356))
      const ankle = officer ? v(s * 0.157, 0.102, s * 0.073) : v(s * 0.14, 0.102, -0.46)
      close(k + 5, k + 6, ankle.clone())
      const shoe = move(k + 6, ankle)
      assert(shoe.y >= 0.10199 && shoe.y < 0.193)
      if (aisle || route) {
        const ref = row * 2 + s,
          prev = last.get(ref)
        if (prev && prev.y <= 0.10201 && shoe.y <= 0.10201) {
          slip = Math.max(slip, prev.distanceTo(shoe))
          contact++
        }
        if (shoe.y > 0.151) steps++
        last.set(ref, shoe)
      }
      const tip = move(k + 3, wrist.clone().add(v(-0.0085, -0.014, -0.162)))
      if (!officer && tip.z < -0.419) keys = Math.min(keys, tip.y)
      if (s < 0) continue
      const hand = move(k + 3, wrist.add(v(0, 0, -0.133)))
      radio = Math.min(radio, hand.distanceTo(move(3, v(officer ? 0.14 : 0.154, 0.135, -0.004))))
      if (officer) {
        const q = new T.Quaternion().fromArray(data, 4 * (row * 38 + 8))
        const screen = tip
          .sub(move(4, pad(v())))
          .applyQuaternion(q.invert())
          .applyAxisAngle(v(1, 0, 0), 0.9)
        if (Math.abs(screen.x) < 0.19 && Math.abs(screen.y) < 0.108) minTap = Math.min(minTap, screen.z)
      }
    }
  }
}
assert(steps > 100 && contact > 1000 && slip < 0.0001)
assert(grip < 0.00001 && radio < 0.0005)
assert(keys > 0.826 && keys < 0.833)
assert(minTap > 0.0259 && minTap < 0.0261)
assert(maxX - minX > 2.2 && maxX - minX < 2.5)
assert(data.every(Number.isFinite))
console.log(
  'PASS 94 crew, 1400 poses, joint continuity, tablet contact, keys, headset, planted feet and gallery patrol',
)

const step = (frame, action = true) => {
  state.scene.frame = frame
  const now = frame * 0.2
  const w = update(state, now)
  const energy = update(state, now + 0.33)
  assert.equal(energy > 0, action)
  assert(Number.isFinite(w))
}
step(160, false)
state.scene.signals = [{ start: 164, unit: 8324, ship: 27, mark: 43 }]
step(164, false) // An inbound projectile alone cannot trigger a departure.
state.scene.signals = [{ start: 170, unit: 8324, ship: 43 }]
step(170)
step(186, false)
state.scene.siege.ordered++
step(190)
state.self.shield--
step(208)
state.scene.siege.wave++
step(222)
state.scene.signals = [{ start: 1, unit: 8324, ship: 43 }]
step(2, false) // Replay reset.
state.saver = true
update(state, 1)
const version = poses.version
update(state, 1.03)
assert.equal(poses.version, version)
update(state, 1.1)
assert(poses.version > version)
update(state, 1.2, true)
const held = data.slice()
state.scene.siege.ordered++
state.self.shield -= 20
state.scene.frame++
assert.equal(update(state, 5.14, true), 0)
assert.deepEqual(data, held)
update(state, 5.31, false)
assert.notDeepEqual(data, held)
let clean = 0
poses.addEventListener('dispose', () => clean++)
dispose()
assert.equal(clean, 1)
console.log('PASS order, salvo, hit, wave, reset, reduced motion, saver and crew release')
