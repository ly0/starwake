// Individual bubbles cannot survive a long viewing distance. Bake the
// water-filled gaps and smaller clusters into a periodic coverage field,
// then filter them at their projected scale. Nothing crosses the network.
import { densityLevels, uploadDensity, weatherMap } from './mistmap.js'
const edge = 512
const clamp = (x) => Math.max(0, Math.min(1, x))
export function frothTile(seed) {
  let key = seed ^ 0x49b63d85
  function random() {
    key = (Math.imul(1664525, key) + 1013904223) >>> 0
    return key / 4294967296
  }
  const field = weatherMap(seed ^ 0x43819, 256)
  const count = edge * edge
  const pocket = new Float32Array(count)
  const spray = new Float32Array(count)
  const last = edge - 1
  // Distribute holes across a range of sizes. A shallow rim at the edge
  // of each pocket lights the smallest bubbles against the dark water.
  for (let i = 0; i < 23860; i++) {
    const u = random() * edge,
      v = random() * edge
    const large = i < 1570
    const r = large ? 2.2 + Math.pow(random(), 3) * 14.6 : 0.34 + Math.pow(random(), 4) * 3.6
    const strength = 0.76 + random() * 0.61
    const limit = r + 1.8
    const band = large ? pocket : spray
    for (let y = Math.ceil(v - limit); y <= v + limit; y++)
      for (let x = Math.ceil(u - limit); x <= u + limit; x++) {
        const p = (y & last) * edge + (x & last)
        const d = Math.sqrt((x - u) ** 2 + (y - v) ** 2) - r
        const w = large
          ? clamp(0.44 - d * 0.52) * strength
          : clamp(1.42 - Math.abs(d + 0.19) * 1.63) * strength
        band[p] = Math.max(w, band[p])
      }
  }
  // Warp the openings before mixing the fine splash. Quantise once,
  // after sub-texel interpolation, to keep the wet rims continuous.
  const texels = new Uint8Array(count * 2)
  const pixel = (x, y) => ((y & 255) * 256 + (x & 255)) * 2
  for (let y = 0, i = 0; y < edge; y++)
    for (let x = 0; x < edge; x++, i++) {
      const a = pixel(x >> 1, y >> 1),
        b = pixel(x * 3, y * 3),
        d = pixel(y * 5, x * 5)
      const u = x + field[b] * 0.043 + field[d + 1] * 0.013 + field[a] * 0.051
      const v = y + field[b + 1] * 0.047 + field[d] * 0.012 + field[a + 1] * 0.052
      const k = Math.floor(u),
        l = Math.floor(v),
        f = u - k,
        g = v - l
      const top = (l & last) * edge,
        base = ((l + 1) & last) * edge
      const left = k & last,
        right = (k + 1) & last
      const hole =
        (1 - g) * ((1 - f) * pocket[top + left] + f * pocket[top + right]) +
        g * ((1 - f) * pocket[base + left] + f * pocket[base + right])
      const rim = 1 - Math.min(1, Math.abs(hole - 0.546) * 4)
      const jet = clamp(spray[i])
      const wash = clamp(0.0049 * field[a] + 0.0042 * field[b] - 0.57 + 0.35 * jet)
      texels[i * 2] = Math.round(
        255 * clamp((0.92 + 0.17 * jet) * (0.685 + 0.544 * wash) * (1 - hole) + 0.22 * rim + 0.124 * jet),
      )
      texels[i * 2 + 1] = Math.round(255 * clamp(0.817 * jet + 0.336 * wash + 0.091 * rim - 0.069))
    }
  return texels
}
export function uploadFroth(device, seed) {
  return uploadDensity(device, densityLevels(frothTile(seed), edge), edge, 'Shore break')
}
