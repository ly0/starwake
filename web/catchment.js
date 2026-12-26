// Local catchment and residual relief of a periodic, signed survey.
export const edge = 768
const pack = (v) => Math.max(0, Math.min(255, Math.round(128 + v)))

export function drain(heights, size, wrap = true) {
  // Steepest descent to one of eight neighbours. Sweep by signed
  // sixteenth-metre height so a tributary is counted before its outlet.
  if (
    !(heights instanceof Int16Array) ||
    !Number.isInteger(size) ||
    size < 3 ||
    heights.length !== size * size
  )
    throw Error('高程区块不完整')
  const n = size * size
  const bins = new Uint32Array(65536)
  const next = new Uint32Array(n)
  const area = new Uint32Array(n)
  const width = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const h = heights[i] + 32768
    next[i] = bins[h]
    bins[h] = i + 1
  }
  const dir = new Int32Array(8)
  // On a bounded survey, an out-of-range coordinate stays put. A
  // collapsed diagonal then duplicates a steeper cardinal downhill
  // neighbour or the current cell. Neither can win the strict test.
  const horizontal = wrap ? size - 1 : 0,
    vertical = wrap ? n - size : 0
  const weights = [1, 1, 1, 1, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2]
  for (let h = bins.length - 1; h >= 0; h--) {
    for (let i = bins[h] - 1; i >= 0; i = next[i] - 1) {
      const x = i % size
      const left = x === 0 ? horizontal : -1,
        right = x === size - 1 ? -horizontal : 1
      const top = i < size ? vertical : -size,
        bottom = i >= n - size ? -vertical : size
      dir[0] = left
      dir[1] = right
      dir[2] = top
      dir[3] = bottom
      dir[4] = left + top
      dir[5] = left + bottom
      dir[6] = right + top
      dir[7] = right + bottom
      let best = 0,
        outlet = -1
      for (let j = 0; j < 8; j++) {
        const q = i + dir[j]
        const fall = (heights[i] - heights[q]) * weights[j]
        if (fall > best) {
          best = fall
          outlet = q
        }
      }
      area[i]++
      width[i] = Math.min(255, Math.round(26.5 * Math.log2(area[i])))
      if (outlet >= 0) area[outlet] += area[i]
    }
  }
  return { width, area }
}

export function mountainDetail(heights, size = edge) {
  if (size < 16) throw Error('高程区块过小')
  const { width } = drain(heights, size)
  const data = new Uint8Array(4 * heights.length)
  // Remove the long baseline measured by the terrain mesh. The residual
  // slope and signed curvature are useful at three quite different scales.
  const dx = new Float32Array(3),
    dz = new Float32Array(3),
    curve = new Float32Array(3)
  const ends = new Int32Array(3),
    starts = new Int32Array(3)
  for (let z = 0; z < size; z++) {
    for (let k = 0, d = 1; k < 3; k++, d *= 4) {
      starts[k] = ((z - d + size) % size) * size
      ends[k] = ((z + d) % size) * size
    }
    const row = z * size
    for (let x = 0; x < size; x++) {
      const i = row + x,
        h = heights[i]
      for (let k = 0, d = 1; k < 3; k++, d *= 4) {
        const a = heights[row + ((x - d + size) % size)],
          b = heights[row + ((x + d) % size)]
        const c = heights[starts[k] + x],
          e = heights[ends[k] + x]
        dx[k] = (b - a) / (32 * d)
        dz[k] = (e - c) / (32 * d)
        curve[k] = (a + b + c + e - 4 * h) / (64 * d)
      }
      data[4 * i] = pack(7.8 * (dx[0] - 0.29 * dx[1] - 0.54 * dx[2]))
      data[4 * i + 1] = pack(7.8 * (dz[0] - 0.29 * dz[1] - 0.54 * dz[2]))
      data[4 * i + 2] = pack(13.7 * curve[0] + 8.6 * curve[1] + 4.7 * curve[2])
      data[4 * i + 3] = width[i]
    }
  }
  return data
}
