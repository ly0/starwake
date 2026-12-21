import assert from 'node:assert/strict'
import { groundReserve, assemble, renderWindow, uploadGround } from '../web/landreserve.js'
import { heightCache, levelCount, line, stride, shift, pitch, clipBounds } from '../web/heightfield.js'

// Keep a held forecast while others advance, cross both axes, reverse,
// then start a fresh snapshot. The reference does no block assembly.
export function inspectReserve(c) {
  const origin = c.chart.sites[0].at
  const stock = heightCache(c, origin),
    reserve = groundReserve(c, origin)
  const reference = [],
    buffers = [],
    layers = Array(levelCount)
  let held,
    previous,
    compared = 0,
    reused = 0,
    windows = 0
  function check(page, x, z) {
    const view = renderWindow(page, x, z, previous)
    previous = view
    const { left, right, top, bottom } = view.bounds
    const area = page.bounds
    const u = Math.max(area.left, Math.min(area.right, x))
    const v = Math.max(area.top, Math.min(area.bottom, z))
    assert.ok(left <= u && u <= right && top <= v && v <= bottom)
    for (let i = 1; i < levelCount; i++) {
      const a = view.layers[i - 1],
        b = view.layers[i]
      for (const axis of ['x', 'z']) {
        const step = (a[axis] - b[axis]) / pitch(i)
        assert.ok(!step || Math.abs(step) === shift / 2)
      }
    }
    windows++
    return view
  }
  function compare(view) {
    for (let i = 0; i < 3; i++) {
      const layer = view.layers[i]
      const response = stock.update(layer.x, layer.z)
      for (const part of response.changes) reference[part.i] = part
      const expected = reference[i]
      // A snap from the negative side can yield -0 at the same post.
      assert.ok(layer.x === expected.x && layer.z === expected.z)
      const a = uploadGround(layer, buffers[i])
      if (buffers[i]) assert.equal(a, buffers[i])
      buffers[i] = a
      assert.equal(a.length, line * line * stride)
      assert.equal(Buffer.compare(new Uint8Array(a.buffer), new Uint8Array(expected.vertices.buffer)), 0)
      compared++
    }
  }
  for (const [x, z, rebuild] of [
    [0, 0],
    [64, 0],
    [128, 64],
    [190, -69],
    [-150, -270],
    [2880, 0],
    [-3072, 513],
    [-3072, 513, true],
  ]) {
    const data = reserve.update(x, z, rebuild)
    if (!held) {
      assert.equal(data.changes.length, levelCount)
      assert.deepEqual(
        data.changes.slice(0, 3).map((a) => a.blocks.length),
        [100, 64, 64],
      )
      assert.throws(() => assemble({ ...data.changes[0], blocks: [] }), /Incomplete/)
    }
    if (x === 64) {
      const strip = data.changes[0]
      assert.equal(strip.blocks.length, 10)
      assert.throws(() => assemble(strip), /Missing/)
      assert.throws(
        () => assemble({ ...strip, blocks: [...strip.blocks, strip.blocks[0]] }, layers[0]),
        /Excess/,
      )
    }
    for (const part of data.changes) {
      const old = layers[part.i]
      const now = assemble(part, old)
      if (now.blocks && old) {
        const unique = new Set(old.blocks)
        const shared = now.blocks.filter((block) => unique.has(block)).length
        assert.equal(shared, now.blocks.length - part.blocks.length)
        reused += shared
      }
      layers[part.i] = now
    }
    const page = { layers: layers.slice(), bounds: clipBounds(layers) }
    held ??= page
    const { left, right, top, bottom } = page.bounds
    for (let j = 0; j <= 12; j++)
      for (let k = 0; k <= 12; k++)
        check(page, left + ((j - 1) * (right - left)) / 10, top + ((k - 1) * (bottom - top)) / 10)
    compare(check(page, x, z))
    if (x === 0 || x === 2880) {
      compare(check(page, left, top))
      compare(check(page, right, bottom))
    }
    assert.equal(reserve.update(x, z).changes.length, 0)
  }
  compare(check(held, 0, 0))
  assert.ok(reused >= 90)
  return { windows, compared, reused }
}
