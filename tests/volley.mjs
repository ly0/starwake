import assert from 'node:assert/strict'
import { volleys, shortReason } from '../web/volley.js'

const base = { peer: 'h', frame: 278, orbit: 0, system: 0, way: 1 }
const shot = (effect, hp = [0, 0, 0], more = {}) =>
  Object.freeze({ ...base, effect, hp: Object.freeze(hp), ...more })
const rows = Object.freeze([
  shot('pulse', [6, 3, 0]),
  shot('prism', [0, 2, 1]),
  shot('miss'),
  shot('miss'),
  shot('link', [12, 0, 0]),
  shot('limit', undefined, { way: -1 }),
  shot('pulse', [2, 0, 0], { orbit: 3 }),
  shot('link', [0, 0, 5], { way: 0 }),
  shot('miss', undefined, { system: 8 }),
  shot('pulse', [4, 0, 0], { frame: 279 }),
  shot('link', [2, 0, 0], { peer: 'x' }),
])
const [first, deny, orbit, self, system, next, other] = volleys(rows)
assert.deepEqual(volleys([]), [])
assert.deepEqual(first.rows, rows.slice(0, 5))
assert.equal(first.loss, 12)
assert.equal(first.repair, 12)
assert.equal(first.blocked, 2)
assert.equal(shortReason(first), '未命中 ×2')
assert.match(first.details.join(' '), /造成.*结构.*未命中.*远修/)
assert.equal(deny.first.way, -1)
assert.equal(shortReason(deny), '防护阻断')
assert.equal(orbit.first.orbit, 3)
assert.equal(self.repair, 5)
assert.equal(system.first.system, 8)
assert.equal(next.loss, 4)
assert.equal(other.repair, 2)
assert.equal(shortReason(volleys([shot('immune'), shot('miss')])[0]), '未生效 ×2')
console.log('PASS shield loss, armour and structure, repair, misses, trigger time, peer and direction')
