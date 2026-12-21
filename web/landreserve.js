// A strip can arrive after the ship has already turned. Keep actual
// terrain to both sides of a likely track, and move the small render
// window inside it. Only the three regular inner levels can be cropped
// independently. Steep coarser sheets own additional vertices and faces.
import {
  half,
  line,
  shift,
  stride,
  pitch,
  snapped,
  clipBounds,
  heightCache,
  groundBlock,
} from './heightfield.js'

const margins = [2, 1, 1]
const visible = (2 * half) / shift
const edge = shift + 1
const floats = edge * edge * stride

// Both ends derive the same block order from the last complete footprint.
// A block includes its terminal row and column so it can stand alone.
function visit(layer, prior, receive) {
  const { x, z, i, side } = layer
  const step = shift * pitch(i)
  const dx = prior ? (x - prior.x) / step : side,
    dz = prior ? (z - prior.z) / step : side
  for (let v = 0; v < side; v++)
    for (let u = 0; u < side; u++) {
      const a = u + dx,
        b = v + dz
      const old = a >= 0 && a < side && b >= 0 && b < side ? b * side + a : -1
      receive(v * side + u, old, x + (u - side / 2) * step, z + (v - side / 2) * step)
    }
}

export function groundReserve(c, origin) {
  const outer = heightCache(c, origin, true, margins.length)
  const block = groundBlock(c, origin)
  const last = []
  return {
    update(x, z, complete = false) {
      const page = outer.update(x, z, complete)
      const changes = []
      for (let i = 0; i < margins.length; i++) {
        const d = pitch(i),
          u = snapped(x, d),
          v = snapped(z, d)
        const prior = complete ? null : last[i]
        if (prior && prior.x === u && prior.z === v) continue
        const place = { i, x: u, z: v, side: visible + 2 * margins[i] }
        const blocks = []
        visit(place, prior, (_, old, left, top) => {
          if (old !== -1) return
          const part = block(left, top, d)
          blocks.push(part.vertices)
          page.sampled += part.sampled
        })
        last[i] = place
        changes.push({ ...place, blocks, full: !prior })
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
  const { i, side } = layer
  if (side !== visible + 2 * margins[i] || (!layer.full && prior?.side !== side))
    throw Error('Missing ground strip')
  let k = 0
  const blocks = []
  visit(layer, layer.full ? null : prior, (index, old) => {
    const data = old < 0 ? layer.blocks[k++] : prior.blocks[old]
    if (data?.length !== floats) throw Error('Incomplete ground block')
    blocks[index] = data
  })
  if (k !== layer.blocks.length) throw Error('Excess ground blocks')
  return { i, x: layer.x, z: layer.z, blocks, side, border: margins[i] * shift }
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
  for (let i = 0; i < margins.length; i++) {
    const layer = layers[i]
    const d = pitch(i),
      r = layer.border * d
    const a = clamp(snapped(u, d), layer.x - r, layer.x + r)
    const b = clamp(snapped(v, d), layer.z - r, layer.z + r)
    const col = margins[i] + (a - layer.x) / (shift * d)
    const row = margins[i] + (b - layer.z) / (shift * d)
    layers[i] = { i, x: a, z: b, blocks: layer.blocks, side: layer.side, start: row * layer.side + col }
  }
  return { layers, bounds: clipBounds(layers), source: page }
}

// Assemble straight into one reusable upload buffer per visible level.
// A shared edge is bit-identical in either block. Write it just once.
export function uploadGround({ blocks, side, start }, out = new Float32Array(line * line * stride)) {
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
