// Dock-space helpers shared by the renderer and clearance tests.
const tau = 2 * Math.PI
const lanes = [
  // centre X/Y/Z, half-width, half-depth, vertical excursion and period.
  [0, 5.23, 1.37, 3.83, 13.75, 0.082, 55],
  [-8.64, 0.846, 0.33, 2.06, 11.14, 0.172, -38],
  [0, 1.27, -21.26, 5.84, 4.22, 1.56, 29],
  [0, -0.47, 8.5, 6.75, 2.82, 0.31, -32],
]
export const tugCount = lanes.length * 3
// Workboats are scenery only. All members of a lane run at a fixed phase
// separation. Their direction and bank follow the tangent and curvature.
export function tugPose(index, t, out = {}) {
  const lane = Math.floor(index / 3)
  const [cx, cy, cz, x, z, r, period] = lanes[lane]
  const u = (index % 3) / 3 + lane * 0.281 + t / period
  const a = u * tau,
    c = Math.cos(a),
    s = Math.sin(a)
  const sign = Math.sign(period)
  out.x = cx + x * c
  out.y = cy + r * Math.sin(2 * a)
  out.z = cz + z * s
  const dx = -x * s * sign,
    dy = 2 * r * Math.cos(2 * a) * sign,
    dz = z * c * sign
  const planar = Math.hypot(dx, dz)
  out.yaw = Math.atan2(-dz, dx)
  out.pitch = Math.atan2(dy, planar)
  out.roll = -sign * Math.min(0.265, ((x * z * (tau / period) ** 2) / planar) * 0.56)
  return out
}

// Keep the camera inside the pressure hull, in front of the service wing
// and below suspended walkways. Move toward the pivot instead of clipping
// large meshes. The lens widens to offset the lost working distance.
export function clearRange(x, y, z, requested) {
  const u = Math.max(0.0001, Math.abs(x)),
    v = Math.max(0.0001, y)
  const along = Math.max(0.0001, -z)
  const roof = Math.max(4.45 / u, 5.24 / v)
  const suspended = Math.max(8.94 / u, 1.01 / v)
  // Hangers carry clamps near and abaft the transverse beams. Their
  // forward edge is at Z 2. A gradual turn toward the floor frees the view.
  const away = Math.max(0, z / u - 0.328)
  const clamps = suspended + away * 38
  const works = Math.max(4.62 / u, 5.38 / along)
  const cap = Math.min(
    11.59 / u,
    10.86 / v,
    19.23 / Math.max(z, 0.0001),
    12.7 / along,
    works,
    roof,
    clamps,
  )
  return Math.min(requested, cap)
}

export function adjustLens(deg, ratio) {
  return (360 / Math.PI) * Math.atan(Math.tan((deg * Math.PI) / 360) * ratio)
}
