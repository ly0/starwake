// Exterior long shots. The optical axis runs through the installation.
// Use an asymmetric frustum to fit a second, often much nearer subject.
// All vectors use renderer axes (east, up, south) in kilometres.
const pi = Math.PI
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const up = [0, 1, 0]
const unit = (v) => {
  const k = Math.hypot(...v)
  return k > 1e-8 ? v.map((x) => x / k) : [0, 0, -1]
}
const samples = 384
// Equal-area directions once per lens mount. Positions and apparent sizes
// are solved afresh every frame, including at manual polar approaches.
const directions = Array.from({ length: samples }, (_, i) => {
  const v = (2 * i + 1) / samples - 1,
    l = Math.sqrt(1 - v * v),
    a = i * pi * (3 - Math.sqrt(5))
  return [Math.sin(a) * l, v, Math.cos(a) * l]
})
export function radiusOf(points) {
  let r = 0
  for (const [x, y, z] of points) r = Math.max(r, x * x + y * y + z * z)
  return Math.sqrt(r)
}
export function windowOf(w, h, caption) {
  // Reserve the live route readouts. They get narrower on a handset.
  const l = w * 0.073,
    r = w * 0.927,
    wide = w > 820 && h > 520
  const top = caption ? Math.min(h * 0.24, wide ? clamp(0.048 * h, 22, 66) + 86 : 67) : h * 0.083
  const phone = w <= 520 || (w <= 650 && h > 540)
  const room = wide
    ? clamp(0.036 * h, 18, 64) + Math.max(184, Math.min(252, w * 0.123))
    : h <= 450
      ? phone
        ? 219
        : 126
      : phone
        ? 285
        : w <= 650
          ? 194
          : 165
  const bottom = h - (caption ? Math.min(h * 0.685, room) : h * 0.09)
  return { l, r, top, bottom, w, h, side: Math.min(r - l, bottom - top) }
}
export function dolly(v, delta, radius, ship, box, close = false) {
  // Camera position is -D v relative to the origin, looking along v.
  // Preserve both the aperture normal and the offset to its lower beacon.
  const right = unit(cross(v, up)),
    high = cross(right, v)
  const x = dot(right, delta),
    y = -dot(high, delta),
    z = dot(v, delta)
  const abeam = Math.hypot(x, y)
  const distance = close
    ? Math.max(1.37 * radius, -z + Math.max(ship * 4.2, abeam * 1.51, 0.32))
    : Math.max(2.22 * radius, -z + Math.max(3.5 * ship, 1.62 * abeam, 0.55 * radius))
  const depth = distance + z
  const u = x / depth,
    q = y / depth
  // Radius of the tangent cone enclosing the installed convex hull.
  const g = radius / Math.sqrt(distance * distance - radius * radius)
  // Conservative extrema for the off-axis ship. Its complete bounding
  // ball remains in the picture even with a polar view or a banked hull.
  const sx = ((1 + Math.abs(u)) * ship) / (depth - ship),
    sy = ((1 + Math.abs(q)) * ship) / (depth - ship)
  const l = Math.min(-g, u - sx),
    r = Math.max(g, u + sx)
  const top = Math.min(-g, q - sy),
    bottom = Math.max(g, q + sy)
  const focal = Math.min(
    (box.r - box.l) / (r - l),
    (box.bottom - box.top) / (bottom - top),
    box.h * 6.1,
  )
  const ox = (box.l + box.r - focal * (l + r)) * 0.5
  const oy = (box.top + box.bottom - focal * (top + bottom)) * 0.5
  const fov = (360 / pi) * Math.atan2(box.h * 0.5, focal)
  return {
    v,
    right,
    high,
    ox,
    oy,
    fov,
    distance,
    focal,
    depth,
    x: ox + u * focal,
    y: oy + q * focal,
    extent: g * focal,
    ship: (ship * focal) / depth,
    gap: (Math.hypot(u, q) - g - Math.hypot(sx, sy)) * focal,
  }
}
function affinity(a, pose, box) {
  const along = dot(a.n, pose.v)
  if (along < 0.1) return 0
  const x = pose.ox + (dot(a.n, pose.right) * pose.focal) / along
  const y = pose.oy - (dot(a.n, pose.high) * pose.focal) / along
  const angular = Math.tan(a.half)
  const r = (pose.focal * angular) / along
  const clip = Math.hypot(Math.max(0, -x, x - box.w), Math.max(0, -y, y - box.h))
  const limb = Math.hypot(x - pose.ox, y - pose.oy) - r
  const coverage = Math.max(0, Math.min(x, box.w - x, y, box.h - y))
  const coast = clamp((r + box.side * 0.2 - clip) / (0.55 * r + box.side * 0.2), 0, 1)
  // The skyline of an adjacent giant is as useful as its full disk.
  // Avoid aiming an unobscured stellar core straight into the entrance.
  return (
    coast *
    (0.24 +
      Math.min(0.18, coverage / box.side) +
      0.68 * clamp((limb + pose.extent) / (0.98 * pose.extent), 0, 1))
  )
}
export function chooseView({ normal, radius, delta, ship, box, body, heading }) {
  let best = -Infinity,
    pick
  const gapGoal = box.side * 0.091
  const wide = box.w > box.h
  for (const v of directions) {
    if (Math.abs(v[1]) > 0.924) continue
    const face = normal ? Math.abs(dot(v, normal)) : 0.76
    if (face < 0.52) continue
    const p = dolly(v, delta, radius, ship, box)
    const gap = clamp(p.gap / gapGoal, -4, 1)
    const align = clamp((wide ? Math.abs(p.ox - p.x) : Math.abs(p.oy - p.y)) / box.side, 0, 1)
    const revealed = clamp(p.ship / (box.side * 0.091), 0, 1)
    const passing = heading ? 1 - Math.abs(dot(v, heading)) : 0
    const quality = body ? affinity(body, p, box) : 0
    const extent = (p.extent * 2) / box.side
    const size = clamp((extent - 0.32) / 0.42, -2, 1)
    // Pay for a clear, open aperture first. Use the primary to choose
    // among valid views. No change to the sky or either subject is legal.
    const score =
      gap * 3.4 +
      align * 0.85 +
      revealed * 1.69 +
      size * 1.28 +
      face * 0.94 +
      (normal ? 0.95 : 0.22) * Math.min(1, (face - 0.52) * 5) +
      quality * (body?.half > 0.004 ? 2.24 : 0.83) +
      passing * 0.47 -
      Math.abs(v[1]) * 0.18 +
      clamp((p.distance - p.depth) / radius, -1, 1) * 0.38 -
      Math.max(0, extent - 0.91) * 2.8 -
      0.48 * Math.max(0, p.depth / p.distance - 1.65)
    if (score > best) {
      pick = v
      best = score
    }
  }
  return pick
}
// Orbit about the signed gate axis. The viewing cone remains equally
// open at the two extremes. This choice of side lasts the whole shot.
export function arcView(v, axis, time) {
  const a = 0.119 * Math.sin(Math.max(0, time) * 0.205)
  const along = dot(v, axis),
    side = cross(axis, v)
  const c = Math.cos(a),
    s = Math.sin(a)
  return v.map((x, i) => x * c + side[i] * s + axis[i] * along * (1 - c))
}

