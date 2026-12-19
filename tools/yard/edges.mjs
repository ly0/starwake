// The runtime mesh has deliberately split hard normals. Match the two
// sides of an edge in model space so a segment seam in a long curved
// bridge is not mistaken for a machined outside corner.
export function edges(position, normal) {
  const byPoint = new Map(),
    open = new Map()
  const knots = new Uint32Array(position.length / 3)
  const stamps = new Uint8Array(knots.length / 4)
  for (let i = 0; i < knots.length; i++) {
    const id = [0, 1, 2].map((k) => Math.round(position[3 * i + k] * 1024)).join('/')
    if (!byPoint.has(id)) byPoint.set(id, byPoint.size + 1)
    knots[i] = byPoint.get(id)
  }
  const base = byPoint.size + 1
  function dot(i, j, other) {
    let v = 0
    for (let k = 0; k < 3; k++) v += other[3 * i + k] * normal[3 * j + k]
    return v
  }
  function seam(i, j) {
    const c = dot(i, j, normal)
    // Two bits per edge. 0 = smooth or open, 1 = inside,
    // 2 = shallow outside join, 3 = sharp outside corner.
    if (c > 0.93 || c < -0.96) return
    const center = (i & ~3) + ((i + 2) & 3)
    const s = dot(center, j, position) - dot(i, j, position)
    const code = s > 0.0002 ? 1 : c > 0.57 ? 2 : 3
    stamps[i >> 2] |= code << ((i & 3) * 2)
  }
  for (let i = 0; i < knots.length; i++) {
    const a = knots[i],
      b = knots[(i & ~3) + ((i + 1) & 3)]
    if (a === b) continue
    const other = open.get(b * base + a)
    if (other == null) {
      open.set(a * base + b, i)
      continue
    }
    open.delete(b * base + a)
    seam(i, other)
    seam(other, i)
  }
  return stamps
}
