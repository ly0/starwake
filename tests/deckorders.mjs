import assert from 'node:assert/strict'
import { deckOrders } from '../web/deckorders.js'

const sent = [],
  warnings = []
let clock = 0
const q = deckOrders(
  (p) => sent.push(p),
  (s) => warnings.push(s),
  () => clock,
)
const racks = [5356, 5360, 5385].map((mount, i) => ({ slot: i + 1, mount, clip: { stamp: 4 } }))
const seat = (sequence, ok = true, session = 32) =>
  q.receive({ session, post: 49, sequence, racks }, () => ok)
const click = (mode, i, trade = 7) =>
  q.signal({
    mode,
    runId: 32,
    trade,
    ref: 49,
    slot: i,
    item: racks[i - 1]?.mount,
    price: 4,
    value: 0,
    charge: 0,
    target: 'north',
  })
click('halt', 1)
click('load', 2)
seat(7)
assert.equal(sent.length, 1)
seat(8)
assert.equal(sent.length, 2)
assert.equal(sent[1].mode, 'load')
assert.equal(sent[1].trade, 8)
seat(9)
click('once', 1, 9)
assert.equal(click('once', 1, 9), false)
assert.equal(click('scatter', 3, 9), false)
assert.equal(click('ignite', 3, 9), false)
click('repeat', 2, 9)
seat(10, false)
assert.equal(sent.length, 3)
click('once', 1, 10)
click('repeat', 2, 10)
racks[1].clip.stamp = 5
seat(11)
assert.equal(sent.length, 4)
racks[1].clip.stamp = 4
click('repeat', 1, 11)
click('repeat', 2, 11)
click('cease', 0, 11)
seat(12)
assert.equal(sent.at(-1).mode, 'cease')
seat(13)
click('repeat', 1, 13)
click('repeat', 2, 13)
seat(14, true, 33)
assert.equal(sent.length, 7)
click('repeat', 1, 14)
click('repeat', 2, 14)
clock += 2000
seat(15)
assert.equal(sent.length, 8)
click('repeat', 2, 15)
click('once', 1, 15)
click('release', 0, 15)
seat(16)
assert.equal(sent.length, 10)
assert.equal(sent.at(-1).mode, 'release')
assert.ok(warnings.length >= 5)
console.log('PASS tower revision sequencing, revalidation, timeouts, handoff, stop and release')
