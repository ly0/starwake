import assert from 'node:assert/strict'
import { bands, settings, guards, levels, split, distribution } from '../web/damagefeed.js'
import { serviceLeft, shoreReading } from '../web/tether.js'
import { seenDamage, ownDamage } from '../web/bulkheads.js'

for (const value of [null, '', undefined, '[', 'null', 'false', '{}', '[{},0]']) {
  assert.deepEqual(settings(value), settings())
}
const rules = settings()
assert.deepEqual(settings('[{"enabled":false,"level":-20},{"level":228},{"enabled":"false","level":1.1}]'), [
  { enabled: false, level: 1 },
  { enabled: true, level: 99 },
  rules[2],
  rules[3],
])
assert.deepEqual(bands, ['护盾', '装甲', '结构', '电容'])
const v = { class: 0, hull: 250, maxHull: 250, shield: 1000, maxShield: 1000, energy: 100 }
const s = { id: 'pilot', self: v }
const guard = guards()
function check(update, time = 0) {
  Object.assign(v, update)
  return guard.sample(v, levels(s), rules, time).map((t) => t.index)
}
assert.deepEqual(check({}), [])
assert.deepEqual(check({ shield: 254 }), [])
assert.deepEqual(check({ shield: 250 }), [0])
assert.deepEqual(check({ shield: 254 }), [])
assert.deepEqual(check({ shield: 245 }, 5500), [])
assert.deepEqual(check({ shield: 280 }, 5600), [])
assert.deepEqual(check({ shield: 245 }, 5800), [0])
assert.deepEqual(check({ shield: 340 }, 6000), [])
assert.deepEqual(check({ shield: 130 }, 7400), [])
assert.deepEqual(check({ shield: 820, hull: 250, energy: 90 }, 9000), [])
assert.deepEqual(check({ shield: 100, hull: 42, energy: 5 }, 11000), [2, 1, 0, 3])
assert.equal(split(levels(s)).plate, 1)
assert.equal(levels(s).percent[2], 42)
assert.deepEqual(check({ shield: 0, hull: 1, energy: 0 }, 27000), [])
assert.equal(distribution(ownDamage(s), 0).count, 10)
assert.deepEqual(check({ docked: true, hull: 250, shield: 1000, energy: 100 }, 28000), [])
assert.equal(ownDamage(s), null)
assert.deepEqual(check({ docked: false, hull: 20, energy: 1 }, 29000), [])
assert.deepEqual(check({ shield: 100, maxShield: 600 }), [])
assert.deepEqual(check({ hull: 250, energy: 60 }), [])
assert.equal(ownDamage(s), null)
rules[3].level = 70
assert.deepEqual(check({ energy: 59 }), [])
assert.deepEqual(check({ energy: 80 }), [])
rules[3].enabled = false
assert.deepEqual(check({ energy: 5 }, 50000), [])
rules[3].enabled = true
assert.deepEqual(check({ energy: 4 }, 53000), [])
assert.deepEqual(check({ energy: 80 }, 55000), [])
assert.deepEqual(check({ class: 214, hull: 32, energy: 4 }, 60000), [])
assert.deepEqual(check({ hull: 250, energy: 100 }, 70000), [])
guard.reset()
assert.deepEqual(check({ hull: 1, energy: 2 }, 90000), [])
assert.equal(ownDamage({ ...s, scene: { reception: { pilot: {} } } }), null)
assert.equal(ownDamage({ ...s, self: { ...v, optics: { device: 2 } } }), null)
const e = { hp: 110, maxHp: 250, id: 'wing' }
const track = { id: e.id, layers: { max: [1000, 150, 100], left: [20, 30, 80] } }
s.self.sensors = { tracks: [track] }
for (const patch of [
  { docked: true },
  { immortal: true },
  { action: 'cross' },
  { hp: 0 },
  { hp: 250 },
  { flag: 'police' },
]) {
  assert.equal(seenDamage(s, { ...e, ...patch }), null)
}
const locked = seenDamage(s, e)
assert(locked.precise && locked.plate === 0.8 && Math.abs(locked.frame - 0.2) < 1e-6)
for (const change of [
  { left: 3 },
  { waiting: true },
  { id: 'other' },
  { layers: null },
  { layers: { ...track.layers, max: [12, 151, 100] } },
  { layers: { ...track.layers, left: [0, 41, 80] } },
]) {
  v.sensors = { tracks: [{ ...track, ...change }] }
  const rough = seenDamage(s, e)
  assert.deepEqual(rough, { plate: 1 - e.hp / e.maxHp, frame: 0, precise: false })
}
const work = { plate: 128, frame: 53, shield: 112, cell: 1, gear: 111, bay: 77, modules: 2, groups: 3 }
assert.equal(serviceLeft(work), 128)
assert.equal(serviceLeft({ groups: 99, modules: 4, gear: 1 }), 1)
assert.equal(serviceLeft(undefined), 0)
const t = { active: true, repair: true, work, gap: 2400, source: 'quay' }
const sample = {
  self: { tether: t },
  scene: { sampled: 2000 },
  entities: [{ kind: 'habitat', id: 'quay', name: '白鹿天垒' }],
}
assert.equal(shoreReading(sample).range, '约 26 s')
t.gap = 9650
assert(!shoreReading(sample).range.includes('26'))
assert(shoreReading(sample).service.includes('26'))
Object.assign(t, { active: false, repair: false, block: 'weapons', until: 13 })
assert.equal(shoreReading(sample).range, '11 s')
assert.equal(shoreReading(sample).service, '')
sample.self.docked = true
assert.equal(shoreReading(sample), null)
console.log(
  'PASS pilot thresholds, crossing order, hysteresis, reload, sample reset, privacy, concurrent services and edge priority',
)
