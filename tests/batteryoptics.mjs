import assert from 'node:assert/strict'
import * as T from 'three'
import products from '../internal/sim/territory.json' with { type: 'json' }
import { battery, batteryOptics, chargeDamage, fitsCharge, missile, ordnance } from '../web/gunstock.js'
import { breakLight } from '../web/breaklight.js'
import { choreography } from '../web/siege/volley.js'
import { broadside } from '../web/broadside.js'
import { leadFlight } from '../web/missilestream.js'
import { chapter, reels, moments, span, V } from '../web/siege/course.js'
import { column, contactTime, emitter, fanSpeed, origin, patrols } from '../web/siege/ships.js'

const scene = new T.Scene()
const guns = broadside(scene)
const camera = new T.PerspectiveCamera(46, 1.67, 0.01, 560)
const from = V(-8, 1, -20),
  to = V(8, 1, -20),
  normal = V(-1)
const layer = (name) => scene.getObjectByName(name)
const count = (name) => layer(name)?.geometry.instanceCount || 0
const rack = products.articles.filter(battery)
const stock = products.articles.filter(ordnance)
const bands = new Set()
const fired = new Set()

// Use actual compatible rounds. A public trajectory and a private combat
// report must agree before the shooter gets a specific material response.
for (const gun of rack) {
  const effect = { 55: 'shard', 74: 'pulse', 1986: 'prism' }[gun.flight.family] || 'tide'
  if (!missile(gun) && !['tideGun', 'gunArty', 'ionRail'].includes(gun.role)) continue
  for (const round of stock.filter((b) => fitsCharge(gun, b))) {
    const run = { slot: 2, id: gun.id, target: 'frigate', charge: round.id, ramp: 7, left: 1 }
    const s = { id: 'carrier', products, self: { systems: { runs: [run] } } }
    const fire = { group: 4, unit: gun.id, charge: round.id }
    const fx = { seq: 531, victim: run.target, source: s.id, effect, parts: [23, 0, 0] }
    const report = { n: 531, peer: run.target, way: 1, hp: fx.parts, fire, effect }
    const value = batteryOptics(s, fx, report)
    for (const diff of [
      { way: -1 },
      { peer: 'pod' },
      { n: 530 },
      { hp: [0, 0, 0] },
      { fire: null },
      { fire: { ...fire, charge: gun.id } },
      { effect: 'miss' },
    ]) {
      assert.equal(batteryOptics(s, fx, { ...report, ...diff }), undefined)
    }
    for (const diff of [{ source: 'other' }, { detached: true }, { parts: [] }, { parts: [0, 0, 0] }]) {
      assert.equal(batteryOptics(s, { ...fx, ...diff }, report), undefined)
    }
    if (missile(gun)) {
      const raw = chargeDamage(round)
      const peak = Math.max(...raw)
      if (peak <= 0 || raw.indexOf(peak) !== raw.lastIndexOf(peak)) {
        assert.equal(value, undefined)
        continue
      }
      assert.deepEqual(value, { band: raw.indexOf(peak) + 1 })
      bands.add(value.band)
    } else if (gun.role === 'tideGun') {
      assert(value.spool > 0 && value.spool < 1)
      for (const diff of [
        { slot: 0 },
        { target: 'new' },
        { charge: 0 },
        { id: 0 },
        { left: 0 },
        { reloading: true },
      ]) {
        s.self.systems.runs = [{ ...run, ...diff }]
        assert.equal(batteryOptics(s, fx, report).spool, 0)
      }
      s.self.systems.runs = [{ ...run, ramp: 100 }]
      assert.equal(batteryOptics(s, fx, report).spool, 1)
    } else assert.deepEqual(value, gun.role === 'ionRail' ? { rail: true } : { artillery: true })
    const key = value.band || gun.role
    if (fired.has(key)) continue
    fired.add(key)
    guns.start(camera, 1)
    const hit = { ...fx, optics: value, amount: 23 }
    if (missile(gun)) guns.hit(hit, to, normal, 4, 0xaabbcc, 0.13, true)
    else guns.fire(hit, from, to, 4, 0xaabbcc, 0.051, 0.13)
    guns.finish(1)
    if (value.band) assert(count('Plasma surfaces') > 0)
    else assert(count('Discharge channels') > 0)
    for (const name of ['Discharge channels', 'Spall front', 'Plasma surfaces']) {
      const tall = count(name)
      if (!tall) continue
      const buf = layer(name).geometry.attributes.origin.data
      assert(tall <= buf.count && buf.array.slice(0, tall * buf.stride).every(Number.isFinite), name)
    }
    guns.start(null, 2)
    guns.finish(2)
    assert.equal(count('Discharge channels') + count('Plasma surfaces') + count('Spall front'), 0)
  }
}
assert.equal(bands.size, 4)
assert.equal(fired.size, 7)

// One fixed, reversible exhibition rack. Test direction of flight, identical
// wakes when entering after the first round, and cooling without an extra body.
const first = { seq: 513, open: 0 },
  head = V()
