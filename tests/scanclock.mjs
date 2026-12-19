// Numerical limits cover noisy packet timing independently of the display.
import assert from 'node:assert/strict'
import { scanFraction, sweepDuration, readingAt, sampleScan } from '../web/scanclock.js'

const a = { id: 'medic', channel: 2, total: 33, left: 33 }
const tick = (left, extra = {}) => ({ ...a, left, ...extra })
assert.equal(scanFraction(), 0)
assert.equal(scanFraction(a), 0)
assert.equal(scanFraction(tick(37)), 0)
assert.equal(scanFraction(tick(0)), 1)
assert.equal(scanFraction(tick(11, { waiting: true })), 0)
assert.equal(scanFraction(tick(2, { total: 0 })), 0)
const initial = sampleScan(a, null, 1000)
assert.equal(readingAt(initial, 1900), 0)
const partial = sampleScan(tick(22), initial, 1600)
assert.equal(sampleScan(tick(22), partial, 1640), partial)
assert.equal(readingAt(partial, 1599), 0)
assert(Math.abs(readingAt(partial, 1700) - 1 / 6) < 1e-8)
const resumed = sampleScan(tick(19), partial, 1715)
assert.equal(resumed.from, readingAt(partial, 1715))
assert.equal(readingAt(resumed, 9999999), resumed.to)
assert.equal(sampleScan(tick(0), resumed, 1800), null)
assert.equal(sampleScan(tick(4, { waiting: true }), resumed, 1800), null)
assert.equal(sampleScan({ ...a, id: '' }, resumed, 1800), null)
for (const extra of [{ id: 'new' }, { channel: 4 }, { total: 67 }, { left: 31 }]) {
  const snap = sampleScan(tick(9, extra), resumed, 1750)
  assert.equal(snap.from, snap.to)
}
assert.equal(sampleScan(tick(10), resumed, 1790, true).from, scanFraction(tick(10)))
const end = sampleScan(tick(1), resumed, 2580)
assert(readingAt(end, 60000) < 1)
let frames = 0
for (const total of [1, 2, 3, 7, 20, 33, 84, 499, 512]) {
  for (const rate of [24, 30, 60, 90, 144]) {
    let bar,
      time = 0,
      last = 0
    for (let left = total; left >= 1; left--) {
      const t = { ...a, total, left }
      const duration =
        left % 23 === 0 ? 2139 : left % 5 === 1 ? 36 : left % 7 === 0 ? 294 : sweepDuration
      bar = sampleScan(t, bar, time)
      for (let at = time; at < time + duration; at += 1000 / rate) {
        const v = readingAt(bar, at)
        assert(v >= last - 1e-9 && v <= scanFraction(t) + 1e-9 && v < 1)
        last = v
        frames++
      }
      time += duration
    }
  }
}
console.log(
  'PASS',
  frames,
  'scan samples, jitter, missing reports, duplicate, waiting, channel reuse and motion off',
)
