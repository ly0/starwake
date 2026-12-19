// Physical ring plane and chart camera. Catalogue axes (x,y,z) differ
// from the instrument axes (x,z,y). Distances stay in catalogue km and
// use the actual station or gate offset, including out-of-plane height.
import { dot, delta, unit, scale, cross, distance, observer, occulted } from './orbitalframe.js'
import { ringPole, ringDepth, ringInner, ringOuter, ringSeed } from './annuli.js'
import { dustBands } from './ringlight.js'

const rings = new WeakMap()
export function bandOrbit(star, path) {
  if (!path || path.host < 0) return null
  if (rings.has(path)) return rings.get(path)
  const i = path.host + 5
  const slot = star.ways[i]
  const dust = dustBands({ type: slot[3] ? 'moon' : 'planet', terrain: slot[4] }, true)
  let ring = null
  if (dust) {
    const radius = star.bodies[path.host][3]
    const [a, b, c] = ringPole(star.id, i)
    const pole = [a, c, b]
    const seed = ringSeed(star.id, i, slot[4])
    const height = dot(path.a, pole)
    const pad = delta(path.a, scale(pole, height))
    const span = distance(pad)
    const radial = span > 1e-8 ? scale(pad, 1 / span) : [0, 1, 0]
    const near = ringInner * radius,
      far = ringOuter * radius
    const edge = Math.min(far, Math.max(near, span))
    const gap = Math.hypot(height, span - edge)
    const nearest = scale(radial, edge)
    const normal = unit(cross(pole, radial))
    const slit = normal[2] < 0 ? scale(normal, -1) : normal
    ring = {
      star: star.id,
      i,
      path,
      radius,
      dust,
      seed,
      pole,
      height,
      span,
      radial,
      nearest,
      near,
      far,
      edge,
      gap,
      slit,
    }
  }
  rings.set(path, ring)
  return ring
}
export function bandCamera(ring, aspect) {
  const n = aspect === 'cut' ? ring.slit : ring.pole
  return observer(Math.atan2(n[0], n[1]), Math.acos(Math.min(1, n[2])))
}

// Orthographic sight line from the marker to a camera at infinity.
// Only a planet hides the marker. A translucent sheet colours it.
export function bandView(frame, ring) {
  const { pole, slit, path, radius, dust, seed, height } = ring
  const d = dot(frame.toward, pole)
  const angle = Math.asin(Math.max(-1, Math.min(1, d)))
  const mode =
    Math.abs(dot(frame.toward, slit)) > 1 - 1e-11
      ? 'cut'
      : Math.abs(d) > 1 - 1e-11
        ? 'pole'
        : 'free'
  const hidden = occulted(frame, path, radius)
  if (Math.abs(d) < 1e-7) return { mode, angle, hidden, alignment: 'edge' }
  const t = -height / d
  const crossing = path.a.map((v, k) => v + t * frame.toward[k])
  const radiusOnPlane = distance(crossing)
  const tau = ringDepth(seed, dust, radiusOnPlane / radius)
  const through = Math.exp(-tau / Math.max(0.009, Math.abs(d)))
  const alignment = tau > 0.0001 ? (t > 0 ? 'behind' : 'ahead') : 'off'
  return { mode, angle, hidden, alignment, t, crossing, radiusOnPlane, through }
}

// Keep the actual marker and its foot on the visible portion of the map,
// including displays where the tools sit above or beside the drawing.
// Subtract the two vectors before adding the system-scale translation.
export function bandFraming(frame, ring, width, height, measuring) {
  const small = width < 510
  const compact = width < 735 || height < 412
  const left = small ? 22 : compact ? 160 : 204,
    right = width - (small ? 28 : 73)
  const top = small ? 143 : 40
  const bottom = Math.max(top + 30, height - (measuring ? (small ? 84 : compact ? 100 : 127) : 52))
  const [x, y] = frame.project(ring.path.center)
  const [ax, ay] = frame.project(ring.path.a),
    [bx, by] = frame.project(ring.nearest)
  const px = Math.max(
    0.00001,
    Math.min(
      32,
      (0.81 * (right - left)) / Math.abs(ax - bx),
      (0.79 * (bottom - top)) / Math.abs(ay - by),
      (0.88 * Math.hypot(right - left, bottom - top)) / ring.gap,
    ),
  )
  return {
    px,
    x: x + (0.5 * (ax + bx) + ((width - left - right) * 0.5) / px),
    y: y + (0.5 * (ay + by) + ((height - top - bottom) * 0.5) / px),
  }
}
export const bandDistance = (n) =>
  n.toLocaleString('en-US', { maximumFractionDigits: n < 1000 ? 1 : 0 }) + ' km'
