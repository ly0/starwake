import { rayTransmission } from './ringray.js'
import { lens } from './parallax.js'

// Round photosphere at the origin in a gnomonic camera. Intersect each
// horizontal scan plane with an intervening body's tangent cone. Clipping
// to the solar limb here also handles the enormous foreground silhouettes
// seen from a moon. Never approximate those as circles on the sky.
export function silhouette(light, body, steps = 160) {
  const k = Math.tan(light.half)
  const [x, y, z] = lens(light.yaw, light.pitch, 1, 1, 1).local(body.n)
  const lower = [],
    upper = []
  const s = Math.sin(body.half),
    c = Math.cos(body.half)
  for (let j = 0; j <= steps; j++) {
    const v = (2 * j) / steps - 1,
      w = Math.sqrt(Math.max(0, 1 - v * v))
    const h = v * k,
      norm = Math.hypot(1, h)
    const normal = (y + h * z) / norm
    const half2 = s * s - normal * normal
    if (half2 <= 0) continue
    const center = Math.atan2(x, (z - h * y) / norm)
    const span = Math.atan2(Math.sqrt(half2), c)
    const edge = Math.atan2(w * k, norm)
    const left = Math.max(-edge, center - span),
      right = Math.min(edge, center + span)
    if (left > right) continue
    lower.push([(norm * Math.tan(left)) / k, v])
    upper.push([(norm * Math.tan(right)) / k, v])
  }
  return lower.concat(upper.reverse())
}

// Retain the same gnomonic orientation as the opaque masks, even for
// a tiny star. Redrawing the comparison panel reuses this compact matte.
const matte = new WeakMap()
export function ringMatte(site, r) {
  const screen = site.sun?.screen
  if (!screen || typeof document === 'undefined') return ''
  if (!matte.has(screen)) {
    const size = 144,
      sun = site.body
    const camera = lens(sun.yaw, sun.pitch, 2 * sun.half, size, size)
    const tile = document.createElement('canvas')
    tile.width = tile.height = size
    const ctx = tile.getContext('2d')
    if (!ctx) return ''
    const film = ctx.createImageData(size, size)
    const radius = size / 2
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if ((x + 0.5 - radius) ** 2 + (y + 0.5 - radius) ** 2 > radius ** 2) continue
        const n = camera.unproject(x + 0.5, y + 0.5)
        let amount = 1
        for (const p of screen.bands) amount *= rayTransmission(p, n, sun.distance)
        const i = (y * size + x) * 4
        film.data[i] = 22
        film.data[i + 1] = 23
        film.data[i + 2] = 40
        film.data[i + 3] = (1 - amount) * 255
      }
    ctx.putImageData(film, 0, 0)
    matte.set(screen, tile.toDataURL())
  }
  return `<image data-ring-mask x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" href="${matte.get(screen)}"/>`
}
export function obscuredPath(site) {
  if (!site.sun || site.sun.fraction === 0) return ''
  return site.foreground
    .map(({ body }) => {
      const xy = silhouette(site.body, body)
      return xy.length ? `M${xy.map(([u, v]) => u.toFixed(4) + ',' + v.toFixed(4)).join('L')}Z` : ''
    })
    .join('')
}
