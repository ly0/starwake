// A nested, world-locked geometry clipmap. The simulation still owns all
// collisions. Only the newly exposed strips are sampled as the ship moves.
// A sample at the same (x,z) in any two levels uses the same sphere ray.
import { mountainBand, relief, shorePosts } from './escarpment.js'
import { basis, unitPoint, dot3, rockNoise, polar } from './crust.js'

export const half = 96,
  line = 2 * half + 1,
  shift = 32,
  levelCount = 11,
  stride = 21,
  baseStep = 2
const guard = 2,
  size = line + guard * 2,
  channels = 7
export const pitch = (level) => baseStep * (1 << level)
export const snapped = (x, d) => Math.round(x / (d * shift)) * shift * d

// Gnomonic coordinates in a persistent patch of the planet. In particular,
// never use the current aircraft heading or the poles' geographic meridians.
export function planePoint(frame, r, at) {
  const p = unitPoint(at)
  const k = r / Math.max(0.001, dot3(frame.u, p))
  return [dot3(frame.e, p) * k, -dot3(frame.n, p) * k]
}
export function fromPlane(frame, r, x, z) {
  return polar(frame.u.map((q, k) => q * r + frame.e[k] * x - frame.n[k] * z))
}

// A terrain chart carries an optional east-axis angle. Geographic positions
// always remain ordinary [latitude,longitude]. Transport the chart's local
// directions along the great circle instead of turning the entire lattice
// to face geographic north after a long flight or a pole crossing.
export function gridBasis(origin) {
  const frame = basis(origin)
  const a = origin[2]
  if (!a) return frame
  const { e, n, u } = frame
  const c = Math.cos(a),
    s = Math.sin(a)
  return {
    e: e.map((v, i) => v * c + n[i] * s),
    n: n.map((v, i) => v * c - e[i] * s),
    u,
  }
}
export const chartSpan = (radius) => Math.min(56000, radius * 0.015)
export function transportGrid(origin, at, radius) {
  if (!origin) return at
  const frame = gridBasis(origin)
  const [x, z] = planePoint(frame, radius, at)
  if (dot3(frame.u, unitPoint(at)) <= 0 || Math.hypot(x, z) > 1.9 * chartSpan(radius)) return at
  // Choose an existing post of the coarsest grid. It is also a post in
  // every finer grid and an exact contact-field texel.
  const d = pitch(levelCount - 1)
  const next = fromPlane(frame, radius, Math.round(x / d) * d, Math.round(z / d) * d)
  const { e, n, u } = basis(next)
  const k = dot3(frame.e, u) / (1 + dot3(frame.u, u))
  const east = frame.e.map((q, i) => q - k * (frame.u[i] + u[i]))
  return [next[0], next[1], Math.atan2(dot3(east, n), dot3(east, e))]
}

// The inner square is the exact footprint of the finer level. Its centre
// can differ by one fine shift in either axis, hence only 9 hole patterns.
// Regular cells collapse along their fixed diagonal.
export function indices(dx, dz) {
  const main = dx == null
  const count = 4 * half * half - (main ? 0 : half * half)
  const out = new Uint16Array(6 * count)
  const x0 = half / 2 + dx,
    z0 = half / 2 + dz
  let i = 0
  for (let z = 0; z < line - 1; z++)
    for (let x = 0; x < line - 1; x++) {
      if (!main && x >= x0 && x < x0 + half && z >= z0 && z < z0 + half) continue
      const a = z * line + x
      out[i++] = a
      out[i++] = a + line
      out[i++] = a + line + 1
      out[i++] = a
      out[i++] = a + line + 1
      out[i++] = a + 1
    }
  return out
}
// Clip the same nine cutouts for variable-size rows, without a second
// worker reply when just the inner sheet shifts.
export function trimFaces({ rows, faces }, dx, dz, out) {
  const x0 = half / 2 + dx,
    z0 = half / 2 + dz
  let cursor = 0
  function span(start, end) {
    out.set(faces.subarray(start, end), cursor)
    cursor += end - start
  }
  // The 2 m core can now contain diagonal crossings. It has no hole.
  // Ignore any unused capacity at the end of a recycled index array.
  if (dx == null) {
    span(0, rows[(line - 1) * line - 1])
    return cursor
  }
  span(0, rows[z0 * line + x0])
  for (let row = z0; row < z0 + half; row++) {
    const start = rows[row * line + x0 + half]
    const end = rows[(row + 1) * line + (row === z0 + half - 1 ? 0 : x0)]
    span(start, end)
  }
  span(rows[(z0 + half) * line], rows[(line - 1) * line - 1])
  return cursor
}
function paint(c, frame, x, z, a, i) {
  const { R, seed } = c,
    { e, n, u } = frame
  const inv = R / Math.sqrt(R * R + x * x + z * z)
  const px = (u[0] * R + e[0] * x - n[0] * z) * inv
  const py = (u[1] * R + e[1] * x - n[1] * z) * inv
  const pz = (u[2] * R + e[2] * x - n[2] * z) * inv
  const hit = { water: 0 }
  const h = c.height(px, py, pz, 0, hit)
  const scale = inv * (1 + h / R)
  a[i] = x * scale
  a[i + 1] = R * (scale - 1)
  a[i + 2] = z * scale
  a[i + 3] = h - hit.water
  // Airless ground needs no forest density. Reuse its two masks
  // for the ejecta and terrace streaks sampled at this very post.
  a[i + 4] = c.terrain === 4 ? hit.ash : rockNoise(seed + 28, px, py, pz, 349)
  a[i + 5] = rockNoise(seed + 210, px, py, pz, 970)
  a[i + 6] = rockNoise(seed + 70, px, py, pz, 76) + (hit.lines || 0) * 0.834
}

