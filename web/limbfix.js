// Adopted radii in km. A binary remains unresolved here and the fifth
// remnant uses the radius of the central shadow.
export const stellarRadius = [695700, 1120000, 3100000, 7300, 670000, 50, 18]

// Coordinates match the server's skyBody.position in the chart's frame,
// with Z up. The last three components of a chart address describe its
// host. A survey volume never inherits a port or a warp-in from that host.
export function limbFix(center, theta, planet, moon, terrain, arrivals) {
  const ring = !moon && (terrain === 1 || terrain === 6)
  if (ring) theta = Math.PI * 0.5 + 0.46 * Math.sin(theta)
  const c = Math.cos(theta),
    s = Math.sin(theta)
  const [x, y, z, r] = center
  if (!planet) {
    const len = (3.75 * r + 1100) / Math.hypot(c, s, 0.37)
    return [c * len, s * len, 0, 0, 0, 0, 0.37 * len]
  }
  const inv = -1 / Math.hypot(x, y, z)
  const u = x * inv,
    v = y * inv,
    w = z * inv
  const horizontal = Math.hypot(u, v)
  const east = -v / horizontal,
    south = u / horizontal
  const dx = 0.6 * (c * east - s * w * south),
    dy = 0.6 * (c * south + s * w * east),
    dz = 0.6 * s * horizontal
  const fix = (d, t) => [
    x + d * (0.8 * u + t * dx),
    y + d * (0.8 * v + t * dy),
    planet,
    moon,
    terrain,
    0,
    z + d * (0.8 * w + t * dz),
  ]
  const clear = (p) =>
    !arrivals.some((a) => (a[0] - p[0]) ** 2 + (a[1] - p[1]) ** 2 + (a[6] - p[6]) ** 2 < 1450 ** 2)
  const dist = (ring ? 3.6 : 1.7) * r + 1200
  const first = fix(dist, 1)
  if (clear(first)) return first
  const second = fix(dist, -1)
  return clear(second) ? second : fix(dist + 3100, -1)
}
