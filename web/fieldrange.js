import * as T from 'three'

// At a few pixels across even a thin boom can be half the outline. Combine
// the parts in their rest pose, keeping the real outline and painted sides.
// This is built once per catalogue entry, not per deployment or per frame.
export function distantFrame(
  { parts, center, radius },
  structural = false,
  { density = 22, local = false } = {},
) {
  const cells = new Map(),
    position = [],
    color = [],
    index = [],
    count = []
  // Put a boundary on the centre plane so two sides of a fine
  // central mast remain separate, even when thinner than one cell.
  const coarse = density / radius
  const span = (radius * 0.12) ** 2
  for (const { position: xyz, paint, metal, faces, vertices } of parts) {
    const map = new Uint32Array(vertices)
    // A long, thin support can collapse into a line even if the main
    // building still reads well. Keep triangulated cables and outer tips
    // on a finer grid. Share the decision between all faces at a vertex.
    const keep = structural && new Uint8Array(vertices)
    if (keep) {
      for (let i = 0; i < faces.length; i += 3) {
        let previous = 3 * faces[i + 2]
        for (let j = 0; j < 3; j++) {
          const next = 3 * faces[i + j]
          const dx = xyz[previous] - xyz[next],
            dy = xyz[previous + 1] - xyz[next + 1],
            dz = xyz[previous + 2] - xyz[next + 2]
          if (dx * dx + dy * dy + dz * dz > span) {
            keep[faces[i]] = keep[faces[i + 1]] = keep[faces[i + 2]] = 1
            break
          }
          previous = next
        }
      }
    }
    for (let i = 0; i < vertices; i++) {
      const k = i * 3
      const x = xyz[k] - center.x,
        y = xyz[k + 1] - center.y,
        z = xyz[k + 2] - center.z
      const fine = keep && (keep[i] || Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 0.73 * radius)
      const unit = fine ? coarse * 6 : coarse
      // Signed cell addresses fit within 9 bits even on the 264-cell grid.
      const key =
        (fine ? 1 << 27 : 0) +
        Math.floor(unit * x) * 262144 +
        Math.floor(unit * y) * 512 +
        Math.floor(unit * z)
      let cell = cells.get(key)
      if (cell === undefined) {
        cell = count.length
        cells.set(key, cell)
        position.push(0, 0, 0)
        color.push(0, 0, 0)
        count.push(0)
      }
      map[i] = cell
      count[cell]++
      const a = cell * 3
      position[a] += x
      position[a + 1] += y
      position[a + 2] += z
      const lamp = metal[4 * i + 2]
      const ao = metal[4 * i + 3]
      // The one-draw distant material lacks the deck atlas and specular
      // response of the plated shell. Keep a trace of the window light in
      // shadow and attenuate the diffuse response of bright cladding.
      const light =
        lamp > 0.01
          ? structural
            ? 0.67 + Math.min(1.8, lamp * 0.73)
            : 0.9 + Math.min(3, lamp)
          : structural
            ? 0.152 + 0.285 * ao
            : 0.39 + 0.49 * ao
      for (let j = 0; j < 3; j++) color[a + j] += light * paint[k + j]
      if (structural) {
        color[a] += 0.009
        color[a + 1] += 0.014
        color[a + 2] += 0.024
      }
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = map[faces[i]],
        b = map[faces[i + 1]],
        c = map[faces[i + 2]]
      if (a !== b && a !== c && b !== c) index.push(a, b, c)
    }
  }
  for (let i = 0; i < position.length; i++) {
    const n = count[Math.floor(i / 3)]
    position[i] /= n * radius
    color[i] /= n
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  if (!local) geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
