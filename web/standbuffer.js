// Shared by the survey worker and the local (non-worker) path. Nothing
// here requires a renderer. Each batch owns views into one transfer.
import { groveBits, tintTree } from './greenwood.js'
import { jitter } from './crust.js'
import { plantingFrame } from './planting.js'
export { plantingFrame } from './planting.js'
import { treeStride, apron } from './stand.js'

// The last live branches in the vertex shader reach 397 and 830 m.
// Keep the entire survey margin for both sets. Two extra metres cover
// the tangent-plane stretch near a chart edge.
export const innerBranches = 399,
  outerBranches = 832

// Include the displacement from every hillside mesh in the shadow bound.
export function branchRadius(items, i, radius) {
  const h = items[i + 1]
  let delta = 0
  for (let k = 7; k <= 12; k++) delta = Math.max(delta, Math.abs(items[i + k] - h))
  const lift = (delta * Math.hypot(items[i], radius + h, items[i + 2])) / (radius + h)
  return Math.hypot(items[i + 4] * 0.6, items[i + 5]) + lift + 1
}

// The survey salt advances by a fixed step across neighbouring cells.
// Separating these channels prevents rows of identical, aligned slabs.
const skerry = (seed, channel) => 0.5 + 0.5 * jitter(Math.trunc(seed * 4294967296) + channel)
// Support-root groves give way to tall palms, then spreading hardwoods.
// The island colour and azimuth are decorrelated from the species.
function islandTree(seed, height) {
  const coin = skerry(seed, 439)
  if (height < 12.1 || (height < 18 && coin < 0.26)) return 6
  if (height < 23 || (height < 29 && coin < 0.56)) return 7
  return coin < 0.57 ? 8 : 9
}
export function packStand(radius, at, items, cx, cz, buffer = 0, shore = false) {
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
    // Young trees vary in leaf shape independently of the mature stand.
    const tree = kind === 1 && items[i + 4] < 18
    // A signed instance tag selects the overhanging shelves while
    // retaining the full 12-bit strike and 11-bit water depth.
    const stream = kind === 0 && Math.abs(items[i + 6]) >= 2
    const seed = stream
      ? (((Math.abs(items[i + 6]) - 2) * 4194304) % 4096) / 4096
      : shore && kind === 0
        ? skerry(items[i + 6], 93)
        : items[i + 6]
    const bits = kind === 1 ? groveBits(seed) : -1
    const variety =
      bits >= 0
        ? bits & 15
        : kind === 1 && seed <= -1
          ? islandTree(-1 - seed, items[i + 4])
          : kind === 4
            ? Math.min(4, Math.floor(seed * 5))
            : tree
              ? seed >= 0.5
                ? 4 + Number(seed >= 0.75)
                : Math.floor(seed * 7.9999)
              : stream && items[i + 6] < 0
                ? 8 + Number(seed >= 0.5)
                : (stream ? 4 : 0) + Math.floor(seed * (stream ? 4 : 3.9999))
    const key = kind * 100 + variety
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
        stream = kind === 0 && Math.abs(items[i + 6]) >= 2,
        word = stream ? (Math.abs(items[i + 6]) - 2) * 4194304 : 0,
        coastal = (shore && kind === 0 && !stream) || (kind === 1 && items[i + 6] <= -1),
        seed = stream ? (word % 4096) / 4096 : coastal ? skerry(items[i + 6], 1981) : items[i + 6]
      const bits = kind === 1 ? groveBits(seed) : -1
      const turn =
        bits >= 0
          ? ((bits >> 4) & 511) / 512
          : stream
            ? (seed * 4) % 1
            : coastal
              ? skerry(items[i + 6], 607)
              : kind === 4
                ? seed * 5
                : kind === 1 && items[i + 4] < 18
                  ? seed * 6
                  : seed
      // Side growth is sometimes curtailed. Preserve the server's
      // longest radius, the full height and the planted position.
      const breadth = items[i + 5]
      const depth = bits < 0 ? breadth : breadth * (0.893 + 0.107 * jitter(bits + 8821))
      place(matrix, j, items[i], items[i + 1], items[i + 2], turn * Math.PI * 2, breadth, items[i + 4], depth)
      if (bits >= 0) tintTree(color, j * 3, bits)
      else {
        const shade = kind === 4 ? 1 : 0.76 + seed * 0.42
        color[3 * j] = shade
        // Negative green carries depth to the material without adding a vertex stream.
        color[3 * j + 1] = stream ? (word >>> 12) * 0.01 - 26 : kind === 4 ? 1 : shade * (0.95 + 0.14 * seed)
        color[3 * j + 2] = kind === 4 ? 1 : shade * (0.98 + 0.096 * seed)
      }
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
