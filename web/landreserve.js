// A strip can arrive after the ship has already turned. Keep actual
// terrain to both sides of a likely track, and move the small render
// window inside it. The inner levels carry spare strips. Build
// the finer faces on the cropped grid, after choosing the visible window.
import { mountainBand, relief } from './escarpment.js'
import {
  half,
  line,
  shift,
  stride,
  pitch,
  snapped,
  clipBounds,
  clipRadius,
  heightCache,
  groundBlock,
  fillParents,
  compactBlockFloats,
} from './heightfield.js'

// Margins in 32-post blocks. Keep both three-grid formats for already
// open tabs and the five-grid stream for earlier landing decks. The
// sixth grid normally has no border. A boost can add its 64 m posts
// without restarting the worker or changing the visible resolution.
const oldMargins = [2, 1, 1]
const wideMargins = [3, 2, 1]
const movingMargins = [...wideMargins, 1, 1]
const extendedMargins = [...movingMargins, 0]
const fastMargins = [5, 3, 1, 1, 1]
const cruisingMargins = [...fastMargins, 0]
const rapidMargins = [7, 4, 2, 1, 1, 1]
// At the outside of a fast turn, another 64 m of fine ground can
// bridge a missed frame. The next coarser ring already reaches it.
const fullMargins = [8, ...rapidMargins.slice(1)]
export const firstSheet = (layer) =>
  layer?.rolling
    ? layer.side > visible + 2 * fastMargins[0]
      ? extendedMargins.length
      : movingMargins.length
    : wideMargins.length
const visible = (2 * half) / shift
const edge = shift + 1
const floats = edge * edge * stride

// Both ends derive the same block order from the last complete footprint.
// A block includes its terminal row and column so it can stand alone.
// Changing width moves the top-left corner even on a stationary grid.
// Always address shared blocks with the preceding row stride.
function visit(layer, prior, receive) {
  const { x, z, i, side } = layer
  const step = shift * pitch(i)
  const oldSide = prior?.side || 0
  const offset = (oldSide - side) / 2
  const dx = prior ? (x - prior.x) / step + offset : 0,
    dz = prior ? (z - prior.z) / step + offset : 0
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const a = u + dx,
        b = v + dz
      const old = a >= 0 && a < oldSide && b >= 0 && b < oldSide ? b * oldSide + a : -1
      receive(v * side + u, old, x + (u - side / 2) * step, z + (v - side / 2) * step)
    }
}

export function groundReserve(
  c,
  origin,
  compact = false,
  shore = false,
  moving = false,
  distant = false,
  full = false,
) {
  const rolling = moving && compact && !!shore
  const maximum = full ? fullMargins : rapidMargins
  const normal = rolling ? (distant ? extendedMargins : movingMargins) : compact ? wideMargins : oldMargins
  const outer = heightCache(c, origin, true, normal.length, shore)
  const block = groundBlock(c, origin, compact, shore)
  const last = []
  return {
    update(x, z, complete = false, wide = false, rapid = false) {
      const margins = rolling && wide ? (distant ? (rapid ? maximum : cruisingMargins) : fastMargins) : normal
      const page = outer.update(x, z, complete)
      const changes = []
      for (let i = 0; i < margins.length; i++) {
        const d = pitch(i),
          u = snapped(x, d),
          v = snapped(z, d)
        const prior = complete ? null : last[i]
        const side = visible + 2 * margins[i]
        if (prior && prior.x === u && prior.z === v && prior.side === side) continue
        const place = { i, x: u, z: v, side, rolling, shore: !!shore && mountainBand(2 * d, shore) }
        const blocks = []
        // Only complete inner grids carry every block in row order.
        // They still belong to this reply, before transfer to the renderer.
        const inner = changes.at(-1)
        const fine = inner?.i === i - 1 && inner.full ? inner : null
        visit(place, prior, (index, old, left, top) => {
          if (old !== -1) return
          const part = block(left, top, d, index % place.side, fine)
          blocks.push(part.vertices)
          page.sampled += part.sampled
        })
        last[i] = place
        changes.push({ ...place, blocks, full: !prior, compact })
      }
      page.changes = changes.concat(page.changes)
      return page
    },
  }
}

