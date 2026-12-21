// The decision belongs to a square on the planet, independent of the
// eye and of the moving chart. Only the two innermost grids are regular.
export const mountainBand = (d, close = true) => d >= (close ? 8 : 32) && d <= 512

// The diagonal midpoint differs from the average of all four corners
// by |a+e-b-c| / 4. Keep smaller folds on the 32 m and 64 m sheets.
export function steep(a, b, c, e, d) {
  const fold = Math.abs(a + e - b - c)
  const rise = Math.max(a, b, c, e) - Math.min(a, b, c, e)
  return d <= 64 ? fold > d / 4 || rise > 3 * d : fold > d / 2 || rise > 3.5 * d
}

// An aligned ridge can have two identical diagonals. On each edge the
// four-point cubic midpoint differs from its chord by (a+b-prev-next)/16.
// For a predicted miss over 1/16 of the spacing, take real planet samples.
// The prediction never becomes a height. Both neighbours are inside the
// two guard rows even for cells just outside the mesh. The mesh indexes
// posts by row and column, while the root sampler uses metres.
export function refineCell(bed, x, z, d, step = 1) {
  const a = bed(x, z),
    b = bed(x + step, z),
    c = bed(x, z + step),
    e = bed(x + step, z + step)
  // Hold a common 25 cm threshold for the centre and the predicted
  // edge error on the two shore grids. Keep positions in physical metres.
  const tolerance = d < 32 ? 4 : d
  if (steep(a, b, c, e, tolerance)) return true
  if (d > 64) return false
  return (
    Math.abs(bed(x - step, z) + bed(x + 2 * step, z) - a - b) > tolerance ||
    Math.abs(bed(x - step, z + step) + bed(x + 2 * step, z + step) - c - e) > tolerance ||
    Math.abs(bed(x, z - step) + bed(x, z + 2 * step) - a - c) > tolerance ||
    Math.abs(bed(x + step, z - step) + bed(x + step, z + 2 * step) - b - e) > tolerance
  )
}

const block = 1024
function copyPost(extra, i, out, at) {
  const data = extra[Math.floor(i / block)],
    start = (i % block) * 10
  for (let j = 0; j < 10; j++) out[at + j] = data[start + j]
}

// Extra samples in a reserve block and on a full sheet must use the
// same decision, including the ghost cells outside all four sides.
function choices(bed, n, d) {
  const selected = new Uint8Array((n + 2) ** 2)
  for (let z = -1; z <= n; z++)
    for (let x = -1; x <= n; x++) selected[(z + 1) * (n + 2) + x + 1] = +refineCell(bed, x, z, d)
  return (x, z) => selected[(z + 1) * (n + 2) + x + 1]
}

// The 8 m strip carries just its new 4 m posts. Store the address on
// the doubled grid and the seven original Float32 channels. Normals,
// the collapse into the 16 m sheet and triangles use the same path as
// a freshly surveyed full sheet.
export function shorePosts(regular, n, bed, sample) {
  const active = choices(bed, n, 8)
  const side = 2 * n + 1
  const picks = []
  for (let z = 0; z <= n; z++)
    for (let x = 0; x <= n; x++) {
      const k = 2 * (z * side + x)
      if (!active(x, z)) continue
      if (x < n && active(x, z - 1)) picks.push(k + 1)
      if (z < n && active(x - 1, z)) picks.push(k + side)
      if (x < n && z < n) picks.push(k + side + 1)
    }
  if (!picks.length) return regular
  const out = new Float32Array(regular.length + 8 * picks.length)
  out.set(regular)
  let i = regular.length
  for (const k of picks) {
    out[i] = k
    sample(4 * (k % side), 4 * Math.floor(k / side), out, i + 1)
    i += 8
  }
  return out
}

