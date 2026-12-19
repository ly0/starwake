// The next six seconds at the selected throttle. Project each real
// forecast step so turns, side-slip and attitude changes keep their depth.
import { coastTrace } from './coast.js'

export function burnTrace(plan, project, source, w, h, right, box, tactical) {
  if (!plan?.course?.length || !source || source.back) return
  const phone = w < 900
  const view = {
    left: phone ? 14 : 68,
    right: right - 13,
    top: phone ? 112 : 72,
    bottom: h - (phone ? 125 : 147),
  }
  const panel = box
    ? { left: box.left - 16, right: box.right + 16, top: box.top - 18, bottom: box.bottom + 18 }
    : null
  const clear = tactical ? 11 : Math.min(115, Math.max(33, h * 0.086))
  const legs = []
  const times = []
  let about = source
  let final
  // Short or reversing legs may pass behind the ship more than once.
  // Clip every segment to its silhouette rather than joining opposite ends.
  const relative = (p) => [p.x - source.x, p.y - source.y]
  for (let tick = 1; tick < plan.course.length; tick++) {
    const raw = project(plan.course[tick])
    const depth = raw.depth ?? 1
    if (depth > 0 && Math.hypot(raw.x / depth - about.x, raw.y / depth - about.y) < 0.00001) continue
    const line = coastTrace(about, [raw], view, panel)
    if (!line) break
    const point = line.vertices[0]
    const [x, y] = relative(about)
    const a = point.x - about.x,
      b = point.y - about.y
    const r = a * a + b * b
    if (!(r > 0)) break
    const theta = Math.atan2(b, a)
    const along = x * a + y * b
    const c = x * x + y * y - clear * clear
    const disc = along * along - r * c
    function section(lo, hi) {
      if (hi <= lo) return
      legs.push([about.x + lo * a, about.y + lo * b, about.x + hi * a, about.y + hi * b])
    }
    if (disc > 0) {
      const reach = Math.sqrt(disc)
      section(0, Math.min(1, (-along - reach) / r))
      section(Math.max(0, (-along + reach) / r), 1)
    } else section(0, 1)
    const visible = Math.hypot(...relative(point)) >= clear + 7
    if (line.clipped || tick === plan.course.length - 1) {
      // Never draw a contact symbol at a viewport or instrument edge.
      if (visible) final = { ...point, theta, clipped: line.clipped }
      break
    }
    if (visible && (tick % 5 === 0 || tick === plan.cutUntil)) {
      const mark = { ...point, theta, tick, release: tick === plan.cutUntil }
      // Preserve the last clear power cut when it almost coincides with
      // a whole-second mark, without stacking both on the same pixels.
      if (mark.release) times.unshift(mark)
      else times.push(mark)
    }
    about = point
  }
  if (!legs.length) return
  const marks = []
  for (const mark of times) {
    const near = (q) => Math.hypot(q.x - mark.x, q.y - mark.y) < 12
    if ((final && near(final)) || marks.some(near)) continue
    marks.push(mark)
  }
  return { legs, marks, final }
}
export function drawBurn(ctx, plan, project, source, w, h, right, box, tactical) {
  const line = burnTrace(plan, project, source, w, h, right, box, tactical)
  if (!line) return
  const { legs, marks, final } = line
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const warn = !!plan.cut
  const ink = warn ? '#ff9c70' : '#ffcd84'
  const outline = (color, width = 1.4) => {
    ctx.lineWidth = width + 2.2
    ctx.strokeStyle = '#0c1017c9'
    ctx.stroke()
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.globalAlpha = 0.96
  ctx.beginPath()
  let x, y
  for (const [ax, ay, bx, by] of legs) {
    if (x !== ax || y !== ay) ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    x = bx
    y = by
  }
  outline(warn ? '#ff9b69ed' : '#ffd199d4', 1.65)
  ctx.globalAlpha = 1
  ctx.beginPath()
  for (const point of marks) {
    if (point.release) continue
    const { x, y, theta } = point
    const dx = Math.sin(theta),
      dy = -Math.cos(theta)
    const len = point.tick === 15 ? 5.5 : 3.4
    ctx.moveTo(x - len * dx, y - len * dy)
    ctx.lineTo(x + len * dx, y + len * dy)
  }
  outline(ink)
  const release = marks.find((p) => p.release)
  if (release) {
    ctx.save()
    ctx.translate(release.x, release.y)
    ctx.rotate(release.theta)
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(0, 7)
    ctx.moveTo(-4, -7)
    ctx.lineTo(0, -7)
    ctx.moveTo(-4, 7)
    ctx.lineTo(0, 7)
    outline('#7df5d9', 2.1)
    ctx.restore()
  }
  if (final) {
    ctx.translate(final.x, final.y)
    ctx.rotate(final.theta)
    ctx.beginPath()
    if (final.clipped) {
      ctx.moveTo(-7, -4)
      ctx.lineTo(0, 0)
      ctx.lineTo(-7, 4)
    } else if (warn) {
      ctx.rotate(-final.theta)
      ctx.arc(0, 0, 9, 0, 2 * Math.PI)
      ctx.fillStyle = '#241613dc'
      ctx.fill()
      ctx.moveTo(0, -4.6)
      ctx.lineTo(0, 0.8)
      ctx.moveTo(0, 4)
      ctx.lineTo(0, 4.4)
    } else {
      ctx.moveTo(-6, 5)
      ctx.lineTo(2, 0)
      ctx.lineTo(-6, -5)
      ctx.closePath()
      ctx.fillStyle = ink
      ctx.fill()
    }
    outline(ink, 1.7)
  }
  ctx.restore()
}
