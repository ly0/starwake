import assert from 'node:assert/strict'
import { Crust, scatter, rangeBearing } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'
import { inspectOutcrops, shellProfile } from './outcrop.mjs'

const { faces, topology } = shellProfile(3, 2)
assert.deepEqual(topology, [2, 2, 2, 2])
assert(faces.every((n) => n > 1700 && n <= 2000))
const { chart } = await chartworld('cameraProof/ice')
const c = new Crust(chart)
const formations = inspectOutcrops([c])
const counts = []
for (const { at } of chart.sites) {
  const spacing = new Set()
  const angles = Array(4).fill(0)
  let seracs = 0,
    boulders = 0,
    shoulder = 0
  let highest = 0
  scatter(c, at, 2200, (v) => {
    if (v.kind !== 2 && v.kind !== 0) return
    assert(Math.abs(c.at(v.at) - v.h) < 1e-5)
    assert(rangeBearing(v.at, at, c.R).range >= 123)
    assert(v.kind===2 ? v.width<=21.3 && v.width>=7.03 : v.width>=.549 && v.width<=14.14)
    if (!v.kind) {
      boulders++
      return
    }
    seracs++
    highest = Math.max(highest, v.rise)
    shoulder += Number(v.width > v.rise)
    const key = Math.floor(Math.fround(v.salt / 4294967296) * 3.9999)
    angles[key]++
    const cell = rangeBearing(at, v.at, c.R)
    spacing.add(
      [
        Math.floor((Math.cos(cell.az) * cell.range) / 200),
        Math.floor((Math.sin(cell.az) * cell.range) / 200),
      ].join('/'),
    )
  })
  // Both open ground and fractured zones need to survive. A lone
  // outcrop in every cell would produce the same monotonous skyline.
  assert(angles.every((n) => n > 12))
  assert(seracs > 180 && seracs < 2300 && highest > 39 && highest <= 57.21)
  assert(boulders > 90 && shoulder > 24 && spacing.size < 315)
  counts.push({ seracs, boulders, angles, shoulder, highest, cells: spacing.size })
}
console.log({ faces, topology, formations, counts })
