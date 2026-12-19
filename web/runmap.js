// Physical review chart for a contiguous run of received flight records.
// A star route uses primary centres. A route inside one system uses waypoints.
// Preserve the start-to-finish chord, or the longest baseline on a loop.
import { KM_UNIT } from './galaxy.js'
import { unit, cross, dot, delta, sum, distance, scale } from './orbitalframe.js'
import { center } from './wayledger.js'
export function runPlane(trip, w, h, side = false) {
  const stellar = !!trip.jumps
  const origin = trip.start
  const endpoints = [origin, ...trip.rows.filter((e) => e.jump === stellar).map((e) => e.end)]
  const offset = stellar
    ? (s) => scale(delta(center(s.star), center(origin.star)), KM_UNIT)
    : (s) => delta(s.position, origin.position)
  const points = endpoints.map(offset)
  let span = points.at(-1)
  const loop = distance(span) === 0
  if (loop) {
    for (let j = 1; j < points.length; j++)
      for (let i = 0; i < j; i++) {
        const v = delta(points[j], points[i])
        if (distance(v) > distance(span)) span = v
      }
  }
  const X = unit(span)
  const A = unit(cross(X, Math.abs(X[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]))
  const B = cross(X, A)
  let xx = 0,
    yy = 0,
    xy = 0
  for (const v of points) {
    const x = dot(A, v),
      y = dot(B, v)
    xx += x * x
    yy += y * y
    xy += x * y
  }
  const t = 0.5 * Math.atan2(2 * xy, xx - yy) + (side ? Math.PI / 2 : 0)
  const Y = sum(scale(A, Math.cos(t)), scale(B, Math.sin(t)))
  const Z = cross(X, Y)
  const xxp = points.map((v) => dot(X, v)),
    yyp = points.map((v) => dot(Y, v))
  const left = Math.min(...xxp),
    top = Math.min(...yyp),
    right = Math.max(...xxp),
    bottom = Math.max(...yyp)
  const k = Math.min(
    Math.max(1, w - Math.min(w * 0.35, 156)) / (right - left || Number.MIN_VALUE),
    Math.max(1, h - Math.min(h * 0.51, 105)) / (bottom - top || Number.MIN_VALUE),
  )
  const dx = w / 2 - ((left + right) * k) / 2,
    dy = (h - 15) / 2 - ((top + bottom) * k) / 2
  const project = (v) => ({ x: dx + dot(v, X) * k, y: dy + dot(v, Y) * k, z: dot(v, Z) * k })
  return {
    k,
    stellar,
    loop,
    project,
    offset,
    points: endpoints.map((end, i) => ({ ...project(points[i]), end })),
    at: (e) => project(offset(e)),
  }
}