// Delta replies must be assembled in issue order. Immutable blocks shared
// by several forecasts stay alive until the last forecast releases them.
export function assemble(layer, prior) {
  if (!layer.blocks) return layer
  const { i, side, compact, shore, rolling } = layer
  const margins = rolling ? extendedMargins : compact ? wideMargins : oldMargins
  const normal = visible + 2 * margins[i]
  const expanded =
    rolling &&
    (side === visible + 2 * fastMargins[i] ||
      side === visible + 2 * rapidMargins[i] ||
      side === visible + 2 * fullMargins[i])
  if (
    (rolling && (!compact || (i > 0 && !shore))) ||
    (side !== normal && !expanded) ||
    (!layer.full &&
      (!prior ||
        prior.i !== i ||
        !!prior.rolling !== !!rolling ||
        !!prior.compact !== !!compact ||
        !!prior.shore !== !!shore))
  )
    throw Error('Missing ground strip')
  let k = 0
  const blocks = []
  visit(layer, layer.full ? null : prior, (index, old) => {
    const data = old < 0 ? layer.blocks[k++] : prior.blocks[old]
    const extra = data?.length - (compact ? compactBlockFloats : floats)
    if (
      extra !== 0 &&
      !(shore && i >= 1 && extra > 0 && extra % 8 === 0 && extra <= 8 * (2 * shift + 1) ** 2)
    )
      throw Error('Incomplete ground block')
    blocks[index] = data
  })
  if (k !== layer.blocks.length) throw Error('Excess ground blocks')
  return {
    i,
    x: layer.x,
    z: layer.z,
    blocks,
    side,
    compact,
    shore,
    rolling,
    border: ((side - visible) / 2) * shift,
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

// The hull can move freely inside the reserve. The published mesh must
// obey the original, tighter bounds. Its parent cutouts stay on the same
// lattice because adjacent mesh centres can differ by at most one shift.
export function renderWindow(page, x, z, previous) {
  if (!page.layers[0].blocks) return page
  const extent = page.bounds
  const u = clamp(x, extent.left, extent.right),
    v = clamp(z, extent.top, extent.bottom)
  const prev = previous?.bounds
  if (
    prev &&
    previous.source === page &&
    u >= prev.left &&
    u <= prev.right &&
    v >= prev.top &&
    v <= prev.bottom
  )
    return previous
  const layers = page.layers.slice()
  for (let i = 0; layers[i]?.blocks; i++) {
    const layer = layers[i]
    const d = pitch(i),
      r = layer.border * d
    // A turn can move the finest crop without moving any larger
    // ring. Hold a whole ring only while both axes fit, including
    // after a resize or a new strip. Always address the NEW blocks.
    // Within 21 posts of each centre, adjacent centres differ by at
    // most 63 fine posts. Both are multiples of 32, so the cutout can
    // still shift by at most one block.
    const old = previous?.layers[i]
    const keep =
      old?.start != null &&
      Math.abs(old.x - layer.x) <= r &&
      Math.abs(old.z - layer.z) <= r &&
      Math.max(Math.abs(old.x - u), Math.abs(old.z - v)) <= clipRadius(old, d)
    const a = keep ? old.x : clamp(snapped(u, d), layer.x - r, layer.x + r)
    const b = keep ? old.z : clamp(snapped(v, d), layer.z - r, layer.z + r)
    const col = layer.border / shift + (a - layer.x) / (shift * d)
    const row = layer.border / shift + (b - layer.z) / (shift * d)
    layers[i] = {
      i,
      x: a,
      z: b,
      blocks: layer.blocks,
      compact: layer.compact,
      shore: layer.shore,
      side: layer.side,
      start: row * layer.side + col,
    }
  }
  return { layers, bounds: clipBounds(layers), source: page }
}

// Only reuse a buffer from this sheet in the same chart. Copy towards
// the vacated edge, before unpacking a single new post. The shared last
// row and column are included so either neighbour can supply a seam.
function scroll(out, dx, dz) {
  const x = Math.max(0, -dx) * shift
  const z = Math.max(0, -dz) * shift
  const rows = line - Math.abs(dz) * shift
  const span = (line - Math.abs(dx) * shift) * stride
  const delta = (dz * line + dx) * shift * stride
  if (dx === 0) {
    const start = z * line * stride
    out.copyWithin(start, start + delta, start + delta + rows * span)
    return
  }
  for (let i = 0; i < rows; i++) {
    const row = z + (dz < 0 ? rows - i - 1 : i)
    const start = (row * line + x) * stride
    out.copyWithin(start, start + delta, start + delta + span)
  }
}

function unpack(src, out, x, z, inverse) {
  let n = edge * edge * 10
  for (let row = 0; row < edge; row++) {
    let a = ((z + row) * line + x) * stride
    let b = row * edge * 10
    for (let col = 0; col < edge; col++, a += stride, b += 10) {
      for (let j = 0; j < 10; j++) out[a + j] = src[b + j]
      out[a + 20] = inverse
      if (!((row | col) & 1)) {
        out[a + 17] = src[n++]
        out[a + 18] = src[n++]
        out[a + 19] = src[n++]
      }
    }
  }
  fillParents(out, line, x, z, edge)
}

// The previous coordinates are supplied only with the matching existing
// buffer. No reference to the old blocks needs to survive a chart switch.
export function uploadGround(layer, out = new Float32Array(line * line * stride), previous) {
  const { blocks, side, start, compact, i } = layer
  if (compact) {
    const d = pitch(i),
      step = d * shift
    const dx = previous ? (layer.x - previous.x) / step : visible
    const dz = previous ? (layer.z - previous.z) / step : visible
    const reuse = Math.abs(dx) < visible && Math.abs(dz) < visible
    if (reuse) scroll(out, dx, dz)
    for (let v = 0; v < visible; v++)
      for (let u = 0; u < visible; u++) {
        if (reuse && u + dx >= 0 && u + dx < visible && v + dz >= 0 && v + dz < visible) continue
        unpack(blocks[start + v * side + u], out, u * shift, v * shift, 1 / d)
      }
    return out
  }
  // Legacy worker sending complete vertex attributes in each block.
  for (let v = 0; v < visible; v++)
    for (let u = 0; u < visible; u++) {
      const src = blocks[start + v * side + u]
      const width = (u + 1 === visible ? edge : shift) * stride
      const rows = v + 1 === visible ? edge : shift
      let at = (v * line + u) * shift * stride
      for (let row = 0; row < rows; row++, at += line * stride) {
        const offset = row * edge * stride
        out.set(src.subarray(offset, offset + width), at)
      }
    }
  return out
}

// Project compact samples onto the doubled grid used by the full mesh
// builder. Two neighbouring blocks can include the same edge post. Its
// global address, not arrival order, determines the vertex and its faces.
export function shoreMesh(layer, base, parent, pool) {
  const { i, x, z, blocks, side, start } = layer
  const d = pitch(i)
  let survey, sample
  if (d >= 4) {
    const size = 2 * line - 1,
      span = 2 * shift + 1
    for (let v = 0; v < visible; v++)
      for (let u = 0; u < visible; u++) {
        const slot = start + v * side + u
        const src = blocks[slot]
        if (src.length === compactBlockFloats) continue
        survey ??= pool
          ? (pool.addresses ??= new Uint32Array(size * size)).fill(0)
          : new Uint32Array(size * size)
        for (let j = compactBlockFloats; j < src.length; j += 8) {
          const k = src[j]
          const col = 2 * u * shift + (k % span),
            row = 2 * v * shift + Math.floor(k / span)
          // At most 14 x 14 slots on the 4 m sheet. The low byte fits.
          survey[row * size + col] = ((j + 1) << 8) | slot
        }
      }
    if (survey)
      sample = (px, pz, out, j) => {
        const ref = survey[((2 * pz) / d) * size + (2 * px) / d]
        const src = blocks[ref & 255],
          offset = ref >>> 8
        for (let k = 0; k < 7; k++) out[j + k] = src[offset + k]
      }
  }
  if (!survey) {
    if (!parent?.detail) return { vertices: base }
    // A parent's extra centres can all fall outside this window.
    // Extra edges always have a centre on both sides. With no centre
    // in the crop, it needs neither new faces nor wave flags.
    if (d <= 4) {
      const ox = half + (x - parent.x) / d,
        oz = half + (z - parent.z) / d
      const n = 2 * line - 1
      let split = false
      for (let v = 1; v < line && !split; v += 2) {
        const p = (oz + v) * n + ox
        for (let u = 1; u < line; u += 2)
          if (parent.detail.posts[p + u] > 0) {
            split = true
            break
          }
      }
      if (!split) return { vertices: base }
    }
  }
  const sheet = { x, z }
  const draw = relief({ sheet, parent, d, line, stride, base, survey: survey || [], sample, pool })
  if (d >= 4 && sheet.detail) draw.posts = sheet.detail.posts
  return draw
}
