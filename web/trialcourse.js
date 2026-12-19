import { tau } from './propulsion.js'
import { turnResponse, attitudeRate } from './banking.js'

// The two rehearsals use the same metre and the same clock. Precompute
// angular state at 5 Hz, then evaluate any intra-frame moment directly.
// Forward playback, scrubbing and reverse seeking produce identical poses.
export function trialCourse(mode, trace) {
  const { d, points } = trace
  const cut = mode === 'coast',
    back = mode === 'reverse',
    north = mode === 'corner'
  const axis = cut ? [0, 0, 0] : north ? [0, 1, 0] : back ? [-1, 0, 0] : [1, 0, 0]
  let yaw = 0,
    pressure = 0,
    tilt = 0
  const track = []
  const count = points.length
  for (let i = 0; i < count; i++) {
    const p = points[i],
      next = points[Math.min(i + 1, count - 1)]
    const limit = p.hot ? d.peak : d.cruise
    const rate = attitudeRate(d, p.hot)
    const facing = north ? Math.atan2(next.y - p.y, next.x - p.x) : back && next.x < p.x ? Math.PI : 0
    const q = { speed: pressure }
    const hold = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))
    turnResponse(q, yaw, hold, rate, 0.2)
    const bank = Math.min(0.54, Math.max(-0.54, q.speed * (0.13 + 0.12 / rate)))
    track.push({
      yaw,
      pressure,
      hold,
      rate,
      bank,
      tilt,
      k: tau(d, p.hot),
      ux: axis[0] * limit,
      uy: axis[1] * limit,
    })
    yaw = q.angle
    pressure = q.speed
    tilt += (bank - tilt) * -Math.expm1(-0.7)
  }
  function pose(sec) {
    const t = Math.max(0, Math.min((count - 1) / 5, sec))
    const i = Math.min(count - 1, Math.floor(t * 5 + 1e-9))
    const p = points[i],
      at = track[i],
      dt = Math.max(0, t - i / 5)
    const { ux, uy, k } = at
    const change = -Math.expm1(-dt / k)
    const dx = (ux - p.vx) * change,
      dy = (uy - p.vy) * change
    const vx = p.vx + dx,
      vy = p.vy + dy
    const q = { speed: at.pressure }
    turnResponse(q, at.yaw, at.hold, at.rate, dt)
    return {
      x: p.x + ux * dt - k * dx,
      y: p.y + uy * dt - k * dy,
      vx,
      vy,
      speed: Math.hypot(vx, vy),
      axis,
      yaw: q.angle,
      bank: at.tilt + (at.bank - at.tilt) * -Math.expm1(-3.5 * dt),
      hot: p.hot,
      effort: cut ? 0 : 1,
      walk: p.walk + Math.hypot(ux * dt - k * dx, uy * dt - k * dy),
    }
  }
  return { pose }
}
