// Four surveys share a landing site's orthographic east/south grid.
// The central one can distinguish two adjacent 4 m gullies. The last
// reaches the headlands 10 km out. No part of the survey wraps to the
// opposite shore, including the catchment upstream from a cliff.
import { drain } from './catchment.js'

export const coastSize = 384
export const coastSteps = [4, 10, 24, 60]
const byte = (x) => Math.min(255, Math.max(0, Math.round(x)))

export function chartHeights(c, site, pitch, size = coastSize) {
  const { e, n, u } = c.stoneAxes[site]
  const heights = new Float32Array(size * size)
  const radius2 = c.R * c.R
  // Invert the projection used by Crust.faults. South is positive
  // because pathXZ is measured on the station's local x,z axes.
  for (let row = 0, j = 0; row < size; row++) {
    const z = (row - size / 2) * pitch
    for (let col = 0; col < size; col++) {
      const x = (col - size / 2) * pitch
      const y = Math.sqrt(radius2 - x * x - z * z)
      if (!Number.isFinite(y)) throw Error('地表区段超出星球半径')
      heights[j++] = c.height(
        u[0] * y + e[0] * x - n[0] * z,
        u[1] * y + e[1] * x - n[1] * z,
        u[2] * y + e[2] * x - n[2] * z,
      )
    }
  }
  return heights
}

export function foldCoast(heights, pitch, size, rgba = new Uint8Array(size * size * 4)) {
  if (
    !(heights instanceof Float32Array) ||
    !Number.isInteger(size) ||
    size < 36 ||
    heights.length !== size * size ||
    !(pitch > 0) ||
    rgba.length !== heights.length * 4
  )
    throw Error('海崖测量区段无效')
  const bed = Int16Array.from(heights, (h) => Math.max(-32768, Math.min(32767, Math.round(8 * h))))
  const { width } = drain(bed, size, false)
  for (let v = 1; v < size - 1; v++) {
    for (let x = 1; x < size - 1; x++) {
      const i = v * size + x,
        h = heights[i]
      const gx = (heights[i + 1] - heights[i - 1]) / (2 * pitch)
      const gz = (heights[i + size] - heights[i - size]) / (2 * pitch)
      const norm = 127 / Math.sqrt(1 + gx * gx + gz * gz)
      let fold = 0
      for (let d = 1; d <= 16; d *= 4) {
        const k = Math.min(x, size - x - 1, v, size - v - 1, d)
        fold +=
          (heights[i - k] + heights[i + k] + heights[i - k * size] + heights[i + k * size] - 4 * h) /
          (4 * pitch * k)
      }
      const j = 4 * i
      // Outward normal, signed curvature in three neighbourhoods and
      // log upstream area. Use physical slopes on all four pitches.
      rgba[j] = byte(128 - gx * norm)
      rgba[j + 1] = byte(128 - gz * norm)
      rgba[j + 2] = byte(128 + fold * 115)
      rgba[j + 3] = width[i]
    }
  }
  return rgba
}

export function cliffSurvey(c, site) {
  const length = 4 * coastSize * coastSize
  const data = new Uint8Array(length * coastSteps.length)
  for (let i = 0; i < coastSteps.length; i++) {
    const step = coastSteps[i]
    const heights = chartHeights(c, site, step)
    foldCoast(heights, step, coastSize, data.subarray(i * length, (i + 1) * length))
  }
  return data
}
