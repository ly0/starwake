// The decision belongs to a square on the planet, independent of the
// eye and of the moving chart. The three inner grids remain regular.
export const mountainBand = (d) => d >= 32 && d <= 512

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
  if (steep(a, b, c, e, d)) return true
  if (d > 64) return false
  return (
    Math.abs(bed(x - step, z) + bed(x + 2 * step, z) - a - b) > d ||
    Math.abs(bed(x - step, z + step) + bed(x + 2 * step, z + step) - c - e) > d ||
    Math.abs(bed(x, z - step) + bed(x, z + 2 * step) - a - c) > d ||
    Math.abs(bed(x + step, z - step) + bed(x + step, z + 2 * step) - b - e) > d
  )
}

const block = 1024
function copyPost(extra, i, out, at) {
  const data = extra[Math.floor(i / block)],
    start = (i % block) * 10
  for (let j = 0; j < 10; j++) out[at + j] = data[start + j]
}

// Each adaptive sheet keeps its original grid and adds a centre inside
// selected cells. Two neighbours share a new edge post only if both have
// centres. An extra centre inside a quarter never splits its perimeter.
export function relief({ sheet, older, parent, d, line, stride, base, bed, sample }) {
  const n = line - 1,
    count = line * line,
    w = n * 2 + 1
  const up = parent?.detail
  const ox = up ? n / 2 + (sheet.x - parent.x) / d : 0,
    oz = up ? n / 2 + (sheet.z - parent.z) / d : 0
  const selected = new Uint8Array((n + 2) * (n + 2))
  const active = (x, z) => selected[(z + 1) * (n + 2) + x + 1]
  if (mountainBand(d)) {
    for (let z = -1; z <= n; z++)
      for (let x = -1; x <= n; x++) {
        selected[(z + 1) * (n + 2) + x + 1] = +refineCell(bed, x, z, d)
      }
  }
  const posts = new Int32Array(w * w)
  let tips,
    added = 0
  const previous = older?.detail
  const dx = previous ? (2 * (sheet.x - older.x)) / d : 0,
    dz = previous ? (2 * (sheet.z - older.z)) / d : 0
  let sampled = 0
  // Positive IDs are surface samples. Negative IDs are only a subdivision
  // of an existing diagonal needed for the collapse to its parent.
  const extra = []
  function read(id, j) {
    if (id < count) return base[id * stride + j]
    const i = id - count
    return extra[Math.floor(i / block)][(i % block) * 10 + j]
  }
  function put(x, z, last, a, b, c, e) {
    const id = count + added
    const pos = (added % block) * 10
    if (!pos) extra.push(new Float32Array(block * 10))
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
        if (id > 0) copyPost(up.extra, id - count, base, (z * line + x) * stride + 10)
      }
  for (let z = 0; z <= n; z++)
    for (let x = 0; x <= n; x++) {
      const k = 2 * (z * w + x),
        a = z * line + x
      if (x < n && active(x, z) && active(x, z - 1))
        posts[k + 1] = put(x + 0.5, z, old(2 * x + 1, 2 * z), a, a + 1)
      if (z < n && active(x, z) && active(x - 1, z))
        posts[k + w] = put(x, z + 0.5, old(2 * x, 2 * z + 1), a, a + line)
      if (x >= n || z >= n) continue
      if (active(x, z))
        posts[k + w + 1] = put(x + 0.5, z + 0.5, old(2 * x + 1, 2 * z + 1), a, a + 1, a + line, a + line + 1)
      else if (cross(x, z)) {
        const i = added++
        if (!(i % block)) extra.push(new Float32Array(block * 10))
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
  const copy = (id, v, p) => copyPost(extra, id - count, v, p)
  const vertices = new Float32Array((count + added) * stride)
  vertices.set(base)
  function average(id, a, b, start) {
    const pos = id * stride + start
    for (let j = 0; j < 10; j++)
      vertices[pos + j] = 0.5 * (vertices[a * stride + start + j] + vertices[b * stride + start + j])
  }
  function fill(id, a, b, parentId) {
    const pos = id * stride
    if (parentId > 0) copyPost(up.extra, parentId - count, vertices, pos + 10)
    else average(id, a, b, 10)
    vertices[pos + 20] = 1 / d
  }
  const FaceIndex = count + added <= 65535 ? Uint16Array : Uint32Array
  const faces = new FaceIndex(6 * (n * n + added))
  const rows = new Uint32Array(n * line + 1)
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
      else average(mid, a, e, 0)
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
  return { vertices, sampled, faces, rows }
}
