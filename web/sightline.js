import { seaAtlas, night } from './reach.js'
import { hostWay } from './orbitaddress.js'
// Camera geometry only. The simulation's orbit IDs and charge ticks
// remain authoritative. The anchor coordinates are in km, not WebGL units.
import { alongArc } from './endpoints.js'
import { wayAt, stars, gateDest } from './galaxy.js'
import { KM_AU, leg, profile } from './astrometry.js'
import { angles, fieldAt, stellarRadius } from './parallax.js'
const position = (w) => [w[0], w[6], w[1]]
export function sightKey(id, observer, way, mode = '') {
  const a = stars[id],
    w = wayAt(a, way)
  if (!w || observer === way) return null
  if (gateDest(a, way) != null || (w[5] && mode !== 'sights')) return 'w' + way
  if (way === 4) return 'sun'
  if (w[2]) return 'b' + (night(way) ? way : hostWay(a, way))
  return null
}
export function aimAt(id, from, to, viewpoint, path) {
  const a = stars[id],
    left = viewpoint || position(wayAt(a, from)),
    right = position(wayAt(a, to))
  // A historical and a distance-based bookmark may have identical
  // chart origins. For short transfers the two private offsets define
  // the bearing. Convert chart (east,south,up) to camera (east,up,south).
  const d = path?.km > 0
    ? [path.travel[0], path.travel[2], path.travel[1]]
    : right.map((v, k) => v - left[k])
  const km = Math.hypot(...d)
  if (!km) return null
  const n = d.map((x) => x / km)
  return { ...angles(n), km, n, left, right }
}
export function transferAt(id, from, to, hull, phase, path, inbound) {
  if (from === to) return null
  const bearing = aimAt(id, from, to, null, inbound?.metres > 0 ? path : null)
  if (!bearing) return null
  const trip = leg(id, from, to, hull, inbound)
  const { fraction, speed, left, at } = profile(
    trip.au,
    trip.time - 2.6,
    trip.rate,
    Math.max(0, Math.min(1, phase)),
    trip.inbound,
  )
  const observer = bearing.left.map((v, i) => v * (1 - fraction) + bearing.right[i] * fraction)
  return locateTransfer(
    {
      ...bearing,
      fraction,
      observer,
      remaining: left * KM_AU,
      travelled: at * KM_AU,
      elapsed: phase * (trip.time - 2.6),
      speed,
    },
    path,
  )
}
// Preserve the published phase and chart mileage. Optical observations
// use the ship's position including both local off-axis offsets.
export function locateTransfer(transfer, path) {
  if (!path || transfer?.fraction == null) return transfer
  const p = alongArc(path, transfer.fraction)
  const heliocentric = p.base.map((base, i) => base + p.offset[i])
  return {
    ...transfer,
    path,
    place: p,
    heliocentric,
    observer: [heliocentric[0], heliocentric[2], heliocentric[1]],
  }
}
// A fold can bridge two points on opposite sides of a planet. There is
// no ordinary view from inside a sphere: fade the sky out through the
// crossing, while keeping the warp corridor and the instrument legible.
export function transferVisibility(id, observer, way = 0) {
  const a = stars[id]
  let d = Math.hypot(...observer) / stellarRadius[a.star]
  const table = seaAtlas(id, way)
  for (const [x, y, z, r] of table ? table.atlas.map((a) => a.center) : a.bodies)
    d = Math.min(d, Math.hypot(x - observer[0], z - observer[1], y - observer[2]) / r)
  return Math.max(0, Math.min(1, (d - 1.000001) / 0.024))
}
export function flightField() {
  let memo = null
  return (id, way, transfer) => {
    if (!memo || memo.id !== id || memo.way !== way) memo = fieldAt(id, way)
    if (!transfer) return { chart: memo, fade: 1 }
    const density = transferVisibility(id, transfer.observer, way)
    if (!density) return { chart: memo, fade: 0 }
    const chart = fieldAt(id, way, transfer.observer)
    return { chart, fade: density }
  }
}