// Two guard posts give matching central differences at every possible seam,
// including where the inner hole changes direction at a tile corner.
function normal(a, i, step, b, k, width) {
  const u = i - step * channels,
    v = i + step * channels
  const s = i - step * channels * width,
    t = i + step * channels * width
  const x = a[v] - a[u],
    y = a[v + 1] - a[u + 1],
    z = a[v + 2] - a[u + 2]
  const m = a[t] - a[s],
    p = a[t + 1] - a[s + 1],
    r = a[t + 2] - a[s + 2]
  const nx = p * z - r * y,
    ny = r * x - m * z,
    nz = m * y - p * x
  const sum = 1 / Math.sqrt(Math.max(1e-16, nx * nx + ny * ny + nz * nz))
  b[k] = nx * sum
  b[k + 1] = ny * sum
  b[k + 2] = nz * sum
}
// The inner grids can recover their complete parent attributes from a
// block. Preserve all 10 fine attributes, plus a parent normal at every
// even/even post. No height, material coordinate or normal is quantized.
const anchorSide = shift / 2 + 1
export const compactBlockFloats = 10 * (shift + 1) ** 2 + 3 * anchorSide ** 2

function pack(a, d, edge = line, compact = false) {
  const width = edge + 2 * guard
  const channelsOut = compact ? 10 : stride
  const g = new Float32Array(compact ? compactBlockFloats : edge * edge * stride)
  let parent = edge * edge * 10
  for (let z = 0; z < edge; z++)
    for (let x = 0; x < edge; x++) {
      const i = ((z + guard) * width + x + guard) * channels,
        k = (z * edge + x) * channelsOut
      for (let j = 0; j < 7; j++) g[k + j] = a[i + j]
      normal(a, i, 1, g, k + 7, width)
      if (((x | z) & 1) === 0) {
        normal(a, i, 2, g, compact ? parent : k + 17, width)
        parent += 3
      }
      if (!compact) g[k + 20] = 1 / d
    }
  return compact ? g : fillParents(g, edge)
}

export function fillParents(g, edge, left = 0, top = 0, count = edge) {
  for (let z = top; z < top + count; z++)
    for (let x = left; x < left + count; x++) {
      const k = (z * edge + x) * stride
      const delta = ((z & 1) * edge + (x & 1)) * stride
      // At an odd/odd point interpolate only across the actual diagonal,
      // not the four corners. At a T junction this collapses to the edge.
      for (let j = 0; j < 7; j++) g[k + j + 10] = (g[k - delta + j] + g[k + delta + j]) * 0.5
      if (delta) for (let j = 17; j < 20; j++) g[k + j] = (g[k - delta + j] + g[k + delta + j]) * 0.5
    }
  return g
}

