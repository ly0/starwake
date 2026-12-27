// Shared physical model with downrange.go. Positions use metres in a
// right-handed planet frame, plus geodetic lat/lon angles in radians.
// Chunks use an orthonormal tangent at their origin, never flat chart km.
const { sin, cos, atan2, PI, min, max } = Math
// Legacy survey exercises have all their teaching ports. A live chart
// carries explicit bits so that an empty district stays ordinary terrain.
export const hasLanding = (chart, i) =>
  i >= 0 && i < 3 && (!chart.ports || !!(chart.ports.built & (1 << i)))
export const tau = PI * 2
export const flightLevel = 240000
export const deckRise = 4.4,
  padRadius = 37,
  skidHeight = 2.071 * 3.2,
  flightSpan = 18.5
export const saturate = (x) => max(0, min(1, x))
export const mix = (a, b, u) => a + (b - a) * u
export function smooth(x) {
  x = saturate(x)
  return x * x * (3 - 2 * x)
}
// Direct entry descends along the local vertical. A previously selected
// waypoint is still available for a subsequent guided course.
export function entryFix(state, at = state?.at) {
  return state?.phase === 'entry' && !state.auto ? at : state?.focus?.at
}
export function basis([lat, lon]) {
  const s = sin(lat),
    c = cos(lat),
    a = sin(lon),
    b = cos(lon)
  return { e: [b, 0, -a], n: [-s * a, c, -s * b], u: [c * a, s, c * b] }
}
export function polar([x, y, z]) {
  return [atan2(y, Math.hypot(x, z)), atan2(x, z)]
}
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unitPoint = (p, r = 1) => [cos(p[0]) * sin(p[1]) * r, sin(p[0]) * r, cos(p[0]) * cos(p[1]) * r]
export const nearSquared = (b, x, y, z) => (x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2
// The shoreline and the camera stations use a common district
// orientation. Its zero direction is geographic north.
export function strandHeading(seed, site) {
  return (((seed >>> 9) & 31) + 6 * site + 27) * 0.19634954084936207
}

export function offsetPoint(pos, x, n, radius) {
  const { e, n: north, u } = basis(pos)
  const d = Math.hypot(x, n)
  // interpolatePoint works on the unit sphere. A fixed metre epsilon
  // there can freeze horizontal travel for millimetres while height
  // still changes. Only the zero vector lacks a bearing.
  if (d === 0) return pos.slice()
  const s = sin(d / radius) / d,
    c = cos(d / radius)
  return polar(u.map((v, i) => v * c + (e[i] * x + north[i] * n) * s))
}
export function rangeBearing(pos, to, radius) {
  const { e, n, u } = basis(pos),
    q = unitPoint(to)
  const x = dot3(q, e),
    y = dot3(q, n)
  return { range: radius * atan2(Math.hypot(x, y), dot3(q, u)), az: atan2(x, y) }
}
export const headingDelta = (a, b) => atan2(sin(a - b), cos(a - b))
export function interpolatePoint(a, b, t) {
  const { range, az } = rangeBearing(a, b, 1)
  return offsetPoint(a, range * t * sin(az), range * t * cos(az), 1)
}
