import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { polarField } from '../web/shackleton.js'
import { Crust, offsetPoint, unitPoint, scatter } from '../web/crust.js'
import { chartworld } from './chartworld.mjs'

import { groundBlock, shift, stride } from '../web/heightfield.js'

const raw = await readFile(new URL('../internal/sim/shackleton.bin', import.meta.url))
const grid = polarField()
assert.equal(grid.length, 768 * 768)
assert.equal(raw.byteLength, grid.length * 2)
assert.equal(
  createHash('sha256').update(raw).digest('hex'),
  '9b46da94dbe0803e6aed34cd1acd3c2329be6cecf83954d750fbcbf8f951a1e3',
)
for (let i = 0; i < grid.length; i++) assert.equal(grid[i], raw.readInt16LE(i * 2))

// Compare the poles of the main bowl, both lips and the two routes
// through the rim. Read the bright deposits from the collision sample.
const { chart } = await chartworld('cameraProof/mare')
const c = new Crust(chart)
const home = chart.sites[1].at
const hit = { water: 0 }
const at = (heading, d) => {
  const a = (heading * Math.PI) / 180
  return offsetPoint(home, d * Math.sin(a), d * Math.cos(a), c.R)
}
const along = (heading, d) => {
  const p = at(heading, d)
  const h = c.height(...unitPoint(p, c.R), 0, hit)
  assert.equal(hit.water, 0)
  assert.ok(Number.isFinite(hit.ash + hit.lines))
  assert.equal(h, c.at(p))
  assert.equal(h, c.level(p))
  return h
}
const floor = along(253.125, 822)
const lips = [along(253.125, 652), along(253.125, 993)]
const notch = along(225, 2450),
  divide = along(176, 2450)
assert(Math.min(...lips) - floor > 39)
assert(divide - notch > 1350)
let seams = 0,
  brights = 0,
  scours = 0,
  posts = 0
// Move 2, 4 and 8 metre grids across the same salient. Include the
// columns shared by adjacent workers, comparing the packed bed channels.
const values = new Map()
for (const step of [2, 4, 8]) {
  const block = groundBlock(c, home)
  const size = step * shift
  for (let row = 0; row < 512 / size; row++) {
    for (let col = 0; col < 768 / size; col++) {
      const left = -1152 + col * size,
        top = -32 + row * size
      const { vertices } = block(left, top, step, col)
      for (let z = 0; z <= shift; z++)
        for (let x = 0; x <= shift; x++) {
          const key = (top + z * step) * 4096 + left + x * step
          const off = (z * (shift + 1) + x) * stride
          const prev = values.get(key)
          if (prev) {
            for (let j = 0; j < 7; j++) assert.equal(vertices[off + j], prev[j])
            seams++
          } else {
            const point = vertices.slice(off, off + 7)
            assert(point.every(Number.isFinite))
            values.set(key, point)
          }
          const ejecta = vertices[off + 4]
          if (ejecta > 0.542) brights++
          if (ejecta < -0.09) scours++
          posts++
        }
    }
  }
}
let blocks = 0,
  apron = 0,
  ridge = 0,
  tallest = 0
const center = at(253.125, 822)
scatter(c, center, 455, (block) => {
  if (block.kind !== 0) return
  const h = c.height(...unitPoint(block.at, c.R), 0, hit)
  assert.equal(h, block.h)
  assert(block.width > 0 && block.width <= 15.65 && block.rise < 13.75)
  if (hit.ash > 0.266) ridge++
  if (hit.ash < -0.09) apron++
  tallest = Math.max(tallest, block.rise)
  blocks++
})
console.log({ posts, seams, brights, scours, floor, lips, notch, divide, blocks, apron, ridge, tallest })
assert.ok(brights > 500 && scours > 500 && seams > 20000)
assert.ok(blocks > 20 && ridge > apron)
