import { tau } from './propulsion.js'

// Yaw and elevation of the view from the ship, in radians. Unlike a
// look-at camera the pivot never leaves the pilot. Objects on either
// pole may change longitude by 180 degrees in a single frame.
const limit = (x, a, b) => Math.max(a, Math.min(b, x))
const arc = (v) => Math.atan2(Math.sin(v), Math.cos(v))
const span = (x, y) => Math.hypot(x, y)
const pole = 1.503

export function sightBearing(dx, dy, dz, yaw, pitch, portrait = false) {
  const flat = Math.hypot(dx, dz)
  const range = Math.hypot(flat, dy)
  if (range < 1e-4) return { yaw, pitch }
  const incidence = Math.atan2(dy, flat)
  const gain = Math.min(1, flat / Math.max(0.01, range * 0.17))
  const bias = portrait ? 0.125 : 0.178
  const offset = Math.min(1, Math.max(0, 1.39 - Math.abs(incidence)))
  return {
    yaw: yaw + arc(Math.atan2(dx, -dz) - yaw + bias) * gain * gain,
    pitch: limit((portrait ? 0.205 : 0.106) * offset - incidence, -pole, pole),
  }
}

// A damped two-axis head with bounded speed and angular acceleration.
// The observer sees the ship get underway before the sky swings around.
// Keep the angular velocity when an order changes. In particular, a stop
// should arrest the pan without dragging the camera back to dead astern.
export function pursuitHead() {
  let u = 0,
    v = 0
  const pose = { yaw: 0, pitch: 0 }
  function clear() {
    u = v = 0
  }
  function step(yaw, pitch, toYaw, toPitch, dt, drive, hot, coast, following) {
    const inertia = drive && tau(drive, hot)
    const response = following ? 1.12 : limit(Math.pow(1.8 / (inertia || 1.8), 0.34), 0.67, 1.18)
    const spring = 4.95 * response
    const rate = 1.03 * response
    const accel = 2.86 * response * response
    // Substeps are fixed in physical time, even for low-power displays.
    const time = limit(dt, 0, 0.1)
    const n = Math.max(1, Math.ceil(time * 180))
    const h = time / n
    for (let i = 0; i < n; i++) {
      let x = coast ? 0 : arc(toYaw - yaw)
      // At the rear seam continue the existing turn through small changes
      // of side. A deliberate change of course can reverse it normally.
      if (Math.abs(x) > Math.PI - 0.08) {
        if (Math.abs(u) > 1e-5) {
          if (x * u < 0) x -= Math.sign(x) * Math.PI * 2
        } else if (x < -Math.PI + 0.00012) x += Math.PI * 2
      }
      const y = coast ? 0 : toPitch - pitch
      const r = Math.min(0.5 * spring, rate / (span(x, y) || 1))
      const du = x * r - u,
        dv = y * r - v
      const k = Math.min(-Math.expm1(-2 * spring * h), (accel * h) / (span(du, dv) || 1))
      const nu = u + du * k
      const nv = v + dv * k
      yaw += (u + nu) * 0.5 * h
      pitch += (v + nv) * 0.5 * h
      u = nu
      v = nv
      if (Math.abs(pitch) > 1.53) {
        pitch = limit(pitch, -1.53, 1.53)
        if (pitch * v > 0) v = 0
      }
    }
    pose.yaw = yaw
    pose.pitch = pitch
    return pose
  }
  return { clear, step }
}
