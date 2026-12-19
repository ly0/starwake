import { coastDrive, coastTicks, glide, rangeLabel, tau } from './propulsion.js'
import { localLimitKM } from './flightbounds.js'

// In a port or gate volume, the server may report contact with a
// specific support or gantry. The client has no collision authority.
// Accept the geometry only with the owner fix from the same tick.
export function coastFor(d, origin, owner) {
  const h = owner?.helm
  if (!d || !origin || !h?.motion) return null
  const cue = h.strike
  if (!cue || !h.position || !cue.first || !cue.end || cue.steps <= 0 || cue.until <= 0)
    return coastEnd(coastDrive(d, owner), origin, h.motion, coastTicks(owner))
  const point = ([x, y, z]) => ({ x: x * 1e-6, y: y * 1e-6, z: z * 1e-6 })
  const base = point(h.position)
  const first = point(cue.first)
  const end = point(cue.end)
  const contacts = cue.last ? [first, point(cue.last)] : [first]
  const approach = Math.hypot(first.x - base.x, first.y - base.y, first.z - base.z) * 1000
  return {
    metres: cue.distance * 0.001,
    time: cue.steps * 0.2,
    approach,
    until: cue.until * 0.2,
    vertices: [...contacts, end],
    end,
    contact: true,
    boundary: false,
  }
}

// A private helm reading contains the instantaneous velocity vector
// in mm/s. Use metres for integration and kilometres for plotted points.
// The predictor runs once per new sample, never in the animation loop.
export function coastEnd(d, origin, motion, pulseTicks = 0, kmLimit = localLimitKM) {
  if (!d || !origin || !motion) return null
  const base = [origin.x, origin.y, origin.z || 0]
  const v = motion.map((x) => x / 1000)
  const speed = Math.hypot(...v)
  if (speed < 0.5) return null
  const coast = glide(d, speed, pulseTicks / 5)
  const end = base.map((a, i) => a + (coast.metres * v[i]) / (1000 * speed))
  const make = (p) => ({ x: p[0], y: p[1], z: p[2] })
  if (end.every((x) => Math.abs(x) <= kmLimit)) {
    return { ...coast, end: make(end), vertices: [make(end)], boundary: false }
  }
  // Once a wall removes one component, the others retain their
  // momentum. Re-evaluate the scalar floor at each 200 ms sample.
  const p = base.map((n) => n * 1000)
  let metres = 0,
    ticks = 0
  const cold = tau(d),
    hot = tau(d, true),
    limit = kmLimit * 1000
  const vertices = []
  while (ticks < Math.round(coast.time * 5) && Math.hypot(...v) >= 0.5) {
    const k = ticks < pulseTicks ? hot : cold
    const fraction = -Math.expm1(-0.2 / k)
    let leg = 0,
      wall = false
    for (let i = 0; i < 3; i++) {
      const dx = v[i] * fraction * k
      const next = p[i] + dx
      let stop = next
      if (Math.abs(next) > limit) {
        stop = Math.sign(next) * limit
        wall = true
        v[i] = 0
      } else v[i] *= 1 - fraction
      leg += (stop - p[i]) ** 2
      p[i] = stop
    }
    metres += Math.sqrt(leg)
    ticks++
    if (wall) vertices.push(make(p.map((n) => n * 0.001)))
  }
  const rest = make(p.map((n) => n * 0.001))
  const prior = vertices.at(-1)
  if (!prior || prior.x !== rest.x || prior.y !== rest.y || prior.z !== rest.z) vertices.push(rest)
  return { metres, time: ticks / 5, end: rest, vertices, boundary: true }
}

