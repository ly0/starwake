import assert from 'node:assert/strict'
import { clipFocus, clipQueue } from '../web/flightlead.js'
import { coverQueue } from '../web/stand.js'
import { groundReserve, assemble, renderWindow, uploadGround, shoreMesh } from '../web/landreserve.js'
import { heightCache, levelCount, line, stride, shift, pitch, clipBounds } from '../web/heightfield.js'

// Keep a held forecast while others advance, cross both axes, reverse,
// then start a fresh snapshot. The reference does no block assembly.
export function inspectReserve(c) {
  const legacy = verifyWindow(c, false)
  const current = verifyWindow(c, true)
  assert.ok(current.bytes < legacy.bytes && current.reused > legacy.reused)
  const shore = verifyWindow(c, true, true)
  assert.ok(shore.bytes >= current.bytes && shore.reused === current.reused)
  const ridge = verifyWindow(c, true, true, true)
  assert.ok(ridge.reused > shore.reused && ridge.compared > shore.compared)
  const distant = verifyWindow(c, true, true, true, true)
  assert.ok(distant.reused > ridge.reused && distant.compared > ridge.compared)
  const full = verifyWindow(c, true, true, true, true, true)
  assert.ok(full.reused > distant.reused && full.compared === distant.compared)
  const trees = coverQueue(5)
  for (const buffer of [0, 80, 320, 80, 320, 0]) {
    trees.push({ x: 0, z: 0, buffer })
    assert.equal(trees.take(0, 0, !!buffer, buffer === 320).buffer, buffer)
  }
  // Waiting for the next expansion must not restore a stale copy.
  assert.equal(trees.take(0, 0, true), undefined)
  return { legacy, current, shore, ridge, distant, full }
}

