import { tau } from './propulsion.js'

// Cosmetic attitude follows motion. It never decides whether the drive
// can engage. With a light or upgraded ship the same change of course
// should feel faster. Compress the handling range for a readable turn.
export function attitudeRate(d, hot = false) {
  const t = d ? tau(d, hot) : 1.8
  // With capital hulls the loaded time constant can exceed 120 s.
  // A 1.5 rad/s floor collapsed armour, thrusters and the bare hull to
  // one response. Leave the power law continuous throughout the fleet.
  return Math.min(10, 5.25 * Math.pow(1.8 / t, 0.62))
}
const vertical = Math.PI / 2
const limit = (x, range) => Math.min(range, Math.max(-range, x))

// Exact critically damped angular step, keeping the rate continuous
// across updates. Avoid numerical side changes for a dead-ahead reversal.
export function turnResponse(q, angle, delta, rate, dt) {
  const b = Math.exp(-rate * dt),
    k = q.speed - rate * delta
  q.angle = angle + delta * (1 - b) + k * dt * b
  q.speed = (q.speed - rate * k * dt) * b
}
export function banking() {
  const yaw = { speed: 0 },
    pitch = { speed: 0 },
    result = { yaw: 0, pitch: 0, bank: 0 }
  function reset() {
    yaw.speed = pitch.speed = 0
  }
  function step(y, p, targetY, targetP, drive, hot, dt) {
    const rate = attitudeRate(drive, hot)
    const fix = targetY - y
    let horizontal = Math.atan2(Math.sin(fix), Math.cos(fix))
    // At a pole a bearing is indeterminate. Do not spin about the nose.
    if (Math.abs(Math.cos(targetP)) < 1e-5) horizontal = 0
    else if (Math.abs(horizontal) > Math.PI - 0.00025)
      horizontal = (yaw.speed < -1e-4 ? -1 : 1) * Math.abs(horizontal)
    turnResponse(yaw, y, horizontal, rate, dt)
    turnResponse(pitch, p, targetP - p, rate, dt)
    result.yaw = yaw.angle
    result.pitch = limit(pitch.angle, vertical)
    result.bank = limit(yaw.speed * (0.13 + 0.12 / rate) * Math.cos(result.pitch), 0.54)
    if (result.pitch !== pitch.angle) pitch.speed = 0
    return result
  }
  return { reset, step }
}
