import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { faunaMesh } from '../web/naturalist.js'
import { tine } from '../web/tine.js'

const raw = await readFile(new URL('../web/media/descent/tine.bin', import.meta.url))
const model = faunaMesh(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), 'tine')
const { position, mantle, skinIndex } = model.geometry.attributes
const body = (i) => Math.abs(mantle.getX(i) - 0.487) < 0.00002
const p = Array.from({ length: position.count }, (_, i) => new T.Vector3().fromBufferAttribute(position, i))
const ray = new T.Ray()
const hit = new T.Vector3()
const joint = model.joints.findIndex(([name]) => name === 'tail')
const origin = new T.Vector3().fromArray(model.joints[joint][2])

// The tail is a separate closed component. Find its actual attachment
// and tip in each index buffer, including the simplified distant mesh.
const levels = model.levels.map((geometry) => {
  const tri = geometry.index.array
  const tail = [...new Set(tri)].filter((id) => skinIndex.getX(id) === joint)
  assert(tail.length > 8)
  tail.sort((a, b) => p[a].distanceToSquared(origin) - p[b].distanceToSquared(origin))
  const coat = []
  for (let i = 0; i < tri.length; i += 3) {
    if (body(tri[i])) coat.push(tri[i], tri[i + 1], tri[i + 2])
  }
  function crossings(at, axis) {
    const out = []
    ray.set(at, axis)
    for (let i = 0; i < coat.length; i += 3) {
      const a = p[coat[i]],
        b = p[coat[i + 1]],
        c = p[coat[i + 2]]
      if (ray.intersectTriangle(a, b, c, false, hit)) out.push(hit.distanceTo(at))
    }
    return out.sort((a, b) => a - b)
  }
  return { base: tail[0], tip: tail.at(-1), crossings }
})
assert.equal(levels.length, 3)

// Cut up through the spine plane from the ribs to the rump. The
// underside must rise above the rear knee as it approaches the tail.
const knee = model.joints.find(([name]) => name === 'leg2.1')[2][1]
const up = new T.Vector3(0, 1, 0)
const sections = levels.map(({ crossings }) => {
  const lower = []
  for (const z of [-0.56, 0.15, 0.75, 1.26, 1.63, 1.85]) {
    const cuts = crossings(new T.Vector3(0, 0, z), up)
    assert.equal(cuts.length, 2)
    assert(cuts[1] > 3.5 && cuts[1] < 3.93)
    lower.push(cuts[0])
  }
  const [rib, belly, waist, hip, rump, seat] = lower
  assert(rib < belly && belly < knee && waist > knee && hip > waist)
  assert(rump > hip + 0.12 && seat > rump + 0.16 && seat < 3)
  return lower
})
let drift = 0
for (const row of sections.slice(1)) {
  for (let i = 0; i < row.length; i++) drift = Math.max(drift, Math.abs(row[i] - sections[0][i]))
}
assert(drift < 0.02)

// One outward intersection from the base means it is still inside
// the coat. Continue in the same direction from the tip, now outside.
const back = new T.Vector3(0.013, 0.027, 1).normalize()
const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
let depth = Infinity,
  poses = 0,
  moving = 0
for (const small of [false, true]) {
  const animal = tine(model, null, small)
  const rows = line.flat().filter((v) => v.kind === 3 && !!v.small === small)
  assert(rows.length > 64)
  for (let i = 0; i < 64; i++) {
    const sample = rows[Math.floor(((i + 0.4) * rows.length) / 64)]
    if (sample.speed > 3) moving++
    animal.pose(0.2 * i, sample, field)
    animal.rig.updateMatrixWorld(true)
    for (let j = 0; j < p.length; j++) {
      if (body(j) || skinIndex.getX(j) === joint) animal.rig.getVertexPosition(j, p[j])
    }
    for (const { base, tip, crossings } of levels) {
      const inside = crossings(p[base], back)
      assert.equal(inside.length, 1)
      assert.equal(crossings(p[tip], back).length, 0)
      depth = Math.min(depth, inside[0])
    }
    poses++
  }
  animal.dispose()
}
for (const level of model.levels) level.dispose()
console.log('Hindquarters', { drift, depth, moving, poses, levels: levels.length })
assert(depth > 0.04 && moving > 0 && poses === 128)
console.log('PASS flank sections and moving tail attachment')
