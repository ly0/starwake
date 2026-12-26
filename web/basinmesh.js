// Retain a narrow elevated stream when adjacent clipmap levels have
// steps as large as its width. Each exit ring still has its original
// edges and row addresses for moving cutouts and camera culling.
import { baseStep, line, stride, indices, springOuter } from './heightfield.js'

let full
const cells = line - 1
export function springMesh(patch, mesh, left, top, step, radius, pool = {}) {
  if (!patch || step > springOuter) return mesh
  const { x0, x1, z0, z1, cols, rows: height, posts } = patch
  const ax = (x0 - left) / step,
    bx = (x1 - left) / step,
    az = (z0 - top) / step,
    bz = (z1 - top) / step
  const l = Math.max(0, ax),
    r = Math.min(cells, bx),
    u = Math.max(0, az),
    v = Math.min(cells, bz)
  if (l >= r || u >= v) return mesh
  const a = mesh.vertices,
    base = a.length / stride,
    m = step / baseStep
  const source = mesh.faces || (full ??= indices())
  const offset = (x, z) => (mesh.rows ? mesh.rows[z * line + x] : 6 * (z * cells + x))
  const capacity = a.length + posts.length
  if (pool.vertices?.length !== capacity) pool.vertices = new Float32Array(capacity)
  const size = source.length + 6 * (cols - 1) * (height - 1)
  if (pool.faces?.length !== size) pool.faces = new Uint32Array(size)
  const vertices = pool.vertices,
    faces = pool.faces
  const rows = (pool.rows ??= new Uint32Array(cells * line + 1))
  vertices.set(a)
  vertices.set(posts, a.length)
  const used = capacity / stride
  let waveEdges
  if (mesh.waveEdges) {
    if (pool.waves?.length !== used) pool.waves = new Uint8Array(used)
    waveEdges = pool.waves
    waveEdges.set(mesh.waveEdges)
  }
  let cursor = 0
  function tri(i, j, k) {
    faces[cursor++] = i
    faces[cursor++] = j
    faces[cursor++] = k
  }
  function stable(x, y) {
    return base + (y - az) * m * cols + (x - ax) * m
  }
  function corner(x, y) {
    return x === ax || x === bx || y === az || y === bz ? y * line + x : stable(x, y)
  }
  function span(x, z, end) {
    const first = offset(x, z),
      last = offset(end, z)
    for (let i = x; i <= end; i++) rows[z * line + i] = cursor + offset(i, z) - first
    faces.set(source.subarray(first, last), cursor)
    cursor += last - first
  }
  // A 64 m fan also splits its NE and SW quarters along the
  // reverse diagonal. Use the same 2 m edges at every detail level,
  // independent of how the camera partitions the reach.
  const spanCells = springOuter / baseStep
  function square(i, x, z) {
    if ((x % spanCells) + (z % spanCells) === spanCells - 1) {
      tri(i, i + cols, i + 1)
      tri(i + 1, i + cols, i + cols + 1)
    } else {
      tri(i, i + cols, i + cols + 1)
      tri(i, i + cols + 1, i + 1)
    }
  }
  // The surrounding sheet may have one measured midpoint or none.
  // Retain exactly those vertices. Any synthetic diagonal is interior.
  function middle(x, z, px, pz) {
    if (!mesh.faces || m === 1) return -1
    const targetX = left + px * step,
      targetZ = top + pz * step
    const last = offset(x + 1, z)
    for (let j = offset(x, z); j < last; j++) {
      const id = source[j]
      if (id < line * line) continue
      const k = id * stride
      const q = radius / (radius + a[k + 1])
      if (Math.abs(a[k] * q - targetX) < step * 0.125 && Math.abs(a[k + 2] * q - targetZ) < step * 0.125)
        return id
    }
    return -1
  }
  // Join a coarse perimeter to the inner row. Advance the nearer end
  // of the two polylines, preserving triangle winding at all four corners.
  function stitch(first, last, origin, advance, inward, outer, mid) {
    let i = 0,
      j = 1,
      old = first,
      inner = origin + advance + inward
    const delta = outer ? (mid < 0 ? m : m / 2) : 1
    while (i < m || j < m - 1) {
      if (i < m && (j === m - 1 || i + delta <= j + 1)) {
        i += delta
        const next = i === m ? last : outer ? mid : origin + advance * i
        tri(old, next, inner)
        old = next
      } else {
        tri(old, inner + advance, inner)
        inner += advance
        j++
      }
    }
  }
  function rim(x, z, i) {
    const sw = corner(x, z + 1),
      se = corner(x + 1, z + 1),
      ne = corner(x + 1, z),
      nw = corner(x, z)
    if (m === 1) {
      tri(nw, sw, se)
      tri(nw, se, ne)
      return
    }
    for (let w = 1; w < m - 1; w++)
      for (let t = 1; t < m - 1; t++) square(i + w * cols + t, (x - ax) * m + t, (z - az) * m + w)
    const west = x === ax,
      east = x + 1 === bx,
      north = z === az,
      south = z + 1 === bz
    stitch(nw, sw, i, cols, 1, west, west ? middle(x, z, x, z + 0.5) : -1)
    stitch(sw, se, i + m * cols, 1, -cols, south, south ? middle(x, z, x + 0.5, z + 1) : -1)
    stitch(se, ne, i + m * cols + m, -cols, -1, east, east ? middle(x, z, x + 1, z + 0.5) : -1)
    stitch(ne, nw, i + m, -1, cols, north, north ? middle(x, z, x + 0.5, z) : -1)
  }
  // Collapse onto the original fan, including its synthetic centre.
  // Each edge lies on an existing segment. Preserve measured parent
  // centres, including where the neighbourhood is clipped by a tile.
  function project(i, x, z) {
    const tl = (z * line + x) * stride + 10,
      tr = tl + stride,
      bl = tl + line * stride,
      br = bl + stride,
      mid = middle(x, z, x + 0.5, z + 0.5) * stride + 10
    for (let w = 0; w <= m; w++)
      for (let j = 0; j <= m; j++) {
        const k = (i + w * cols + j) * stride + 10
        const f = j / m,
          g = w / m
        const nw = Math.max(0, 1 - f - g),
          ne = Math.max(0, f - g),
          sw = Math.max(0, g - f),
          se = Math.max(0, f + g - 1),
          middleWeight = 2 * Math.min(f, g, 1 - f, 1 - g)
        for (let q = 0; q < 10; q++) {
          const center = mid < 0 ? (a[tl + q] + a[br + q]) * 0.5 : a[mid + q]
          vertices[k + q] =
            a[tl + q] * nw + a[tr + q] * ne + a[bl + q] * sw + a[br + q] * se + center * middleWeight
        }
      }
  }
  for (let z = 0; z < cells; z++) {
    if (z < u || z >= v) {
      span(0, z, cells)
      continue
    }
    span(0, z, l)
    for (let x = l; x < r; x++) {
      rows[z * line + x] = cursor
      const i = stable(x, z)
      if (step === springOuter) project(i, x, z)
      if (x === ax || x + 1 === bx || z === az || z + 1 === bz) rim(x, z, i)
      else
        for (let w = 0; w < m; w++)
          for (let j = 0; j < m; j++) square(i + w * cols + j, (x - ax) * m + j, (z - az) * m + w)
    }
    span(r, z, cells)
  }
  rows[cells * line] = cursor
  return { vertices, faces, rows, used, waveEdges }
}
