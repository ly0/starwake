// Direct illumination of a plane facing the apparent stellar centre.
// Orthographic projection of the unit directional sphere gives cos(theta)
// weighting. This matches a finite uniform stellar disk, including when
// multiple foreground silhouettes overlap. No angular size is inferred
// from the HUD marker or the zoom of the camera.
import { offset } from './parallax.js'
import { dot, cross, unit } from './orbitalframe.js'
const pi = Math.PI,
  tau = 2 * pi
const clamp = (x) => Math.max(0, Math.min(1, x))
const sq = (x) => x * x

export function masks(light, bodies) {
  const candidates = []
  let x, y
  for (const body of bodies) {
    if (body.distance >= light.distance || body === light || body.radius === 0) continue
    if (dot(light.n, body.n) < 0 && light.half + body.half < pi / 2) continue
    const delta = offset(light.n, body.n)
    if (delta >= body.half + light.half) continue
    if (!x) {
      x = unit(cross(light.n, Math.abs(light.n[1]) > 0.97 ? [1, 0, 0] : [0, 1, 0]))
      y = cross(light.n, x)
    }
    const bearing = Math.atan2(dot(body.n, y), dot(body.n, x))
    candidates.push({
      body,
      axis: light.n,
      bearing,
      delta,
      half: body.half,
      span: Math.sin(delta),
      edge: sq(Math.sin(body.half / 2)),
    })
  }
  return candidates.sort((a, b) => a.body.distance - b.body.distance)
}
// Fraction of one concentric annulus hidden by the union of the arcs.
// Using half-angle differences prevents loss of precision for white dwarfs.
export function shadowRing(theta, list, clear) {
  let cuts
  for (const mask of list) {
    const { delta, half, bearing, span, edge } = mask
    if (delta + theta <= half) return 1
    if (Math.abs(theta - delta) >= half) continue
    const x = (edge - sq(Math.sin((theta - delta) * 0.5))) / (Math.sin(theta) * span)
    const arc = 2 * Math.asin(Math.sqrt(clamp(x)))
    if (!clear && list.length === 1) return arc / pi
    const left = (bearing - arc + tau) % tau,
      right = left + 2 * arc
    cuts ??= []
    if (right <= tau) cuts.push([left, right])
    else cuts.push([left, tau], [0, right - tau])
  }
  if (!cuts) {
    clear?.(0, tau)
    return 0
  }
  let end = 0,
    width = 0
  for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) {
    if (a > end) clear?.(end, a)
    width += Math.max(0, b - Math.max(end, a))
    end = Math.max(end, b)
  }
  if (end < tau) clear?.(end, tau)
  return clamp(width / tau)
}

// The radial coordinate is proportional to projected area. Split where
// each annulus becomes tangent to a silhouette. The half-cosine remap
// smooths both endpoint singularities before Gaussian quadrature.
const nodes = [
  0.09501250983763744, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499,
]
const weights = [
  0.1894506104550685, 0.1826034150449236, 0.16915651939500254, 0.14959598881657674,
  0.12462897125553388, 0.09515851168249279, 0.06225352393864789, 0.027152459411754096,
]
export const annuli = nodes.flatMap((x, i) =>
  [-1, 1].map((sign) => {
    const f = pi * 0.5 * (1 + x * sign)
    return [0.5 - 0.5 * Math.cos(f), weights[i] * pi * 0.25 * Math.sin(f)]
  }),
)
// When two silhouettes meet on an annulus the union may gain or lose
// an arc. Split these radial discontinuities too, without subtracting
// nearly equal cosines for extremely small stars.
function crossings(a, b) {
  const gap = offset(a.body.n, b.body.n)
  if (gap >= a.half + b.half || gap <= Math.abs(a.half - b.half)) return []
  const y = unit(cross(a.body.n, b.body.n)),
    x = cross(y, a.body.n)
  const t = (b.edge - sq(Math.sin((a.half - gap) * 0.5))) / (Math.sin(a.half) * Math.sin(gap))
  const angle = 2 * Math.asin(Math.sqrt(clamp(t)))
  return [-1, 1].map((sign) => {
    const point = a.body.n.map(
      (v, i) =>
        v * Math.cos(a.half) +
        Math.sin(a.half) * (x[i] * Math.cos(angle) + sign * y[i] * Math.sin(angle)),
    )
    return offset(a.axis, point)
  })
}
// Optional visitor receives only uncovered arcs, in the same orthonormal
// basis as masks(). Their weights sum to the disc's visible area fraction.
export function transmission(alpha, list, visit) {
  if (!visit && !list.length) return 1
  if (list.some((b) => b.delta + alpha <= b.half)) return 0
  // A smaller disk wholly within the photosphere has projected area
  // pi sin²(beta) cos(delta). Evaluate an annular eclipse directly. The
  // annulus quadrature below remains necessary for clipped or mixed masks.
  if (!visit && list.length === 1 && list[0].delta + list[0].half <= alpha) {
    const { half, delta } = list[0]
    return clamp(1 - sq(Math.sin(half) / Math.sin(alpha)) * Math.cos(delta))
  }
  const reach = Math.sin(alpha),
    split = [0, 1]
  for (const { delta, half } of list) {
    for (const t of [Math.abs(half - delta), delta + half]) {
      if (t > 0 && t < alpha) split.push(sq(Math.sin(t) / reach))
    }
  }
  for (let i = 0; i < list.length; i++)
    for (let j = 0; j < i; j++) {
      for (const t of crossings(list[i], list[j]))
        if (t > 0 && t < alpha) split.push(sq(Math.sin(t) / reach))
    }
  split.sort((a, b) => a - b)
  let total = 0
  for (let i = 1; i < split.length; i++) {
    const left = split[i - 1],
      width = split[i] - left
    if (!width) continue
    for (const [u, w] of annuli) {
      const theta = Math.asin(clamp(reach * Math.sqrt(left + width * u)))
      const clear = visit
        ? (start, end) => visit(theta, start, end, (width * w * (end - start)) / tau)
        : undefined
      total += width * w * (1 - shadowRing(theta, list, clear))
    }
  }
  return clamp(total)
}
const cache = new WeakMap()
export function solarExposure(field) {
  const { light, bodies } = field
  let entry = cache.get(light)
  if (!entry) {
    const list = masks(light, bodies)
    const fraction = transmission(light.half, list)
    const kind =
      light.spectral === 5
        ? 'dark'
        : !list.length
          ? 'clear'
          : fraction === 0
            ? 'hidden'
            : list.every((b) => b.delta + b.half <= light.half)
              ? 'transit'
              : 'partial'
    entry = { kind, fraction, list }
    cache.set(light, entry)
  }
  return entry
}