function verifyWindow(c, compact, shore = false, ridge = false, distant = false, full = false) {
  const levels = distant ? 6 : ridge ? 5 : 3
  const origin = c.chart.sites[0].at
  const stock = heightCache(c, origin, true, 0, shore),
    reserve = groundReserve(c, origin, compact, shore, ridge, distant, full)
  const reference = [],
    buffers = [],
    uploaded = [],
    layers = Array(levelCount)
  const pool = Array.from({ length: levels }, () => ({ slabs: [] }))
  const active = [],
    previousCrop = []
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
    const outside = view.layers[levels]
    let parent = {
      x: outside.x,
      z: outside.z,
      detail: outside.posts && { posts: outside.posts, tips: outside.tips, vertices: outside.vertices },
    }
    let above = parent
    for (let i = levels - 1; i >= 0; i--) {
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
      const patch = layer.shore ? shoreMesh(layer, a, parent) : { vertices: a }
      for (const key of ['vertices', 'rows', 'faces', 'waveEdges']) {
        const f = patch[key],
          g = expected[key]
        if (!f && !g) continue
        assert.ok(f && g, [i, key, layer.x, layer.z].join())
        assert.equal(f.constructor, g.constructor)
        assert.equal(
          Buffer.compare(new Uint8Array(f.buffer), new Uint8Array(g.buffer)),
          0,
          [i, key, layer.x, layer.z].join(),
        )
      }
      if (layer.shore) {
        // Exercise the actual rolling render buffers, including growth
        // and shrinkage when crossing a cliff in either direction.
        const base = uploadGround(layer, active[i], previousCrop[i])
        const draw = shoreMesh(layer, base, above, pool[i])
        active[i] = draw.vertices
        previousCrop[i] = layer
        above = {
          x: layer.x,
          z: layer.z,
          detail: draw.posts && { posts: draw.posts, vertices: draw.vertices },
        }
        compareLive(draw, expected)
      }
      parent = {
        x: layer.x,
        z: layer.z,
        detail: patch.posts && { posts: patch.posts, vertices: patch.vertices },
      }
      compared++
    }
  }
  for (const [x, z, rebuild, wide = false, rapid = false] of [
    [0, 0],
    [64, 0],
    [128, 64],
    // Grow and shrink at rest, then resize on both sides of a diagonal.
    ...(ridge
      ? [
          [128, 64, false, true],
          [128, 64],
          [128, 64, false, true],
          [384, 192, false, true],
          ...(distant
            ? [
                [384, 192, false, true, true],
                [1000, 1103, false, true, true],
                [1833, 1056, false, true],
                [1833, 1056, false, true, true],
                [1833, 1056],
              ]
            : []),
          [-1024, 340, false, true],
          [-1024, 340],
        ]
      : []),
    [190, -69],
    [-150, -270],
    [2880, 0, false, ridge],
    [-3072, 513],
    [-3072, 513, true],
  ]) {
    const data = reserve.update(x, z, rebuild, wide, rapid)
    if (!held) {
      assert.equal(data.changes.length, levelCount)
      assert.deepEqual(
        data.changes.slice(0, levels).map((a) => a.blocks.length),
        distant
          ? [144, 100, 64, 64, 64, 36]
          : ridge
            ? [144, 100, 64, 64, 64]
            : compact
              ? [144, 100, 64]
              : [100, 64, 64],
      )
      for (const v of data.changes.slice(0, levels)) for (const a of v.blocks) bytes += a.byteLength
      assert.equal(data.changes[0].blocks[0].length, compact ? 33 * 33 * 10 + 17 * 17 * 3 : 33 * 33 * stride)
      assert.throws(() => assemble({ ...data.changes[0], blocks: [] }), /Incomplete/)
      assert.throws(
        () => assemble({ ...data.changes[2], compact: !compact }),
        ridge ? /Missing/ : /Incomplete/,
      )
      if (ridge) {
        const queue = clipQueue()
        queue.push(data)
        const initial = queue.take(0, 0)
        queue.push(reserve.update(0, 0, false, true))
        const expanded = queue.take(0, 0)
        assert.ok(expanded.bounds.right > initial.bounds.right)
        queue.push(reserve.update(0, 0))
        assert.deepEqual(queue.take(0, 0).bounds, initial.bounds)
        // A cancelled wide request must not pin its outer strips as
        // if the pilot had turned back over a different patch of land.
        assert.equal(queue.take(expanded.bounds.right, 0), undefined)
      }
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
    if (ridge) {
      assert.equal(layers[0].side, rapid ? (full ? 22 : 20) : wide ? 16 : 12)
      assert.equal(layers[1].side, rapid ? 14 : wide ? 12 : 10)
      if (distant) assert.equal(layers[5].side, rapid ? 8 : 6)
    }
    assert.equal(reserve.update(x, z, false, wide, rapid).changes.length, 0)
  }
  compare(check(held, 0, 0))
  if (compact && !ridge) {
    // Two complete snapshots 70 m apart. The higher-resolution grids
    // of the second and the 16 m grid of the first reach the same
    // position. Compare the crop to a full terrain rebuild, including
    // shoreline posts and the rolling GPU upload, then apply a delta.
    const queue = clipQueue()
    queue.push(reserve.update(2431, 2367, true))
    const first = queue.take(2431, 2367)
    assert.equal(first.bounds.right, 2666)
    compare(check(first, 2666, 2497))
    queue.push(reserve.update(2879, 2369))
    const center = { x: 2666, y: 2497 }
    const focus = clipFocus(2788, 2526, center, 510, 1 / 60)
    const joined = queue.take(...focus, 2788, 2526, center, focus)
    assert.ok(joined)
    assert.equal(joined.layers[0].x, 2880)
    assert.equal(joined.layers[3], first.layers[3])
    assert.ok(joined.bounds.left <= focus[0] && focus[0] <= joined.bounds.right)
    compare(check(joined, ...focus))
    queue.push(reserve.update(2945, 2369))
    const exit = queue.take(2945, 2369)
    assert.equal(exit.layers[0].x, 2944)
    assert.equal(exit.layers[3].x, 3072)
    compare(check(exit, 2945, 2369))
    compare(check(joined, ...focus))
  }
  if (compact && !shore) checkOverlap(held.layers[0])
  assert.ok(reused >= 90)
  return { windows, compared, reused, bytes }
}

