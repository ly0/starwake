// A plate has its own immutable centre and ground sampling distance.
// Markers stay in the current map's coordinate system. Reprojecting a
// plate never changes the coordinates sent to the flight computer.
import { basis, dot3, rangeBearing, headingDelta } from './geodesy.js'

export function groundPlate(view, dpr, coarse = false) {
  const pad = coarse ? 2.32 : 1.62
  const w = pad * view.width,
    h = pad * view.height
  const ratio = Math.min(dpr, Math.sqrt((coarse ? 43200 : 884736) / (w * h)))
  const width = Math.max(2, Math.ceil(w * ratio)),
    height = Math.max(2, Math.ceil(h * ratio))
  return { width, height, point: view.point.slice(), mode: 'local', step: view.metres / ratio, coarse }
}

// Build this rotation in double precision on the CPU. At 8,000 km radius
// subtracting unit world vectors on the GPU loses sub-metre map precision.
export function relativeAxes(from, to) {
  const { e, n, u } = basis(to)
  const b = basis(from)
  return [b.e, b.n, b.u].flatMap((a) => [dot3(a, e), dot3(a, n), dot3(a, u)])
}

// Corner coverage in the original plate, 1 = edge. Never treat a distant
// raster as a match even if it is the most recent worker response.
export function coverage(view, plate) {
  const p = plate.point
  const w = (plate.width * plate.step) / 2,
    h = (plate.height * plate.step) / 2
  if (
    rangeBearing(p, view.point, view.radius).range >
    Math.hypot(w, h) + (Math.hypot(view.width, view.height) * view.metres) / 2
  )
    return Infinity
  let reach = 0
  for (const x of [0, view.width])
    for (const y of [0, view.height]) {
      const at = view.pick(x, y)
      const { range, az } = rangeBearing(p, at, view.radius)
      reach = Math.max(reach, Math.abs((Math.sin(az) * range) / w), Math.abs((Math.cos(az) * range) / h))
    }
  return reach
}

// Invert the chart for a fixed geographic anchor. A wheel tick should
// keep the feature under the pointer, even on the far side of a meridian.
export function anchored(view, at, x, y) {
  const { mode, point, width, height, axis, radiusPX, radius, metres, limit } = view
  if (!at) return point
  const dx = x - width / 2,
    dy = height / 2 - y
  const { sin, cos, hypot, asin, atan2, max, min, PI } = Math
  if (mode === 'flat') {
    const lat = max(-limit, min(limit, at[0] - (dy * PI) / axis))
    return [lat, headingDelta(at[1], (dx * PI) / axis)]
  }
  const distance = hypot(dx, dy)
  if (distance < 1e-8) return at.slice()
  const angle = mode === 'globe' ? asin(min(1, distance / radiusPX)) : (distance * metres) / radius
  const k = sin(angle) / distance,
    e = dx * k,
    n = dy * k,
    u = cos(angle)
  const q = hypot(n, u)
  if (q < 1e-10) return point
  // sin(latitude) = n cos(centreLat) + u sin(centreLat).
  const sine = max(-1, min(1, sin(at[0]) / q)),
    turn = atan2(n, u)
  const tilt = asin(sine)
  let center,
    cost = Infinity
  for (const lat of [tilt - turn, PI - tilt - turn, -PI - tilt - turn]) {
    if (Math.abs(lat) > PI / 2 + 1e-8) continue
    const lon = headingDelta(at[1], atan2(e, u * cos(lat) - n * sin(lat)))
    const d = Math.abs(lat - point[0]) + Math.abs(headingDelta(lon, point[1]))
    if (d < cost) {
      cost = d
      center = [min(PI / 2, max(-PI / 2, lat)), lon]
    }
  }
  return center || [min(PI / 2, max(-PI / 2, tilt - turn)), point[1]]
}
