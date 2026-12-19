import assert from 'node:assert/strict'
import { dropAt, placeDial, reconcile } from '../web/lockorder.js'

// A slot may be reused, but a ship which just materialised in it must not
// replace the former contact in a manually formed row.
const ids = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']
const layout = [
  ['beta', 'alpha'],
  ['delta', 'gamma'],
]
assert.deepEqual(reconcile(layout, ['epsilon', 'beta', 'gamma', 'zeta']), [
  ['beta', 'epsilon', 'zeta'],
  ['gamma'],
])
assert.deepEqual(reconcile(layout, ['gamma', 'delta', 'epsilon']), [['delta', 'gamma', 'epsilon']])
assert.deepEqual(reconcile(layout, []), [])
assert.deepEqual(reconcile([], ids), [ids])
let cases = 0
for (let n = 2; n <= ids.length; n++) {
  const field = ids.slice(0, n)
  for (let k = 1; k <= n; k++) {
    const lines = [field.slice(0, k), field.slice(k)].filter((l) => l.length)
    const frame = new Map()
    for (const [j, line] of lines.entries()) {
      for (const [i, id] of line.entries()) {
        const right = 1200 - 135 * i,
          top = 8 + 165 * j
        frame.set(id, { right, left: right - 132, top, bottom: top + 125 + 7 * (i % 3) })
      }
    }
    for (const id of field) {
      for (const [row, line] of lines.entries()) {
        for (const [index, dest] of line.entries()) {
          const pos = frame.get(dest)
          const { next } = dropAt(lines, frame, id, pos.right - 66, pos.top + 66, true)
          assert.deepEqual(next, placeDial(lines, id, row, index))
          assert.deepEqual(next.flat().sort(), field.slice().sort())
          assert.equal(next.filter((l) => l.length).length, next.length)
          assert.deepEqual(
            next.flat().filter((k) => k !== id),
            field.filter((k) => k !== id),
          )
          cases++
        }
      }
      if (lines.length === 1) {
        assert.deepEqual(dropAt(lines, frame, id, 1150, 196, true).next, [
          field.filter((v) => v !== id),
          [id],
        ])
        assert.equal(dropAt(lines, frame, id, 1150, 196, false), undefined)
      }
      assert.equal(dropAt(lines, frame, id, 25, 70, true), undefined)
      assert.equal(dropAt(lines, frame, id, 1100, 595, true), undefined)
      assert.deepEqual(lines.flat(), field)
    }
  }
}
console.log(
  'PASS',
  cases,
  'drops across simultaneous contacts plus loss, channel reuse and cancellation',
)
