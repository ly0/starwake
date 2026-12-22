import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Crust, scatter } from '../web/crust.js'
import { mesaField } from '../web/mesas.js'
import { remnantSeed } from '../web/stand.js'
import { chartworld } from './chartworld.mjs'
import { inspectOutcrops, shellProfile } from './outcrop.mjs'

const field = mesaField()
assert.equal(mesaField(), field)
const ref = await readFile(new URL('../internal/sim/mesas.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(ref).digest('hex'),
  '88faef294efb2b4882505b962ff33e73440cc71b72af49d435b10c072865c7ce',
)
assert.equal(ref.length, field.length * 2)
for (let i = 0; i < field.length; i++) assert.equal(field[i], ref.readInt16LE(2 * i))

const { faces, topology } = shellProfile(5, 3)
// A single tunnel belongs to the third shell only.
assert.deepEqual(topology, [2, 2, 0, 2])
assert(faces.every((n) => n > 1200 && n < 2200))
const { chart } = await chartworld('cameraProof/redsalt')
const c = new Crust(chart)
const formations = inspectOutcrops([c])
const distribution = [0, 0, 0, 0]
scatter(c, chart.sites[0].at, 7808, (q) => {
  if (q.kind !== 3) return
  const slot = Math.floor(Math.fround(remnantSeed(q)) * 3.9999)
  distribution[slot]++
  if (slot === 2) {
    assert(q.rise > q.width * 1.22)
    assert(q.rise <= q.width * 2.74)
  }
})
assert(distribution.every((n) => n > 8))
assert(distribution[2] < 0.055 * distribution.reduce((s, n) => s + n))
console.log({ posts: field.length, faces, topology, formations, distribution })
