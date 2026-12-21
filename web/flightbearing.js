import { headingDelta } from './geodesy.js'

// Bearings use local north, which itself turns along a great circle.
// Transport the reference into the new tangent before measuring a rudder
// change. In particular a pole crossing can flip the compass by 180°
// while the hull and the chase camera continue straight ahead.
export function transportBearing(from, to) {
  const half = headingDelta(to[1], from[1]) * 0.5
  return (
    2 *
    Math.atan2(
      Math.sin((from[0] + to[0]) * 0.5) * Math.sin(half),
      Math.cos((from[0] - to[0]) * 0.5) * Math.cos(half),
    )
  )
}