// Storage can be larger than the drawable area. Check the live range,
// the row offsets used to cut out the finer sheet, and every index that
// could reach the GPU. Padding is deliberately left untouched on reuse.
function compareLive(draw, expected) {
  const used = draw.used ?? line * line
  assert.equal(used * stride, expected.vertices.length)
  function same(actual, reference, count = reference?.length) {
    if (!reference) return assert.equal(actual, undefined)
    assert.ok(actual && actual.length >= count)
    if (actual.constructor !== reference.constructor) {
      for (let i = 0; i < count; i++) assert.equal(actual[i], reference[i])
      return
    }
    const bytes = count * reference.BYTES_PER_ELEMENT
    const prefix = (v) => new Uint8Array(v.buffer, v.byteOffset, bytes)
    assert.equal(Buffer.compare(prefix(actual), prefix(reference)), 0)
  }
  same(draw.vertices, expected.vertices)
  same(draw.waveEdges, expected.waveEdges)
  same(draw.rows, expected.rows)
  same(draw.faces, expected.faces, expected.rows?.[(line - 1) * line - 1])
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
  const { assemble, renderWindow, uploadGround, shoreMesh } = await import('./landreserve.js')
  const { clipBounds } = await import('./heightfield.js')
  const reference = [],
    bytes = []
  const route = [
    [0, 0],
    [256, -256],
    [-64, 128],
  ]
  let compared = 0,
    outerBytes = 0
  // Legacy tabs still receive 8 m strips and an uncut core. The final
  // pair compares the new 4 m fans with the full-sheet worker.
  for (const [version, format] of [0, 1, 2, 0, 2, 2, 2, 2, 0, 2].entries()) {
    const slopes = version >= 8
    const ridge = version >= 5 && !!format
    const distant = version >= 6 && !!format
    const full = version >= 7 && !!format
    const levels = distant || !format ? 6 : ridge ? 5 : 3
    const shore = version >= 3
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
            : {
                chart,
                origin: chart.sites[0].at,
                terrainFormat: 1,
                blockFormat: format || undefined,
                ridgeFormat: ridge ? 1 : undefined,
                hillFormat: distant ? 1 : undefined,
                fullMargin: full ? 1 : undefined,
                shoreFormat: shore ? 1 : undefined,
                slopeFormat: slopes ? 1 : undefined,
              }
          worker.postMessage({ ...setup, ref, x, z, wide: ridge && ref === 1, rapid: distant && ref === 1 })
        })
        for (const part of reply.changes) {
          if (part.i === 0 && format && !!part.shore !== slopes) throw Error('Unexpected 2 m topology format')
          if (part.i === 3 && !!part.blocks !== ridge) throw Error('Unexpected outer grid')
          if (part.i === 5 && !!part.blocks !== distant) throw Error('Wrong hill format')
          if (part.i < levels) {
            if (!!part.blocks !== !!format || !!part.compact !== (format === 2))
              throw Error('Wrong terrain format')
            // Compare the same 2, 4 and 8 m grids across all encodings.
            // The five-grid reserve also stores spare 16 and 32 m strips.
            if (!ref)
              for (const a of part.blocks || [part.vertices]) {
                if (part.i < 3) bytes[version] = (bytes[version] || 0) + a.byteLength
                else if (ridge) outerBytes += a.byteLength
              }
          }
          layers[part.i] = assemble(part, layers[part.i])
        }
        const page = renderWindow({ layers, bounds: clipBounds(layers) }, x, z)
        if (ridge && page.layers[0].side !== (ref === 1 ? (full ? 22 : distant ? 20 : 16) : 12))
          throw Error('Wrong inner margin')
        const outside = page.layers[levels]
        let parent = {
          x: outside.x,
          z: outside.z,
          detail: outside.posts && { posts: outside.posts, tips: outside.tips, vertices: outside.vertices },
        }
        for (let i = levels - 1; i >= 0; i--) {
          const layer = page.layers[i]
          if (!format) {
            reference[ref * 6 + i] = layer
            continue
          }
          const out = uploadGround(layer, buffers[i], uploaded[i])
          buffers[i] = out
          uploaded[i] = layer
          const draw = layer.shore ? shoreMesh(layer, out, parent) : { vertices: out }
          parent = {
            x: layer.x,
            z: layer.z,
            detail: draw.posts && { posts: draw.posts, vertices: draw.vertices },
          }
          for (const field of ['vertices', 'rows', 'faces', 'waveEdges']) {
            const a = draw[field],
              b = reference[ref * 6 + i][field]
            if (!a && !b) continue
            if (!a || !b || a.constructor !== b.constructor || a.length !== b.length)
              throw Error('Incomplete ground transfer ' + [version, ref, i, field])
            const actual = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
            const expected = new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
            for (let k = 0; k < actual.length; k++)
              if (actual[k] !== expected[k]) throw Error('Ground mismatch ' + [version, ref, i, field, k])
          }
          compared++
        }
      }
    } finally {
      worker.terminate()
    }
  }
  return { bytes, outerBytes, compared }
}

