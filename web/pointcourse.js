// Spherical steering. The first pick fixes a radius and an azimuth relative
// to the hull. The second swings that radius above or below the horizon.
import { centerRange } from './spatial.js'

const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const degrees = 180 / Math.PI
export const azimuth = (rad) => String(Math.round(rad * degrees + 360) % 360).padStart(3, '0') + '°'
export const inclination = (rad) =>
  (rad > 0 ? '+' : rad < 0 ? '−' : '') + Number(Math.abs(rad * degrees).toFixed(1)) + '°'
export function elevationAt(anchorY, y, height) {
  const delta = anchorY - y
  const slope = Math.max(0, Math.abs(delta) - 3) / Math.max(96, height * 0.29)
  return (Math.sign(delta) * Math.min(1, slope) * Math.PI) / 2
}

// World-space ray and origin are relative to the displayed ship, in
// kilometres. Never use the far side of the eye or the skyline as a fix.
export function planeHit(eye, ray) {
  if (Math.abs(ray.z) < 1e-6) return null
  const t = -eye.z / ray.z
  if (!(t > 0.0001) || !Number.isFinite(t)) return null
  const x = eye.x + ray.x * t,
    y = eye.y + ray.y * t
  const range = Math.hypot(x, y)
  if (!Number.isFinite(range)) return null
  return { range, bearing: Math.atan2(x, y) }
}
export function offsetPoint(pick, angle = 0) {
  const flat = pick.range * Math.cos(angle)
  return {
    x: flat * Math.sin(pick.bearing),
    y: flat * Math.cos(pick.bearing),
    z: pick.range * Math.sin(angle),
  }
}
export function absolutePoint(me, delta) {
  return { x: me.x + delta.x, y: me.y + delta.y, z: (me.z || 0) + delta.z }
}
export function validPoint(me, offset, limit) {
  if (!offset) return '鼠标移到水平面内'
  const p = absolutePoint(me, offset)
  if (![p.x, p.y, p.z].every((n) => Number.isFinite(n) && Math.abs(n) <= limit)) return '落点超出航区'
  if (centerRange(me, p) < 0.005) return '落点离本舰太近'
  return ''
}

export function manualRuler() {
  let origin, hold, stage, baseY, angle, pointer
  const cancel = () => {
    const active = !!stage
    stage = origin = hold = null
    angle = 0
    return active
  }
  const start = (address, latched) => {
    cancel()
    origin = address
    stage = 'bearing'
    hold = latched ? 'panel' : 'q'
  }
  const current = (address, me, limit, pick, y, height) => {
    if (!stage) return null
    if (!address || origin !== address || !me) {
      cancel()
      return null
    }
    if (stage === 'bearing') pointer = pick
    else angle = elevationAt(baseY, y, height)
    const offset = pointer && offsetPoint(pointer, angle)
    const issue = validPoint(me, offset, limit)
    return { stage, hold, angle, pick: pointer, offset, issue }
  }
  const choose = (address, me, limit, pick, y, height) => {
    const v = current(address, me, limit, pick, y, height)
    if (!v || v.issue) return null
    if (stage === 'bearing') {
      stage = 'tilt'
      baseY = y
      return null
    }
    cancel()
    return v.offset
  }
  return { start, current, choose, cancel, stage: () => stage, hold: () => hold }
}
