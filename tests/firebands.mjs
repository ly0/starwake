import assert from 'node:assert/strict'
import { bandReader, bandName, bandFor, envelope } from '../web/firebands.js'
import { readings, rangeArc, rangeView, workVolume } from '../web/rangeframe.js'
import { tacticalFlights } from '../web/rockettrack.js'
import { centerRange } from '../web/spatial.js'
const near = (x, y) => assert(Math.abs(x - y) < 1e-8, `${x} != ${y}`)
const state = {
  id: 'me',
  self: { class: 156 },
  features: { fireBands: true },
  scene: { sector: { id: 18, orbit: 1 } },
  brief: { career: { equipment: { order: 5 } } },
}
const packets = []
const feed = bandReader((packet) => !!packets.push(packet))
const reply = (serial, patch) => ({
  type: 'fireBands',
  system: 18,
  orbit: 1,
  pilot: 'me',
  hull: 156,
  revision: 5,
  serial,
  target: 'one',
  ...patch,
})
feed.read(state, 'one', 0)
assert.deepEqual(packets, [{ origin: 19, item: 1, value: 156, target: 'one', runId: 1 }])
assert(feed.receive(reply(1), 80))
for (let i = 90; i < 400; i++) assert.equal(feed.read(state, 'one', i)?.serial, 1)
assert.equal(packets.length, 1)
feed.read(state, 'one', 402)
assert.equal(feed.read(state, 'two', 423), null)
assert(!feed.receive(reply(2), 430))
feed.read(state, 'two', 520)
assert(!feed.receive(reply(3), 525))
for (const patch of [
  { system: 19 },
  { orbit: 2 },
  { hull: 157 },
  { pilot: 'somebody' },
  { revision: 4 },
]) {
  const t = packets.length * 500
  feed.read(state, 'one', t)
  assert(!feed.receive(reply(packets.length, patch), t + 20))
  assert.equal(feed.read(state, 'one', t + 40), null)
}
feed.read(state, 'one', 10000)
assert(!feed.receive(reply(packets.length), 11601))
feed.read(state, 'one', 11605)
assert(feed.receive(reply(packets.length, { target: undefined }), 11630))
assert.equal(feed.read(state, 'one', 11650)?.target, undefined)
assert.equal(feed.read(state, 'one', 13600), null)
feed.clear()
assert(!feed.receive(reply(packets.length), 13610))
state.features.fireBands = false
const n = packets.length
feed.read(state, 'one', 16000)
assert.equal(packets.length, n)
const me = { x: 14, y: -37, z: 18, rimM: 1750 }
const target = { id: 'one', kind: 'asteroid', rimM: 600 }
const mining = { kind: 'mine', name: '采集', slot: 1, optimal: 3000, limit: 3000 }
const gun = {
  kind: 'turret',
  name: '主炮',
  slot: 0,
  optimal: 4000,
  falloff: 3000,
  shot: { chance: 0.625 },
}
const bands = [gun, mining]
const report = { target: 'one', mine: 3000, sensor: 9000, bands, gap: 6650 }
const c = readings(me, target, { x: 14, y: -37, z: 27 }, { end: me }, report)
near(c.rim, 2.35)
near(c.range, 6.65)
near(c.stopRange, c.range)
assert.equal(c.footprint, null)
const flat = readings(me, target, { x: 17, y: -33, z: 18 }, null, report)
near(flat.footprint, 5.35)
near(flat.range, 2.65)
assert.equal(workVolume(target, { bands: [gun] }), null)
assert.equal(workVolume({ kind: 'habitat', variant: 5332 }).radius, 1)
assert.equal(workVolume({ kind: 'habitat', variant: 9 }), null)
const sample = { contact: c }
const g = envelope(gun, sample, report)
near(g.radius, 6.35)
near(g.outer, 9.35)
assert.equal(g.note, '预计命中 62.5%')
assert.equal(g.state, '未锁定')
const protectedPort = envelope(gun, sample, { ...report, risk: 'criminal', immune: true })
assert.equal(protectedPort.note, '不可损坏')
assert.equal(protectedPort.risk, '犯罪')
assert(!protectedPort.note.includes('命中'))
assert.equal(envelope({ ...gun, invalid: true }, sample, report).note, '目标不适用')
assert.equal(envelope({ ...gun, offline: true }, sample, report).radius, 0)
assert.equal(envelope(gun, sample, { ...report, target: 'other' }).state, '无测量')
assert.equal(envelope({ ...gun, kind: 'cast', center: true }, sample, report).range, 9)
assert.equal(envelope(mining, sample, report).note, '还差 3.65 km')
const missile = { kind: 'missile', optimal: 2000, limit: 2000, shot: { chance: 1, time: 2.2 } }
assert.equal(envelope(missile, sample, report).note, '预计追及 2.2 s')
assert.equal(
  envelope({ ...missile, shot: { chance: 0 } }, sample, { ...report, gap: 300 }).note,
  '预计无法追及',
)
assert.equal(bandFor(bands, c, 'auto'), mining)
assert.equal(bandFor(bands, c, 'off'), null)
assert.equal(bandFor(bands, c, 'off', 0), gun)
assert.equal(bandFor(bands, c, '1', 0), gun)
assert.equal(bandFor(bands, c, '0', null), gun)
assert.equal(bandName({ ...gun, group: 127 }), '主炮 ×7')
for (let elevation = -90; elevation <= 90; elevation++) {
  const z = (elevation * Math.PI) / 180
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6
    const p = {
      x: me.x + 17 * Math.sin(a) * Math.cos(z),
      y: me.y + 17 * Math.cos(a) * Math.cos(z),
      z: me.z + 17 * Math.sin(z),
    }
    const q = readings(me, target, p)
    const arc = rangeArc(me, q, a, 20)
    near(centerRange(arc[0], p), 0)
    near(arc.at(-1).z, me.z)
    for (const node of arc) near(centerRange(node, me), 17)
  }
}
const launcher = { unit: 7841, kind: 'missile', slot: 1 }
const cycles = [{ target: 'one', id: 7841, launch: 42, slot: 1, left: 19 }]
assert.equal(bandFor([gun, launcher], c, 'auto', null, null, cycles), launcher)
assert.equal(bandFor([gun, launcher], c, '0', null, null, cycles), gun)
const live = {
  unit: 7841,
  ship: 'me',
  mark: 'one',
  from: [14, -37, 21],
  step: [0, 0, 1],
  seq: 42,
  start: 10,
  end: 18,
}
const traffic = {
  id: 'me',
  self: { systems: { runs: cycles } },
  received: 6,
  scene: {
    frame: 12,
    signals: [
      live,
      { ...live, seq: 41 },
      { ...live, seq: 43, ship: 'three', mark: 'me' },
      { ...live, seq: 44, ship: 'two' },
      { ...live, seq: 45, unit: 0 },
      { ...live, seq: 46, start: 14 },
      { ...live, seq: 47, end: 12 },
    ],
  },
}
const sight = { me, ownRim: 1.75, contact: c }
const plots = tacticalFlights(traffic, sight, 6.1)
assert.deepEqual(
  plots.map((p) => [p.seq, p.inbound, p.slot]),
  [
    [43, true, undefined],
    [42, false, 1],
    [41, false, undefined],
  ],
)
near(plots[0].gap, 1.75)
near(plots[1].gap, 4.9)
near(tacticalFlights(traffic, sight, 6.6)[1].gap, 4.4)
assert.equal(tacticalFlights(traffic, { ...sight, contact: null }, 6.1).length, 1)
traffic.scene.frame = 18
assert.equal(tacticalFlights(traffic, sight, 6.1).length, 0)
const v = rangeView()
v.start(15)
v.frame(0.1, 1, true)
v.drag(-15, -1000)
assert(v.frame(0.1, 1, true).pitch < -1.5)
console.log(
  'PASS private feed, stale and wrong-target replies, fire / mining / law, dual rims, 2172 slant arcs',
)
