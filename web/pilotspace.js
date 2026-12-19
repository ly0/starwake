import { rendezvousTime } from './propulsion.js'
import { localLimitKM } from './flightbounds.js'
// Coordinates here are in kilometres. The local chart and the WebGL
// camera use different axes. Never infer a distance from a screen pixel.
import { liftOf, position3, range3, centerRange } from './spatial.js'

export const toWorld = (q) => [q.x, liftOf(q), -q.y]
export const toLocal = ([x, y, z]) => position3(x, -z, y)
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const times = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
export const lerp = (a, b, t) => add(a, times(sub(b, a), t))
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b))
export function axes(yaw, pitch) {
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(pitch),
    d = Math.sin(pitch)
  return { forward: [b * c, -d, -a * c], right: [a, 0, b], up: [b * d, c, -a * d] }
}
export function aimFrame(eye, basis, screen) {
  const { cx, cy, focal } = screen
  const { forward, right, up } = basis
  function image(v) {
    const dir = sub(v, eye)
    const depth = dot(forward, dir)
    if (depth <= 0.05) return null
    return {
      x: cx + (focal * dot(dir, right)) / depth,
      y: cy - (focal * dot(dir, up)) / depth,
      depth,
    }
  }
  function ray(x, y) {
    return add(forward, add(times(right, (x - cx) / focal), times(up, (cy - y) / focal)))
  }
  return { eye, basis, screen, image, ray }
}

// The intersection is invalid at the horizon or outside the local cube.
// Pulling a point in from an invalid ray changes its azimuth and would
// make the indicated destination disagree with the actual flight.
export function intercept(frame, u, v, height = 0) {
  if (!frame || !Number.isFinite(u + v + height) || Math.abs(height) > localLimitKM) return null
  const dir = frame.ray(u, v)
  if (Math.abs(dir[1]) < 1e-7) return null
  const t = (height - frame.eye[1]) / dir[1]
  if (t < 0.1 || t > 1260) return null
  const [x, , z] = add(frame.eye, times(dir, t))
  if (Math.max(Math.abs(x), Math.abs(z)) > localLimitKM + 1e-8) return null
  return position3(clamp(x, -localLimitKM, localLimitKM), clamp(-z, -localLimitKM, localLimitKM), height)
}
export function plumb(frame, p, pixelY) {
  const { focal, cy } = frame.screen
  const { up, forward } = frame.basis
  const u = (cy - pixelY) / focal
  const base = sub([p.x, 0, -p.y], frame.eye)
  const d = up[1] - u * forward[1]
  if (Math.abs(d) < 1e-8) return liftOf(p)
  const h = (u * dot(base, forward) - dot(base, up)) / d
  return clamp(h, -localLimitKM, localLimitKM)
}
export function cruiseTime(p, q, maxSpeed, drive) {
  const metres = 1000 * range3(p, q)
  if (drive) return rendezvousTime(drive, metres)
  return maxSpeed > 0 ? Math.ceil((5 * metres) / maxSpeed - 1e-7) * 0.2 : null
}
// Projected ship, destination and the enclosing facility must all
// remain legible between the two control columns. Fit the tangent
// planes of each sphere, not a guessed multiplier of the chord length.
export function fitFrame(focus, spheres, basis, screen) {
  const { focal, halfWidth, halfHeight } = screen
  const rx = focal / halfWidth,
    ry = focal / halfHeight
  const wx = Math.hypot(rx, 1),
    wy = Math.hypot(ry, 1)
  let reach = 0
  for (const { point, r = 0 } of spheres) {
    const b = sub(point, focus)
    const minimum =
      Math.max(Math.abs(dot(b, basis.right)) * rx + r * wx, Math.abs(dot(b, basis.up)) * ry + r * wy) -
      dot(b, basis.forward)
    reach = Math.max(reach, minimum)
  }
  return reach
}
export function previewFrame(view) {
  const { yaw, pitch, screen, focus, range } = view
  const basis = axes(yaw, pitch)
  return aimFrame(sub(focus, times(basis.forward, range)), basis, screen)
}
export function viewport(w, h, fov, aside = true, panel = null) {
  const narrow = w < 900
  const compact = h < 710
  const right = narrow ? w - 17 : w - (w < 1160 ? 271 : 341)
  const left = narrow ? 17 : w < 1160 ? 322 : 349
  // Keep the *entire* measured segment clear of the mobile controls.
  // Folded and placement modes use a smaller panel than the preview.
  const top = narrow ? Math.min(127, h * 0.21) : Math.min(146, h * 0.159)
  const desk = panel ?? (aside ? 318 : 88)
  const bottom = narrow ? Math.min(desk + 37, h - top - 122) : compact ? 155 : 195
  const cy = h * 0.5 + (top - bottom) * 0.5
  const cx = (left + right) * 0.5
  const halfWidth = Math.max(76, (right - left) * 0.5)
  const halfHeight = Math.max(60, (h - top - bottom) * 0.5)
  return {
    w,
    h,
    cx,
    cy,
    halfWidth,
    halfHeight,
    focal: (0.5 * h) / Math.tan((fov * Math.PI) / 360),
    narrow,
  }
}
export function staging(hub, me, draft, facility, orientation, screen, anchors = null) {
  const a = toWorld(hub),
    b = toWorld(me)
  const c = draft ? toWorld(draft) : null
  const objects = [
    { point: a, r: 1.22 },
    { point: b, r: 0.62 },
  ]
  const lo = [...a],
    hi = [...a]
  const include = (p, r) => {
    objects.push({ point: p, r })
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i] - r)
      hi[i] = Math.max(hi[i], p[i] + r)
    }
  }
  include(a, hub.kind === 'gate' ? 2.55 : hub.kind === 'station' ? 1.25 : 1.6)
  include(b, 0.7)
  include([b[0], a[1], b[2]], 0.12)
  if (c) {
    include(c, 0.73)
    include([c[0], a[1], c[2]], 0.28)
  }
  if (facility) include(facility.point, facility.r)
  if (anchors)
    for (const q of anchors) {
      include(q, 0.57)
      include([q[0], a[1], q[2]], 0.18)
    }
  const focus = lerp(lo, hi, 0.5)
  const { yaw, pitch, zoom } = orientation
  const basis = axes(yaw, pitch)
  const visible = fitFrame(focus, objects, basis, screen)
  const range = clamp(Math.max(visible * 1.1, 8.8) * zoom, 1.45, 1060)
  const scale = range / screen.focal
  const spacing =
    [0.25, 0.5, 1, 2, 5, 10, 20, 50, 100].find((n) => n > scale * (screen.narrow ? 32 : 56)) || 100
  return {
    yaw,
    pitch,
    zoom,
    range,
    screen,
    focus,
    scale,
    spacing,
    visible,
    hub: a,
    player: b,
    destination: c,
  }
}

