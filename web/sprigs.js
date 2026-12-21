// The nearest tuft has separate tapered leaves, with twist and a
// drooping tip. Distances are metres, before a site's growth multiplier.
import * as T from 'three'
import { jitter } from './crust.js'
const { cos, sin, PI } = Math
export const meadowTypes = ['bent', 'rush', 'oat', 'shamrock', 'oxeye', 'harebell']
export function sprig(variant, seed) {
  let h = seed + variant * 31943
  const rand = () => 0.5 + 0.5 * jitter(++h)
  const xyz = [],
    rgb = [],
    norm = [],
    indices = []
  const point = (x, y, z, u, v, w, color, power = 1) => {
    const s = 1 / Math.hypot(u, v, w)
    xyz.push(x, y, z)
    norm.push(s * u, s * v, s * w)
    for (const k of color) rgb.push(k * power)
    return xyz.length / 3 - 1
  }
  const strip = (a, b = 2) => indices.push(a - b, a - b + 1, a, a, a - b + 1, a + 1)
  const straw = variant === 2,
    wet = variant === 1
  // Fan neighbouring blades in different directions. Keep an actual
  // sharp tip to avoid the comb-like edge of clipped wide rectangles.
  const n = straw ? 16 : wet ? 27 : 23
  function filament(i) {
    const f = (i + rand()) / n
    const az = i * 2.39996 + rand() * 0.46
    const x = cos(az) * (0.016 + 0.14 * f) * rand(),
      z = sin(az) * (0.038 + 0.126 * f) * rand()
    const size = (0.77 + 0.43 * rand()) * (1 - 0.48 * f) * (straw ? 0.58 : wet ? 0.465 : 0.314)
    const width = (wet ? 0.0086 : straw ? 0.009 : 0.0069) * (0.56 + 0.77 * rand())
    const roll = (rand() - 0.5) * 1.81
    const bend = (0.15 + 0.8 * f) * (0.57 + 0.75 * rand())
    const lean = 0.18 + 0.64 * rand()
    const fall = f * f * (0.45 + 0.86 * rand())
    const turn = az + rand() - 0.54,
      u = cos(turn),
      v = sin(turn)
    const tint = 0.74 + 0.51 * rand()
    const color =
      rand() < (straw ? 0.22 : 0.11) * (0.54 + f)
        ? [0.376, 0.296, 0.086]
        : wet
          ? [0.082, 0.221, 0.059]
          : straw
            ? [0.19, 0.291, 0.057]
            : [0.115, 0.219, 0.042]
    for (let j = 0; j <= 4; j++) {
      const t = j * 0.25
      const run = size * bend * t * (0.11 + 0.83 * t)
      const a = turn + roll * t,
        tx = sin(a),
        tz = -cos(a)
      const y = size * (1.18 * t - 0.205 * t * t - fall * t * t * t * t * 0.64) - 0.038 * (1 - t)
      const xx = x + u * run,
        zz = z + v * run
      const w = width * (1 - t * t * 0.93)
      const gain = (0.29 + 1.02 * t) * tint
      const base = point(
        xx - w * tx,
        y,
        zz - w * tz,
        u * lean + tx * 0.258,
        0.78 + t * 0.26,
        v * lean + tz * 0.258,
        color,
        gain,
      )
      if (j === 4) {
        indices.push(base - 2, base - 1, base)
        break
      }
      point(
        xx + w * tx,
        y,
        zz + w * tz,
        u * lean - tx * 0.258,
        0.78 + t * 0.26,
        v * lean - tz * 0.258,
        color,
        gain * 0.79,
      )
      if (j) strip(base)
    }
  }
  const stem = [0.135, 0.232, 0.046]
  function stemAt(x, z, u, v, h, r) {
    for (let i = 0; i <= 3; i++) {
      const t = i / 3
      for (let j = 0; j < 3; j++) {
        const a = (2 * PI * j) / 3
        const k = point(
          x + u * t * t + r * cos(a),
          h * t - 0.035 * (1 - t),
          z + v * t * t + r * sin(a),
          cos(a),
          0.36,
          sin(a),
          stem,
          0.35 + 0.76 * t,
        )
        if (i) {
          const p = j < 2 ? k + 1 : k - 2
          indices.push(k - 3, p - 3, k, k, p - 3, p)
        }
      }
    }
    return [x + u, h, z + v]
  }
  function lamina([x, y, z], a, l, w, slope, bow, col, heart = false) {
    const u = cos(a),
      v = sin(a)
    for (let j = 0; j <= 4; j++) {
      const t = j * 0.25
      const spread =
        0.026 + Math.pow(sin(t * PI * (heart ? 0.902 : 0.988)), 0.585) * (heart ? 0.42 + 0.97 * t : 1)
      const mid = heart && j === 4 ? 0.875 * t : t
      const top = y + l * (t * slope + bow * t * (1 - t))
      const edge = w * spread
      const g = 0.604 + 0.44 * t + (heart && j === 3 ? 0.17 : 0)
      const k = point(
        x + u * l * t + v * edge,
        top - edge * 0.218,
        z + v * l * t - u * edge,
        u * 0.32 - v * 0.45,
        1,
        v * 0.32 + u * 0.45,
        col,
        g,
      )
      point(
        x + u * l * mid,
        top,
        z + v * l * mid,
        u * 0.19,
        1,
        v * 0.19,
        col,
        g * (heart ? (j === 2 ? 2.076 : 0.919) : 1.16),
      )
      point(
        x + u * l * t - v * edge,
        top - edge * 0.102,
        z + v * l * t + u * edge,
        u * 0.32 + v * 0.45,
        1,
        v * 0.32 - u * 0.45,
        col,
        g * 0.92,
      )
      if (j) {
        strip(k, 3)
        strip(k + 1, 3)
      }
    }
  }
  if (variant <= 2) for (let i = 0; i < n; i++) filament(i)
  if (straw) {
    for (let i = 0; i < 2; i++) {
      const az = i * PI + rand(),
        u = 0.087 * cos(az),
        v = 0.087 * sin(az)
      const [x, y, z] = stemAt(0.02 * i, -0.033 * i, u, v, 0.45 + rand() * 0.16, 0.0029)
      // A lean rachis, alternate grain pairs and a pale awn. Every
      // kernel starts on the stalk and overlaps the next attachment.
      const husk = [0.52, 0.379, 0.102],
        awn = [0.79, 0.638, 0.316]
      for (let k = 0; k <= 10; k++) {
        const t = k / 10
        const a = az + k * 2.968,
          m = cos(a),
          n = sin(a)
        const xx = x + u * t * 0.61,
          yy = y + t * 0.102,
          zz = z + v * t * 0.61
        const r = 0.00204 - 0.00108 * t
        const base = point(xx - r, yy, zz + r, 0.63, 0.71, 0.33, husk)
        point(xx + r, yy, zz - r, -0.63, 0.71, -0.33, husk, 0.73)
        if (k) strip(base, 10)
        if (k === 10) break
        const f = (1 - 0.61 * t * t) * (0.79 + 0.23 * rand())
        const d = 0.01 * f,
          w = 0.0045 * f
        const p = point(xx, yy, zz, m, 0.57, n, husk, 0.6)
        const dx = xx + u * 0.067 + d * m,
          dy = yy + 0.01,
          dz = zz + v * 0.067 + d * n
        point(dx - n * w, dy, dz + m * w, -n, 0.48, m, husk, 0.931)
        point(dx + w * m, dy, dz + w * n, m, 0.41, n, husk, 1.27)
        point(dx + n * w, dy, dz - m * w, n, 0.62, -m, husk, 0.871)
        const tipX = dx + 0.0065 * m + u * 0.054,
          tipZ = dz + 0.0065 * n + v * 0.054
        point(tipX, dy + 0.013, tipZ, m, 0.81, n, husk, 1.12)
        for (let j = 1; j <= 3; j++) indices.push(p, p + j, p + (j % 3) + 1, p + j, p + (j % 3) + 1, p + 4)
        point(tipX - w * 0.41 * n, dy + 0.011, tipZ + w * 0.41 * m, m, 0.58, n, husk, 1.18)
        point(tipX + w * 0.41 * n, dy + 0.011, tipZ - w * 0.41 * m, m, 0.66, n, awn)
        point(
          tipX + 0.011 * m + u * 0.108,
          dy + 0.023 + 0.037 * f,
          tipZ + 0.011 * n + v * 0.108,
          m,
          0.66,
          n,
          awn,
          1.17,
        )
        indices.push(p + 5, p + 6, p + 7)
      }
    }
  }
  if (variant === 3)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + rand() * 0.73
      const f = (i + 1) / 6
      const base = stemAt(
        0,
        0,
        cos(a) * 0.137 * f,
        sin(a) * 0.155 * f,
        0.16 - 0.068 * f + 0.061 * rand(),
        0.0027,
      )
      for (let j = 0; j < 3; j++)
        lamina(base, a + j * 2.0944, 0.041 + 0.034 * rand(), 0.032, 0.22, 0.71, [0.073, 0.198, 0.037], true)
    }
  if (variant >= 4)
    for (let i = 0; i < 3; i++) {
      const a = i * 2.4 + rand(),
        d = i * 0.047,
        x = cos(a) * d,
        z = sin(a) * d
      const h = 0.218 + 0.25 * rand()
      const [xx, y, zz] = stemAt(x, z, x, z, h, 0.0048)
      for (let j = 1; j < 5; j++) {
        const t = j * 0.182
        lamina(
          [x * (1 + t * t), h * t - 0.035 * (1 - t), z * (1 + t * t)],
          a + j * 2.42,
          0.066 + 0.06 * rand(),
          0.018,
          0.38,
          1.4,
          stem,
        )
      }
      if (variant === 4) {
        for (let j = 0; j < 13; j++)
          lamina(
            [xx, y, zz],
            a + (j * 2 * PI) / 13,
            0.047 + 0.02 * rand(),
            0.011,
            rand() * 0.44 - 0.27,
            0.68,
            [0.95, 0.94, 0.772],
          )
        const col = [0.98, 0.46, 0.014]
        const p = point(xx, y + 0.017, zz, 0, 1, 0, col, 1.18)
        for (let j = 0; j <= 9; j++) {
          const t = (j * PI * 2) / 9
          const k = point(xx + 0.019 * cos(t), y + 0.004, zz + 0.019 * sin(t), cos(t), 0.83, sin(t), col)
          if (j) indices.push(p, k - 1, k)
        }
      } else {
        for (let j = 0; j < 7; j++)
          lamina(
            [xx, y, zz],
            a + (j * 2 * PI) / 7,
            0.049,
            0.018,
            1 + rand() * 0.29,
            -1.03,
            [0.371, 0.174, 0.79],
          )
        for (let j = 0; j < 4; j++)
          lamina([xx, y, zz], a + (j * PI) / 2, 0.028, 0.004, 1.87, -0.64, [0.91, 0.678, 0.182])
      }
    }
  const g = new T.BufferGeometry()
  for (const [k, v] of Object.entries({ position: xyz, normal: norm, color: rgb }))
    g.setAttribute(k, new T.Float32BufferAttribute(v, 3))
  g.setIndex(indices)
  g.computeBoundingSphere()
  return g
}