const frame = (clock, shots, target = to) => {
  guns.start(camera, clock, 'exhibition')
  for (const [i, phase] of shots) {
    const q = { ship: 'carrier', mark: 'frigate', seq: first.seq + i, start: i, end: i + 25 }
    guns.torpedo(q, from, target, phase, true, head, null, first)
  }
  guns.finish(clock)
  return head.clone()
}
// Start after impact with no earlier launch. All the interleaved attributes
// of the one ribbon must match a normal pass, even after recycling a row
// previously used at a different range.
const wake = () => {
  assert(!layer('Rocket bodies')?.visible)
  const { attributes, drawRange, index } = layer('Torpedo exhaust').geometry
  assert(drawRange.count > 0)
  const data = attributes.position.data
  const end = index.getX(drawRange.count - 1) + 1
  const samples = data.array.slice(0, end * data.stride)
  assert(samples.length > 0 && samples.every(Number.isFinite), 'post-impact exhaust')
  return samples
}
frame(7, [[0, 1.05]])
const cold = wake()
frame(4, [[0, 0.47]])
frame(7, [[0, 1.05]])
assert.deepEqual(wake(), cold)
frame(9, [[1, 0.7]], from.clone().add(V(0.25)))
frame(7, [[0, 1.05]])
assert.deepEqual(wake(), cold)

const guide = leadFlight(from, to, first.seq)
assert(guide(V(), 0.47).distanceTo(frame(4, [[0, 0.47]])) < 0.000001)
frame(6, [
  [0, 0.99],
  [3, 0.87],
])
const p = frame(6.1, [
  [0, 1.01],
  [3, 0.89],
])
assert.equal(layer('Rocket bodies').count, 1)
assert(p.distanceTo(frame(1, [[3, 0.89]])) < 0.000001)
frame(2, [[3, 1.03]])
assert.equal(layer('Rocket bodies').count, 0)
assert(layer('Torpedo exhaust').visible)
frame(4, [])
assert(!layer('Torpedo exhaust').visible)
assert.equal(reels.length, 9)
assert.equal(moments.length, reels.length)
for (const [i, [start]] of reels.entries()) {
  assert.equal(chapter(start), i)
  assert.equal(chapter(moments[i]), i)
  assert(moments[i] > start && moments[i] < span)
}
for (const p of column) assert(Math.abs(p.x - origin.x - (contactTime(p) - 55.5) * 42) < 1e-6)
for (const p of patrols) {
  const distance = emitter.x - p.x
  assert(distance > 0 && distance / fanSpeed < 5)
  assert(Math.hypot(emitter.y - p.y, emitter.z - p.z) < (24 * distance) / 57)
}
// Every interceptor can be shedding armour at once. Keep the test camera
// behind the action to count surface leases independently of frustum culling.
const plates = new Set()
const guards = new Map()
const cuts = []
const slab = new T.BoxGeometry(6, 2, 2)
slab.setAttribute(
  'color',
  new T.BufferAttribute(new Float32Array(slab.attributes.position.count * 3).fill(0.48), 3),
)
for (const [i, start] of patrols.entries()) {
  const obj = new T.Group()
  const skin = new T.Group()
  obj.userData.solid = skin
  skin.userData.outerPlate = () => ({
    scale: 1,
    get geometry() {
      cuts.push(i)
      return slab
    },
  })
  skin.userData.borrowOuter = () => {
    assert(!plates.has(i))
    plates.add(i)
    return { release: () => assert(plates.delete(i)) }
  }
  guards.set('guard' + i, {
    obj,
    model: 170,
    side: -1,
    size: 3.47,
    start,
    death: 94 + (emitter.x - start.x) / fanSpeed,
  })
}
const tears = breakLight(scene)
const { play } = choreography(guns, tears, guards)
camera.position.z = -180
camera.updateMatrixWorld()
function armour(t, light = false) {
  guns.start(camera, t, 'siege')
  play(t, camera, 720, light, normal)
  return plates.size
}
assert.equal(armour(97.8), 12)
assert.equal(cuts.length, 1)
assert.equal(armour(97.8), 12)
assert.equal(cuts.length, 1)
for (let i = 1; i < 12; i++) {
  assert.equal(armour(97.8 + i / 60), 12)
  assert.equal(cuts.length, i + 1)
}
assert.equal(new Set(cuts).size, 12)
assert.equal(armour(97.8, true), 0)
assert.equal(cuts.length, 12)
console.log('PASS one hidden hull per advancing frame, paused and lightweight holds')
assert.equal(armour(97.8), 12)
const rear = armour(100.97)
assert(rear > 0 && rear < 12)
assert.equal(armour(101.6), 0)
assert.equal(armour(100.97), rear)
assert.equal(armour(92), 0)
// A direct seek can still require the entire visible formation at once.
camera.position.set(94, 2, 52)
camera.lookAt(94, 2, -6)
camera.updateMatrixWorld()
cuts.length = 0
assert.equal(armour(97.8), 12)
const detached = new Set()
scene.traverseVisible((o) => {
  if (o.geometry?.userData.fracture) detached.add(o.geometry)
})
assert.equal(cuts.length, 12)
assert.equal(detached.size, 12)
let retired = 0
for (const g of detached) g.addEventListener('dispose', () => retired++)
assert.equal(armour(97.8), 12)
assert.equal(cuts.length, 12)
assert.equal(armour(92), 0)
assert.equal(retired, 12)
slab.dispose()
console.log('PASS overlapping interceptor armour, quality changes, rewind and release')
console.log('PASS owner-only battery receipts, four warheads, charge, sabot, rail and reversible salvos')
