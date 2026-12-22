import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { craterField } from '../web/caldera.js'
import { Crust, offsetPoint } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'

const raw = await readFile(new URL('../internal/sim/caldera.bin', import.meta.url))
const grid = craterField()
assert.equal(grid.length, 768 * 768)
assert.equal(raw.byteLength, grid.length * 2)
assert.equal(
  createHash('sha256').update(raw).digest('hex'),
  '008f58f8b1619ec2dc934d6cf462b0331c34d3c98c9252114428f2e66315c967',
)
for (let i = 0; i < grid.length; i++) assert.equal(grid[i], raw.readInt16LE(i * 2))

// Look for the main pool and its two clinker islands. The radar floor
// of a wet point is the surface, while the bed stays below it.
const { chart } = await chartworld('cameraProof/cinder')
const c = new Crust(chart)
let samples = 0
const rift = []
for (const angle of [236, 242, 248, 254, 258, 262, 266, 270, 276, 282, 288]) {
  const a = (angle * Math.PI) / 180
  let wet = 0,
    dry = 0,
    banks = 0,
    prior = 1
  for (let d = 357; d < 4357; d += 5) {
    const p = offsetPoint(chart.sites[1].at, d * Math.sin(a), d * Math.cos(a), c.R)
    const h = c.at(p)
    const surface = c.level(p)
    assert(Math.abs(surface - Math.max(0, h)) < 0.001)
    if (h < 0) wet++
    else dry++
    if (h < 0 !== prior < 0) banks++
    prior = h
    samples++
  }
  rift.push({ angle, wet, dry, banks })
}
console.log({ posts: grid.length, samples, rift })
assert(rift.find((q) => q.angle === 262).wet > 460)
assert(rift.filter((q) => q.banks >= 4).length >= 2)
assert(rift.some((q) => q.wet === 0))
