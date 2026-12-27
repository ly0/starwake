import assert from 'node:assert/strict'
import * as T from 'three'
import { pilotStation } from '../web/frontseat.js'
import { idleDeck } from '../web/idledeck.js'

function idleHost() {
  const jobs = new Map()
  let number = 0
  return {
    jobs,
    requestIdleCallback(run) {
      const idleHandle = number++
      jobs.set(idleHandle, run)
      return idleHandle
    },
    cancelIdleCallback(idleHandle) {
      assert(jobs.delete(idleHandle))
    },
    run(budget) {
      assert.equal(jobs.size, 1)
      const [[idleHandle, callback]] = jobs
      jobs.delete(idleHandle)
      callback({ timeRemaining: () => budget })
    },
  }
}

function exercise(cancelAt, weather, capable) {
  const host = idleHost()
  const order = []
  const deck = { prepare: () => order.push('panel') }
  const glass = {
    prime() {
      order.push('glass')
      return order.filter((k) => k === 'glass').length > 1
    },
  }
  const idle = idleDeck(deck, weather && glass, capable ? host : {})
  const frame = (rain) => {
    idle.afterFrame(rain)
    idle.afterFrame(rain)
    assert(host.jobs.size <= 1)
  }
  function interrupt() {
    const stale = [...host.jobs.values()]
    const count = order.length
    idle.stop()
    idle.stop()
    assert.equal(host.jobs.size, 0)
    for (const fn of stale) fn({ timeRemaining: () => 16 })
    frame(true)
    assert.equal(host.jobs.size, 0)
    assert.equal(order.length, count)
  }
  frame(true)
  if (!capable) {
    assert.equal(host.jobs.size, 0)
    return interrupt()
  }
  if (cancelAt === 0) return interrupt()
  host.run(0)
  assert.deepEqual(order, [])
  frame(false)
  host.run(4)
  assert.deepEqual(order, [])
  frame(false)
  host.run(9)
  assert.deepEqual(order, ['panel'])
  frame(false)
  assert.equal(host.jobs.size, 0)
  frame(true)
  if (!weather) {
    assert.equal(host.jobs.size, 0)
    return interrupt()
  }
  if (cancelAt === 1) return interrupt()
  frame(false)
  host.run(10)
  assert.deepEqual(order, ['panel'])
  frame(true)
  host.run(3)
  assert.deepEqual(order, ['panel'])
  frame(true)
  host.run(9)
  assert.deepEqual(order, ['panel', 'glass'])
  frame(true)
  if (cancelAt === 2) return interrupt()
  host.run(10)
  assert.deepEqual(order, ['panel', 'glass', 'glass'])
  frame(true)
  assert.equal(host.jobs.size, 0)
  interrupt()
}
for (let i = 0; i < 4; i++) exercise(i, true, true)
exercise(-1, false, true)
exercise(-1, true, false)
console.log('PASS idle cockpit, limited budgets, dry weather, cancellation and fallback')

// Run the real deck builder when an aircraft has spare time, and again
// when the pilot enters before the first callback. One local deck only.

for (const when of ['idle', 'immediate', 'leave', 'dispose']) {
  const craft = { node: new T.Group(), inCabin: { value: false } }
  const panel = pilotStation(craft, 6234000)
  const host = idleHost()
  const task = idleDeck(panel, null, host)
  let canvases = 0
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas')
      canvases++
      return { getContext: () => ({}) }
    },
  }
  try {
    task.afterFrame(false)
    if (when === 'immediate' || when === 'leave') {
      task.stop()
      assert.equal(host.jobs.size, 0)
      assert.equal(canvases, 0)
      if (when === 'leave') {
        panel.dispose()
        assert.equal(craft.node.children.length, 0)
        continue
      }
    } else {
      host.run(10)
      assert.equal(panel.set(), false)
      assert.equal(craft.inCabin.value, false)
      assert.equal(craft.node.children.length, 1)
      assert.equal(craft.node.children[0].visible, false)
    }
    task.stop()
    if (when !== 'dispose') {
      panel.set(true)
      assert.equal(craft.inCabin.value, true)
      assert(craft.node.children[0].visible)
      panel.set(false)
      panel.set(true)
    }
    assert.equal(canvases, 1)
    assert.equal(craft.node.children.length, 1)
    const group = craft.node.children[0]
    const objects = group.children.flatMap((o) => [o.geometry, o.material, o.material.map].filter(Boolean))
    assert.equal(objects.length, 5)
    let freed = 0
    for (const asset of objects) asset.addEventListener('dispose', () => freed++)
    panel.dispose()
    assert.equal(freed, objects.length)
    assert.equal(craft.node.children.length, 0)
  } finally {
    delete globalThis.document
  }
}
console.log('PASS warm or immediate seating, abandoned approach and hidden deck disposal')