// A second mark is on the pilot's shoulder. Keep the same side as the
// establishing shot. A short cross-track offset gives the hull and the
// entrance distinct vanishing points during the final few kilometres.
export function shoulderMount(delta, normal, chosen) {
  const along = unit(delta.map((x) => -x))
  const right = unit(cross(along, Math.abs(along[1]) < 0.985 ? up : [0, 0, 1]))
  const high = cross(right, along)
  const side = dot(chosen, right) > 0 ? 1 : -1
  const above = dot(chosen, high) > 0 ? 1 : -1
  const aim = normal ? (dot(along, normal) > 0 ? 1 : -1) : 0
  const across = aim ? aim * dot(normal, right) : 0
  const tilt = aim ? aim * dot(normal, high) : 0
  const sign = Math.abs(across) > 0.28 ? Math.sign(across) : side
  const horizon = Math.abs(tilt) > 0.51 ? Math.sign(tilt) : above
  return { sign, horizon, base: right }
}
// Transport the mount with the line of sight. Only its continuous
// deflection tracks the target. Crossing a pole cannot flip the flank.
export function shoulder(delta, { base, sign, horizon }, ship, box, elapsed) {
  const along = unit(delta.map((x) => -x))
  const distance = Math.max(0.01, Math.hypot(...delta))
  const wide = box.w / box.h > 1.12
  const high = unit(cross(base, along))
  const right = cross(along, high)
  const speed = Math.sin(elapsed * 0.63)
  const ratio = Math.max(ship * 2.72, 0.26) / distance
  const dx = (wide ? sign * (1.43 + speed * 0.18) : sign * 0.42) * ratio
  const dy = (wide ? horizon * 0.45 : horizon * (1.33 + 0.24 * speed)) * ratio
  return unit(along.map((x, i) => x + dx * right[i] + dy * high[i]))
}
