import assert from 'node:assert/strict'
import { localProjection } from '../web/localdial.js'
const me = { id: 'pilot', x: -4, y: 3, z: 2 }
const gate = { id: 'gate-1', kind: 'gate', x: -4, y: 3, z: 5 }
const station = { id: 'p', kind: 'station', x: 2, y: 5 }
const state = (entities) => ({
  id: me.id,
  me,
  entities: [me, ...entities],
  self: { action: 'idle' },
})
const c = localProjection(state([gate]))
assert.equal(c.focus.range, 3)
assert.equal(c.focus.service, 2.5)
assert.equal(c.focus.base, 0)
assert(c.focus.y < 0)
assert.equal(c.extent, 30)
assert.equal(localProjection(state([station])).focus.service, 1)
const off = localProjection(
  state([gate, { id: 'far', x: 44, y: 3, z: 2 }, { id: 'a', x: 33, y: 3, z: 2 }]),
)
assert.equal(off.extent, 60)
assert(Math.abs(off.contacts[1].x / off.contacts[2].x - 48 / 37) < 1e-10)
assert.equal(
  localProjection(
    state([
      { ...gate, action: 'cross' },
      { ...me, id: 'docked', docked: true },
    ]),
  ).contacts.length,
  0,
)
let count = 0,
  worst = 0
for (let x = -96; x <= 96; x += 4)
  for (let y = -96; y <= 96; y += 4)
    for (let z = -96; z <= 96; z += 4) {
      const plot = localProjection(state([{ ...gate, x: x + me.x, y: y + me.y, z: z + me.z }]))
      const f = plot.focus
      assert.equal(f.range, Math.hypot(x, y, z))
      assert(f.range <= plot.extent)
      assert(Math.abs(f.x) <= plot.radius + 1e-8)
      assert(Math.abs(f.y) <= plot.radius * plot.k + 1e-8)
      const dx = f.x / plot.px,
        dy = f.base / (plot.px * plot.k),
        dz = (f.base - f.y) / (plot.px * Math.sqrt(1 - plot.k ** 2))
      worst = Math.max(worst, Math.abs(Math.hypot(dx, dy, dz) - f.range))
      count++
    }
assert(worst < 1e-10)
console.log('PASS', count, 'local three-dimensional contacts, maximum range error in km', worst)
