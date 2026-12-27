// Use independent, unshared blocks as the reference, including their
// ghost posts. Reusing a normal as well as a height changes the result.
import assert from 'node:assert/strict'
import {
  groundBlock,
  heightCache,
  half,
  line,
  levelCount,
  pitch,
  shift,
  stride,
} from '../web/heightfield.js'
import { groundReserve } from '../web/landreserve.js'

let calls = 0,
  floats = 0,
  saved = 0,
  blocks = 0
const c = {
  R: 9663000,
  seed: 4010286557,
  terrain: 7,
  height(x, y, z, footprint, hit) {
    calls++
    hit.water = 17 + 3 * Math.sin(x * 0.011)
    hit.lines = 0.1 + 0.09 * Math.cos(z * 0.07)
    hit.ash = 0.55 + Math.sin(y / 19) * 0.32
    return 162 + 14 * Math.sin(y / 11) + 37 * Math.cos(x / 23) - 3 * Math.sin(z / 7)
  },
}
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
function equal(a, b) {
  assert.equal(a.length, b.length)
  assert(bytes(a).equals(bytes(b)), 'Shared post changed the mesh')
  floats += a.length
}
function sheets(origin) {
  const source = heightCache(c, origin, false)
  const direct = groundBlock(c, origin)
  for (const [x, z] of [
    [0, 0],
    [-123, 70],
    [637, -871],
    [41197, -26733],
  ]) {
    calls = 0
    const page = source.update(x, z)
    assert.equal(page.sampled, calls)
    if (!x) {
      const width = line + 4
      const shared = Math.ceil(width / 2) ** 2 * (levelCount - 1)
      assert.equal(page.sampled, levelCount * width ** 2 - shared)
      saved += shared
    }
    for (const layer of page.changes) {
      const d = pitch(layer.i)
      for (let row = 0; row < 2 * half; row += shift)
        for (let col = 0; col < 2 * half; col += shift) {
          const part = direct(layer.x + (col - half) * d, layer.z + (row - half) * d, d, col / shift)
          for (let v = 0; v <= shift; v++) {
            const i = ((row + v) * line + col) * stride
            const j = v * (shift + 1) * stride
            equal(
              layer.vertices.subarray(i, i + (shift + 1) * stride),
              part.vertices.subarray(j, j + (shift + 1) * stride),
            )
          }
        }
    }
  }
}
function strips(origin, compact, close) {
  const store = groundReserve(c, origin, compact, close, true, true, true)
  const direct = groundBlock(c, origin, compact, close)
  for (const [x, z, full, wide, rapid] of [
    [0, 0, false, true, true],
    [-110, 65, false, true, true],
    [388, -241, false, false, false],
    [4131, -358, true, true, false],
  ]) {
    calls = 0
    const page = store.update(x, z, full, wide, rapid)
    assert.equal(page.sampled, calls)
    const sends = []
    const initial = x === 0
    let cold = 0
    if (initial) {
      const levels = page.changes.filter((layer) => layer.blocks).length
      cold = heightCache(c, origin, true, levels, close).update(x, z).sampled
    }
    for (const layer of page.changes) {
      if (!layer.blocks) continue
      sends.push(...layer.blocks.map((v) => v.buffer))
      if (!layer.full) continue
      const d = pitch(layer.i)
      const { side } = layer
      assert.equal(layer.blocks.length, side * side)
      for (let row = 0; row < side; row++)
        for (let col = 0; col < side; col++) {
          const left = layer.x + (col - side / 2) * shift * d
          const top = layer.z + (row - side / 2) * shift * d
          const part = direct(left, top, d, col)
          equal(layer.blocks[row * side + col], part.vertices)
          blocks++
          if (initial) cold += part.sampled
        }
    }
    if (initial) {
      assert(cold > page.sampled + 18000)
      saved += cold - page.sampled
    }
    // Neighbouring requests must not use any of these detached buffers.
    structuredClone(sends, { transfer: sends })
    assert(sends.every((v) => !v.byteLength))
  }
}
const start = [0.643, -0.351]
sheets(start)
strips(start, false, false)
strips(start, true, true)
c.terrain = 4
sheets([Math.PI / 2, 2.1])
c.terrain = 0
strips([-Math.PI / 2, -1.3], true, true)
assert(blocks > 2000 && floats > 30000000)
console.log('Independent terrain posts', { floats, blocks, saved })