// The gate aperture's local normal follows its installed orientation.
// Pick an oblique approach that keeps the craft off the beacon line
// and in the foreground while showing most of the aperture.
export function oblique(site, hub, me) {
  const line = sub(toWorld(me), toWorld(hub))
  // Look down toward the aperture, choosing the nearer of the two
  // faces at low inclinations. At large inclinations only one face
  // remains visible from above the local horizon.
  const axis = site?.axis
  const base = axis ? axis.yaw + (axis.altitude > 0 ? Math.PI : 0) : -(site?.yaw ?? 0)
  const high = Math.hypot(line[0], line[2]) < 0.01
  if (high) return base + (site?.gate ? 0.13 : -0.38)
  const horizontal = Math.hypot(line[0], line[2])
  const options = site?.gate
    ? [-0.45, -0.28, -0.14, 0.14, 0.28, 0.45]
    : [-0.54, -0.29, -0.14, 0.16, 0.32, 0.54]
  let best = -Infinity,
    yaw = base
  for (const offset of options) {
    const faces = axis && Math.abs(axis.altitude) > 0.14 ? [0] : [0, Math.PI]
    for (const back of faces) {
      const a = base + offset + back
      const { forward, right } = axes(a, 0)
      const side = Math.abs(dot(line, right)) / horizontal
      const ahead = -dot(line, forward) / horizontal
      const view = 1 - Math.abs(side - 0.76) * 0.84 + 0.38 * ahead
      const relief = 0.16 * Math.cos(offset * 3.7) + 0.19 * Math.cos(back)
      const score = view + relief
      if (score > best) {
        best = score
        yaw = a
      }
    }
  }
  return yaw
}

export function slant(site) {
  return site?.axis ? 0.27 + 0.76 * Math.abs(site.axis.altitude) : 0.43
}

// Parameterize only the finite commanded segment. A safe projection onto
// the infinite line can lie before departure or beyond the destination.
export function passage(start, goal, hub, radius) {
  const a = toWorld(start),
    b = toWorld(goal),
    c = toWorld(hub)
  const ray = sub(b, a),
    offset = sub(c, a)
  const len2 = dot(ray, ray)
  const center = len2 ? dot(offset, ray) / len2 : 0
  const t = clamp(center, 0, 1)
  const foot = lerp(a, b, t)
  const closest = Math.hypot(...sub(foot, c))
  const result = { closest, foot, t, entry: null, exit: null, kind: 'outside', distance: 0 }
  if (!(radius > 0) || closest > radius + 1e-9) return result
  const initial = centerRange(start, hub) <= radius + 1e-9
  const final = centerRange(goal, hub) <= radius + 1e-9
  if (!len2 || (initial && final)) {
    return { ...result, kind: 'inside', entry: 0, exit: 1, distance: Math.sqrt(len2) }
  }
  const perpendicular = sub(offset, times(ray, center))
  const half = Math.sqrt(Math.max(0, (radius * radius - dot(perpendicular, perpendicular)) / len2))
  const entry = initial ? 0 : clamp(center - half, 0, 1)
  const exit = final ? 1 : clamp(center + half, 0, 1)
  const distance = Math.max(0, exit - entry) * Math.sqrt(len2)
  const kind = distance < 1e-7 ? 'touch' : initial ? 'leave' : final ? 'enter' : 'through'
  return { ...result, kind, entry, exit, distance }
}

// Reflect about the beacon in plan view without changing level, scaling
// both axes together where a full crossing would leave the flight sector.
export function flyby(start, hub) {
  const from = { x: hub.x - start.x, y: hub.y - start.y }
  const d = Math.hypot(from.x, from.y)
  const u = d > 1e-4 ? { x: from.x / d, y: from.y / d } : { x: 1, y: 0 }
  const limit = (p, dir) =>
    Math.abs(dir) < 1e-9 ? Infinity : ((dir > 0 ? localLimitKM : -localLimitKM) - p) / dir
  const k = Math.max(0, Math.min(Math.max(d, 6), limit(hub.x, u.x), limit(hub.y, u.y)))
  return position3(hub.x + u.x * k, hub.y + u.y * k, liftOf(start))
}
