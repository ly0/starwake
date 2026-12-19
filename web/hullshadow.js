// Protect a complete calibrated hull across arbitrary heading, including
// the idle roll and pitch. The flight renderer uses Euler order YZX. Apply
// X and Z first. A rotation about Y now sweeps a horizontal circle.
import { hullAxes } from './hullaxes.js'
const cache = new Map()
export function pilotRings(hull) {
  if (cache.has(hull)) return cache.get(hull)
  const raw = hullAxes[hull] || hullAxes[0]
  const rows = []
  for (let i = 0; i < raw.length; i += 3) {
    const x = raw[i] / 1e8,
      y = raw[i + 1] / 1e8,
      z = raw[i + 2] / 1e8
    const tilt = 0.16,
      rise = 0.015
    const rolled = y * Math.cos(tilt) - z * Math.sin(tilt)
    const depth = y * Math.sin(tilt) + z * Math.cos(tilt)
    const height = x * Math.sin(rise) + rolled * Math.cos(rise)
    const east = x * Math.cos(rise) - rolled * Math.sin(rise)
    // An angular excursion moves a point by at most radius * angle.
    const bound = 0.024 * Math.hypot(y, z) + 0.012 * Math.hypot(x, y, z)
    rows.push({ r: Math.hypot(east, depth) + bound, y: height + bound })
  }
  // Larger radii and greater heights dominate for every tested upward
  // separating line. A few circles usually suffice for a whole ship.
  rows.sort((a, b) => b.r - a.r)
  const rim = []
  for (const p of rows) if (!rim.length || p.y > rim.at(-1).y) rim.push(p)
  cache.set(hull, rim)
  return rim
}
export function shadowFor(hull, length) {
  const circles = pilotRings(hull).map((p) => ({ r: p.r * length, y: p.y * length + 0.001 }))
  return function shadow(pitch, range, side, up) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch)
    let top = 0
    // On each circle maximize (A cos t+B sin t+C)/(D+E sin t).
    // At a tangent, kD-C = hypot(A,B-kE). The larger root is
    // the screen-space support in units of the focal length.
    for (const { r, y } of circles) {
      const a = side * r,
        b = up * r * s,
        d = range - y * s,
        e = c * r,
        k = up * y * c
      const q = d * d - e * e,
        w = k * d - b * e
      const disc = w * w - q * (k * k - a * a - b * b)
      if (disc >= 0 && q > 0) top = Math.max(top, (w + Math.sqrt(disc)) / q)
    }
    return top
  }
}
