import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { passageTime, receivePassage, passengerPanel } from '../web/portticket.js'
import { readEntry, resetPort, entryPanel } from '../web/portarrival.js'
import { portAt } from '../web/galaxy.js'

// Synthetic XL mooring in White Deer. Timings are server timetable ticks,
// independent of the cost or warp rate of either parked ship.
const way = 170242144
const port = portAt(1, way)
for (const [station, ticks] of [[0, 38], [5, 29], [12, 75], [19, 38], [21, 43]]) {
  const other = portAt(1, station)
  const outward = passageTime({ origin: other + 1, value: port })
  const back = passageTime({ origin: port + 1, value: other })
  assert.equal(outward.ticks, ticks)
  assert.deepEqual(outward, back)
  assert.match(outward.distance, /km|AU/)
}
const tag = '客运验证'
const seat = { hull: 0, from: 1, port, quay: 17, name: '<远港>', ticks: 24, total: 38 }
const source = { id: tag, class: 152, docked: true, shuttle: seat }
const docked = { id: tag, docked: true, citadel: 17, dockName: seat.name }
const state = () => ({
  catalog, ownerReady: true,
  scene: { sector: { id: 1, orbit: way } },
  self: docked,
})
const unexpected = () => assert.fail('unexpected passenger arrival')
for (const podOnly of [false, true]) {
  const s = state()
  const before = { ...source, shuttle: { ...seat, podOnly } }
  const owner = { ...docked, class: podOnly ? 214 : 0 }
  const notes = []
  const saved = (...a) => notes.push(a)
  s.self = before
  assert.match(passengerPanel(s), /&lt;远港&gt;/)
  assert(!passengerPanel(s).includes('<远港>'))
  s.entryRecord = { id: 152 }
  assert.equal(entryPanel(s), '')
  // No final countdown packet is required. Both endpoints must agree.
  readEntry(s, before, owner, unexpected)
  receivePassage(s, before, owner, saved)
  s.self = owner
  assert.equal(notes.length, 1)
  assert.equal(notes[0][1], '客运')
  const text = passengerPanel(s)
  assert.match(text, /客运到站/)
  assert.match(text, /太阳熔炉.*留在白鹿径/)
  assert.match(text, /7\.6 s/)
  assert.match(text, podOnly ? /仅到站 · 当前为太空舱/ : /已登上自有舰/)
  assert.equal(entryPanel(s), '')
  receivePassage(s, owner, owner, unexpected)
  assert.equal(passengerPanel(s), text)
  for (const change of [{ class: 1 }, { docked: false }, { citadel: 18 }, { id: '下个会话' }]) {
    const copy = { ...s }
    receivePassage(copy, owner, { ...owner, ...change }, unexpected)
    assert.equal(passengerPanel(copy), '')
  }
  resetPort(s)
  assert.equal(passengerPanel(s), '')
}
for (const change of [
  { seat: { from: port } }, { seat: { port: port + 1 } }, { seat: { quay: 18 } },
  { seat: { total: 0 } }, { seat: { total: 1.2 } }, { seat: { podOnly: true } },
  { ship: { docked: false } }, { ship: { id: '旁观者' } }, { ship: { shuttle: seat } },
  { ship: { class: 152, citadel: 0 } }, { ship: { dockEntry: {} } },
  { state: { ownerReady: false } }, { state: { scene: null } },
]) {
  const s = { ...state(), ...change.state }
  receivePassage(s, { ...source, shuttle: { ...seat, ...change.seat } }, { ...docked, ...change.ship }, unexpected)
  assert(!s.passengerRecord)
}
const reverse = { ...docked, class: 214, shuttle: { from: port, port: 1, hull: 152, total: 38 } }
const after = { id: tag, class: 152, docked: true }
const home = { ...state(), scene: { sector: { id: 1 } }, self: after }
receivePassage(home, reverse, after, () => {})
assert.match(passengerPanel(home), /出发港 · &lt;远港&gt;/)
assert(!passengerPanel(home).includes('留在'))
console.log('PASS passenger timetable at five stations, both outcomes, stale/foreign samples, changes and reverse transfer')
