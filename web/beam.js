// Distances, angles and boresight are defined in a physical east/south/up
// frame. Diagram rotation, palette, zoom and label offsets have no part in
// the cone test. The server independently measures from its next ship fix.
import { wayAt, stars, gateDest, gateName, stationName, bodyName } from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'
import { waypoint, delta, sum, scale, unit, dot, cross, distance } from './orbitalframe.js'

export const rangeCeiling = Math.round(KM_AU * 24)
export const rangeFloor = 1000
export const openings = [10, 40, 120, 300, 600, 1200, 1800, 3600]
const deg = Math.PI / 180
export function pointing(yaw, pitch) {
  const c = Math.cos(pitch * deg)
  return [Math.sin(yaw * deg) * c, -Math.cos(yaw * deg) * c, Math.sin(pitch * deg)]
}
export function bearingOf(n) {
  const flat = Math.hypot(n[0], n[1])
  return {
    yaw: flat < 1e-9 ? null : (Math.atan2(n[0], -n[1]) / deg + 360) % 360,
    pitch: Math.atan2(n[2], flat) / deg,
  }
}
export function echoBasis(n) {
  const right = Math.hypot(n[0], n[1]) < 1e-9 ? [1, 0, 0] : unit(cross([0, 0, 1], n))
  const up = cross(n, right)
  return { n, right, up }
}
export function sampling(eye, n, rangeKm, angle) {
  const cosine = Math.cos(angle * deg * 0.05)
  return {
    eye,
    n,
    rangeKm,
    angle,
    ...echoBasis(n),
    measure(point) {
      const d = delta(point, eye),
        km = distance(d)
      const projection = dot(d, n)
      const bearing = km ? Math.atan2(distance(cross(n, d)), projection) / deg : 0
      const inside = km <= rangeKm
      const onAxis = angle === 3600 || projection >= km * (cosine - 1e-13)
      return { point, d, km, bearing, inside, onAxis, active: inside && onAxis }
    },
  }
}
export const beaconTitle = (id, i) => {
  const a = stars[id]
  return gateDest(a, i) != null
    ? gateName(a, i)
    : wayAt(a, i)[5]
      ? stationName(id, i)
      : i < 5
        ? i === 4 && a.star === 5
          ? '吸积盘内缘'
          : ['', '晨昏线', '霜环矿带', '回声墓地', '恒星冕区'][i]
        : bodyName(id, i) + ' 巡天台'
}
export const beaconType = (a, i) =>
  gateDest(a, i) != null ? 'gate' : wayAt(a, i)[5] ? 'station' : 'landmark'
export function radioSites(a, way, beam) {
  return a.ways
    .map((w, i) => ({
      i,
      ...beam.measure(waypoint(w)),
      kind: beaconType(a, i),
      title: beaconTitle(a.id, i),
    }))
    .filter((x) => x.i !== way)
    .sort((a, b) => a.km - b.km || a.i - b.i)
}
// A chart contact can be orders of magnitude closer than the range dial.
// Fit the next round kilometre or AU interval, allowing for a moving craft.
export function fittedRadius(km) {
  const unit = km < KM_AU * 0.04 ? 1 : KM_AU
  const nominal = Math.max(1, km * 1.02) / unit
  const step = 10 ** (Math.floor(Math.log10(nominal)) - 1)
  return Math.min(
    rangeCeiling,
    Math.max(rangeFloor, Math.ceil(Math.ceil(nominal / step) * step * unit)),
  )
}
export function levelRadius(km) {
  return Math.log(km / rangeFloor) / Math.log(rangeCeiling / rangeFloor)
}
export function atRadius(t) {
  return Math.round(rangeFloor * (rangeCeiling / rangeFloor) ** t)
}
export function limitName(km) {
  if (km === rangeCeiling) return '24 AU'
  if (km >= KM_AU * 0.01) return +(km / KM_AU).toFixed(4) + ' AU'
  return separation(km / KM_AU)
}
export function probeCone(beam, opening, t) {
  return sum(
    scale(beam.n, Math.cos(opening)),
    scale(sum(scale(beam.right, Math.cos(t)), scale(beam.up, Math.sin(t))), Math.sin(opening)),
  )
}