// Each block begins on an even post. From 4 m outwards, carry the
// extra slope and shoreline posts with the same block.
// Generate the same neighbours and the same two parent diagonals as a
// full sheet, including both guard rows at each edge.
export function groundBlock(c, origin, compact = false, close = false) {
  const frame = gridBasis(origin)
  const edge = shift + 1
  const width = edge + 2 * guard
  const a = new Float32Array(width * width * channels)
  // Adjacent blocks share their last post and both guard rows. A strip
  // is made in row order. The tile to the left is still in scratch and
  // one bottom border per column suffices for the tiles immediately above.
  const shared = width - shift
  const bottom = []
  let east, north, spacing
  return (left, top, d, column = 0, fine) => {
    // On a full reserve, the next finer grid is already packed. Its
    // regular posts include interior midpoints used by the cliff fans.
    // Look up exact coordinates only. Outside its footprint and on
    // incremental strips, use the ordinary sampler.
    let sharedPosts = 0
    function read(x, z, out, pos) {
      if (fine) {
        const size = fine.side * shift
        const col = (2 * (x - fine.x)) / d + size / 2
        const row = (2 * (z - fine.z)) / d + size / 2
        if (col >= 0 && row >= 0 && col < size && row < size) {
          const u = Math.floor(col / shift)
          const v = Math.floor(row / shift)
          const block = fine.blocks[v * fine.side + u]
          const index = ((row - v * shift) * edge + (col - u * shift)) * (compact ? 10 : stride)
          for (let i = 0; i < channels; i++) out[pos + i] = block[index + i]
          sharedPosts++
          return
        }
      }
      paint(c, frame, x, z, out, pos)
    }
    const previous = (bottom[column] ??= { heights: new Float32Array(shared * width * channels) })
    const row = previous.left === left && previous.top === top && previous.d === d ? shared : 0
    const start = left === east && top === north && d === spacing ? shared : 0
    if (row) a.set(previous.heights)
    for (let z = row; z < width; z++) {
      if (start) {
        const dst = z * width * channels
        a.copyWithin(dst, dst + shift * channels, dst + width * channels)
      }
      for (let x = start; x < width; x++)
        read(left + (x - guard) * d, top + (z - guard) * d, a, (z * width + x) * channels)
    }
    previous.left = left
    previous.top = top + shift * d
    previous.d = d
    previous.heights.set(a.subarray(shift * width * channels))
    east = left + shift * d
    north = top
    spacing = d
    const regular = pack(a, d, edge, compact)
    let vertices = regular
    if (close && mountainBand(d, close)) {
      vertices = shorePosts(
        regular,
        shift,
        (x, z) => a[((z + guard) * width + x + guard) * channels + 1],
        (x, z, out, i) => read(left + x, top + z, out, i),
        d,
        c.terrain === 0,
      )
    }
    return { vertices, sampled: (width - start) * (width - row) + (vertices.length - regular.length) / 8 - sharedPosts }
  }
}

export function heightCache(c, origin, detailed = true, firstLevel = 0, close = firstLevel === 0) {
  const frame = gridBasis(origin),
    sheets = []
  let spare = new Float32Array(size * size * channels)
  function refresh(i, x, z) {
    const old = sheets[i],
      d = pitch(i)
    if (old && x === old.x && z === old.z) return 0
    // The parent is already complete. Every second post in both
    // directions has the very same ray, including our two guard rows.
    // Use the raw seven channels and still build normals at this pitch.
    const parent = sheets[i + 1]
    const baseX = parent && (half + guard + (x - parent.x) / d) / 2
    const baseZ = parent && (half + guard + (z - parent.z) / d) / 2
    const a = spare
    spare = old?.a || new Float32Array(a.length)
    const dx = old ? (x - old.x) / d : size,
      dz = old ? (z - old.z) / d : size
    let count = 0
    for (let row = 0; row < size; row++) {
      const hz = row + dz
      const overlap = old && hz >= 0 && hz < size && Math.abs(dx) < size
      const lo = overlap ? Math.max(0, -dx) : 0,
        hi = overlap ? Math.min(size, size - dx) : 0
      if (hi > lo) {
        const start = (hz * size + dx + lo) * channels
        a.set(old.a.subarray(start, start + (hi - lo) * channels), (row * size + lo) * channels)
      }
      for (let col = 0; col < size; col++) {
        if (hi > lo && col === lo) {
          col = hi - 1
          continue
        }
        if (parent && ((row | col) & 1) === 0) {
          const from = ((baseZ + row / 2) * size + baseX + col / 2) * channels
          const to = (row * size + col) * channels
          for (let k = 0; k < channels; k++) a[to + k] = parent.a[from + k]
          count--
          continue
        }
        paint(
          c,
          frame,
          x + (col - half - guard) * d,
          z + (row - half - guard) * d,
          a,
          (row * size + col) * channels,
        )
      }
      count += size - hi + lo
    }
    sheets[i] = { x, z, a }
    return count
  }
  // A dropped network frame must not make a partially updated set of
  // patches visible. All changed levels travel in one transferable reply.
  function update(x, z, complete = false) {
    const changes = []
    let sampled = 0
    // A finer sheet follows the parent's published edges, including
    // any extra samples. Build outside in, publish in render order.
    for (let i = levelCount - 1; i >= firstLevel; i--) {
      const d = pitch(i),
        cx = snapped(x, d),
        cz = snapped(z, d)
      const older = sheets[i]
      const n = refresh(i, cx, cz)
      sampled += n
      if (!n && !complete) continue
      const sheet = sheets[i],
        parent = sheets[i + 1]
      const base = pack(sheet.a, d)
      const patch =
        detailed && (mountainBand(d, close) || parent?.detail)
          ? relief({
              sheet,
              close,
              coastal: c.terrain === 0,
              older,
              parent,
              d,
              line,
              stride,
              base,
              bed: (x, z) => sheet.a[((z + guard) * size + x + guard) * channels + 1],
              sample: (x, z, a, k) => paint(c, frame, cx - half * d + x, cz - half * d + z, a, k),
            })
          : { vertices: base }
      // The outermost crop needs its parent's post addresses. Copy
      // them before transfer so the worker keeps its own intact.
      if (close && firstLevel === i && d >= 16 && sheet.detail) {
        patch.posts = sheet.detail.posts.slice()
        // The 128 m mesh may split a second time inside a quarter.
        // A cropped 64 m midpoint morphs to that actual peak, too.
        if (sheet.detail.tips) patch.tips = sheet.detail.tips.slice()
      }
      sampled += patch.sampled || 0
      changes.push({ i, x: cx, z: cz, ...patch })
    }
    return { x, z, changes: changes.reverse(), sampled }
  }
  return { update }
}

