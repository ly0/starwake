import assert from 'node:assert/strict'
import { clipBounds, half, levelCount, morphHi, morphLo, pitch, shift, snapped } from '../web/heightfield.js'
import { renderWindow } from '../web/landreserve.js'

// Test window selection independently of height calculation. Each strip
// belongs to one reply and carries the coordinates of its first post.
const spans = [
  [2, 1, 1],
  [3, 2, 1, 1, 1],
  [3, 2, 1, 1, 1, 0],
  [5, 3, 1, 1, 1, 0],
  [8, 4, 2, 1, 1, 1],
]
const width = (2 * half) / shift
let replies = 0, poses = 0, kept = 0, rolls = 0, turns = 0
function page(x, z, extra) {
  replies++
  const layers = Array.from({ length: levelCount }, (_, i) => {
    const d = pitch(i)
    const tile = { i, x: snapped(x, d), z: snapped(z, d) }
    if (i >= extra.length) return tile
    const side = width + 2 * extra[i]
    const blocks = Array.from({ length: side * side }, (_, j) => [
      tile.x + ((j % side) - side / 2) * shift * d,
      tile.z + (Math.floor(j / side) - side / 2) * shift * d,
    ])
    return { ...tile, side, border: extra[i] * shift, blocks }
  })
  return { layers, bounds: clipBounds(layers) }
}

function place(p, prior, x, z) {
  const frame = renderWindow(p, x, z, prior)
  assert.equal(frame.source, p)
  const { left, top, right, bottom } = p.bounds
  const u = Math.min(right, Math.max(x, left))
  const v = Math.min(bottom, Math.max(z, top))
  assert(frame.bounds.left <= u && u <= frame.bounds.right)
  assert(frame.bounds.top <= v && v <= frame.bounds.bottom)
  poses++
  for (const [i, ring] of frame.layers.entries()) {
    const d = pitch(i)
    const outer = frame.layers[i + 1]
    if (outer) {
      for (const axis of ['x', 'z']) {
        const gap = Math.abs(outer[axis] - ring[axis])
        assert(gap === 0 || gap === shift * d)
      }
    }
    if (!ring.blocks) continue
    const reach = Math.max(Math.abs(u - ring.x), Math.abs(v - ring.z)) / d
    // At every edge, the fine side has finished morphing and the
    // coarse side has not started. Keep one fine post for roundoff.
    assert(half - reach >= morphHi + 1 && half + reach <= 2 * morphLo - 1)
    const src = p.layers[i]
    assert.equal(ring.blocks, src.blocks)
    assert.equal(ring.side, src.side)
    const last = ring.start + (width - 1) * (ring.side + 1)
    assert.deepEqual(ring.blocks[ring.start], [ring.x - half * d, ring.z - half * d])
    assert.deepEqual(ring.blocks[last], [ring.x + (half - shift) * d, ring.z + (half - shift) * d])
    const old = prior?.layers[i]
    if (!old?.blocks) continue
    const covered = Math.max(Math.abs(old.x - src.x), Math.abs(old.z - src.z)) <= src.border * d
    const offset = Math.max(Math.abs(u - old.x), Math.abs(v - old.z)) / d
    if (covered && half - offset >= morphHi + 1 && half + offset <= 2 * morphLo - 1) {
      assert.equal(ring.x, old.x)
      assert.equal(ring.z, old.z)
      if (ring.start !== old.start || ring.blocks !== old.blocks) rolls++
      if (ring.x !== snapped(u, d) || ring.z !== snapped(v, d)) kept++
    } else turns++
  }
  return frame
}

const wide = page(0, 0, spans.at(-1))
const start = place(wide, null, 0, 0)
assert.equal(place(wide, start, 41, -41), start)
const across = place(wide, start, 141, -332)
assert.deepEqual(across.layers.slice(0, 4).map((q) => [q.x, q.z]), [
  [128, -320], [128, -384], [256, -256], [0, 0],
])
// Moving just beyond the guard must release the outer crop.
assert.equal(place(wide, across, 141, -337).layers[3].z, -512)
for (let variant = 0; variant < spans.length; variant++) {
  let previous
  for (const step of [1, -1]) {
    for (let n = -76; n <= 76; n++) {
      const s = n * step
      const x = 37 * s
      const z = 1450 * Math.sin(s * 0.139)
      const extra = spans[(variant + Math.abs(s >> 3)) % spans.length]
      const p = page(x + 135, z - 97, extra)
      for (const [dx, dz] of [[0, 0], [112, 9], [32, -32], [-768, 0], [0, 880], [0, 0]])
        previous = place(p, previous, x + dx, z + dz)
    }
  }
}
assert(kept > 300 && rolls > 2000 && turns > 1000)
console.log('Terrain crop changes', { replies, poses, kept, rolls, turns })
