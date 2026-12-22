import assert from 'node:assert/strict'
import { Crust, scatter, rangeBearing } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'
import { inspectOutcrops, shellProfile } from './outcrop.mjs'

const { faces, topology } = shellProfile(2, 3)
assert.deepEqual(topology, [2, 2, 2, 2])
assert.deepEqual(faces, [2922, 2334, 2108, 1948])
const limits = [
  [1.074, 1.971],
  [0.586, 1.214],
  [0.571, 1.058],
  [0.367, 0.941],
]
const districts = []
const { chart } = await chartworld('cameraProof/cinder')
const c = new Crust(chart)
const formations = inspectOutcrops([c])
console.log({ formations })
for (const { at } of chart.sites) {
  const cells = new Set()
  const types = Array(4).fill(0)
  let highest = 0,
    total = 0,
    boulders = 0
  scatter(c, at, 2000, (v) => {
    if (v.kind !== 3 && v.kind !== 0) return
    const fix = rangeBearing(at, v.at, c.R)
    assert(Math.abs(c.at(v.at) - v.h) < 1e-5 && v.h >= 2.5)
    assert(fix.range >= 123)
    if (!v.kind) {
      boulders++
      return
    }
    const style = Math.floor((v.salt / 4294967296) * 3.9999)
    const [lo, hi] = limits[style]
    const slope = v.rise / v.width
    assert(slope > lo - 1e-8 && slope < hi + 1e-8)
    assert(v.width < 20.811 && v.width > 7.6)
    types[style]++
    total++
    highest = Math.max(highest, v.rise)
    cells.add(
      [
        Math.floor((Math.sin(fix.az) * fix.range) / 200),
        Math.floor((Math.cos(fix.az) * fix.range) / 200),
      ].join('/'),
    )
  })
  districts.push({ total, boulders, cells: cells.size, highest, types })
}
console.log({ faces, topology, districts })
for (const { total, highest, types, boulders, cells } of districts) {
  assert(types.every((n) => n >= 3))
  assert(total > 45 && total < 1450 && highest > 17 && highest <= 41.02)
  assert(boulders > 55 && cells < 270)
}
