import { coastFor } from './coast.js'
import { sectionOf, crossRadius, centerRange, rim as hullRim } from './spatial.js'
import { hasDock, ruinNumber, ruinReach } from './berthspec.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const stops = [0.5, 1, 2, 3, 5, 8, 12, 16, 20, 30, 40, 60, 80, 120, 160, 240, 320, 480, 640, 800]
export const clampRadius = (r) => clamp(r, stops[0], stops.at(-1))
export const fitRadius = (km) => stops.find((x) => x >= km * 1.18) || stops.at(-1)
export function interval(radius) {
  const unit = 10 ** Math.floor(Math.log10(radius / 4))
  return [1, 2, 2.5, 5, 10].map((x) => x * unit).find((x) => x >= radius / 5) || unit * 10
}
export function spanText(km) {
  if (km == null || !Number.isFinite(km)) return '—'
  return Math.abs(km) < 1 ? Math.round(km * 1000) + ' m' : Number(km.toFixed(2)) + ' km'
}
// Operational volumes follow internal/sim/tick.go. A ring on the ship's
// level is a horizontal cut through the sphere, not the whole service area.
export function workVolume(e, bands) {
  if (!e) return null
  switch (e.kind) {
    case 'asteroid':
      if (bands && !bands.bands?.some((b) => b.kind === 'mine' && !b.offline)) return null
      return { label: '采集', radius: bands?.mine ? bands.mine / 1000 : 2 }
    case 'habitat':
      return hasDock(e.variant) ? { label: '捕获环', radius: 1 } : null
    case 'cloud':
    case 'archive': {
      const tool = bands?.bands?.find(
        (b) =>
          !b.offline &&
          !b.invalid &&
          (e.kind === 'cloud' ? b.kind === 'gas' : ['data', 'relic', 'hybrid'].includes(b.kind)),
      )
      return tool && bands.target === e.id
        ? {
            label: e.kind === 'cloud' ? '采气' : '分析',
            radius: tool.optimal / 1000,
            center: tool.center,
          }
        : null
    }
    case 'station':
      return { label: '停靠', radius: 1 }
    case 'gate':
      return { label: '过门', radius: 2.5 }
    case 'echo':
      return { label: '解码', radius: 1.65 }
    case 'flotsam':
      return { label: '取货', radius: 2.5 }
    case 'wreck':
      if (ruinNumber(e)) return { label: '拾取', radius: ruinReach }
      if (e.livery & 4) return { label: '取货', radius: 2.5 }
      return { label: '打捞', radius: 1.65 }
    case 'breach':
      return { label: '破译', radius: 1.65 }
    case 'siphon':
      return { label: '集能', radius: 2 }
    case 'landmark':
      if (e.variant === 1) return { label: '校准', radius: 2 }
  }
  return null
}
export function readings(from, target, position, drift, bands, ownRim = hullRim(from)) {
  if (!target || !position) return null
  const q = sectionOf(position, from)
  const volume = workVolume(target, bands)
  const end = drift?.end
  const rim = hullRim(target) + ownRim
  const clearance = volume?.center ? 0 : rim
  const aim = q.run > 1e-7 ? Math.atan2(q.x, q.y) : null
  return {
    ...q,
    rim,
    range: Math.max(0, q.range - rim),
    centerRange: q.range,
    aim,
    position,
    target,
    volume,
    workRange: Math.max(0, q.range - clearance),
    footprint: volume ? crossRadius(volume.radius + clearance, q.z) : null,
    // For a ship we cannot assume its future position. Only give an
    // arrival distance to a fixed object, never to a moving pilot.
    stopRange: volume && end ? Math.max(0, centerRange(end, position) - clearance) : null,
  }
}
export function rangeSample() {
  let fix, drive, drift
  return (s, me, points, bands) => {
    const owner = s.self
    const stats = s.brief?.stats
    if (fix !== owner || drive !== stats?.drive) {
      fix = owner
      drive = stats?.drive
      const p = owner?.helm?.position
      const origin = p ? { x: p[0] * 1e-6, y: p[1] * 1e-6, z: p[2] * 1e-6 } : s.me
      drift = coastFor(drive, origin, owner)
    }
    const chosen = points.find((p) => p.e.id === s.selected)
    const ownRim = hullRim(s.me)
    const contact = readings(me, chosen?.e, chosen?.plot, drift, bands, ownRim)
    const receiver = bands
      ? bands.sensor / 1000
      : owner?.waves
        ? owner.waves.range / 1000
        : stats?.receiver?.range || 0
    const sensor = receiver > 0 ? receiver + (contact?.rim ?? ownRim) : 0
    return { me, ownRim, drift, contact, receiver, sensor }
  }
}

// Warp-free local camera. Retain the underlying inspection lens and
// rotate this one independently. Use a log zoom so a 100 km entry
// starts as calmly as a 2 km one. Reversing in mid-flight is continuous.
export function rangeView() {
  let yaw = 0,
    pitch = 0.72,
    target = 12,
    radius = 12,
    blend = 0,
    open = false
  let goalYaw = 0,
    goalPitch = pitch,
    minimum = stops[0]
  function aim(size) {
    target = Math.max(minimum, clampRadius(size))
  }
  return {
    start(size, ownRim = 0) {
      // Keep the camera outside the full hull even when a giant and a
      // frigate use the same near preset, zoom wheel or two-finger pinch.
      minimum = clampRadius(1.36 * ownRim)
      if (blend === 0) {
        yaw = goalYaw = null
        pitch = goalPitch = 0.72
        target = radius = Math.max(minimum, clampRadius(size))
      } else aim(size)
      open = true
    },
    finish(immediate = false) {
      open = false
      if (immediate) blend = 0
    },
    active: () => open,
    radius: () => target,
    aim,
    drag(dx, dy) {
      if (goalYaw == null) return
      goalYaw -= dx * 0.005
      goalPitch = clamp(goalPitch + dy * 0.005, -1.55, 1.55)
    },
    wheel(amount) {
      aim(target * Math.exp(clamp(amount * 0.00175, -1, 1)))
    },
    frame(dt, azimuth, quiet) {
      if (!blend && !open) return null
      if (yaw == null) yaw = goalYaw = azimuth
      blend = quiet ? Number(open) : clamp(blend + dt * (open ? 1.04 : -1.25), 0, 1)
      if (!blend) return null
      const rate = quiet ? 1 : -Math.expm1(-12 * dt)
      yaw += (goalYaw - yaw) * rate
      pitch += (goalPitch - pitch) * rate
      radius *= Math.exp(Math.log(target / radius) * rate)
      if (Math.abs(target - radius) < 1e-5) radius = target
      const ease = blend * blend * (3 - 2 * blend)
      return {
        yaw,
        pitch,
        radius,
        ease,
        lines: interval(radius),
        alpha: clamp((ease - 0.74) / 0.26, 0, 1),
      }
    },
  }
}

// Rotate the actual line of sight down onto the local navigation plane.
// Its endpoint preserves *slant* distance and can be compared directly
// to an emitter ring. The dotted plumb line instead shows altitude.
export function rangeArc(me, c, yaw, steps) {
  const r = c.centerRange,
    a = c.aim ?? yaw
  const x = Math.sin(a) * r,
    y = Math.cos(a) * r
  const curve = []
  for (let i = 0; i <= steps; ++i) {
    const tilt = c.elevation * (1 - i / steps),
      flat = Math.cos(tilt)
    curve.push({ x: me.x + x * flat, y: me.y + y * flat, z: (me.z || 0) + r * Math.sin(tilt) })
  }
  return curve
}
