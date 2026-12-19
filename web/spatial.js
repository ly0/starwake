// Kilometres in the live flight sector. Positive Z is above the local
// navigation plane. Keep the server's zero-height compression out of
// radius checks, especially at the poles of a gate's transfer sphere.
export const liftOf = (p) => p.z ?? 0
export const altitude = (p, reference) => liftOf(p) - liftOf(reference)
// The chart and physical vectors retain their common centre. Service
// ranges (including locks and standoff orders) reference the rim of a
// gate. Other objects are currently tied to their navigation beacon.
export const centerRange = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, altitude(p, q))
export const rim = (e) => (e?.rimM || 0) / 1000
export const range3 = (p, q) => Math.max(0, centerRange(p,q)-rim(p)-rim(q))
export function position3(x, y, z = 0) {
  return z ? { x, y, z } : { x, y }
}
export function flightCommand(sector, destination) {
  return { origin: sector.id + 1, item: sector.orbit || 0, ...destination }
}
export function sectionOf(ship, target) {
  const x = ship.x - target.x,
    y = ship.y - target.y
  const z = altitude(ship, target)
  const run = Math.hypot(x, y)
  return { x, y, z, run, range: Math.hypot(run, z), elevation: Math.atan2(z, run) }
}

// True heading in the local volume, clockwise from north, positive tilt up.
// Older scenes use implicit headings. Their clients still derive motion.
export function faceAngles(v) {
  const scale = Math.PI / 18000
  return v?.[0] ? { bearing: v[0] * scale, pitch: v[1] * scale } : null
}
export function attitudeOf(ship, prior, bearing = 0) {
  const dx = ship.x - prior.x,
    dy = ship.y - prior.y
  const run = Math.hypot(dx, dy)
  // At the pole the course over ground is undefined. Retain the last
  // heading so passing off the local plane never snaps the yaw to north.
  return {
    bearing: run > 1e-6 ? Math.atan2(dx, dy) : bearing,
    pitch: Math.atan2(altitude(ship, prior), run),
  }
}

// A horizontal slice of a spherical service volume. A null result means
// the current level misses the entire volume, even at zero map distance.
export function crossRadius(radius, z = 0) {
  const square = radius * radius - z * z
  return square < 0 ? null : Math.sqrt(square)
}
export function levelText(z) {
  if (!z) return ''
  return (
    (z > 0 ? '上' : '下') +
    (Math.abs(z) < 1 ? Math.round(Math.abs(z) * 1000) + ' m' : Math.abs(z).toFixed(2) + ' km')
  )
}
export function skyBearing(q) {
  if (q.bearing == null) return q.z ? (q.z > 0 ? '正上方' : '正下方') : '同位'
  return q.bearing.toFixed(1) + '°'
}
