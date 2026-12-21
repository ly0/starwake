import assert from 'node:assert/strict'
import { stackMembers, stackOrder, stackPlace, countPlace } from '../web/stacklayout.js'

const point = (id, x, y, d = 1) => ({ e: { id }, x, y, d, inFrame: true, show: true })
const a = point('dock', 340, 300, 6)
const b = { ...point('courier', 420, 330, 4), behind: a, show: false }
const c = { ...point('sentry', 347, 302, 5), important: true }
const d = point('float', 520, 400)
const masked = point('covered', 335, 297)
const edge = { ...point('edge', 344, 302), inFrame: false }
const points = [a, b, c, d, masked, edge]
const hud = [{ left: 5, top: 16, bottom: 360, right: 338 }]
const group = (id, mouse) => stackMembers(points, id, mouse, hud)?.group
assert.equal(group('edge'), undefined)
assert.equal(group('covered'), undefined)
assert.equal(group('float'), undefined)
assert.equal(group('', { x: 388, y: 318 }), undefined)
assert.deepEqual(group('dock'), [a, b, c])
assert.deepEqual(group('', { x: 421, y: 329 }), [a, b])
// Reaching a named glyph can suppress a ship 80 pixels from the icon.
assert.deepEqual(stackOrder(group('dock'), 'dock'), [a, c, b])
assert.deepEqual(stackOrder(group('dock'), 'courier'), [b, c, a])
assert.deepEqual(stackOrder(group('dock'), ''), [c, b, a])
assert.deepEqual(points, [a, b, c, d, masked, edge])

const dense = Array.from({ length: 400 }, (_, i) => point('h' + i, a.x + (i % 11), a.y - (i % 12), i))
assert.equal(stackMembers(dense, 'h0', null, []).group.length, dense.length)
const inside = ({ x, y }, { left, top, width, height }, pad) =>
  x >= left - pad && x <= left + width + pad && y >= top - pad && y <= top + height + pad
let checked = 0
for (const [w, h] of [
  [320, 320],
  [320, 480],
  [844, 390],
  [1280, 720],
  [1680, 990],
]) {
  for (const x of [9, w / 2, w - 10]) {
    for (const y of [8, h / 2, h - 8]) {
      const p = point('dock', x, y)
      for (const touch of [true, false]) {
        const btn = countPlace(p, w, h, [], [p], touch)
        const rect = stackPlace(p, dense, w, h, [], true, touch)
        for (const b of [rect, btn]) {
          assert(b, JSON.stringify({ w, h, x, y, touch }))
          assert(b.left > 0 && b.top > 0 && b.left + b.width <= w && b.top + b.height <= h)
          assert(!inside(p, b, 9))
        }
        assert.equal((rect.height - (touch ? 72 : 60)) % rect.row, 0)
        assert.equal(rect.row, touch ? 44 : 32)
        checked++
      }
    }
  }
}
const blocked = [{ left: 0, right: 960, top: 0, bottom: 720 }]
assert.equal(stackPlace(a, points, 960, 720, blocked, false, false), undefined)
assert(stackPlace(a, points, 960, 720, blocked, true, false))
assert.equal(countPlace(a, 960, 720, blocked, points, false), undefined)
const caption = { left: a.x - 80, right: a.x + 80, top: a.y - 93, bottom: a.y - 17 }
const btn = countPlace(a, 960, 720, [caption], points, false)
assert(btn && (btn.top > caption.bottom || btn.left >= caption.right || btn.left + btn.width <= caption.left))
console.log('PASS contact grouping, exclusion, ordering and placement', checked, 'placements, 400 contacts')
