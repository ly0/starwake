// All distances passed to this camera are kilometres. A span is the
// visible height or width of the smaller dimension in the safe frame.
import { stars } from './galaxy.js'
import { observer, scale, sum, distance } from './orbitalframe.js'
import {
  location,
  relativeTo,
  midpoint,
  move,
  anglesFor,
  approachVector,
  KM_LY,
} from './lightyear.js'
import { installation, chartRim } from './installation.js'
import { modelOffset, objectScale } from './proportions.js'

export const clamp = (x, low = 0, high = 1) => Math.min(high, Math.max(low, x))
const lerp = (a, b, t) => a + (b - a) * t
export const blend = (a, b, t) => {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const arc = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export function gatePad(pilot, shot) {
  // The inbound side has no assigned coordinates before handoff.
  if (shot.gate && shot.role === 'in') return null
  const rim = shot.gate && shot.drop ? chartRim(stars[shot.p.id], shot.p.way) : 0
  return approachVector(pilot, (shot.drop || 0) + rim, shot.port ? shot.p : null)
}
export function facility(spot, catalog) {
  const e = installation(stars[spot.id], spot.way, catalog)
  const [x, y, z] = modelOffset(e)
  return { e, focus: move(spot, [x, z, y]), offset: [x, z, y] }
}

export function viewingBox(w, h) {
  const slim = w < 730
  const top = h < 435 ? 22 : slim ? 77 : 48
  const bottom = h < 435 ? 17 : slim ? 27 : 35
  const left = slim ? 16 : Math.min(w * 0.203, 286)
  const right = slim ? 23 : 82
  const width = Math.max(110, w - left - right)
  const height = Math.max(101, h - top - bottom)
  return {
    cx: (w + left - right) * 0.5,
    cy: (h + top - bottom) * 0.5,
    width,
    height,
    w,
    h,
    slim,
    min: Math.min(width, height),
  }
}
// Keep the real star positions. Frame the projected bounding box with
// margins for names. Choose a starting view which separates close doubles.
function clusterFrame(shot, box, frame) {
  const ref = location(shot.p.id)
  const pts = shot.members.map((id) => frame.project(relativeTo(ref, location(id))))
  const limits = (j) => {
    const a = pts.map((p) => p[j])
    const min = Math.min(...a),
      max = Math.max(...a)
    return [(min + max) * 0.5, max - min]
  }
  const [x, w] = limits(0),
    [y, h] = limits(1),
    [z] = limits(2)
  const point = move(ref, frame.world([x, y, z]))
  const span =
    Math.max((w * box.min) / box.width, (h * box.min) / box.height, shot.km * 0.27) * 1.36
  let gap = Infinity
  for (let i = 0; i < pts.length; i++)
    for (let j = 0; j < i; j++) {
      const a = pts[i],
        b = pts[j]
      gap = Math.min(gap, Math.hypot((a[0] - b[0]) * 0.8, a[1] - b[1]))
    }
  return { point, span, frame, gap: (gap * box.min) / span }
}
function groupFrame(shot, box, orient) {
  if (orient) return clusterFrame(shot, box, orient)
  let best = null
  const { yaw } = anglesFor(shot)
  for (const a of [0, 0.32, -0.36, -0.82, 0.75, 1.25, -1.31, Math.PI / 2])
    for (const b of [0.67, 0.49, 0.87, 1.04]) {
      const lens = clusterFrame(shot, box, observer(yaw + a, b))
      if (!best || best.gap < lens.gap) best = lens
    }
  return best
}
export function getFrame(shot, box, catalog, pilot, orient) {
  if (shot.type === 'cluster') return groupFrame(shot, box, orient)
  orient ??= anglesFor(shot)
  const { p, b, type, km } = shot
  let point = p
  let span
  const fit = (a, b, min) => {
    const [dx, dy] = orient.project(relativeTo(a, b))
    return Math.max(
      min,
      (Math.abs(dx) * box.min) / box.width,
      (Math.abs(dy) * box.min) / box.height,
    )
  }
  if (type === 'site') {
    const { focus, e } = facility(p, catalog)
    if (shot.gate && shot.role === 'in') {
      point = p
      span = 2.46 * (shot.drop + (e.rimM || 0) / 1000)
    } else if (shot.gate || (shot.port && shot.drop)) {
      const far = move(p, gatePad(pilot, shot))
      point = midpoint(focus, far)
      span = shot.gate
        ? Math.max(7, fit(focus, far, 0) * 1.43 + 5.4)
        : Math.max(12, fit(focus, far, 0) * 1.55 + objectScale(e) * 3.12)
    } else {
      point = focus
      span = objectScale(e) * (e.variant === 1 && e.kind === 'landmark' ? 11.2 : 3.12)
    }
  } else if (type === 'orbit') {
    point = b
    span = km * 2.53
  } else if (type === 'link') {
    const origin = location(p.id),
      dest = location(b.id)
    span = fit(origin, dest, km * 0.36) * 1.66
    point = midpoint(origin, dest)
  } else {
    span = fit(p, b, km * 0.38) * 1.54
    point = midpoint(p, b)
  }
  return { point, span, frame: orient }
}

// A weighted zoom with a small angular turn. When crossing many orders
// of magnitude keep the nearer endpoint visible at all times; evaluate
// the residual on the nearer side instead of subtracting two large offsets.
export function tween(a, b, t) {
  if (t <= 0) return a
  if (t >= 1) return b
  const qa = 1 - t,
    qb = t
  const span = Math.exp(Math.log(a.span) * qa + Math.log(b.span) * qb)
  const yaw = a.frame.yaw + arc(a.frame.yaw, b.frame.yaw) * qb
  const frame = observer(yaw, lerp(a.frame.tilt, b.frame.tilt, t))
  let point
  if (a.span > b.span) {
    point = move(b.point, scale(relativeTo(b.point, a.point), (qa * span) / a.span))
  } else {
    point = move(a.point, scale(relativeTo(a.point, b.point), (qb * span) / b.span))
  }
  return { point, span, frame }
}
// A shared waypoint follows a line in normalised screen space during
// the turn. At a light-year scale the beacon and its star coincide to
// sub-pixel accuracy, but the camera remains relative to the beacon.
export function pivotFor(before, after) {
  if (!before || !after) return null
  const next = [after.p, after.b].filter((p) => p && p.way >= 0)
  for (const p of [before.p, before.b]) {
    if (p && next.some((s) => s.id === p.id && s.way === p.way)) return p
  }
  return null
}
export function motion(a, b, pivot = null, box = null) {
  const range = distance(relativeTo(a.point, b.point))
  const wide = range > Math.max(a.span, b.span) * 1.35
  const duration = clamp(680 + Math.abs(Math.log(a.span / b.span)) * 91, 690, 2650)
  if (pivot && box) {
    const offset = (lens) => scale(lens.frame.project(relativeTo(pivot, lens.point)), 1 / lens.span)
    const d = offset(a),
      e = offset(b)
    const visible = ([x, y, z]) =>
      Math.abs(x) * box.min <= box.width * 0.48 &&
      Math.abs(y) * box.min <= box.height * 0.48 &&
      Math.abs(z) < 2
    if (visible(d) && visible(e))
      return {
        duration,
        pivot,
        at: (t) => {
          if (t <= 0) return a
          if (t >= 1) return b
          const q = blend(0, 1, t)
          const { span, frame } = tween(a, b, q)
          const off = frame.world(d.map((n, i) => lerp(n, e[i], q) * span))
          return { span, frame, point: move(pivot, off) }
        },
      }
  }
  if (!wide) return { duration, at: (t) => tween(a, b, blend(0, 1, t)) }
  const m = { point: midpoint(a.point, b.point), span: range * 1.62, frame: tween(a, b, 0.5).frame }
  const left = Math.log(m.span / a.span) + 4,
    right = Math.log(m.span / b.span) + 4
  const middle = left / (left + right)
  return {
    duration: clamp(490 + (left + right) * 71, 1340, 3750),
    at: (t) => (t <= middle ? tween(a, m, blend(0, middle, t)) : tween(m, b, blend(middle, 1, t))),
  }
}

export function screenSpace(view, box) {
  const k = box.min / view.span
  const { point, frame } = view
  const map = (d) => {
    const [u, v, z] = frame.project(d)
    return { x: box.cx + u * k, y: box.cy + v * k, z: z * k }
  }
  const project = (p) => map(relativeTo(point, p))
  const origin = (id) => relativeTo(point, location(id))
  const local = (id, p) => map(sum(origin(id), p))
  const unproject = (x, y, z = 0) => frame.world([(x - box.cx) / k, (y - box.cy) / k, z / k])
  return { k, box, frame, project, local, origin, map, unproject, view }
}
export function zoomAt(view, box, factor, x, y, subject) {
  const frame = screenSpace(view, box)
  const span = clamp(view.span / factor, 0.35, KM_LY * 210)
  const change = 1 - span / view.span
  const v = frame.unproject(x, y)
  if (subject) {
    // Rebase on the closest known target in the direction of the
    // cursor. This affects depth only, never the screen-space centre.
    const d = relativeTo(subject, view.point)
    const [x, y] = view.frame.project(d)
    const offset = sum(view.frame.world([x, y, 0]), scale(v, change))
    return { ...view, span, point: move(subject, offset) }
  }
  return { ...view, span, point: move(view.point, scale(v, change)) }
}
