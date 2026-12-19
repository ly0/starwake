import assert from 'node:assert/strict'
import { boxOrders } from '../web/lockbox.js'

// Screen geometry is sampled in the Chrome test. Here the input is a set
// of bracket centres wholly contained in the rectangle.
const points = [
  'own',
  'ally',
  'lost',
  'dock',
  'runner',
  'extra',
  'port',
  'point',
  'rocks',
  'escort',
  'far',
  'jam',
  'waiting',
  'site',
  'node',
]
const entities = points.map((id, distance) => ({ id, kind: 'trader', distance: distance + 0.1 }))
const contact = (id) => entities.find((e) => e.id === id)
Object.assign(contact('lost'), { action: 'cross' })
Object.assign(contact('dock'), { docked: true })
Object.assign(contact('runner'), { kind: 'pirate' })
Object.assign(contact('extra'), { kind: 'warden' })
Object.assign(contact('port'), { kind: 'station' })
Object.assign(contact('rocks'), { kind: 'asteroid' })
Object.assign(contact('escort'), { kind: 'raider', action: 'slip' })
Object.assign(contact('far'), { kind: 'pirate', distance: 63 })
Object.assign(contact('jam'), { kind: 'raider' })
for (const id of ['site', 'node']) contact(id).kind = 'beacon'
const s = {
  id: 'own',
  entities,
  self: {
    class: 8,
    sensors: { tracks: [{ id: 'point' }, {}, { id: 'waiting', left: 9, waiting: true }, {}] },
  },
  scene: {
    tethers: { extra: { source: 'structure' } },
    rift: { objective: { marks: [{ id: 'node', act: 'attack' }] } },
  },
  brief: { channels: 4, stats: { receiver: { range: 25 } } },
  sensorTrack: (id) => s.self.sensors.tracks.find((t) => t.id === id),
}
const all = new Set(points)
const limited = boxOrders(s, all)
assert.deepEqual(limited.targets, ['runner', 'jam'])
assert.deepEqual(limited.rx.slots, [2, 4])
assert.deepEqual(Object.fromEntries(limited.skip), {
  通道已满: 4,
  已锁定: 1,
  扫描中: 1,
  受保护: 1,
  不可锁定: 1,
  超距: 1,
})
assert.deepEqual(boxOrders(s, all, true).targets, ['point', 'waiting'])
s.self.systems = { hull: 8, channels: 14, reach: 99000 }
assert.deepEqual(boxOrders(s, all).targets, ['runner', 'jam', 'node', 'far', 'ally', 'port', 'rocks'])
s.self.waves = { range: 15000, jammed: true, in: [{ effect: 'jammer', id: 'jam' }] }
assert.deepEqual(boxOrders(s, all).targets, ['jam'])
s.self.waves = null
s.self.class = 9
assert.equal(boxOrders(s, all).rx.capacity, 4)
s.self.class = 214
assert.deepEqual(boxOrders(s, all).targets, [])
s.self.class = 8
s.self.sensors.tracks = []
s.scene.rift = null
assert.deepEqual(boxOrders(s, new Set(['site', 'node'])).targets, ['site', 'node'])
console.log('PASS visible box, holes, device limits, jamming, beacon, friendly and active groups')
