// One percent cruise. The public 10 m cell can stay fixed for several
// ticks. The controlling client must move on every step. Stop and ensure
// cached idle frames do not snap the pilot back onto the coarser grid.
import assert from 'node:assert/strict'
import { universe } from './host.mjs'
import { coastEnd, coastTrace } from '../web/coast.js'
const limits = { left: 12, right: 750, top: 10, bottom: 534 }
const instrument = { left: 400, right: 510, top: 270, bottom: 450 }
const start = { x: 300, y: 200 }
const path = (...points) => coastTrace(start, points, limits, instrument)
const screen = path({ x: 600, y: 100, depth: 2 })
assert.deepEqual(screen.vertices, [{ x: 300, y: 50 }])
assert.equal(screen.clipped, false)
assert.deepEqual(path({ x: 300, y: 1800 }).vertices, [{ x: 300, y: 534 }])
assert.deepEqual(path({ x: 1800, y: 200 }).vertices, [{ x: 750, y: 200 }])
assert.deepEqual(path({ x: 150, y: 0, depth: 0 }).vertices, [{ x: 750, y: 200 }])
assert.deepEqual(path({ x: -400, y: -200, depth: -1 }).vertices, [{ x: 12, y: 200 }])
assert.deepEqual(path({ x: 300, y: 420 }, { x: 580, y: 420 }).vertices, [
  { x: 300, y: 420 },
  { x: 400, y: 420 },
])
assert.deepEqual(path({ x: 460, y: 200 }, { x: 460, y: 300 }).vertices, [
  { x: 460, y: 200 },
  { x: 460, y: 270 },
])
assert.equal(path({ x: 0, y: NaN }), null)
assert.equal(path(start), null)
await universe(async ({ connect, wait }) => {
  const a = await connect('低速试航', { privateFix: true })
  const b = await connect('同航见证', { compact: 's2', privateFix: true })
  const id = a.welcome.id
  assert(a.welcome.features.trim)
  a.send('brief')
  await wait(() => a.brief?.stats?.drive)
  a.send('cruise', { mode: 'along', value: 1, origin: 1, x: 0.6, y: 0, z: 0.8 })
  await wait(() => a.self.helm?.percent === 1)
  const label = a.scene.frame
  const where = (s) => s.entities.find((e) => e.id === id)
  await wait(() => a.scene.frame > label + 18 && b.scene.frame > label + 18)
  let fine = 0,
    repeated = 0
  const pos = (e) => [e.x, e.y, e.z || 0]
  for (let f = label + 1; f <= label + 18; f++) {
    const prior = where(a.history.get(f - 1))
    const current = where(a.history.get(f))
    assert(current.x > prior.x && current.z > prior.z)
    const peer = where(b.history.get(f))
    const last = where(b.history.get(f - 1))
    if (peer.x === last.x && peer.z === last.z) repeated++
    if (peer.x !== current.x || peer.z !== current.z) fine++
    for (const k of ['x', 'z']) {
      assert(Math.abs((peer[k] || 0) - current[k]) <= 0.005001)
      assert(Math.abs(Math.round(100 * (peer[k] || 0)) - 100 * (peer[k] || 0)) < 1e-9)
    }
    assert(!('helm' in peer))
  }
  assert(!b.self.helm)
  assert(fine >= 17 && repeated >= 5)
  a.send('stop')
  await wait(() => a.self.action === 'idle' && a.self.helm?.motion)
  const plan = coastEnd(a.brief.stats.drive, a.me(), a.self.helm.motion)
  await wait(() => a.self.action === 'idle' && !a.self.speed)
  const stationary = a.scene.frame,
    resting = pos(a.me())
  const error = Math.hypot(...resting.map((x, i) => x - [plan.end.x, plan.end.y, plan.end.z][i])) * 1000
  assert(error < 0.01)
  await wait(() => a.scene.frame >= stationary + 6)
  assert.equal(a.self.helm, undefined)
  assert.deepEqual(resting, pos(a.me()))
  assert.deepEqual(pos(where(a.history.get(stationary))), resting)
  console.log('PASS precise helm and viewport clipping', { fine, repeated, resting, errorMetres: error })
})
