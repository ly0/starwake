// Small plants and scree share the globally addressed meadow lattice.
// A specimen is below landing-gear clearance. Actual trees and large
// obstacles are selected by the server and mirrored by Crust.scatter.
import { jitter, rockNoise, unitPoint } from './crust.js'
// Column-major transform, linear tint, parent-grid displacement and specimen.
export const litterStride = 21

export function understory(items, c, p, id, u, h, v, level, dx, dz, stamp, altitude = h) {
  const shore = level < 12
  if (level < -6.2 || level > 703) return
  const density = 0.5 + 0.5 * jitter(id + 67)
  if (density > (shore ? 0.56 : 0.14)) return
  const norm2 = dx * dx + dz * dz
  if (norm2 > 3.5) return
  const q = unitPoint(p, c.R)
  // Tree gaps, damp hollows, gravel fans and abraded beaches each
  // support different companions. Keep patches irregular across tiles.
  const patch = rockNoise(c.seed + 130, ...q, 13.5) + 0.49 * rockNoise(c.seed + 134, ...q, 6)
  const broad = rockNoise(c.seed + 28, ...q, 349)
  const riverbed = level < 2.4
  const type = 0.5 + 0.5 * jitter(id + 69)
  const rank = 0.5 + 0.5 * jitter(id + 70)
  const growth = 0.5 + 0.5 * jitter(id + 71)
  let model = -1
  let scale = 1
  // Damp meadow grades into reeds. The small wind-swept crowns are
  // rooted just under the bank and share the same global scatter key.
  // local Y can be several metres below the geodetic altitude.
  // Distinguish river stage from mean sea level before placing rushes.
  const tidal = c.terrain === 0 && altitude - level < 2.8
  if (!tidal && level > -0.61 && level < 3.85 && norm2 < 0.49) {
    const damp = rockNoise(c.seed + 136, ...q, 29) + patch * 0.71
    if (density < 0.285 + 0.32 * damp && type > 0.23) {
      const seed =
        level < 0.46 ? 16 : level < 1.45 && rank > 0.38 ? 17 : level < 2.85 && rank > 0.82 ? 19 : 18
      const size = (0.53 + 0.62 * growth) * (1.02 + 0.162 * patch)
      stamp(
        items,
        u,
        h,
        v,
        dx,
        dz,
        seed,
        Math.PI * jitter(id + 73),
        size,
        0.84 + 0.37 * rank,
        jitter(id + 74),
      )
      return
    }
  }
  if (shore || norm2 > 0.425 || broad < -0.31 || level > 583) {
    const load =
      tidal && shore
        ? 0.119 + 0.333 * patch + (level < 0 ? 0.124 : 0)
        : shore
          ? 0.25 + 0.23 * patch
          : 0.072 + 0.106 * patch
    if (density > load) return
    if (!riverbed && level > 3 && norm2 < 0.21 && type < 0.18 && level < 518) {
      model = rank < 0.45 ? 14 : 15
      scale = 0.75 + growth * 0.61
    } else {
      model = 8 + Math.floor(rank * 5.999)
      scale = (shore ? 0.105 : 0.18) + growth * growth * (shore ? 0.735 : 0.58)
      if (level < -2) scale *= 1.18
    }
  } else {
    if (density > 0.072 + 0.145 * patch) return
    if (type < 0.011 && norm2 < 0.125) {
      model = 14
      scale = 0.91 + growth * 1.11
    } else if (type < 0.038 && norm2 < 0.22) {
      model = 15
      scale = 1.08 + 0.78 * growth
    } else if (type < 0.53 - 0.19 * patch) {
      model = Math.floor(rank * 3.999)
      scale = 0.88 + growth * 1.4
    } else {
      model = 4 + Math.floor(rank * 3.999)
      scale = (model === 4 ? 0.32 : 0.4) + growth * (model === 4 ? 0.28 : 0.41)
    }
  }
  const wetness = Math.max(0, Math.min(1, 1 - level * 0.73))
  let tint = 0.95 + 0.28 * jitter(id + 72) + 0.11 * patch
  if (model >= 8 && model <= 13) tint *= 1 - 0.44 * wetness
  stamp(items, u, h, v, dx, dz, model, Math.PI * jitter(id + 73), scale, tint, jitter(id + 74))
}

export function forestStamps(radius, place, parent) {
  // Prepare once in the survey worker. The render thread can switch
  // between the near and far representation by copying a row unchanged.
  const m = new Float64Array(16)
  return function stamp(items, u, h, v, dx, dz, id, turn, size, tint, drift) {
    const stony = id >= 8 && id < 14
    const burial = (id >= 16 ? 0.083 : id < 8 ? 0.03 : stony ? 0.075 : id === 14 ? 0.044 : 0.065) * size
    const height = size * (stony ? 0.78 : 1)
    const y = h - burial
    place(m, 0, u * (1 + y / radius), y, v * (1 + y / radius), turn, size, height, size)
    // Rotate the local vertical to the slope using the shortest arc.
    // A woody stem grows upright. Scree and fallen limbs rest on the bank.
    const ax = m[4] / height,
      ay = m[5] / height,
      az = m[6] / height
    const slope = id >= 16 ? 0.22 : id < 4 ? 0.57 : id < 8 ? 0.29 : 1
    const k = slope / Math.sqrt(dx * dx + dz * dz + 1)
    let x = ax * (1 - slope) - dx * k,
      z = az * (1 - slope) - dz * k
    let up = ay * (1 - slope) + k
    const norm = 1 / Math.sqrt(x * x + up * up + z * z)
    x *= norm
    z *= norm
    up *= norm
    const wx = ay * z - az * up,
      wy = az * x - ax * z,
      wz = ax * up - ay * x
    const dot = ax * x + ay * up + az * z,
      scale = 1 / (1 + dot)
    for (let i = 0; i < 12; i += 4) {
      const a = m[i],
        b = m[i + 1],
        c = m[i + 2]
      const t = scale * (wx * a + wy * b + wz * c)
      m[i] = a * dot + wy * c - wz * b + t * wx
      m[i + 1] = b * dot + wz * a - wx * c + t * wy
      m[i + 2] = c * dot + wx * b - wy * a + t * wz
    }
    for (let j = 0; j < 16; j++) items.push(m[j])
    if (id >= 16)
      items.push(tint * (1.11 + 0.29 * drift), tint * (1.04 - 0.06 * drift), tint * (0.94 - 0.13 * drift))
    else if (id < 8)
      items.push(tint * (1.32 + 0.38 * drift), tint * (1.62 + 0.12 * drift), tint * (0.94 - 0.24 * drift))
    else if (stony)
      items.push(tint * (0.9 + 0.11 * drift), tint * (1.04 + 0.055 * drift), tint * (1.12 - 0.066 * drift))
    else items.push(tint * 1.35, tint * 1.21, tint * 1.13)
    items.push(parent(u, v) - h, id)
  }
}
