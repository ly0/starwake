import assert from 'node:assert/strict'
import * as T from 'three'
import { shipFocus } from '../web/shipfocus.js'
const pass = shipFocus()
const lens = new T.PerspectiveCamera(60, 16 / 9, 0.003, 420)
const h = 1080
const focal = h / 2 / Math.tan(Math.PI / 6)
const actors = new Map()
const watch = (focus, aux, saver = false) => {
  lens.updateProjectionMatrix()
  lens.updateMatrixWorld()
  pass(actors, lens, h, focus, aux, saver)
  return [...actors.values()].filter((a) => a.fine).map((a) => a.id)
}
function add(id, size) {
  const obj = new T.Group()
  const actor = { model: 7, id, fine: false, obj }
  actors.set(id, actor)
  obj.userData.solid = {
    userData: {
      inspect: () => {
        actor.fine = true
      },
      standOff: () => {
        actor.fine = false
      },
    },
  }
  obj.scale.setScalar(0.694)
  obj.position.z = (-0.694 * focal) / size
  return obj
}
const hero = add('hero', 90)
assert.deepEqual(watch(), [])
const depth = (d) => {
  hero.position.z = (-0.694 * focal) / d
}
depth(109)
assert.deepEqual(watch(), ['hero'])
depth(76)
assert.deepEqual(watch(), ['hero'])
depth(73)
assert.deepEqual(watch(), [])
depth(110)
assert.deepEqual(watch(null, null, true), [])
assert.deepEqual(watch('hero', null, true), ['hero'])
hero.visible = false
assert.deepEqual(watch('hero'), [])
hero.visible = true
hero.position.z = 2
assert.deepEqual(watch(), [])
hero.position.z = -3
hero.position.x = -4
assert.deepEqual(watch(), [])
lens.setViewOffset(1920, h, -1200, 0, 1920, h)
assert.deepEqual(watch(), ['hero'])
lens.clearViewOffset()
lens.position.x = -4
assert.deepEqual(watch(), ['hero'])
lens.position.x = 0
hero.position.set(0, 0, -120)
for (let i = 0; i < 127; i++) add(i, 125 + i)
assert.deepEqual(watch(), [121, 122, 123, 124, 125, 126])
assert.deepEqual(watch('hero', 0), ['hero', 0, 123, 124, 125, 126])
assert.deepEqual(watch('hero', 0, true), ['hero', 0])
for (let i = 0; i < 300; i++) {
  lens.setViewOffset(1920, h, -300 + i * 2, 30 - (i % 60), 1920, h)
  const active = watch(i % 127)
  assert.equal(active.length, 6)
  assert.ok(active.includes(i % 127))
}
// A future camera may request at most one new asset per call, without
// displacing the visible actors, their engine state or damage priority.
const ready = new Set()
const active = () => Array.from(actors.values(), (a) => [a.id, a.fine, a.inFocus, a.focusRank])
const old = active()
for (const [id, actor] of actors) {
  actor.obj.userData.solid.userData.prefetch = () => {
    if (ready.has(id)) return false
    ready.add(id)
    return true
  }
}
lens.clearViewOffset()
lens.updateProjectionMatrix()
pass(actors, lens, h, null, null, true, true)
assert.equal(ready.size, 0)
for (let i = 0; i < 8; i++) {
  pass(actors, lens, h, null, null, false, true)
  assert.equal(ready.size, Math.min(i + 1, 6))
  assert.deepEqual(active(), old)
}
console.log(
  'PASS 128 hulls, camera translation, hysteresis, view offset, 300 focus changes, offscreen and low power',
)
