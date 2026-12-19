import assert from 'node:assert/strict'
import {
  manualRuler,
  validPoint,
  offsetPoint,
  elevationAt,
  azimuth,
  inclination,
  planeHit,
} from '../web/pointcourse.js'
const near = (x, y) => assert(Math.abs(x - y) < 1e-8, `${x} != ${y}`)
assert.equal(azimuth(-Math.PI / 2), '270°')
assert.equal(azimuth(Math.PI * 2 - 0.00001), '000°')
assert.equal(inclination(0), '0°')
assert.equal(inclination(-Math.PI / 2), '−90°')
const start = { x: -2, y: 3, z: 4 },
  end = { x: 2, y: 5, z: -1 }
const solve = manualRuler()
assert.equal(solve.current('source', start, 192, null, 0, 720), null)
for (let a = -180; a < 180; a += 3)
  for (let e = -90; e <= 90; e++) {
    solve.start('source', a > 0)
    const bearing = (a * Math.PI) / 180,
      angle = (e * Math.PI) / 180
    const direction = { x: 17 * Math.sin(bearing), y: 17 * Math.cos(bearing) }
    const x = direction.x - start.x,
      y = direction.y - start.y,
      z = -start.z
    const length = Math.hypot(x, y, z)
    const p = planeHit(start, { x: x / length, y: y / length, z: z / length })
    near(p.range, 17)
    near(Math.cos(p.bearing - bearing), 1)
    assert.equal(solve.stage(), 'bearing')
    assert(!solve.choose('source', start, 192, p, 300, 1000))
    assert.equal(solve.stage(), 'tilt')
    const y2 = 300 - Math.sign(e) * 3 - (290 * e) / 90
    const mark = solve.current('source', end, 192, null, y2, 1000)
    assert(!mark.issue)
    near(mark.angle, angle)
    const v = solve.choose('source', end, 192, { bearing: 0, range: 55 }, y2, 1000)
    near(Math.hypot(v.x, v.y, v.z), 17)
    near(v.x, direction.x * Math.cos(angle))
    near(v.y, direction.y * Math.cos(angle))
    near(v.z, 17 * Math.sin(angle))
    assert(!solve.stage() && !solve.choose('source', end, 192, p, y2, 1000))
  }
near(elevationAt(10, 12, 410), 0)
near(elevationAt(900, 0, 930), Math.PI / 2)
assert.equal(planeHit(start, { x: 0, y: 1, z: 0 }), null)
assert.equal(planeHit(start, { x: 0, y: 0, z: 1 }), null)
const p = planeHit(start, { x: 0, y: 0, z: -1 })
near(p.range, Math.sqrt(13))
const ground = offsetPoint(p)
near(ground.x, start.x)
near(ground.y, start.y)
assert(validPoint(start, { x: 0, y: 0.002, z: 0 }, 192))
assert(validPoint(start, { x: 0, y: 188, z: 190 }, 192))
assert(validPoint(start, { x: NaN, y: 0, z: 0 }, 192))
solve.start('source', true)
solve.choose('source', start, 192, p, 0, 800)
assert.equal(solve.choose('other', end, 192, p, 0, 800), null)
assert(!solve.stage())
solve.start('source')
solve.choose('source', start, 192, null, 0, 800)
assert.equal(solve.stage(), 'bearing')
solve.choose('source', start, 192, p, 0, 800)
assert.equal(
  solve.choose('source', { x: 192, y: 0, z: 0 }, 192, { range: 1, bearing: 1 }, 0, 800)?.x,
  ground.x,
)
solve.start('source')
assert(!solve.choose('source', start, 192, { range: 900, bearing: 0 }, 0, 800))
assert.equal(solve.stage(), 'bearing')
assert(solve.cancel() && !solve.cancel())
console.log(
  'PASS 21720 spherical picks, moving origin, angular limits, horizon, address and boundary guards',
)
