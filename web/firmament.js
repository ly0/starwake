import { KM_UNIT } from './astrometry.js'
import { stars, starTints, lyPerUnit } from './galaxy.js'

// Galactic X is right and Y is down on the chart. The orbital plane uses
// X right, -Z forward and Y up. Heights and distances come from the same
// registry as the route planner. With no offset this is the chart's
// star-to-star ray. Instruments supply their heliocentric origin in km.
const central = [0, 0, 0]
const pi = Math.PI,
  tau = pi * 2
const radToDeg = 180 / pi
export function direction(from, to, origin = central) {
  const a = stars[from],
    b = stars[to]
  if (!a || !b || from === to) return null
  const x = b.x - a.x - origin[0] / KM_UNIT,
    y = b.z - a.z - origin[1] / KM_UNIT,
    z = b.y - a.y - origin[2] / KM_UNIT
  const distance = Math.hypot(x, y, z)
  if (!distance) return null
  const yaw = Math.atan2(x, -z)
  const latitude = Math.atan2(y, Math.hypot(x, z))
  return {
    id: to,
    x: x / distance,
    y: y / distance,
    z: z / distance,
    yaw,
    latitude,
    distance: distance * lyPerUnit,
    azimuth: (yaw * radToDeg + 360) % 360,
    elevation: latitude * radToDeg,
  }
}

const lights = starTints.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
const luminosities = [0.88, 1.3, 1.44, 0.78, 1.52, 0.64, 1.22]

// Rasterize the actual sky once per observer, not once per animation
// frame. A tiny Gaussian footprint is splatted into a linear array so it
// can be sampled in exactly the same distorted ray as the rest of the sky.
// The width must be a power of two. Wrap around longitude, stop at the poles.
export function skyExposure(id, plane, width, origin = central) {
  if (!stars[id] || width < 64 || width & (width - 1) || plane.length !== width * width * 2)
    throw Error('天球分辨率无效')
  plane.fill(0)
  const height = width / 2,
    unit = width / 4096,
    scale = width / tau
  const a = stars[id]
  for (const b of stars) {
    if (b === a) continue
    const q = direction(id, b.id, origin)
    if (!q) continue
    const close = a.links.includes(b.id),
      bright = luminosities[b.star]
    const [red, green, blue] = lights[b.star]
    const x0 = scale * (q.yaw + pi) - 0.5,
      y0 = scale * (q.latitude + pi / 2) - 0.5
    const f = Math.max(0.09, Math.min(1, (45 * lyPerUnit) / q.distance))
    const flux = close ? 1.24 : bright * (0.086 + 0.8 * f * f)
    const core = unit * (close ? 1.28 : 0.428 + 0.29 * f) + 0.28
    const inv = 1 / (core * core)
    const radius = core * (close ? 8 : f > 0.4 ? 4 : 2)
    const longitude = Math.max(0.045, Math.cos(q.latitude))
    const xmin = Math.floor(x0 - radius / longitude),
      xmax = Math.ceil(x0 + radius / longitude)
    const ymin = Math.max(0, Math.floor(y0 - radius)),
      ymax = Math.min(height - 1, Math.ceil(y0 + radius))
    for (let y = ymin; y <= ymax; y++) {
      const dy = (y - y0) ** 2
      for (let x = xmin; x <= xmax; x++) {
        const d = (((x - x0) * longitude) ** 2 + dy) * inv
        const amount =
          flux *
          (Math.exp(-d * 1.24) +
            (close ? 0.151 * Math.exp(-d * 0.079) : f > 0.4 ? 0.046 * Math.exp(-d * 0.196) : 0))
        const k = 4 * (y * width + (x & (width - 1)))
        plane[k] = Math.min(255, plane[k] + red * amount)
        plane[k + 1] = Math.min(255, plane[k + 1] + green * amount)
        plane[k + 2] = Math.min(255, plane[k + 2] + blue * amount)
      }
    }
  }
}