// Clip the first visible leg to the flight viewport. A line that
// crosses the camera plane continues towards the edge of the screen,
// rather than flipping to the opposite side or disappearing.
// Return a chevron for a clipped endpoint, never a false stopping circle.
export function coastTrace(source, points, view, panel) {
  const vertices = []
  const { left, right, top, bottom } = view
  const inside = (a, b) => a.x >= b.left && a.x <= b.right && a.y >= b.top && a.y <= b.bottom
  if (!inside(source, view) || (panel && inside(source, panel))) return null
  let previous = source
  for (const q of points) {
    const z = q.depth ?? 1
    const dx = q.x - previous.x * z,
      dy = q.y - previous.y * z
    if (!Number.isFinite(dx + dy + z)) return null
    const length = Math.hypot(dx, dy)
    if (length < 1e-8) continue
    const ux = dx / length,
      uy = dy / length
    const cut = (a, b, c, v) => (v > 1e-10 ? (b - c) / v : v < -1e-10 ? (a - c) / v : Infinity)
    let extent = Math.min(cut(left, right, previous.x, ux), cut(top, bottom, previous.y, uy))
    if (panel) {
      // Intersect the ray with the two near faces of the instruments.
      const enter = (a, b, c, v, other, d, lo, hi) => {
        let t = Infinity
        if (c < a && v > 1e-10) t = (a - c) / v
        if (c > b && v < -1e-10) t = (b - c) / v
        const value = other + t * d
        if (value >= lo && value <= hi) extent = Math.min(extent, t)
      }
      enter(panel.left, panel.right, previous.x, ux, previous.y, uy, panel.top, panel.bottom)
      enter(panel.top, panel.bottom, previous.y, uy, previous.x, ux, panel.left, panel.right)
    }
    if (z <= 0 || extent * z < length) {
      vertices.push({ x: previous.x + ux * extent, y: previous.y + uy * extent })
      return { vertices, clipped: true, outward: Math.atan2(uy, ux) }
    }
    previous = { x: q.x / z, y: q.y / z }
    vertices.push(previous)
  }
  return vertices.length ? { vertices, clipped: false } : null
}
export function drawCoast(ctx, plan, project, source, w, h, right, box, drifting, tactical) {
  if (!plan || !source || plan.metres < 20 || source.back) return
  const left = w < 900 ? 14 : 68,
    top = w < 900 ? 112 : 72,
    bottom = h - (w < 900 ? 125 : 147)
  const panel = box
    ? { left: box.left - 16, right: box.right + 16, top: box.top - 18, bottom: box.bottom + 18 }
    : null
  const path = coastTrace(source, plan.vertices.map(project), { left, top, right: right - 13, bottom }, panel)
  if (!path) return
  const dots = path.vertices
  const end = dots.at(-1)
  let min = tactical ? 12 : Math.min(108, Math.max(40, h * 0.088))
  const distance = Math.hypot(end.x - source.x, end.y - source.y)
  if (distance < (tactical ? 14 : 22)) return
  min = Math.min(min, distance - 11)
  let prior = source
  const line = []
  for (const v of dots) {
    const len = Math.hypot(v.x - prior.x, v.y - prior.y)
    if (min < len && line.length === 0)
      line.push({ x: prior.x + ((v.x - prior.x) * min) / len, y: prior.y + ((v.y - prior.y) * min) / len })
    if (line.length) line.push(v)
    else min -= len
    prior = v
  }
  const covers = (x, y, width = 0) =>
    box && x + width >= box.left - 5 && x <= box.right + 5 && y > box.top - 11 && y < box.bottom + 11
  const ink = plan.contact ? '#ffaf77' : plan.boundary ? '#ffbd7c' : drifting ? '#94f0d4' : '#91d5fc'
  ctx.save()
  ctx.lineWidth = 1.15
  ctx.strokeStyle = ctx.fillStyle = ink
  ctx.shadowColor = '#030b16'
  ctx.shadowBlur = 4
  ctx.setLineDash([2, 5])
  ctx.globalAlpha = 0.72
  ctx.beginPath()
  if (line.length) {
    ctx.moveTo(line[0].x, line[0].y)
    for (let i = 1; i < line.length; i++) ctx.lineTo(line[i].x, line[i].y)
  }
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  // A hollow diamond marks a deflection, never a clipped segment or a
  // projected end point behind the instrument panel.
  if (plan.contact) {
    let prior
    for (const q of dots.slice(0, -1)) {
      if (covers(q.x - 8, q.y, 16) || Math.hypot(q.x - source.x, q.y - source.y) < min) continue
      if (prior && Math.hypot(q.x - prior.x, q.y - prior.y) < 17) continue
      prior = q
      ctx.save()
      ctx.translate(q.x, q.y)
      ctx.rotate(Math.PI / 4)
      ctx.lineWidth = 1.6
      ctx.fillStyle = '#251915ed'
      ctx.fillRect(-4, -4, 8, 8)
      ctx.strokeRect(-4, -4, 8, 8)
      ctx.restore()
    }
  }
  ctx.beginPath()
  if (path.clipped) {
    ctx.save()
    ctx.translate(end.x, end.y)
    ctx.rotate(path.outward)
    ctx.lineWidth = 1.8
    for (const offset of [5, 0]) {
      ctx.moveTo(offset - 7, -5)
      ctx.lineTo(offset, 0)
      ctx.lineTo(offset - 7, 5)
    }
    ctx.stroke()
    ctx.restore()
  } else {
    ctx.arc(end.x, end.y, 8, 0, 2 * Math.PI)
    ctx.moveTo(end.x - 3.8, end.y)
    ctx.lineTo(end.x + 3.8, end.y)
    ctx.stroke()
  }
  const label =
    (plan.contact ? '擦碰后停点' : plan.boundary ? '边界停点' : drifting ? '滑行停点' : '断推停点') +
    '  ' +
    rangeLabel(plan.metres)
  ctx.font = '500 12px system-ui'
  const wide = ctx.measureText(label).width
  const options = [end.x + 16, end.x - wide - 16]
  if (end.x < source.x) options.reverse()
  for (const x of options) {
    if (x < left || x + wide > right || covers(x, end.y, wide)) continue
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#061121ca'
    ctx.fillRect(x - 4, end.y - 10, wide + 8, 20)
    ctx.fillStyle = ink
    ctx.fillText(label, x, end.y)
    break
  }
  ctx.restore()
}
