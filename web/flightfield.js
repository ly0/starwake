import { bodyIndex } from './orbitaddress.js'
// The ship's trajectory is an axis of every view. A roll about this axis
// can bring a planet into the plane without foreshortening the leg. Each
// lens uses one number of pixels per km in both screen directions.
import { courseFrame } from './course.js'
import { delta, distance, dot, scale, sum } from './orbitalframe.js'
import { stellarRadius } from './parallax.js'
import { KM_AU } from './foldspeed.js'
const zero = [0, 0, 0],
  clamp = (v) => Math.max(0, Math.min(1, v))
function ease(x) {
  const v = clamp(x)
  return v * v * v * (10 + v * (6 * v - 15))
}
export function parentOf(a, i) {
  return bodyIndex(a, i)
}
function angularOffset(leg, p) {
  const { y, z } = leg.range(p)
  // The nearest of the two planes containing the same three points.
  const theta = Math.atan2(z, y)
  return theta - Math.round(theta / Math.PI) * Math.PI
}
function basis(leg, roll, theta) {
  const r = leg.frame.right,
    u = sum(scale(leg.frame.down, Math.cos(roll)), scale(leg.frame.toward, Math.sin(roll))),
    toward = sum(scale(leg.frame.toward, Math.cos(roll)), scale(leg.frame.down, -Math.sin(roll))),
    right = sum(scale(r, Math.cos(theta)), scale(u, -Math.sin(theta))),
    down = sum(scale(r, Math.sin(theta)), scale(u, Math.cos(theta)))
  const project = (p) => [dot(right, p), dot(down, p), dot(toward, p)]
  return { right, down, toward, project }
}
function box(project, aspect, items) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const [pos, r] of items) {
    const [x, y] = project(pos)
    left = Math.min(left, x - r)
    right = Math.max(right, x + r)
    top = Math.min(top, y - r)
    bottom = Math.max(bottom, y + r)
  }
  return [
    (left + right) / 2,
    (top + bottom) / 2,
    Math.max(1, right - left, (bottom - top) * aspect),
  ]
}
export function tacticalField(a, from, to) {
  const leg = courseFrame(a, from, to, 0)
  if (!leg) return null
  const { km } = leg,
    ids = [parentOf(a, from), parentOf(a, to)]
  const primary = [zero, stellarRadius[a.star]],
    ends = [
      [leg.a, 0],
      [leg.b, 0],
    ]
  const parents = ids.map((i) => (i >= 0 ? [a.bodies[i], a.bodies[i][3]] : null))
  const common = ids[0] >= 0 && ids[0] === ids[1]
  const whole = [...ends]
  // For a moon or a short chord, the primary can be millions of screen
  // widths away. Keep both anchors useful and leave that light off plate.
  for (let i = 0; i < 2; i++) {
    const parent = parents[i]
    if (parent && (i === 0 || !common) && distance(delta(parent[0], ends[i][0])) < km * 1.5)
      whole.push(parent)
  }
  if (!common && Math.min(distance(leg.a), distance(leg.b)) <= 1.03 * km) whole.push(primary)
  const guide = whole.includes(primary) ? primary : whole[2]
  const middle = guide ? angularOffset(leg, guide[0]) : 0
  const orientations = parents.map((b) => {
    if (!b) return middle
    const theta = angularOffset(leg, b[0])
    return theta - Math.PI * Math.round((theta - middle) / Math.PI)
  })
  const view = (fraction, phase, w, h, fixed = false, position) => {
    const f = clamp(fraction),
      j = f > 0.5 ? 1 : 0,
      parent = parents[j]
    const aspect = w / h,
      theta = -Math.min(0.64, 0.37 / aspect)
    const local = !fixed && !common && parent && distance(delta(parent[0], ends[j][0])) < km * 0.23
    const far = local ? ease((Math.min(phase, 1 - phase) - 0.087) / 0.308) : 1
    const roll = middle + (orientations[j] - middle) * (1 - far)
    const frame = basis(leg, roll, theta)
    const project = (p) => frame.project(delta(p, leg.a))
    const broad = box(project, aspect, whole)
    let [x, y, span] = broad
    let mix = 1
    if (far < 1) {
      const near = box(project, aspect, [ends[j], parent])
      const k = Math.min(1, near[2] / span)
      // Interpolate centres with the same weight as the visible span.
      // At least f of the destination view guarantees the ship stays
      // inside the bounds, even during the exponential acceleration ramp.
      const weight = k > 0.99999 ? 1 : (k ** (1 - far) - k) / (1 - k)
      mix = Math.max(weight, 2 * Math.min(f, 1 - f))
      ;[x, y, span] = broad.map((v, i) => near[i] + (v - near[i]) * mix)
    }
    const px = (0.8 * w) / span
    const point = (p) => {
      const [u, v, z] = project(p)
      return { x: w / 2 + (u - x) * px, y: h / 2 + (v - y) * px, z }
    }
    const start = point(leg.a),
      end = point(leg.b),
      star = point(zero)
    const ship = position
      ? point(position)
      : { x: start.x + (end.x - start.x) * f, y: start.y + (end.y - start.y) * f }
    return {
      point,
      px,
      theta,
      frame,
      w,
      h,
      ship,
      start,
      end,
      star,
      mix,
      near: mix < 0.99 ? ids[j] : -1,
      focus: j,
      roll,
    }
  }
  return { leg, view, ids, common }
}
export function barLength(px, limit) {
  const au = limit / px > 0.02 * KM_AU
  const unit = au ? KM_AU : 1
  const target = limit / (px * unit)
  const scale = 10 ** Math.floor(Math.log10(target))
  const step = scale * ([5, 2, 1].find((n) => n * scale <= target) || 1)
  const label = step.toLocaleString('en-US', { maximumFractionDigits: 4 }) + (au ? ' AU' : ' km')
  return { label, width: step * unit * px, km: step * unit }
}
