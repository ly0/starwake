// A committed transfer is visible to *other* pilots at the two ends.
// Exercise frame thinning, stale snapshots, poles, and unrelated removals.
import assert from 'node:assert/strict'
import { handoffs, foldWatch } from '../web/foldwatch.js'

const p = { id: 'p', name: '棱镜', kind: 'player', action: 'slip', class: 6, x: 3, y: -4, z: -2 }
const m = { id: 'm', kind: 'player', action: 'idle', x: 0, y: 0, z: 0 }
const sector = { id: 0, orbit: 0 }
const event = { ship: 'p', hull: 6, frame: 411, x: 3, y: -4, z: -2, face: [9000, 0] }
const arrival = { ...event, arriving: true }
const before = { frame: 410, sector, entities: [m, p] }
const after = { frame: 411, sector, lights: [event], entities: [m, { ...p, action: 'cross' }] }
const gate = { ...after, entities: [m, { ...p, action: 'idle' }], lights: [arrival] }
const count = (lhs = before, rhs = after, id = 'm') => handoffs(lhs, rhs, id, 10).length
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-10, [x, y])
for (const [bearing, pitch, dir] of [
  [36000, 0, [0, 0, -1]],
  [9000, 0, [1, 0, 0]],
  [18000, 0, [0, 0, 1]],
  [27000, 0, [-1, 0, 0]],
  [123, 9000, [0, 1, 0]],
  [1, -9000, [0, -1, 0]],
  [4500, 4500, [0.5, Math.SQRT1_2, -0.5]],
]) {
  for (const entering of [false, true]) {
    const seen = entering ? { ...before, entities: [m] } : before
    const one = { ...(entering ? arrival : event), face: [bearing, pitch] }
    for (let skip = 1; skip <= 10; skip++) {
      const scene = { ...(entering ? gate : after), frame: 410 + skip, lights: [one, one] }
      const rows = handoffs(seen, scene, 'm', 10)
      assert.equal(rows.length, skip <= 8 ? 1 : 0)
      if (!rows.length) continue
      const [q] = rows
      near(q.at, 10 - (skip - 1) / 5)
      near(q.until, q.at + 1.54)
      near(q.km, Math.sqrt(29))
      assert.deepEqual(q.anchor, [3, -2, 4])
      near(Math.hypot(...q.axis), 1)
      q.axis.forEach((c, i) => near(c, (entering ? -1 : 1) * dir[i]))
      assert.equal(q.arriving, entering)
    }
  }
}
assert.equal(count(null), 0)
assert.equal(count(before, null), 0)
assert.equal(count(before, after, 'p'), 0)
assert.equal(count(before, gate, 'p'), 0)
assert.equal(count(before, gate), 1)
assert.equal(count(before, after), 1)
assert.equal(count({ ...before, frame: 402 }, after), 1)
assert.equal(count({ ...before, frame: 401 }, after), 0)
assert.equal(count(after, { ...after, frame: 412 }), 0)
assert.equal(count(after, { ...gate, frame: 412 }), 0)
for (const change of [
  { lights: undefined },
  { lights: [] },
  { lights: { length: 3 } },
  { lights: [null] },
  { sector: { id: 7, orbit: 0 } },
  { sector: { id: 0, orbit: 34 } },
  { frame: 410 },
  { frame: 411.2 },
  { entities: [m] },
  { entities: [] },
  { entities: [p] },
  { entities: [m, p] },
  { entities: [m, { ...after.entities[1], docked: true }] },
  { entities: [{ ...m, docked: true }, after.entities[1]] },
  { entities: [{ ...m, action: 'cross' }, after.entities[1]] },
  { entities: [m, { ...after.entities[1], kind: 'ferry' }] },
  { entities: [m, { ...after.entities[1], x: NaN }] },
  { lights: [arrival] },
])
  assert.equal(count(before, { ...after, ...change }), 0, JSON.stringify(change))
for (const change of [
  { ship: 'm' },
  { ship: null },
  { frame: 410 },
  { frame: 412 },
  { frame: 410.5 },
  { hull: 0 },
  { hull: -1 },
  { arriving: 1 },
  { x: NaN },
  { y: 51 },
  { z: -51 },
  { x: 3.02 },
  { face: null },
  { face: [0, 0] },
  { face: [1.2, 0] },
  { face: [36001, 0] },
  { face: [15, 9001] },
  { face: [2, 0, 1] },
])
  assert.equal(
    count(before, { ...after, lights: [{ ...event, ...change }] }),
    0,
    JSON.stringify(change),
  )
assert.equal(count({ ...before, entities: [m] }), 0)
assert.equal(count({ ...before, entities: after.entities }), 0)
assert.equal(count(before, { ...gate, entities: [m, { ...p, x: 7 }] }), 0)
assert.equal(count(before, { ...gate, frame: 412, entities: [m, { ...p, x: 7 }] }), 1)
// Quiet modes keep selection logs, but suppress the flashes and their sound.
const motion = { matches: false }
globalThis.matchMedia = () => motion
globalThis.document = { hidden: false }
const state = { id: 'm', selected: 'p', self: m }
const log = [],
  sounds = []
const watcher = foldWatch(state, { cue: (k) => sounds.push(k) }, (...q) => log.push(q))
watcher.observe(before, after, 10)
watcher.observe(after, { ...after, frame: 412 }, 10.2)
assert.deepEqual(sounds, ['foldOut'])
assert.equal(log.length, 1)
assert.equal(watcher.events().length, 1)
watcher.quiet()
assert.equal(watcher.events()[0].quiet, true)
watcher.observe(after, { ...after, frame: 420 }, 11.7)
assert.equal(watcher.events().length, 0)
watcher.observe(before, gate, 15)
assert.deepEqual(sounds, ['foldOut', 'foldIn'])
for (const [obj, key] of [
  [state, 'saver'],
  [state, 'tactical'],
  [motion, 'matches'],
  [document, 'hidden'],
]) {
  watcher.clear()
  obj[key] = true
  watcher.observe(before, after, 20)
  assert.equal(watcher.events()[0].quiet, true)
  obj[key] = false
}
assert.equal(log.length, 6)
assert.deepEqual(sounds, ['foldOut', 'foldIn'])
console.log(
  'PASS 140 oriented transfer samples, transient flashes, private events, duplicate and reduced motion handling',
)
