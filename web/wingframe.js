// The two bodies and the sky stay in the same scene, with exactly one
// perspective camera. A long shot from just off their baseline compresses
// depth optically; it does not move the actors or enlarge their meshes.
import { passFrame } from './passframe.js'
import { localBounds } from './localorbit.js'

const radians = Math.PI / 180
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => {
  const k = 1 / Math.hypot(...a)
  return a.map((t) => t * k)
}

// Horizontal and vertical tangencies of a sphere in a perspective image.
function span(x, z, r) {
  const square = z * z - r * r,
    mid = x * z,
    side = r * Math.sqrt(x * x + square)
  return [(mid - side) / square, (mid + side) / square]
}
function limits(x, y, z, radius) {
  const [left, right] = span(x, z, radius),
    [top, bottom] = span(y, z, radius)
  return { left, right, top, bottom }
}
export function wingFrame(delta, first, second, { w, h, fov, clear = false, flank = 1, bounds, corridors }) {
  const distance = Math.hypot(...delta)
  const box = bounds ?? localBounds(w, h, clear),
    width = box.right - box.left,
    height = box.bottom - box.top
  const small = width < height * 1.06
  const basis = distance > 1e-6 ? unit(delta) : [0, 0, -1]
  const [dx, dy, dz] = basis
  const flat = Math.hypot(dx, dz)
  const side = flat > 1e-6 ? [-dz / flat, 0, dx / flat] : [1, 0, 0]
  const lift = [side[2] * -dy, flat, side[0] * dy]
  // Leave a diagonal separation between the hulls. Tilt more on tall displays.
  const tilt = small ? 0.91 : 0.315
  const projected = Math.min(
    0.936,
    Math.max(0.124, (1.02 * (first + second)) / Math.max(distance, 0.00001)),
  )
  const axial = Math.sqrt(1 - projected * projected)
  const forward = unit(
    basis.map(
      (d, i) =>
        axial * d - flank * projected * (side[i] * Math.cos(tilt) + lift[i] * Math.sin(tilt)),
    ),
  )
  const yaw = Math.atan2(forward[0], -forward[2])
  const pitch = -Math.asin(forward[1])
  const right = [Math.cos(yaw), 0, Math.sin(yaw)]
  const up = [right[2] * Math.sin(pitch), Math.cos(pitch), -right[0] * Math.sin(pitch)]
  // Keep the same oblique view, but reserve the whole swept path of all
  // three lifeboats before the first one departs. This avoids zooming in
  // and out when a cabin starts, aborts or reaches the receiving ship.
  if (corridors) {
    const pose = passFrame(
      delta,
      first,
      second,
      corridors,
      { w, h, fov, bounds: box },
      { forward, right, up, yaw, pitch },
    )
    return { ...pose, distance }
  }
  const x = dot(delta, right) * 0.5,
    y = -dot(delta, up) * 0.5,
    z = dot(delta, forward) * 0.5
  const minimum = (h * 0.5) / Math.tan(fov * radians * 0.5)
  const longest = (h * 0.5) / Math.tan(3.5 * radians)
  const solve = (range) => {
    const a = limits(-x, -y, range - z, first * 0.625),
      b = limits(x, y, range + z, second * 0.625)
    const l = Math.min(a.left, b.left),
      r = Math.max(a.right, b.right)
    const t = Math.min(a.top, b.top),
      d = Math.max(a.bottom, b.bottom)
    const f = Math.min((0.935 * width) / (r - l), (0.87 * height) / (d - t))
    return { range, f, offsetX: -(l + r) * 0.5, offsetY: -(d + t) * 0.5 }
  }
  let shot = solve(Math.max(1.71 * distance, 2.6 * Math.max(first, second)))
  // A broadside pair of large ships may need a more distant camera.
  for (let k = 0; k < 4 && shot.f < minimum; k++)
    shot = solve(shot.range * (minimum / shot.f) * 1.015)
  const f = Math.max(minimum, Math.min(longest, shot.f))
  return {
    yaw,
    pitch,
    range: shot.range,
    fov: (2 * Math.atan2(h * 0.5, f)) / radians,
    box,
    ox: (box.left + box.right) * 0.5 + f * shot.offsetX,
    oy: (box.top + box.bottom) * 0.5 + f * shot.offsetY,
    distance,
    offX: 0,
    offY: 0,
  }
}
