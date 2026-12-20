import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
import { stars, wayAt } from '../web/galaxy.js'
import { enterSea, observationWay, orbitalAddress, reachLabel } from '../web/reach.js'
import { celestialIndex } from '../web/ephemerides.js'
import { orbitalAltitude } from '../web/astrometry.js'
import { fieldAt } from '../web/parallax.js'

const atlas = await chartworld('limbAtlas')
let total = 0,
  max = 0
for (const [realm, [id, bodies, rows]] of atlas.entries()) {
  const orbit = bodies ? rows[0][0] : 0
  if (bodies) enterSea({ id, orbit, family: { bodies } })
  const index = celestialIndex(id, orbit)
  assert.equal(index.realm, realm)
  assert.equal(index.all.length, rows.length)
  const a = stars[id]
  for (const [way, x, y, z, r] of rows) {
    const host = observationWay(way),
      m = index.byWay.get(host)
    assert.equal(orbitalAddress(orbit, host), way)
    assert.equal(m.way, way)
    assert.equal(m.r, r)
    assert.equal(wayAt(a, way + 1), undefined)
    const p = wayAt(a, way)
    max = Math.max(max, Math.hypot(x - p[0], y - p[1], z - p[6]))
    assert.equal(p[5], 0)
    assert.equal(p[2], m.no)
    assert.equal(p[3], m.moon)
    if (!m.sun) {
      assert.equal(orbitalAltitude(a, way).altitude, m.height)
      assert.ok(reachLabel(a, way).includes(m.code))
    }
    if (realm % 523 === 0) {
      const glass = fieldAt(id, way)
      assert.equal(glass.home, m.key)
      assert.equal(glass.byKey.get(m.key).radius, m.r)
    }
    total++
  }
}
console.log({ total, maxErrorKM: max })
assert.equal(total, 219664)
assert.ok(max < 0.001)
console.log('PASS close orbit positions and addresses in ordinary and deep space')