// Each adaptive sheet keeps its original grid and adds a centre inside
// selected cells. Two neighbours share a new edge post only if both have
// centres. An extra centre inside a quarter never splits its perimeter.
export function relief({
  sheet,
  older,
  parent,
  d,
  line,
  stride,
  base,
  bed,
  sample,
  survey,
  close = true,
  pool,
}) {
  const n = line - 1,
    count = line * line,
    w = n * 2 + 1
  const up = parent?.detail
  const ox = up ? n / 2 + (sheet.x - parent.x) / d : 0,
    oz = up ? n / 2 + (sheet.z - parent.z) / d : 0
  const active = !survey && mountainBand(d, close) ? choices(bed, n, d) : () => false
  const copyParent = (id, out, at) => {
    if (up.vertices) {
      for (let j = 0; j < 10; j++) out[at + j] = up.vertices[id * stride + j]
    } else copyPost(up.extra, id - count, out, at)
  }
  const posts = pool ? (pool.posts ??= new Int32Array(w * w)).fill(0) : new Int32Array(w * w)
  let tips,
    added = 0
  const previous = older?.detail
  const dx = previous ? (2 * (sheet.x - older.x)) / d : 0,
    dz = previous ? (2 * (sheet.z - older.z)) / d : 0
  let sampled = 0
  // Positive IDs are surface samples. Negative IDs are only a subdivision
  // of an existing diagonal needed for the collapse to its parent.
  const extra = []
  const slab = () =>
    pool ? (pool.slabs[extra.length] ??= new Float32Array(block * 10)) : new Float32Array(block * 10)
  function read(id, j) {
    if (id < count) return base[id * stride + j]
    const i = id - count
    return extra[Math.floor(i / block)][(i % block) * 10 + j]
  }
  function put(x, z, last, a, b, c, e) {
    const id = count + added
    const pos = (added % block) * 10
    if (!pos) extra.push(slab())
    const data = extra[extra.length - 1]
    added++
    if (last > 0) {
      const p = last - count
      const arr = previous.extra[Math.floor(p / block)],
        start = (p % block) * 10
      for (let j = 0; j < 10; j++) data[pos + j] = arr[start + j]
      return id
    }
    sample(x * d, z * d, data, pos)
    sampled++
    if (c === undefined) {
      for (let j = 7; j < 10; j++) data[pos + j] = (read(a, j) + read(b, j)) * 0.5
    } else {
      // Cross both diagonals, using the same unshifted posts on every pass.
      const rx = read(e, 0) - read(a, 0),
        ry = read(e, 1) - read(a, 1),
        rz = read(e, 2) - read(a, 2)
      const sx = read(c, 0) - read(b, 0),
        sy = read(c, 1) - read(b, 1),
        sz = read(c, 2) - read(b, 2)
      const nx = sy * rz - sz * ry,
        ny = sz * rx - sx * rz,
        nz = sx * ry - sy * rx
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      data[pos + 7] = nx * inv
      data[pos + 8] = ny * inv
      data[pos + 9] = nz * inv
    }
    return id
  }
  function old(x, z) {
    return previous && x + dx >= 0 && z + dz >= 0 && x + dx < w && z + dz < w
      ? previous.posts[(z + dz) * w + x + dx]
      : 0
  }
  // A fan in the coarser grid crosses its NE and SW children along
  // the other diagonal. A synthetic centre on the fine diagonal can
  // follow either one at the two ends of the continuous morph.
  const cross = (x, z) => (x ^ z) & 1 && up?.posts[(oz + (z | 1)) * w + ox + (x | 1)] > 0
  // The original nodes of this sheet are twice as dense as the parent.
  // A post retained by the parent replaces the old diagonal interpolation.
  if (up)
    for (let z = 0; z <= n; z++)
      for (let x = 0; x <= n; x++) {
        const id = up.posts[(oz + z) * w + ox + x]
        if (id > 0) copyParent(id, base, (z * line + x) * stride + 10)
      }
  for (let z = 0; z <= n; z++)
    for (let x = 0; x <= n; x++) {
      const k = 2 * (z * w + x),
        a = z * line + x
      if (x < n && (survey ? survey[k + 1] : active(x, z) && active(x, z - 1)))
        posts[k + 1] = put(x + 0.5, z, old(2 * x + 1, 2 * z), a, a + 1)
      if (z < n && (survey ? survey[k + w] : active(x, z) && active(x - 1, z)))
        posts[k + w] = put(x, z + 0.5, old(2 * x, 2 * z + 1), a, a + line)
      if (x >= n || z >= n) continue
      if (survey ? survey[k + w + 1] : active(x, z))
        posts[k + w + 1] = put(x + 0.5, z + 0.5, old(2 * x + 1, 2 * z + 1), a, a + 1, a + line, a + line + 1)
      else if (cross(x, z)) {
        const i = added++
        if (!(i % block)) extra.push(slab())
        posts[k + w + 1] = -(count + i)
      }
    }
  // A second split is wholly inside a quarter whose four corners are
  // already real. The stricter threshold guarantees that this post also
  // exists as a first split in the next finer sheet (spacing d / 2).
  if (d >= 128 && added) {
    const side = w - 1
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const k = 2 * (z * w + x)
        if (posts[k + w + 1] <= 0) continue
        for (let v = 0; v < 2; v++)
          for (let u = 0; u < 2; u++) {
            const a = (z + v) * line + x + u,
              b = posts[k + 1 + 2 * v * w],
              c = posts[k + w + 2 * u],
              e = posts[k + w + 1]
            if (!b || !c || !steep(read(a, 1), read(b, 1), read(c, 1), read(e, 1), d * 0.625)) continue
            const px = 2 * x + u,
              pz = 2 * z + v
            const last =
              previous?.tips && px + dx >= 0 && pz + dz >= 0 && px + dx < side && pz + dz < side
                ? previous.tips[(pz + dz) * side + px + dx]
                : 0
            tips ??= new Uint32Array(side * side)
            tips[pz * side + px] = put(
              x + 0.25 + 0.5 * u,
              z + 0.25 + 0.5 * v,
              last,
              a,
              u === v ? b : c,
              u === v ? c : b,
              e,
            )
          }
      }
  }
  if (!added) return { vertices: base, sampled }
  sheet.detail = { posts, tips, extra }
  // Only the 4 m and 8 m surfaces have both vertical displacement
  // and extra vertices. A retained 4 m point is also an 8 m crest.
  // A synthetic centre interpolates across opposite diagonals.
  // A moving crop owns its working buffers. Grow in small slabs and
  // leave GPU storage in place if only a few cells change. A worker
  // snapshot is independently transferable and always tightly sized.
  const used = count + added
  const capacity = pool ? Math.max(base.length / stride, count + Math.ceil(added / block) * block) : used
  const vertices = pool && capacity * stride === base.length ? base : new Float32Array(capacity * stride)
  if (vertices !== base) vertices.set(base)
  let waveEdges
  if (close && (d === 4 || d === 8)) {
    waveEdges = pool?.edges?.length === capacity ? pool.edges.fill(0, 0, used) : new Uint8Array(capacity)
    if (pool) pool.edges = waveEdges
    if (d === 4 && up)
      for (let z = 0; z <= n; z++)
        for (let x = 0; x <= n; x++) if (up.posts[(oz + z) * w + ox + x] > 0) waveEdges[z * line + x] = 1
  }
  const copy = (id, v, p) => copyPost(extra, id - count, v, p)
  function average(id, a, b, start) {
    const pos = id * stride + start
    for (let j = 0; j < 10; j++)
      vertices[pos + j] = 0.5 * (vertices[a * stride + start + j] + vertices[b * stride + start + j])
  }
  function fill(id, a, b, parentId) {
    const pos = id * stride
    if (parentId > 0) copyParent(parentId, vertices, pos + 10)
    else average(id, a, b, 10)
    vertices[pos + 20] = 1 / d
  }
  const FaceIndex = capacity <= 65535 ? Uint16Array : Uint32Array
  const length = 6 * (n * n + capacity - count)
  const faces = pool?.faces?.length === length ? pool.faces : new FaceIndex(length)
  const rows = pool?.rows ?? new Uint32Array(n * line + 1)
  if (pool) {
    pool.rows = rows
    pool.faces = faces
  }
  let cursor = 0
  function face(a, b, c) {
    faces[cursor++] = a
    faces[cursor++] = b
    faces[cursor++] = c
  }
  for (let z = 0; z <= n; z++)
    for (let x = 0; x <= n; x++) {
      const k = (z * w + x) * 2,
        a = z * line + x
      if (z < n) rows[a] = cursor
      const l = z < n && posts[k + w],
        t = x < n && posts[k + 1]
      if (l) {
        copy(l, vertices, l * stride)
        fill(l, a, a + line)
      }
      if (t) {
        copy(t, vertices, t * stride)
        fill(t, a, a + 1)
      }
      if (x === n || z === n) continue
      const b = a + 1,
        c = a + line,
        e = c + 1
      const id = posts[k + w + 1],
        mid = Math.abs(id)
      if (!mid) {
        face(a, c, e)
        face(a, e, b)
        continue
      }
      if (id > 0) copy(id, vertices, id * stride)
      else {
        average(mid, a, e, 0)
        if (waveEdges) waveEdges[mid] = 2
      }
      const flip = cross(x, z)
      fill(mid, flip ? b : a, flip ? c : e, up?.tips?.[(oz + z) * (w - 1) + ox + x])
      const h = posts[k + 2 * w + 1],
        r = posts[k + w + 2]
      function quarter(u, v, corner, left, right) {
        const tip = tips?.[(2 * z + v) * (w - 1) + 2 * x + u]
        if (tip) {
          copy(tip, vertices, tip * stride)
          fill(tip, corner, mid)
          face(corner, left, tip)
          face(left, mid, tip)
          face(mid, right, tip)
          face(right, corner, tip)
        } else {
          if (left) face(corner, left, mid)
          if (right) face(mid, right, corner)
        }
      }
      quarter(0, 0, a, l, t)
      quarter(0, 1, c, h, l)
      quarter(1, 1, e, r, h)
      quarter(1, 0, b, t, r)
      if (!l) face(a, c, mid)
      if (!t) face(b, a, mid)
      if (!r) face(e, b, mid)
      if (!h) face(c, e, mid)
    }
  return { vertices, sampled, faces, rows, waveEdges, used }
}
