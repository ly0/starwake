// Preferred sight lines in station space, in radians. Columns are
// azimuth, camera elevation and standoff in units of the hull radius.
// The observer always orbits the real centre, never a billboard.
const prospects = [
  [0.48, 0.255, 2.81],
  [-0.54, 0.24, 2.77],
  [-0.42, -0.19, 2.62],
  [-0.54, -0.31, 2.96],
  [0.34, 0.27, 2.79],
  [0.37, 0.277, 2.71],
  [0.52, 0.053, 2.95],
  [0.66, 0.44, 2.76],
  [-0.43, 0.35, 2.7],
  [-0.25, 0.38, 2.88],
  [0.88, 0.4, 2.77],
  [-0.25, 0.34, 2.69],
  [0.46, 0.17, 2.84],
  [0.23, 0.45, 2.86],
  [-0.72, 0.13, 2.88],
  [0.45, 0.18, 2.78],
  [0.81, 0.29, 2.91],
  [0.48, 0.47, 2.81],
  [0.31, 0.51, 2.89],
  [-0.59, 0.18, 2.82],
  [0.99, 0.38, 2.82],
  [-0.79, 0.3, 2.78],
  [0.41, 0.72, 2.82],
  [0.4, 0.28, 2.74],
  [0.43, 0.55, 2.78],
]

export function stationSight(id, azimuth, radius, portrait) {
  const [yaw, pitch, range] = prospects[id] || [0.21, 0.16, 3.2]
  return { yaw: yaw - azimuth, pitch, range: (range + 1.05 * portrait) * radius }
}

// The open berth is mostly below the beacon. From a resumed ship near
// the lip, include both its working shoulder and the nav light in view.
// Controls and axial arrival sequences have precedence over this pose.
export function quayPose(id, ship, hub, fov, portrait) {
  const dx = hub.x - ship.x,
    dz = ship.z - hub.z
  const side = Math.hypot(dx, dz)
  if (side < 0.025) return null
  const toward = Math.atan2(ship.y - hub.y, side)
  const work = Math.atan2(ship.y - hub.y + 5.42, side)
  const margin = Math.min(0.54, ((fov * Math.PI) / 180) * (id === 0 ? 0.513 : 0.577))
  const pitch = Math.min(1.29, Math.max(-1.29, Math.min(work, toward + margin)))
  const bank = id === 0 ? -0.314 : id === 5 || id === 2 ? -0.033 : 0.178
  return { yaw: Math.atan2(dx, dz) + bank * (1 - 0.61 * portrait), pitch }
}
