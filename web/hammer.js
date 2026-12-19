// Hammer's equal-area projection. Local lens coordinates are right, up,
// forward. World north on the sky points along +Y. The ellipse contains
// the complete sphere and never repeats the sky at the meridian.
import { dot, sum, scale, unit, cross } from './orbitalframe.js'
import { offset } from './parallax.js'
const root = Math.SQRT2
const tau = Math.PI * 2
export function hammerXY(x, y, z) {
  const lon = Math.atan2(x, z)
  const radius = Math.hypot(x, z)
  const half = lon * 0.5
  const k = root / Math.sqrt(1 + radius * Math.cos(half))
  return { x: 2 * k * radius * Math.sin(half), y: y * k, lon, lat: Math.atan2(y, radius) }
}
export function skyEllipse(yaw, width, zoom = 1, pitch = 0) {
  const height = width / 2
  const r = [Math.cos(yaw), 0, Math.sin(yaw)]
  const f = [r[2] * Math.cos(pitch), Math.sin(pitch), -r[0] * Math.cos(pitch)],
    u = cross(r, f)
  const focal = (zoom * width) / (4 * root)
  const local = (n) => [dot(n, r), dot(n, u), dot(n, f)]
  function project(n) {
    const q = hammerXY(...local(n))
    return { ...q, x: width * 0.5 + q.x * focal, y: height * 0.5 - q.y * focal }
  }
  function ray(x, y) {
    const a = (x - width * 0.5) / focal,
      b = (height * 0.5 - y) / focal
    const v = (a * a) / 8 + (b * b) / 2
    if (v > 1 + 1e-9) return null
    const z = Math.sqrt(1 - 0.5 * v)
    const lon = 2 * Math.atan2(z * a, 2 * (1 - v))
    const h = Math.max(-1, Math.min(1, z * b))
    const c = Math.sqrt(1 - h * h)
    return sum(scale(u, h), sum(scale(f, c * Math.cos(lon)), scale(r, c * Math.sin(lon))))
  }
  return {
    width,
    height,
    r,
    u,
    f,
    focal,
    local,
    project,
    ray,
    yaw,
    pitch,
    zoom,
    cone: tau / zoom,
    spherical: true,
    hammer: true,
  }
}

// Split a sight line at the meridian. Crossing +180/-180 never creates
// a false chord through unrelated stars on the opposite side of the sky.
export function skyArc(lens, a, b) {
  const angle = offset(a, b)
  const count = Math.max(1, Math.ceil(angle * 48))
  if (angle < 1e-10 || angle >= Math.PI - 1e-9) return []
  const side = unit(cross(cross(a, b), a))
  const sample = (t) => lens.project(sum(scale(a, Math.cos(t)), scale(side, Math.sin(t))))
  let p = sample(0)
  const parts = [[p]]
  for (let i = 1; i <= count; i++) {
    const t = (angle * i) / count
    const q = sample(t)
    if (Math.abs(q.lon - p.lon) > Math.PI) {
      let from = ((i - 1) * angle) / count,
        to = t
      for (let j = 0; j < 22; j++) {
        const mid = (from + to) / 2
        if (sample(mid).lon * p.lon >= 0) from = mid
        else to = mid
      }
      parts.at(-1).push(sample(from))
      parts.push([sample(to)])
    }
    parts.at(-1).push(q)
    p = q
  }
  return parts
}

// Inverse camera for a finger or pointer anchor. Rotation uses the local
// up meridian. Of the two possible elevations choose the one continuous
// with the last view. At a pole keep north up and clamp unreachable rays.
export function skyAnchor(n, x, y, width, zoom, last) {
  const target = skyEllipse(0, width, zoom).ray(x, y)
  if (!target || !n) return null
  const [east, up] = target,
    front = -target[2]
  const radial = Math.hypot(up, front)
  const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v))
  const aim = Math.atan2(n[0], -n[2])
  const latitude = Math.asin(Math.min(1, Math.max(-1, n[1] / Math.max(radial, 1e-12))))
  const shift = Math.atan2(up, front)
  let pitch = zoom === 1 ? 0 : last.pitch,
    yaw = last.yaw
  let best = Infinity
  for (const branch of [latitude, Math.PI - latitude]) {
    const p =
      zoom === 1
        ? 0
        : radial < 1e-8
          ? last.pitch
          : Math.max(-Math.PI / 2, Math.min(Math.PI / 2, wrap(branch - shift)))
    const b = front * Math.cos(p) - up * Math.sin(p)
    const a = aim - Math.atan2(east, b)
    const dy = n[1] - (up * Math.cos(p) + front * Math.sin(p))
    const loss = Math.abs(dy) * 1e5 + Math.abs(wrap(a - last.yaw)) + Math.abs(p - last.pitch)
    if (loss < best) {
      best = loss
      pitch = p
      yaw = last.yaw + wrap(a - last.yaw)
    }
  }
  return { yaw, pitch }
}
