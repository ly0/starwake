// The chart fixes one equatorial plane per world. Radii below are in
// planet radii. A profile stores normal optical depth, ice fraction and
// reflectance. Mip levels average narrow bands under a receding camera.
import * as T from 'three'
export const ringInner = 1.23,
  ringOuter = 2.21,
  ringWidth = ringOuter - ringInner
export const ringSamples = 4096
const profiles = new Map()
const textures = new Map()
const clamp = (x) => Math.max(0, Math.min(1, x))
const blend = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const ringTilt = (system, way) => 0.4 * Math.cos(system * 73 + way * 51)
export function ringPole(system, way) {
  const t = ringTilt(system, way)
  return [Math.sin(t), Math.cos(t), 0]
}
export function ringSeed(system, way, terrain) {
  const hash = Math.imul((system + 1) * 1253 + way * 813, 0x9e3779b9)
  return ((hash >>> 28) & 15) + (terrain === 6 ? 16 : 0)
}
export function ringData(seed) {
  if (profiles.has(seed)) return profiles.get(seed)
  let state = Math.imul(seed + 1, 0xae13a7)
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const sine = (n, o) => Math.sin(n + o)
  const phase = random() * Math.PI * 2
  const division = 1.63 + random() * 0.037
  const apron = division + 0.05 + random() * 0.054
  const lip = 1.93 + random() * 0.051
  const radius = lip - 0.034 - random() * 0.045
  const width = 0.002 + random() * 0.005
  const scale = 0.73 + 0.27 * random()
  const data = new Uint8Array(ringSamples * 4)
  const waves = Array.from({ length: 12 }, (_, j) => {
    const start = j < 4 ? 1.39 + 0.205 * random() : apron + random() * (lip - apron - 0.02)
    return {
      start,
      w: 0.016 + 0.043 * random(),
      strength: 0.14 + 0.25 * random(),
      count: 3 + random() * 9,
    }
  })
  for (let i = 0; i < ringSamples; i++) {
    const r = ringInner + ((i + 0.5) * ringWidth) / ringSamples
    const band = (a, b, w) => blend(a, a + w, r) * (1 - blend(b - w, b, r))
    const core = band(1.356, division, 0.006)
    const veil =
      band(1.234, 1.387, 0.032) *
      (0.18 + 0.37 * band(1.303, 1.316, 0.003) + 0.29 * band(1.327, 1.335, 0.0014))
    const outer = band(apron, lip, 0.0036)
    const haze = band(1.25, lip + 0.074, 0.038)
    const edge = band(lip + 0.006, 2.146, 0.071)
    const arc = band(2.044, 2.068, 0.004) + 0.78 * band(2.092, 2.101, 0.002)
    const thread = band(2.188, 2.206, 0.006)
    const lanes = band(division + 0.008, apron - 0.014, 0.004)
    const trace =
      0.22 * band(division + 0.021, division + 0.026, 0.0015) +
      0.42 * band(apron - 0.009, apron - 0.007, 0.0008)
    const tint = 0.047 * sine(51 * r, phase) + 0.05 * sine(174 * r, -phase)
    let detail = 0
    for (const packet of waves) {
      const x = (r - packet.start) / packet.w
      if (x > 0 && x < 1)
        detail += packet.strength * (1 - x) * Math.sin(6.2831853 * packet.count * x * (x + 0.19))
    }
    // Several neighbouring ringlets, dark gaps and packets of progressively
    // shorter waves. The gaps survive under radial minification.
    const striae =
      0.06 * sine(582 * r, phase) +
      0.085 * sine(217 * r, -phase) +
      0.037 * sine(1383 * r, phase) +
      0.036 * sine(2684 * r, phase * 0.42) +
      0.072 * (random() - 0.5)
    const variation = Math.max(0.35, 1 + striae + 0.6 * detail + tint)
    const clear =
      (1 - 0.986 * band(radius - width, radius + width, 0.00067)) *
      (1 - 0.945 * band(lip - 0.012, lip - 0.009, 0.00068)) *
      (1 - 0.39 * band(1.51, 1.518, 0.003))
    const base =
      veil +
      0.038 * haze +
      core * (1.08 + 0.84 * blend(1.43, 1.61, r)) +
      0.016 * lanes +
      trace +
      0.433 * outer +
      0.037 * edge +
      0.137 * arc +
      0.215 * thread
    const tau = Math.max(0, Math.min(3, scale * variation * clear * base))
    const ice = clamp(
      (seed > 15 ? 0.48 : 0.33) +
        0.28 * outer +
        0.19 * core -
        0.17 * lanes +
        1.9 * tint +
        0.08 * striae,
    )
    const luma = clamp(0.65 + tint + 0.13 * core + 0.225 * detail + 0.38 * striae)
    data[i * 4] = Math.round(tau * 85)
    data[i * 4 + 1] = Math.round(ice * 255)
    data[i * 4 + 2] = Math.round(luma * 255)
    data[i * 4 + 3] = Math.round(clamp(1 - Math.exp(-tau)) * 255)
  }
  profiles.set(seed, data)
  return data
}
export function bandTexture(seed) {
  if (textures.has(seed)) return textures.get(seed)
  const t = new T.DataTexture(ringData(seed), ringSamples, 1, T.RGBAFormat)
  t.name = 'equatorial dust ' + seed
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  textures.set(seed, t)
  return t
}
export function ringDepth(seed, dust, r) {
  if (!(r > ringInner && r < ringOuter) || !dust) return 0
  const a = ringData(seed)
  const u = ((r - ringInner) / ringWidth) * ringSamples - 0.5
  const lo = Math.floor(u),
    f = u - lo
  return (
    (dust * ((1 - f) * a[4 * Math.max(0, lo)] + f * a[4 * Math.min(ringSamples - 1, lo + 1)])) / 85
  )
}