// A full first frame and a later block reply can have exactly the same
// 16 m centre but different metadata. Force that case on a real chart,
// then turn back without crossing the 512 m boundary. Check what is
// actually bound to the meshes, including the trimmed index stream.
export async function handover(chart) {
  const T = await import('three')
  const { rangeSheets } = await import('./contours.js')
  const { Crust } = await import('./crust.js')
  const { springMesh } = await import('./basinmesh.js')
  const { heightCache, fromPlane, gridBasis, trimFaces, pitch, line, stride, half, springGrid } =
    await import('./heightfield.js')
  const root = new T.Group()
  const center = new T.Vector2()
  const c = new Crust(chart)
  const api = rangeSheets(
    c,
    root,
    new T.MeshBasicMaterial(),
    null,
    { clipCenter: { value: center } },
    { terrain() {} },
  )
  const origin = chart.sites[0].at
  const cache = heightCache(c, origin),
    reference = [],
    inset = springGrid(c, origin)
  let extra = 0,
    checks = 0,
    attached = 0
  try {
    // Above the canopy ceiling, only the ground worker is needed.
    api.update(origin, 7200, true)
    const frame = gridBasis(origin)
    for (const x of [78, 171, -165, 0]) {
      const at = fromPlane(frame, c.R, x, 0)
      const end = performance.now() + 10000
      do {
        api.update(at, 7200)
        if (Math.abs(center.x - x) < 0.001) break
        if (performance.now() > end) throw Error('Ground worker did not hand over')
        await new Promise((resolve) => setTimeout(resolve, 10))
      } while (true)
      const { anchor } = api.state()
      if (anchor[3][0] !== 0) throw Error('Expected a stationary 16 m sheet')
      for (let i = 5; i >= 0; i--) {
        for (const layer of cache.update(...anchor[i]).changes) reference[layer.i] = layer
        // Compare the live worker handover with a fresh, unpooled mesh.
        // The outer rings keep their relief, including the original
        // vertex prefix on any layer that receives the stream.
        const base = reference[i],
          d = pitch(i),
          target = springMesh(inset, base, base.x - half * d, base.z - half * d, d, c.R),
          geo = root.children[i].geometry
        const data = geo.attributes.position.data.array
        // A retained shore slab can have spare slots before the stream.
        // Translate only its appended indices. Check every active vertex
        // and every submitted face against the compact reference.
        const first = base.vertices.length / stride
        const spare = target === base ? 0 : (data.length - target.vertices.length) / stride
        const index = (id) => (id < first ? id : id + spare)
        const same = (v, j) => index(v) === geo.index.array[j]
        if (
          target.vertices.length > data.length ||
          spare < 0 ||
          !Number.isInteger(spare) ||
          !target.vertices.every((v, j) => v === data[j < base.vertices.length ? j : j + spare * stride])
        )
          throw Error('Ground handover displaced ' + d + ' m vertices at ' + x)
        if (target !== base) attached++
        if (i === 3) extra += base.faces ? base.vertices.length / stride - line * line : 0
        if (!target.faces) continue
        if (i === 0) {
          // There must be no cutout or unused buffer tail at the hull.
          const n = target.rows[(line - 1) * line - 1]
          if (
            n < 6 * (line - 1) ** 2 ||
            geo.drawRange.count !== n ||
            !target.faces.subarray(0, n).every(same)
          )
            throw Error('Missing faces in the core')
          checks++
          continue
        }
        const [u, v] = anchor[i - 1].map((q, j) => (q - anchor[i][j]) / pitch(i))
        const faces = new target.faces.constructor(target.faces.length)
        const count = trimFaces(target, u, v, faces)
        if (
          geo.drawRange.count !== count ||
          !faces.subarray(0, count).every(same)
        )
          throw Error('Ground handover changed ' + pitch(i) + ' m faces at ' + x)
        checks++
      }
    }
    if (!inset || attached < 4) throw Error('Stream missing from ground handover')
    return { extra, checks, attached }
  } finally {
    api.dispose()
    root.children[0].material.dispose()
  }
}
