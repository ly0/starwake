import assert from 'node:assert/strict'
import { aidLog } from '../web/aidlog.js'
import { localBounds, unobstructed } from '../web/localorbit.js'
const members = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, name: '学员' + i }))
const fleet = { code: '潮线', members }
const a = aidLog()
const send = (id, ref, extra = {}, now = 1300) =>
  a.message(
    fleet,
    { kind: 'shield', id: 'p' + id, ref, code: fleet.code, left: 60000, ...extra },
    now,
    '起始',
  )
const reset = () => a.clear(true)
for (const bad of [
  { id: 'x' },
  { code: 'other' },
  { kind: 'cheat' },
  { ref: 0 },
  { ref: NaN },
  { ref: -2 },
  { ref: 1.1 },
  { left: 0 },
  { left: 60001 },
  { left: '8' },
  { end: 'x' },
  { end: 'expired' },
]) {
  assert.equal(send(0, 1, bad), undefined)
}
assert.equal(a.calls.length, 0)
const m = send(1, 3)
assert.equal(m.first, true)
assert.equal(m.row.until, 61300)
assert.equal(send(0, 2), undefined)
assert.equal(send(2, 3), undefined)
assert.equal(send(1, 3, { kind: 'power' }), undefined)
const heard = send(1, 3, { crew: ['p0', 'p1', 'p0', 'p42', 'p3'] }, 2400)
assert.deepEqual(heard.joined, ['p0', 'p3'])
assert.equal(m.row.until, 61300)
assert.equal(heard.first, false)
assert.deepEqual(send(1, 3, { crew: ['p3'] }).joined, [])
assert.deepEqual(m.row.crew, ['p3'])
a.sync({ ...fleet, members: members.filter((x) => x.id !== 'p3') }, 8000)
assert.deepEqual(m.row.crew, [])
const b = send(1, 4, { kind: 'power', left: 2300 }, 8000)
assert.equal(m.row.end, 'changed')
assert.equal(send(1, 3, { end: 'clear' }), undefined)
assert.equal(a.live.get('p1'), b.row)
a.sync(fleet, 10299)
assert.equal(a.live.size, 1)
a.sync(fleet, 10300)
assert.equal(a.live.size, 0)
assert.equal(b.row.end, 'expired')
assert.equal(send(1, 4, { kind: 'power' }), undefined)
a.clear()
assert.equal(a.calls.length, 0)
assert.equal(send(1, 4), undefined)
reset()
const leave = send(0, 1)
a.sync({ ...fleet, members: members.slice(1) }, 2000)
assert.equal(leave.row.end, 'left')
assert.equal(send(0, 1), undefined)
const quiet = send(1, 2)
send(1, 2, { end: 'unavailable' })
assert.equal(quiet.row.end, 'unavailable')
reset()
const active = members.map((q, i) => send(i, i + 1).row)
for (let i = 13; i <= 512; i++) {
  send(11, i)
  assert.equal(a.live.size, 12)
  assert.equal(a.calls.length, Math.min(48, i))
}
for (let i = 0; i < 11; i++) {
  assert.equal(a.live.get('p' + i), active[i])
  assert(a.calls.includes(active[i]))
}
assert.equal(a.live.get('p11').ref, 512)
a.clear()
assert.equal(a.calls.length, 12)
send(11, 512, { end: 'clear' })
assert.equal(a.live.size, 11)
a.clear()
assert.equal(a.calls.length, 11)
reset()
assert.equal(a.live.size, 0)
assert.equal(a.calls.length, 0)

for (const [w, h] of [
  [390, 844],
  [320, 666],
  [1100, 860],
  [1520, 920],
  [2240, 1024],
]) {
  const bounds = localBounds(w, h)
  const left = w < 600 ? 5 : 70
  const panel = { left, right: left + Math.min(352, w - 15), top: 61, bottom: Math.min(470, h * 0.51) }
  for (const b of [panel, { ...panel, right: bounds.right, left: bounds.right - 314 }]) {
    const frame = unobstructed(bounds, b)
    assert(frame && frame.right > frame.left && frame.bottom > frame.top)
    assert(
      frame.top >= bounds.top &&
        frame.bottom <= bounds.bottom &&
        frame.left >= bounds.left &&
        frame.right <= bounds.right,
    )
    assert(frame.right <= b.left || frame.left >= b.right || frame.top >= b.bottom || frame.bottom <= b.top)
  }
  assert.equal(unobstructed(bounds, { top: 0, right: w, bottom: h, left: 0 }), undefined)
}
console.log(
  'PASS request order, identity, expiry, fleet churn, 512 calls, 12 active ships and paired framing',
)
