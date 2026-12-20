// Replay forecast replies separately from the display clock. The browser
// tests render real data. Here small markers stand in for each unchanged
// vertex array so we can cover thousands of turns and nearly tied edges.
import assert from 'node:assert/strict'
import { flightLead, clipQueue } from '../web/flightlead.js'
import { pitch, snapped, levelCount, shift } from '../web/heightfield.js'

const motion = flightLead()
motion.step(100, 200, 0, 250)
assert.deepEqual(motion.ahead(0.12, 70), [100, 200])
motion.step(103, 196, 0.02, 250)
assert.deepEqual(motion.ahead(0.12, 70), [121, 172])
assert.deepEqual(motion.ahead(1, 25), [118, 176])
motion.step(100, 200, 0.02, 250)
assert.deepEqual(motion.ahead(0.12, 70), [82, 224])
for (const dt of [0, 0.04, 1]) {
  motion.step(1100, 200, dt, 100)
  assert.deepEqual(motion.ahead(0.12, 70), [1100, 200])
}
const queue = clipQueue()
assert.throws(() => queue.push({ changes: [] }), /Incomplete/)
let latest = []
let transfers = 0
function snapshot(x, z) {
  const changes = []
  for (let i = 0; i < levelCount; i++) {
    const d = pitch(i),
      u = snapped(x, d),
      v = snapped(z, d),
      previous = latest[i]
    if (u === previous?.x && v === previous?.z) continue
    latest[i] = { x: u, z: v, i }
    changes.push(latest[i])
  }
  assert.ok(changes.length)
  transfers += changes.length
  return { changes }
}
queue.push(snapshot(0, 0))
const opening = queue.take(0, 0)
assert.equal(opening.layers.length, levelCount)
const post = { x: 55, z: 0 }
assert.equal(queue.needed(0, 0, post), true)
assert.equal(queue.needed(59, 0, post), false)
queue.push(snapshot(post.x, post.z))
assert.equal(queue.take(10, 0), undefined)
queue.push(snapshot(99, 0))
assert.equal(queue.take(20, 0), undefined)
assert.equal(queue.take(33, 0).layers[0].x, 64)
assert.equal(queue.take(34, 0), undefined)
// Turn away while the outer ring is waiting. Returning a one-ring
// delta must restore every parent hole, even if a forecast is skipped.
queue.push(snapshot(65, 0))
const back = queue.take(51, 0)
assert.deepEqual(back.layers, latest)
assert.equal(back.layers[1].x, 128)
assert.equal(opening.layers[1].x, 0)
queue.push(snapshot(0, 0))
assert.deepEqual(queue.take(0, 0).layers, opening.layers)
queue.reset()
assert.ok(queue.needed(0, 0))
assert.equal(queue.take(0, 0), undefined)

function track(look) {
  queue.reset()
  latest = []
  queue.push(snapshot(0, 0))
  let view = queue.take(0, 0)
  let peak = 0,
    held = 0,
    transmitted = 0
  const pending = []
  for (let f = 0; f < 2400; f++) {
    const t = (1200 - Math.abs(f - 1200)) / 60
    const x = t * 358,
      z = Math.sin(0.75 * t) * 106
    motion.step(x, z, f ? 1 / 60 : 0, 368)
    while (pending[0]?.due <= f) queue.push(pending.shift().message)
    view = queue.take(x, z) || view
    const { left, right, top, bottom } = view.bounds
    const gap = Math.hypot(Math.max(0, left - x, x - right), Math.max(0, top - z, z - bottom))
    if (gap > 0) held++
    peak = Math.max(peak, gap)
    for (let i = 1; i < levelCount; i++) {
      const a = view.layers[i - 1],
        b = view.layers[i]
      for (const axis of ['x', 'z']) {
        const d = Math.abs(a[axis] - b[axis]) / pitch(i)
        assert.ok(d === 0 || d === shift / 2)
      }
    }
    const [u, v] = motion.ahead(look, 70)
    if (pending.length < 2 && queue.needed(u, v, pending.at(-1))) {
      const due = f + (transmitted++ % 7 === 3 ? 9 : 5)
      pending.push({ x: u, z: v, due, message: snapshot(u, v) })
    }
  }
  return { peak, held, transmitted }
}
const short = track(0.023),
  early = track(0.16)
console.log({ short, early, transfers })
assert.ok(early.held < short.held * 0.15 && early.peak < short.peak * 0.55)
assert.ok(early.transmitted < short.transmitted * 1.2)
