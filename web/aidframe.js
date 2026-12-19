// The formation uses one physical camera. Evaluate each candidate with
// the same perspective division and safe rectangle used at render time.
// Cache the chosen bearing so changes in velocity cannot flip the shot.
import { basis, passFrame } from './passframe.js'
import { localBounds } from './localorbit.js'

const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
const rad = Math.PI / 180
function rating(pose, probes, h, heading) {
  const { forward, right, up } = pose.bearing
  const f = (h * 0.5) / Math.tan(pose.fov * rad * 0.5)
  const w = pose.box.right - pose.box.left
  const height = pose.box.bottom - pose.box.top
  const dim = Math.min(w, height)
  const screen = probes.map((p) => {
    const k = f / (pose.range + dot(p, forward))
    return [dot(p, right) * k, -dot(p, up) * k, k * p[3]]
  })
  const [x, y, r] = screen[0]
  let closest = Infinity,
    aperture = Infinity,
    farRadius = 0,
    drop = 0
  for (let i = 1; i < screen.length; i++) {
    const [px, py, m] = screen[i]
    for (let j = 0; j < i; j++) {
      const [sx, sy, n] = screen[j]
      closest = Math.min(closest, (Math.hypot(sx - px, sy - py) - m - n) / dim)
    }
    drop += y - py
    farRadius += m
    // Two beams near the same bearing read as a single transfer.
    for (let j = 1; j < i; j++) {
      const [sx, sy] = screen[j]
      const k = Math.hypot(px - x, py - y) * Math.hypot(sx - x, sy - y)
      const separation = 1 - ((sx - x) * (px - x) + (sy - y) * (py - y)) / Math.max(1e-8, k)
      aperture = Math.min(aperture, separation)
    }
  }
  const n = screen.length - 1
  const across = Math.abs(Math.sin(pose.yaw + heading) * Math.cos(pose.pitch))
  const broadside = Math.sqrt(Math.max(0, 1 - across * across))
  const reach = (r * (0.38 + 0.62 * broadside) + (farRadius / n) * 0.72) / dim
  return (
    reach +
    Math.max(-0.5, Math.min(0.105, closest)) * 0.96 +
    Math.min(0.8, aperture) * 0.042 +
    Math.min(0.4, drop / n / height) * 0.052 -
    Math.abs(Math.abs(pose.pitch) - 0.32) * 0.085
  )
}
export function aidFrame(pair, options, last) {
  const { delta, first, second, crew, ownHeading = 0 } = pair
  const { w, h, clear } = options
  const bounds = options.bounds ?? localBounds(w, h, clear)
  const group = ['support', w, h, +clear, ...crew.map((q) => q.id)].join('/')
  const spheres = crew.map((q) => [...q.offset, q.radius])
  const frame = (look) => passFrame(delta, first, second, [spheres], { ...options, bounds }, look)
  if (last?.group === group && last.bearing) return { ...frame(last.bearing), group }
  const probes = [
    [...delta.map((n) => -n / 2), first * 0.625],
    [...delta.map((n) => n / 2), second * 0.625],
    ...spheres,
  ]
  let best = -Infinity,
    shot
  for (const angle of [12, 24, -12, -24, 42, -42, 66, -66]) {
    for (let i = 0; i < 24; i++) {
      const pose = frame(basis((i * 15 + 3) * rad, angle * rad))
      const score = rating(pose, probes, h, ownHeading)
      if (score > best) {
        best = score
        shot = pose
      }
    }
  }
  return { ...shot, group }
}
