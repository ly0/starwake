// Segment tests include tangency. Touching the padded edge counts as
// crossing so a bright endpoint can never sit inside the protected text.
import assert from 'node:assert/strict'
import { crosses, leaderPath, padBox, strokePath } from '../web/leaderpath.js'

const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h })
const r = Object.freeze(rect(10, 20, 8, 16))
for (const [x0, y0, x1, y1, yes] of [
  [0, 0, 40, 0, false],
  [18, 20, 45, 40, true],
  [9, 19, 13, 18, false],
  [0, 1, 20, 21, false],
  [2, 26, 26, 26, true],
  [10, 1, 10, 20, true],
  [6, 6, 6, 64, false],
  [4, 14, 16, 26, true],
  [20, 19, 0, 39, true],
  [10, 36, 10, 36, true],
  [0, 0, 0, 0, false],
  [11, 23, 13, 33, true],
]) {
  const a = { x: x0, y: y0 },
    b = { x: x1, y: y1 }
  assert.equal(crosses(a, b, r), yes)
  assert.equal(crosses(b, a, r), yes)
}
const screen = rect(0, 0, 1180, 800)
const gun = rect(530, 700, 48, 48)
const key = rect(776, 84, 36, 22)
const blocked = (panels) => leaderPath(gun, key, panels, screen.right, screen.bottom)
assert.deepEqual(blocked([screen]), [])
assert.deepEqual(blocked([rect(0, 260, 1180, 80)]), [])
assert.equal(strokePath([]), '')
assert.equal(blocked([]).length, 2)
let routes = 0
for (const width of [900, 1010, 1280, 1366, 1440, 1728, 1920, 2560]) {
  for (const height of [645, 768, 900, 1012, 1230]) {
    for (let side = 0; side < 2; side++) {
      const x = width * 0.56
      const a = Object.freeze(rect(x, height - 128, 46, 46))
      const b = Object.freeze(rect(width - 396 - side * 200, 82, 32, 22))
      const panels = Object.freeze(
        [
          rect(width - 330, 0, 330, height - 201),
          rect(0, 0, 275, 394),
          rect(35, height - 190, 244, 190),
          rect(x + 59, height - 210, 171, 145),
          rect(x - 136, height - 146, 118, 146),
          rect(b.left - 28, 112, 86, 37),
          rect(b.left - 78, 161, 142, 33),
          rect(b.left - 95, 32, 65, 76),
        ].map(Object.freeze),
      )
      const line = leaderPath(a, b, panels, width, height)
      assert.ok(line.length >= 2)
      assert.deepEqual(leaderPath(a, b, panels, width, height), line)
      for (const [i, p] of line.entries()) {
        assert.ok(p.x >= 4 && p.y >= 4 && p.x <= width - 4 && p.y <= height - 4)
        if (i)
          for (const block of [padBox(a, 1), padBox(b, 1), ...panels]) {
            assert(!crosses(line[i - 1], p, block))
          }
      }
      const d = strokePath(line)
      assert.ok(!d.includes('NaN') && d.startsWith('M') && d.includes('L'))
      routes++
    }
  }
}
console.log('PASS visibility, tangency, occlusion and', routes, 'HUD paths')
