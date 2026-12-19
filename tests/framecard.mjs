import assert from 'node:assert/strict'
import { locateCard, leaderStart } from '../web/arrivalcard.js'

// A narrow clear zone just below the ship is not on the first ring of
// candidates. The card must miss both the frame and fixed HUD controls.
const bounds = { left: 10, top: 12, right: 378, bottom: 829 }
const frame = { left: 105, right: 259, top: 92, bottom: 394 }
const hull = { left: 130, right: 263, top: 402, bottom: 483 }
const p = { x: 189, y: 237 }
const hud = [
  { left: 0, top: 0, right: 390, bottom: 88 },
  { left: 0, right: 390, top: 636, bottom: 844 },
]
const size = { width: 161, height: 113 }
let prior = -1
let min = Infinity,
  max = 0
for (let j = 0; j < 256; j++) {
  const shift = 1.25 * Math.sin(j * 0.023)
  const spot = { ...p, x: p.x + shift }
  const best = locateCard(bounds, hud, size, spot, 66, prior, hull, frame)
  assert.equal(best.grade, 0)
  assert(best.y > hull.bottom && best.y + size.height < hud[1].top)
  min = Math.min(min, best.x)
  max = Math.max(max, best.x)
  prior = best.index
}
assert(max - min < 4)
const line = leaderStart(p, 365, p.y, 53, frame, hull)
assert(line[0] > frame.right && line[0] < 365 && line[1] === p.y)
assert.equal(leaderStart(p, 190, 509, 53, frame, hull), null)
assert.equal(leaderStart(p, 189, 510, 53, frame, hull), null)
assert.equal(leaderStart(p, 95, p.y, 53, frame, hull)[1], p.y)
assert.equal(leaderStart(p, p.x + 3, p.y, 53, frame, hull), null)
assert.equal(leaderStart(p, 190, 301, 25, frame, hull), null)
const full = { left: 0, top: 0, right: 390, bottom: 860 }
assert.equal(locateCard(bounds, hud, size, p, 80, prior, hull, full).penalty, 0)
assert.equal(locateCard(bounds, hud, { ...size, width: 500 }, p, 80), null)
console.log('PASS measured gantry, clear strip and stowed leader over the hull')
