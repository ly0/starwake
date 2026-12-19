import { placeContact, fieldBearing, maskedPoint } from '../web/contactlabels.js'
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

// Exercise off-axis projections and rear contacts. The tiny arrow still
// has to point toward the target after the badge moves out from under a
// sidebar or a second badge reserves the closest place.
let placed = 0
for (const [w, h] of boxes) {
  const axis = { x: w * (w >= 900 ? 0.429 : 0.51), y: h * 0.448 }
  const right = w >= 900 ? w - Math.min(358, w * 0.27) : w - 22
  const rail = w >= 1100 && h >= 680
  const panels =
    w >= 900
      ? [
          { left: right + 12, right: w - 8, top: 10, bottom: h * 0.84 },
          { left: 70, right: rail ? 327 : 236, top: 88, bottom: h * (rail ? 0.56 : 0.32) },
          { left: w * 0.37, right: right - 5, top: 4, bottom: h * 0.163 },
          { left: w * 0.32, right: w * 0.66, top: h * 0.82, bottom: h },
        ]
      : [{ left: 18, right: w - 18, top: h * 0.72, bottom: h }]
  if (rail) panels.push({ left: 70, right: 309, top: h * 0.55, bottom: h * 0.71 })
  for (let degree = 0; degree < 360; degree++) {
    const angle = (degree * Math.PI) / 180
    const goal = { x: Math.cos(angle), y: Math.sin(angle) }
    for (const back of [false, true]) {
      const s = back ? -5000 : 5000
      const point = Object.freeze({ x: axis.x + s * goal.x, y: axis.y + s * goal.y, back })
      const p = fieldBearing(point, axis, w, h, right, panels, [])
      assert(p, [w, h, degree, back].join(' '))
      assert(Math.abs(Math.sin(p.direction) - goal.y) < 1e-8)
      assert(Math.abs(Math.cos(p.direction) - goal.x) < 1e-8)
      assert(p.x >= 24 && p.x <= right - 24 && p.y >= 24 && p.y <= h - 24)
      assert(!maskedPoint(p.x, p.y, panels, 24))
      placed++
      if (rail) {
        const other = fieldBearing(point, axis, w, h, right, panels, [p])
        assert(other, [w, h, degree, back, 'adjacent'].join(' '))
        assert.equal(other.direction, p.direction)
        assert(Math.hypot(p.x - other.x, p.y - other.y) >= 44)
        assert(!maskedPoint(other.x, other.y, panels, 24))
        placed++
      }
    }
  }
}
console.log('PASS directions and adjacent bearings', placed)
