// A deliberate ship-centred tracking shot. Look at the actual installed
// port, not a direction that collapses or flips at zero beacon distance.
// Only the optical offset changes. Ship motion is never repositioned.
export function dockingShot(ship, station, length, w, h, cy, aim, clean) {
  const dx = station.x - ship.x,
    dy = station.y - ship.y,
    dz = station.z - ship.z
  const flat = Math.hypot(dx, dz)
  const ratio = Math.min(1, w / h)
  const close = 1 - Math.min(1, Math.max(0, (Math.hypot(dx, dy, dz) - 3) / 7))
  const angle = (0.23 + 0.144 * close) * ratio
  const yaw = Math.atan2(dx, -dz) + angle
  const pitch = Math.max(
    -1.43,
    Math.min(1.43, 0.166 - 0.061 * close - Math.atan2(dy, flat * Math.cos(angle))),
  )
  aim.copy(ship)
  const narrow = w < 900
  return {
    yaw,
    pitch,
    range: (length * (3.42 - 0.52 * close)) / Math.pow(ratio, 0.68),
    ox: w * (clean ? 0.586 : narrow ? 0.551 : 0.532),
    oy: h * (clean ? 1.117 : narrow ? 1.073 : 1.093) - cy,
    fov: 42 + 3 * close,
  }
}
