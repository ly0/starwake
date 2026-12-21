import assert from 'node:assert/strict'
import { groundReserve, assemble, renderWindow, uploadGround } from '../web/landreserve.js'
import { heightCache, levelCount, line, stride, shift, pitch, clipBounds } from '../web/heightfield.js'

// Keep a held forecast while others advance, cross both axes, reverse,
// then start a fresh snapshot. The reference does no block assembly.
export function inspectReserve(c) {
  const legacy = verifyWindow(c, false)
  const current = verifyWindow(c, true)
  assert.ok(current.bytes < legacy.bytes && current.reused > legacy.reused)
  return { legacy, current }
}

function verifyWindow(c, compact) {
  const origin = c.chart.sites[0].at
  const stock = heightCache(c, origin),
    reserve = groundReserve(c, origin, compact)
  const reference = [],
    buffers = [],
    uploaded = [],
    layers = Array(levelCount)
  let held,
    previous,
    bytes = 0,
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
      const a = uploadGround(layer, buffers[i], uploaded[i])
      uploaded[i] = layer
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
        compact ? [144, 100, 64] : [100, 64, 64],
      )
      for (const v of data.changes.slice(0, 3)) for (const a of v.blocks) bytes += a.byteLength
      assert.equal(data.changes[0].blocks[0].length, compact ? 33 * 33 * 10 + 17 * 17 * 3 : 33 * 33 * stride)
      assert.throws(() => assemble({ ...data.changes[0], blocks: [] }), /Incomplete/)
      assert.throws(() => assemble({ ...data.changes[2], compact: !compact }), /Incomplete/)
    }
    if (x === 64) {
      const strip = data.changes[0]
      assert.equal(strip.blocks.length, compact ? 12 : 10)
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
  if (compact) checkOverlap(held.layers[0])
  assert.ok(reused >= 90)
  return { windows, compared, reused, bytes }
}

// Exercise every possible overlap, including a one-block corner and
// a full replacement in both directions. Each check starts from fresh
// data and compares the scrolled sheet with a separate full unpack.
function checkOverlap(layer) {
  const step = pitch(0) * shift
  const span = (line - 1) / shift
  const crop = (col, row) => ({
    ...layer,
    x: layer.x + (col - (layer.side - span) / 2) * step,
    z: layer.z + (row - (layer.side - span) / 2) * step,
    start: row * layer.side + col,
  })
  let actual, expected
  for (let dx = -span; dx <= span; dx++)
    for (let dz = -span; dz <= span; dz++) {
      const a = crop(Math.max(0, -dx), Math.max(0, -dz))
      const b = crop(Math.max(0, dx), Math.max(0, dz))
      actual = uploadGround(a, actual)
      assert.equal(uploadGround(b, actual, a), actual)
      expected = uploadGround(b, expected)
      assert.equal(Buffer.compare(new Uint8Array(actual.buffer), new Uint8Array(expected.buffer)), 0)
    }
}

// A tab from the previous version may open a new worker after a release.
// Compare actual transferred strips in both formats with the unblocked
// worker, including a diagonal move and a reversal after the initial load.
export async function groundWorkers(chart) {
  const { assemble, renderWindow, uploadGround } = await import('./landreserve.js')
  const { clipBounds } = await import('./heightfield.js')
  const reference = [],
    bytes = []
  const route = [
    [0, 0],
    [256, -256],
    [-64, 128],
  ]
  let compared = 0
  for (const format of [0, 1, 2]) {
    const worker = new Worker('./landworker.js', { type: 'module' })
    const layers = [],
      buffers = [],
      uploaded = []
    try {
      for (const [ref, [x, z]] of route.entries()) {
        const reply = await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Ground transfer timed out')), 10000)
          worker.onerror = (e) => {
            clearTimeout(timer)
            reject(Error(e.message))
          }
          worker.onmessage = ({ data }) => {
            clearTimeout(timer)
            if (data.ref !== ref) reject(Error('Unexpected ground reply'))
            else resolve(data.payload)
          }
          const setup = ref
            ? {}
            : { chart, origin: chart.sites[0].at, terrainFormat: 1, blockFormat: format || undefined }
          worker.postMessage({ ...setup, ref, x, z })
        })
        for (const part of reply.changes) {
          if (part.i < 3) {
            if (!!part.blocks !== !!format || !!part.compact !== (format === 2))
              throw Error('Wrong terrain format')
            if (!ref)
              for (const a of part.blocks || [part.vertices])
                bytes[format] = (bytes[format] || 0) + a.byteLength
          }
          layers[part.i] = assemble(part, layers[part.i])
        }
        const page = renderWindow({ layers, bounds: clipBounds(layers) }, x, z)
        for (const layer of page.layers.slice(0, 3)) {
          const { i } = layer
          if (!format) {
            reference.push(new Uint32Array(layer.vertices.buffer))
            continue
          }
          const out = uploadGround(layer, buffers[i], uploaded[i])
          buffers[i] = out
          uploaded[i] = layer
          const actual = new Uint32Array(out.buffer)
          const expected = reference[ref * 3 + i]
          if (expected.length !== actual.length) throw Error('Truncated ground transfer')
          for (let k = 0; k < actual.length; k++)
            if (actual[k] !== expected[k]) throw Error('Ground mismatch ' + [format, ref, i, k])
          compared++
        }
      }
    } finally {
      worker.terminate()
    }
  }
  return { bytes, compared }
}
