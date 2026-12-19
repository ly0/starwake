import * as T from 'three'

// At a few pixels across even a thin boom can be half the outline. Combine
// the parts in their rest pose, keeping the real outline and painted sides.
// This is built once per catalogue entry, not per deployment or per frame.
export function distantFrame({ parts, center, radius }) {
  const cells = new Map(),
    position = [],
    color = [],
    index = [],
    count = []
  // Put a boundary on the centre plane so two sides of a fine
  // central mast remain separate, even when thinner than one cell.
  const unit = 22 / radius
  for (const { position: xyz, paint, metal, faces, vertices } of parts) {
    const map = new Uint32Array(vertices)
    for (let i = 0; i < vertices; i++) {
      const k = i * 3
      const x = xyz[k] - center.x,
        y = xyz[k + 1] - center.y,
        z = xyz[k + 2] - center.z
      const key = Math.floor(unit * x) * 4096 + Math.floor(unit * y) * 64 + Math.floor(unit * z)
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
      const light = lamp > 0.01 ? 0.9 + Math.min(3, lamp) : 0.39 + 0.49 * metal[4 * i + 3]
      for (let j = 0; j < 3; j++) color[a + j] += light * paint[k + j]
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
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