export const morphLo = 59,
  morphHi = 74

// Every point on a fine perimeter must have finished its morph while
// its parent is still unmodified. In fine cells: half - r >= morphHi
// and half + r <= 2 * morphLo. Retain a whole cell on both sides to
// absorb projection roundoff, including on the outermost grid.
const travel = Math.min(half - morphHi, 2 * morphLo - half) - 1
export const clipRadius = (layer, d) => (travel + (layer.border || 0)) * d

// A pending request uses the same snapping and borders as the last
// complete response. Only its footprint can be predicted here.
export function clipBounds(layers, request) {
  let left = -Infinity,
    right = Infinity,
    top = -Infinity,
    bottom = Infinity
  for (const [i, v] of layers.entries()) {
    const d = pitch(i)
    const safe = clipRadius(v, d)
    const x = request ? snapped(request.x, d) : v.x
    const z = request ? snapped(request.z, d) : v.z
    left = Math.max(left, x - safe)
    right = Math.min(right, x + safe)
    top = Math.max(top, z - safe)
    bottom = Math.min(bottom, z + safe)
  }
  return { left, right, top, bottom }
}

// One 2 m survey for the narrow spring. The grid is aligned to every
// level that uses it. The extra ring feeds the same normal stencil as
// ordinary land, including when the projected location crosses a seam.
export const springOuter = 32
const springCells = springOuter / baseStep
export function springReverse(col, row) {
  return (col % springCells) + (row % springCells) === springCells - 1
}
export function springBounds(c, frame) {
  const s = c.spring
  if (!s) return null
  const gap = frame.u.map((q, k) => q * c.R - s.origin[k])
  if (dot3(gap, gap) > (chartSpan(c.R) * 2 + 8192) ** 2) return null
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity
  for (const along of [-22, 163])
    for (const dx of [-45, 50]) {
      const at = polar(s.origin.map((q, k) => q + (along + s.lip) * s.run[k] + dx * s.side[k]))
      const [x, z] = planePoint(frame, c.R, at)
      x0 = Math.min(x0, Math.floor(x / springOuter) * springOuter)
      x1 = Math.max(x1, Math.ceil(x / springOuter) * springOuter)
      z0 = Math.min(z0, Math.floor(z / springOuter) * springOuter)
      z1 = Math.max(z1, Math.ceil(z / springOuter) * springOuter)
    }
  return { x0, x1, z0, z1 }
}
export function springGrid(c, origin) {
  if (!c.spring) return null
  const frame = gridBasis(origin)
  const bounds = springBounds(c, frame)
  if (!bounds) return null
  const { x0, x1, z0, z1 } = bounds
  const cols = (x1 - x0) / baseStep + 1,
    rows = (z1 - z0) / baseStep + 1
  const width = cols + 2
  const a = new Float32Array(width * (rows + 2) * channels)
  for (let z = -1; z <= rows; z++)
    for (let x = -1; x <= cols; x++) {
      paint(c, frame, x0 + baseStep * x, z0 + baseStep * z, a, ((z + 1) * width + x + 1) * channels)
    }
  const posts = new Float32Array(cols * rows * stride)
  for (let z = 0; z < rows; z++)
    for (let x = 0; x < cols; x++) {
      const i = ((z + 1) * width + x + 1) * channels
      const k = (z * cols + x) * stride
      for (let j = 0; j < channels; j++) posts[k + j] = a[i + j]
      normal(a, i, 1, posts, k + 7, width)
      for (let j = 0; j < 10; j++) posts[k + 10 + j] = posts[k + j]
      // This patch holds detail to the 32 m transition. The next sheet
      // still receives the unmodified projected positions at that seam.
      posts[k + 20] = 1 / springOuter
    }
  return { posts, x0, x1, z0, z1, cols, rows }
}
