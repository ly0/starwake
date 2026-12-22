import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { Crust, scatter } from '../web/crust.js'
import { mesaField } from '../web/mesas.js'
import { remnantSeed } from '../web/stand.js'
import { outcrop } from '../web/outcrop.js'
import { chartworld } from './chartworld.mjs'
import { inspectOutcrops } from './outcrop.mjs'

const field = mesaField()
assert.equal(mesaField(), field)
const ref = await readFile(new URL('../internal/sim/mesas.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(ref).digest('hex'),
  '88faef294efb2b4882505b962ff33e73440cc71b72af49d435b10c072865c7ce',
)
assert.equal(ref.length, field.length * 2)
for (let i = 0; i < field.length; i++) assert.equal(field[i], ref.readInt16LE(2 * i))

// Collapse coincident vertices and require each edge to meet its
// opposite exactly once. This also catches cracks caused by packing
// a very narrow lintel or a sliver of the capstone to 16 bits.
const faces = [],
  topology = []
for (let style = 0; style < 4; style++) {
  const model = outcrop({ seed: 97, terrain: 5 }, 3, 2, style)
  const { position: p, color: a } = model.attributes
  const edge = new Set(),
    vertices = new Map()
  let darkest = Infinity,
    brightest = 0
  for (let i = 0; i < p.count; i += 3) {
    const v = [i, i + 1, i + 2].map((j) => {
      const key = [p.getX(j), p.getY(j), p.getZ(j)].join('/')
      if (!vertices.has(key)) vertices.set(key, vertices.size)
      darkest = Math.min(darkest, a.getX(j))
      brightest = Math.max(brightest, a.getX(j))
      return vertices.get(key)
    })
    for (let k = 0; k < 3; k++) {
      const from = v[k],
        to = v[(k + 1) % 3]
      assert.notEqual(from, to)
      const pair = from * 65536 + to
      assert(!edge.has(pair))
      edge.add(pair)
    }
  }
  for (const pair of edge) assert(edge.has((pair % 65536) * 65536 + Math.floor(pair / 65536)))
  assert(brightest > darkest * 1.86)
  topology.push(vertices.size - edge.size / 2 + p.count / 3)
  faces.push(p.count / 3)
  model.dispose()
}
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
