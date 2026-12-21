// Shared by the survey worker and the local (non-worker) path. Nothing
// here requires a renderer. Each batch owns views into one transfer.
import { gridBasis } from './heightfield.js'
import { treeStride, apron } from './stand.js'

// The last live branches in the vertex shader reach 397 and 830 m.
// Keep the entire survey margin for both sets. Two extra metres cover
// the tangent-plane stretch near a chart edge.
export const innerBranches = 399,
  outerBranches = 832

// Orient each tree, rock and grass tuft to the actual ground vertical.
// Write directly in the column-major order of the instance attribute.
export function plantingFrame(radius, origin) {
  const frame = gridBasis(origin)
  const nx = frame.e[1],
    ny = frame.u[1],
    nz = -frame.n[1]
  return function place(m, j, x, y, z, yaw, width, height, depth = width, cell) {
    const v = radius + y
    const inverse = 1 / Math.sqrt(x * x + v * v + z * z)
    const ux = x * inverse,
      uy = v * inverse,
      uz = z * inverse
    let ex = ny * uz - nz * uy,
      ey = nz * ux - nx * uz,
      ez = nx * uy - ny * ux
    const len = ex * ex + ey * ey + ez * ez
    if (len < 1e-20) {
      ex = 1
      ey = ez = 0
    } else {
      const scale = 1 / Math.sqrt(len)
      ex *= scale
      ey *= scale
      ez *= scale
    }
    const sx = ey * uz - ez * uy,
      sy = ez * ux - ex * uz,
      sz = ex * uy - ey * ux
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const i = j * 16
    m[i] = (ex * c - sx * s) * width
    m[i + 1] = (ey * c - sy * s) * width
    m[i + 2] = (ez * c - sz * s) * width
    m[i + 3] = 0
    m[i + 4] = ux * height
    m[i + 5] = uy * height
    m[i + 6] = uz * height
    m[i + 7] = 0
    m[i + 8] = (ex * s + sx * c) * depth
    m[i + 9] = (ey * s + sy * c) * depth
    m[i + 10] = (ez * s + sz * c) * depth
    m[i + 11] = 0
    // The axes above need the full position on the sphere. A grass
    // cell supplies its own translation through its parent mesh.
    m[i + 12] = cell ? x - cell.x : x
    m[i + 13] = y
    m[i + 14] = cell ? z - cell.z : z
    m[i + 15] = 1
  }
}

// Include the displacement from every hillside mesh in the shadow bound.
export function branchRadius(items, i, radius) {
  const h = items[i + 1]
  let delta = 0
  for (let k = 7; k <= 12; k++) delta = Math.max(delta, Math.abs(items[i + k] - h))
  const lift = (delta * Math.hypot(items[i], radius + h, items[i + 2])) / (radius + h)
  return Math.hypot(items[i + 4] * 0.6, items[i + 5]) + lift + 1
}

export function packStand(radius, at, items, cx, cz, buffer = 0) {
  // The nearest ready stand can still be the one from before a turn.
  // Keep the close geometry over its entire advertised shoulder.
  const nearSquared = (innerBranches + apron + buffer + 2) ** 2
  const middleSquared = (outerBranches + apron + buffer + 2) ** 2
  const place = plantingFrame(radius, at)
  const groups = new Map()
  const range2 = (i) => {
    // The survey centre is on the chart plane. A trunk on a ridge
    // above it can have different x,z even on the same planet ray.
    const project = radius / (radius + items[i + 1])
    return (items[i] * project - cx) ** 2 + (items[i + 2] * project - cz) ** 2
  }
  let size = 0
  for (let i = 0; i < items.length; i += treeStride) {
    const kind = items[i + 3],
      d2 = range2(i)
    const key = kind * 100 + Math.floor(items[i + 6] * 3.9999)
    for (let lod = 0; lod <= 2; lod++) {
      if (kind !== 4 && ((lod === 0 && d2 > nearSquared) || (lod === 1 && d2 > middleSquared))) continue
      const k = key + lod * 10
      let group = groups.get(k)
      if (!group) {
        group = { key: k, kind, lod, indices: [] }
        groups.set(k, group)
      }
      group.indices.push(i)
      // Matrix, color, two sets of root heights and optional shadow radius.
      size += kind === 1 && lod < 2 ? 27 : 26
      // Only trees need the overlapping branches of the next level.
      if (kind !== 1) break
    }
  }
  const data = new Float32Array(size)
  let offset = 0
  function reserve(n) {
    const begin = offset
    offset += n
    return data.subarray(begin, offset)
  }
  const layers = []
  for (const { key, kind, lod, indices } of groups.values()) {
    const count = indices.length
    const matrix = reserve(16 * count),
      color = reserve(3 * count),
      lower = reserve(3 * count),
      upper = reserve(4 * count)
    const bounds = kind === 1 && lod < 2 ? reserve(count) : null
    if (bounds) indices.sort((a, b) => range2(a) - range2(b))
    for (let j = 0; j < count; j++) {
      const i = indices[j],
        seed = items[i + 6]
      place(matrix, j, items[i], items[i + 1], items[i + 2], seed * Math.PI * 2, items[i + 5], items[i + 4])
      const shade = 0.76 + seed * 0.42
      color[3 * j] = shade
      color[3 * j + 1] = shade * (0.95 + 0.14 * seed)
      color[3 * j + 2] = shade * (0.98 + 0.096 * seed)
      for (let k = 0; k < 3; k++) {
        lower[3 * j + k] = items[i + 7 + k]
        upper[4 * j + k] = items[i + 10 + k]
      }
      // 3 is the sample deposit. 4/5 have no finer neighbour.
      const d2 = range2(i)
      upper[4 * j + 3] =
        kind === 4 ? 3 : lod === 1 && d2 > nearSquared ? 4 : lod === 2 && d2 > middleSquared ? 5 : lod
      if (bounds) bounds[j] = branchRadius(items, i, radius)
    }
    layers.push({ key, kind, lod, count, matrix, color, lower, upper, bounds })
  }
  return { buffer: data.buffer, layers }
}
