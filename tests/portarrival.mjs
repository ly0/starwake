import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cradle } from '../web/pier.js'
import { mooringDuration, mooringMotion, guidePulse } from '../web/moorings.js'
import { describeEntry, readEntry, entryClock } from '../web/portarrival.js'

const c = JSON.parse(readFileSync('internal/sim/catalog.json'))
const times = []
for (let id = 0; id <= c.hulls.length; id++) {
  const berth = cradle(id, c)
  const t = mooringDuration(berth.length)
  times.push(t)
  assert(t >= 2.45 && t <= 6.61)
  const start = mooringMotion(berth, 0)
  assert(start.v <= 12.0001 && start.remaining * berth.metres < 0.05 * berth.length)
  const n = 600
  let last = start
  for (let k = 1; k <= n; k++) {
    const x = t * (k / n)
    const q = mooringMotion(berth, x)
    assert(q.v >= -1e-8 && q.v <= last.v + 1e-8)
    assert(q.remaining >= 0 && q.remaining <= last.remaining + 1e-8)
    assert(q.lift >= -1e-8 && q.lift <= last.lift + 1e-8)
    assert(q.lens >= -1e-8 && q.lens <= last.lens + 1e-8)
    const displacement = (last.remaining - q.remaining) * berth.metres
    assert(Math.abs(displacement - ((last.v + q.v) * 0.5 * t) / n) < 0.000002)
    last = q
  }
  assert(last.remaining < 1e-8 && last.v === 0 && last.stage === '' && last.lift < 1e-8)
}
for (let n = 1; n < 16; n += 2) {
  const x = Math.cos((n * Math.PI) / 8)
  assert.equal(guidePulse(0, x), 0)
  assert(guidePulse(1, x) < 1e-8)
  const samples = Array.from({ length: 101 }, (_, i) => guidePulse(i / 100, x))
  assert(Math.max(...samples) >= 0.98 && Math.max(...samples) <= 1.01)
}
const stamp = { frame: 83, gap: 667, speed: 100, final: 667, ticks: 1, citadel: true, automatic: true }
assert.match(
  describeEntry(stamp).line,
  /折航并停靠.*退出折航时距外缘 667 m.*100 m\/s.*圈内接入 0.2 s.*仅折航/,
)
const approach = describeEntry({ ...stamp, gap: 2488, final: 1000, ticks: 342, speed: 36 })
assert.match(approach.line, /2,488 m.*36 m\/s.*自动接近 68.4 s.*1,000 m/)
for (const extra of [{ ticks: 2 }, { gap: 1001 }, { citadel: false }])
  assert(!describeEntry({ ...stamp, ...extra }).line.includes('圈内'))
const s = { portFilm: false },
  before = { docked: false, id: 'a' },
  after = { id: 'a', docked: true, citadel: 2, dockEntry: stamp }
const lines = []
const measured = { ...stamp, automatic: true, alignTicks: 13, warpTicks: 84, ticks: 1 }
const reading = describeEntry(measured)
assert.deepEqual(reading.clock, { total: '19.6 s', ticks: [13,84,1], parts: ['2.6 s','16.8 s','0.2 s'] })
assert.match(reading.line, /全程 19.6 s/)
for(const override of [{ automatic:false }, { alignTicks:0 }, { warpTicks:undefined }, { ticks:0 }, { warpTicks:-1 }])
  assert.equal(entryClock({ ...measured,...override }),null)
const edge = describeEntry({ ...measured, gap: 1000, edgeOutside: true })
assert.equal(edge.phase,'自动接近')
assert.match(edge.line,/略超 1 km/)
const send = (...a) => lines.push(a)
readEntry(s, before, after, send)
s.ownerReady = true
readEntry(s, null, after, send)
readEntry(s, before, { ...after, id: 'b' }, send)
readEntry(s, before, { ...after, dockEntry: undefined }, send)
assert.equal(lines.length, 0)
readEntry(s, before, after, send)
readEntry(s, after, after, send)
assert(s.entryRecord && !s.entryShot && lines.length === 1)
readEntry(s, after, { ...after, class: 152 }, send)
assert(!s.entryRecord && !s.entryShot)
console.log(
  'PASS private receipt, no replay on restore, 8 guide lamps, bounded deceleration and displacement for',
  times.length,
  'hulls',
  Math.min(...times),
  Math.max(...times),
)
