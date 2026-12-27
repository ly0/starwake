import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { Crust, offsetPoint } from '../web/crust.js'
import { faunaMesh } from '../web/naturalist.js'
import { tine } from '../web/tine.js'

const bytes = await readFile(new URL('../web/media/descent/tine.bin', import.meta.url))
const model = faunaMesh(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), 'tine')
const { position, skinIndex, skinWeight, mantle } = model.geometry.attributes
const hinges = new Set(model.joints.flatMap(([name], i) => name.startsWith('mane.') ? [i] : []))
assert.equal(hinges.size, 4)
const hair = (i) => {
  for (let j = 4 * i; j < 4 * i + 4; j++) {
    if (skinWeight.array[j] && hinges.has(skinIndex.array[j])) return true
  }
  return false
}
const body = (i) => Math.abs(mantle.getX(i) - 0.487) < 0.00002
const bind = Array.from({ length: position.count }, (_, i) => new T.Vector3().fromBufferAttribute(position, i))
const p = bind.map((v) => v.clone())
const active = bind.map((_, i) => i).filter((i) => hair(i) || body(i))

// Find the two end caps of each connected lock. The exporter writes
// the root and tip centres last and retains both at every distance.
const lastBend = new Map()
const levels = model.levels.map(({ index }) => {
  const next = bind.map((_, i) => i)
  const root = (i) => {
    while (next[i] !== i) i = next[i]
    return i
  }
  const coat = []
  const edges = []
  const tri = index.array
  for (let j = 0; j < tri.length; j += 3) {
    const a = tri[j], b = tri[j + 1], c = tri[j + 2]
    if (body(a)) coat.push([p[a], p[b], p[c]])
    if (!hair(a)) continue
    assert(hair(b) && hair(c))
    next[root(b)] = root(a)
    next[root(c)] = root(a)
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      if (u < v) edges.push([p[u], p[v], bind[u].distanceTo(bind[v])])
    }
  }
  const groups = new Map()
  for (const i of [...new Set(tri)].filter(hair).sort((a, b) => a - b)) {
    const key = root(i)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(i)
  }
  assert.equal(groups.size, 260)
  const locks = [...groups.values()].map((group) => {
    const [a, b] = group.slice(-2)
    assert(mantle.getX(a) < 0.73 && mantle.getX(b) > 0.92)
    const rings = new Map()
    for (const j of group.slice(0, -2)) {
      const t = mantle.getX(j)
      if (!rings.has(t)) rings.set(t, [])
      rings.get(t).push(p[j])
    }
    // A straight segment to the tip loses the bend of a thin lock.
    // All levels share the same end cap and longitudinal coordinates.
    assert(rings.size >= 5)
    const bend = [...rings.keys()].at(-2)
    if (index === model.levels[0].index) lastBend.set(b, bend)
    else assert.equal(bend, lastBend.get(b), 'missing bend near the mane tip')
    // Both end planes have an explicit centre vertex. A reduced
    // ring samples an unequal set of angles and its average can sit
    // just across the hide from the centre of that same end plane.
    return { base: p[a], end: p[b], path: [...rings.values()].slice(1, -1) }
  })
  return { coat, edges, locks }
})

// Count positive-X intersections with the posed hide alone. Bucket
// the triangles in Y to skip rows outside the height of each root.
const layers = Array.from({ length: 128 }, () => [])
const slab = (y) => Math.max(0, Math.min(layers.length - 1, Math.floor(16 * y)))
function partition(coat) {
  for (const layer of layers) layer.length = 0
  for (const face of coat) {
    const [a, b, c] = face
    const end = slab(Math.max(a.y, b.y, c.y))
    for (let j = slab(Math.min(a.y, b.y, c.y)); j <= end; j++) layers[j].push(face)
  }
}
const ray = new T.Ray()
const hit = new T.Vector3()
ray.direction.set(1, 0, 0)
function inside(point) {
  ray.origin.copy(point)
  let cuts = 0
  for (const [a, b, c] of layers[slab(point.y)]) {
    if (point.z < Math.min(a.z, b.z, c.z) || point.z > Math.max(a.z, b.z, c.z)) continue
    if (ray.intersectTriangle(a, b, c, false, hit)) cuts++
  }
  return cuts % 2 === 1
}

const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
const up = new T.Vector3(0, 1, 0)
const tip = new T.Vector3()
const centre = new T.Vector3()
let minDrop = 1, clearance = Infinity, shortest = 1, longest = 1
let checked = 0, poses = 0, grazing = 0, moving = 0, roots = 0, visible = 0
for (const small of [false, true]) {
  const animal = tine(model, null, small)
  const rows = line.flatMap((row, tick) =>
    row.filter((u) => u.kind === 3 && !!u.small === small).map((u) => ({ u, tick })),
  )
  for (let i = 0; i < 64; i++) {
    const { u, tick } = rows[Math.floor(((i + 0.4) * rows.length) / 64)]
    animal.pose(0.2 * tick, u, field)
    animal.rig.updateMatrixWorld(true)
    for (const k of active) animal.rig.getVertexPosition(k, p[k])
    for (const { locks, coat, edges } of levels) {
      partition(coat)
      let count = 0
      for (const { base: a, end: b, path } of locks) {
        assert(inside(a), 'detached root')
        roots++
        // A lock may be hidden by the chest. Once it emerges, its
        // centreline must not pass through the skin a second time.
        let emerged = false
        for (const ring of path) {
          centre.set(0, 0, 0)
          for (const v of ring) centre.add(v)
          centre.multiplyScalar(1 / ring.length)
          if (inside(centre)) assert(!emerged, 'interrupted lock')
          else emerged = true
          checked++
        }
        if (inside(b)) {
          assert(!emerged, 'buried tip')
          continue
        }
        count++
        minDrop = Math.min(minDrop, (a.y - b.y) / a.distanceTo(b))
        tip.copy(b).applyMatrix4(animal.rig.matrixWorld).applyAxisAngle(up, -u.yaw)
        const floor = field.level(offsetPoint(u.at, tip.x, -tip.z, field.R))
        clearance = Math.min(clearance, tip.y + u.height - floor)
      }
      assert(count > 90)
      visible += count
      for (const [a, b, length] of edges) {
        const scale = a.distanceTo(b) / length
        shortest = Math.min(shortest, scale)
        longest = Math.max(longest, scale)
      }
    }
    poses++
    if (u.graze > 0.92) grazing++
    if (u.speed > 3) moving++
  }
  animal.dispose()
}
for (const level of model.levels) level.dispose()
console.log('Mane', { poses, moving, grazing, roots, checked, visible, minDrop, clearance, shortest, longest })
assert.equal(roots, 128 * 3 * 260)
assert(moving && grazing && minDrop > 0 && clearance > 0)
assert(shortest > 0.78 && longest < 1.2)
console.log('PASS mane attachment, gravity and terrain clearance')
