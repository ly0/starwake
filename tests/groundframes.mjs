import assert from 'node:assert/strict'
import { groundFrames } from '../web/planetlight.js'

function queue() {
  const callbacks = []
  const clock = groundFrames({
    submitted() {
      return new Promise((resolve, reject) => callbacks.push({ resolve, reject }))
    },
  })
  const send = (t) => {
    if (clock.blocked(t)) return false
    clock.sent(t)
    return true
  }
  return { clock, callbacks, send }
}

// An idle queue never costs an animation frame, even at 144 Hz.
for (const rate of [30, 60, 120, 144]) {
  const { send, callbacks } = queue()
  for (let i = 0; i < rate * 5; i++) {
    assert(send(i / rate))
    callbacks[i].resolve()
    await Promise.resolve()
  }
}

// The cap applies before any queue ages, and callbacks can be delivered
// together. A duplicate timestamp still denotes two distinct submissions.
{
  const { send, callbacks } = queue()
  for (let i = 0; i < 3; i++) assert(send(6))
  assert(!send(6.001))
  callbacks[1].resolve()
  await Promise.resolve()
  assert(send(6.002))
  assert(!send(6.003))
  assert.equal(callbacks.length, 3 + 1)
  for (const signal of callbacks) signal.resolve()
  await Promise.resolve()
  assert(send(6.004))
}

{
  const { send, clock, callbacks } = queue()
  assert(send(0))
  assert(!clock.blocked(0.056 - 0.001))
  assert(clock.blocked(0.056 + 0.001))
  callbacks[0].resolve()
  await Promise.resolve()
  assert(send(0.056 + 0.002))
  assert(clock.blocked(0.056 + 0.003))
  callbacks[1].resolve()
  await Promise.resolve()
  assert(send(0.056 + 0.13 + 0.002))
  assert(!clock.blocked(0.056 + 0.13 + 0.003))
}

// Keep the camera close to the front of the queue on a tour. A late
// completion must not leave the next fresh pair of frames in cooldown.
{
  const { clock, callbacks } = queue()
  const sendMoving = (t) => {
    if (clock.blocked(t, true)) return false
    clock.sent(t)
    return true
  }
  assert(sendMoving(0))
  assert(sendMoving(0.018))
  assert(!sendMoving(0.034))
  assert(!clock.blocked(0.034, false))
  callbacks[1].resolve()
  await Promise.resolve()
  assert(!sendMoving(0.062)) // The oldest submission is still overdue.
  callbacks[0].resolve()
  await Promise.resolve()
  assert(sendMoving(0.066))
  assert(sendMoving(0.083))
  assert(!sendMoving(0.099))
  callbacks[2].resolve()
  await Promise.resolve()
  assert(sendMoving(0.102))
  assert(!sendMoving(0.116))
  assert(sendMoving(3)) // Return from a suspended tab.
  assert(sendMoving(3.017))
  assert(!sendMoving(3.034))
  callbacks[4].resolve()
  await Promise.resolve()
  assert(!sendMoving(3.035)) // An expired signal cannot release a new frame.
}

// A fast display can still submit its third frame while the oldest
// two are fresh. All rates stop at three, even with batched signals.
for (const rate of [90, 120, 144]) {
  const { clock, callbacks } = queue()
  for (let i = 0; i < 3; i++) {
    assert(!clock.blocked(i / rate, true))
    clock.sent(i / rate)
  }
  assert(clock.blocked(3 / rate, true))
  callbacks[0].resolve()
  await Promise.resolve()
  assert(!clock.blocked(3 / rate, true))
  assert(clock.blocked(1 / rate + 0.03, true))
}

// Suspended tabs can resume before old callbacks. Pending notifications
// must stay bounded even when the queue never responds.
{
  const { send, callbacks } = queue()
  assert(send(0))
  assert(!send(0.099))
  assert(send(0.101))
  for (let i = 1; i <= 300; i++) assert(send(i))
  assert.equal(callbacks.length, 6)
  for (const signal of callbacks) signal.resolve()
  await Promise.resolve()
  assert(send(600))
  assert.equal(callbacks.length, 7)
  assert(!send(600.099))
}

// An expired callback cannot release the new frame, even when its time is
// reused. A rejected notification only disables pacing for its own device.
{
  const a = queue()
  const b = queue()
  assert(a.send(7))
  assert(a.send(8))
  assert(a.send(7))
  a.callbacks[0].resolve()
  await Promise.resolve()
  assert(!a.send(7.099))
  assert(b.send(7))
  a.callbacks[1].reject(Error('lost'))
  await Promise.resolve()
  for (let j = 0; j < 60; j++) assert(a.send(7.1 + j / 60))
  assert.equal(a.callbacks.length, 3)
  assert(!b.send(7.099))
}

for (const gpu of [
  {},
  {
    submitted() {
      throw Error('unavailable')
    },
  },
]) {
  const clock = groundFrames(gpu)
  for (let i = 0; i < 240; i++) {
    assert(!clock.blocked(i / 60))
    clock.sent(i / 60)
  }
}
console.log('PASS ground frame queue, delayed signals, tab suspension, and independent devices')
