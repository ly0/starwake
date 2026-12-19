import { placeContact } from '../web/contactlabels.js'
import assert from 'node:assert/strict'
const boxes = [
  [320, 568],
  [390, 844],
  [900, 610],
  [900, 720],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
]
let n = 0,
  free = 0,
  adjusted = 0,
  blocked = 0
for (const [w, h] of boxes) {
  const bounds = { left: w >= 900 ? 65 : 8, right: w - 9, top: w >= 900 ? 8 : 61, bottom: h - 10 }
  const rect = (x, y, a, b) => ({ left: x, top: y, right: x + a, bottom: y + b })
  const fixed =
    w >= 900
      ? [
          rect(70, 90, 213, 177),
          rect(w - 255, 11, 244, h - 180),
          rect(63, h - 164, 208, 153),
          rect(w / 2 - 150, h - 146, 330, 135),
        ]
      : [rect(9, 94, 130, 36), rect(w - 153, 65, 145, 34), rect(0, h - 131, w, 123)]
  for (let x = 31; x < w - 24; x += 21)
    for (let y = 50; y < h - 36; y += 18)
      for (const selected of [true, false])
        for (const width of [59, 105, 146]) {
          const p = { x, y, selected, flip: x > w * 0.63 },
            height = selected ? 39 : 35
          const r = placeContact(p, width, height, bounds, fixed)
          n++
          if (!r) {
            blocked++
            continue
          }
          free++
          const { rect: b } = r
          assert(
            b.left >= bounds.left &&
              b.right <= bounds.right &&
              b.top >= bounds.top &&
              b.bottom <= bounds.bottom,
          )
          for (const q of fixed)
            assert(
              b.left >= q.right + 6 ||
                b.top >= q.bottom + 6 ||
                b.right <= q.left - 6 ||
                b.bottom <= q.top - 6,
            )
          assert.equal(b.left - x, r.ox)
          assert.equal(b.top - y, r.oy)
          assert(r.d > 0 && r.d <= (selected ? 197 : 138))
          assert.deepEqual(placeContact(p, width, height, bounds, fixed, r.id), r)
          if (r.id) adjusted++
        }
}
assert.equal(
  placeContact({ x: 165, y: 162 }, 100, 30, { left: 10, right: 300, top: 55, bottom: 420 }, [
    { left: 0, right: 310, top: 0, bottom: 430 },
  ]),
  null,
)
assert(adjusted && free > n * 0.75 && blocked)
console.log('PASS caption layout', { n, free, adjusted, blocked })
