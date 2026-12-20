import assert from 'node:assert/strict'
import { tubeSelection, stamp, matching, orderGroup, teamKey } from '../web/tubeselection.js'

const wheels = [6721, 6794, 6751, 6751, 6754]
const template = () => ({
  session: 71,
  sequence: 31,
  hangar: { tubes: wheels.map((model, slot) => ({ slot, model, count: 3 })) },
})
const fired = (a) => Object.assign(a, { flight: 812 + a.slot, mode: 'circle', live: 'slot' + a.slot })
const slots = (v) => v.map((a) => a.slot)
const tags = new Set()
for (let lead = 0; lead < 5; lead++) {
  for (let mask = 0; mask < 32; mask++) {
    const board = template()
    const sel = tubeSelection()
    const a = board.hangar.tubes
    const bind = () => sel.read(board, lead)
    const keep = [lead]
    assert.deepEqual(slots(bind()), keep)
    for (let n = 0; n < 5; n++) {
      if (n !== lead && mask & (1 << n)) {
        assert(sel.toggle(board, lead, n))
        keep.push(n)
      }
    }
    const payload = bind().map(stamp)
    assert.deepEqual(slots(payload), keep)
    assert(payload.every((a) => a.flight === 0))
    tags.add(teamKey(payload))
    sel.issued({ mode: 'tubeLaunch', trade: board.sequence, wings: payload })
    assert.deepEqual(slots(bind()), keep)
    for (const n of keep) fired(a[n])
    board.sequence++
    assert.deepEqual(slots(bind()), keep)
    assert(bind().every((b) => b.flight === 812 + b.slot))
    assert(payload.every((a) => a.flight === 0))
    tags.add(teamKey(bind()))
    for (let n = 0; n < 5; n++) {
      assert.equal(matching(a[lead], a[n]), keep.includes(n))
      if (!keep.includes(n)) {
        assert.equal(sel.toggle(board, lead, n), false)
        assert.deepEqual(slots(bind()), keep)
      }
    }
    for (const n of keep.slice(1)) {
      assert(sel.toggle(board, lead, n))
      assert.deepEqual(
        slots(bind()),
        keep.filter((i) => i !== n),
      )
      sel.selectAll(board, lead)
    }
    for (const scenario of ['session', 'model', 'flight', 'recall', 'slip', 'empty']) {
      const temp = structuredClone(board)
      const last = temp.hangar.tubes[keep.at(-1)]
      if (scenario === 'session') temp.session++
      else if (scenario === 'model') last.model++
      else if (scenario === 'flight') last.flight++
      else if (scenario === 'empty') delete last.live
      else last.mode = scenario
      sel.selectAll(board, lead)
      assert.deepEqual(slots(bind()), keep)
      assert.deepEqual(slots(sel.read(temp, lead)), [lead])
      assert.deepEqual(slots(bind()), [lead])
    }
  }
}
assert.equal(tags.size, 160)
const table = template()
const select = tubeSelection()
const tubes = table.hangar.tubes
tubes[1].rest = 5
tubes[2].count = 0
assert(select.toggle(table, 4, 0, true))
assert.deepEqual(slots(select.read(table, 4)), [4, 0, 3])
assert(select.toggle(table, 4, 4))
assert.deepEqual(slots(select.read(table, 4)), [4])
select.selectAll(table, 4)
assert.deepEqual(slots(select.read(table, 3)), [3])
select.selectAll(table, 4)
select.issued({ mode: 'tubeLaunch', trade: table.sequence, wings: select.read(table, 4).map(stamp) })
table.sequence += 2
tubes.forEach(fired)
assert.deepEqual(slots(select.read(table, 4)), [4])
for (const name of ['Launch', 'Engage', 'Recall', 'Hold', 'Orbit', 'Move', 'Screen', 'Burst', 'Special'])
  assert(orderGroup(name))
for (const name of ['', 'RecallAll', 'All', 'Load', 'Unload', 'lock', 'release', 'move', 'Escort'])
  assert(!orderGroup(name))
console.log('PASS 160 identities, 5 leads, independent flight generations, recall and stale revisions')
