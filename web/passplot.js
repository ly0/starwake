// Lines are defined in the local system, not in pixel space. Clip all
// chords before division so an arm behind the viewer cannot flip through
// the centre of the cockpit. The tactical projection supplies depth=1.
import { reserveHulls } from './passoutline.js'
import { placeContact } from './contactlabels.js'
export const inks = { current: '#b3ddff', matched: '#75face', brake: '#ffc178', target: '#cfadff' }
export function visibleLine(a, b, v) {
  const d = a.depth ?? 1,
    e = b.depth ?? 1
  let first = 0,
    last = 1
  for (const [p, q] of [
    [d - 0.0001, e - 0.0001],
    [a.x - v.left * d, b.x - v.left * e],
    [v.right * d - a.x, v.right * e - b.x],
    [a.y - v.top * d, b.y - v.top * e],
    [v.bottom * d - a.y, v.bottom * e - b.y],
  ]) {
    if (p < 0 && q < 0) return null
    if (p < 0) first = Math.max(first, p / (p - q))
    else if (q < 0) last = Math.min(last, p / (p - q))
    if (first > last) return null
  }
  const sample = (t) => {
    const z = d + (e - d) * t
    return [(a.x + (b.x - a.x) * t) / z, (a.y + (b.y - a.y) * t) / z]
  }
  const line = [...sample(first), ...sample(last)]
  return line.every(Number.isFinite) ? line : null
}
function point(p, rect) {
  const d = p.depth ?? 1,
    x = p.x / d,
    y = p.y / d
  return d > 0.0001 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom ? [x, y] : null
}
function lerp(a, b, u) {
  return { x: a.x + u * (b.x - a.x), y: a.y + u * (b.y - a.y), z: a.z + u * (b.z - a.z) }
}
export function atTime(course, t) {
  if (!course?.length) return null
  const u = Math.min(course.length - 1, Math.max(0, t * 5))
  const i = Math.floor(u)
  return lerp(course[i], course[Math.min(course.length - 1, i + 1)], u - i)
}
export function rangeAt(item, target, t) {
  const a = atTime(item.path.course, t),
    b = atTime(target.course, t)
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

// A wide field can reduce a distant mesh to a few pixels. Mark the
// present hull with four corners, leaving diamonds for future positions.
function locateHull(ctx, edge, ink) {
  if (!edge?.length) return
  const xs = edge.map((p) => p.x),
    ys = edge.map((p) => p.y)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  const size = Math.max(right - left, bottom - top)
  if (size >= 56) return
  ctx.save()
  ctx.translate((left + right) * 0.5, (top + bottom) * 0.5)
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.2
  ctx.globalAlpha = 0.95 * Math.min(1, (56 - size) / 20)
  ctx.shadowBlur = 2
  ctx.shadowColor = '#030b17'
  const x = Math.max(9, (right - left) * 0.5 + 1),
    y = Math.max(8, (bottom - top) * 0.5 + 1)
  ctx.beginPath()
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      ctx.moveTo(a * (x - 4), b * y)
      ctx.lineTo(a * x, b * y)
      ctx.lineTo(a * x, b * (y - 4))
    }
  ctx.stroke()
  ctx.restore()
}

function spanCaption(ctx, a, b, view, distance, second, ink, hulls, obstacles) {
  const left = point(a, view),
    right = point(b, view)
  if (!left || !right) return
  const x = (left[0] + right[0]) * 0.5,
    y = (left[1] + right[1]) * 0.5
  const gap = distance < 1 ? Math.round(distance * 1000) + ' m' : distance.toFixed(2) + ' km'
  const seconds = second < 0.05 ? '现在' : '+' + second.toFixed(1) + ' s'
  ctx.save()
  ctx.font = '500 12px system-ui'
  const width = 26 + Math.ceil(ctx.measureText(gap).width + ctx.measureText(seconds).width)
  const busy = obstacles.panels.slice()
  for (const edge of hulls || []) {
    const xs = edge.map((p) => p.x),
      ys = edge.map((p) => p.y)
    busy.push({ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) })
  }
  for (const [px, py] of [left, right]) busy.push({ left: px - 6, right: px + 6, top: py - 6, bottom: py + 6 })
  for (const p of obstacles.marks)
    if (!p.back && p.e.id !== obstacles.id)
      busy.push({ left: p.x - 12, right: p.x + 12, top: p.y - 12, bottom: p.y + 12 })
  const anchor = placeContact(
    { x, y, flip: x > (view.left + view.right) * 0.5 },
    width,
    24,
    view,
    busy,
    obstacles.last,
  )
  if (!anchor) {
    ctx.restore()
    return
  }
  const { rect, id } = anchor
  obstacles.last = id
  const sx = Math.max(rect.left, Math.min(x, rect.right)),
    sy = Math.max(rect.top, Math.min(y, rect.bottom))
  ctx.strokeStyle = '#c7eafaac'
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(sx, sy)
  ctx.stroke()
  ctx.fillStyle = '#b5cfdd'
  ctx.fillRect(x - 1.5, y - 1.5, 3, 3)
  ctx.fillStyle = '#04111ef1'
  ctx.fillRect(rect.left, rect.top, width, 24)
  ctx.strokeStyle = '#81aedb80'
  ctx.strokeRect(rect.left + 0.5, rect.top + 0.5, width - 1, 23)
  ctx.fillStyle = ink
  ctx.fillRect(rect.left, rect.top, 2, 24)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(seconds, rect.left + 9, rect.top + 12)
  ctx.fillStyle = '#e5f2ff'
  ctx.textAlign = 'right'
  ctx.fillText(gap, rect.right - 8, rect.top + 12)
  ctx.restore()
  return rect
}
export function drawPassing(ctx, project, view, report, kind, time, hulls, obstacles) {
  const course = report?.[kind]
  if (!course || view.right - view.left < 30 || view.bottom - view.top < 30) return
  const end = course.gaps.length,
    t = Math.min(time, course.end)
  const peer = report.target.course,
    own = course.path.course
  ctx.save()
  ctx.beginPath()
  ctx.rect(view.left, view.top, view.right - view.left, view.bottom - view.top)
  ctx.clip()
  reserveHulls(ctx, view, hulls)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  function track(locus, ink, dashes) {
    ctx.save()
    ctx.beginPath()
    ctx.strokeStyle = ink
    let before = project(locus[0])
    let prev
    const marks = []
    let travelled = 0,
      arrow
    for (let i = 1; i < end; i++) {
      const position = project(locus[i])
      const seg = visibleLine(before, position, view)
      if (seg) {
        if (!prev || Math.abs(prev[2] - seg[0]) + Math.abs(prev[3] - seg[1]) > 0.001) ctx.moveTo(seg[0], seg[1])
        ctx.lineTo(seg[2], seg[3])
        const dx = seg[2] - seg[0],
          dy = seg[3] - seg[1]
        const length = Math.hypot(dx, dy)
        if (!arrow && length > 0.01 && travelled + length > 52) {
          const u = Math.max(0, (52 - travelled) / length)
          arrow = { x: seg[0] + u * dx, y: seg[1] + u * dy, r: Math.atan2(dy, dx) }
        }
        travelled += length
        if (i % 5 === 0) {
          const p = point(position, view)
          if (p && (!marks.length || Math.hypot(marks.at(-1)[0] - p[0], marks.at(-1)[1] - p[1]) > 8)) marks.push(p)
        }
      }
      prev = seg
      before = position
    }
    ctx.globalAlpha = 0.18
    ctx.lineWidth = 3.7
    ctx.stroke()
    ctx.globalAlpha = 0.95
    ctx.setLineDash(dashes)
    ctx.lineWidth = 1.35
    ctx.shadowColor = '#041423'
    ctx.shadowBlur = 3
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = ink
    for (const [x, y] of marks) {
      ctx.beginPath()
      ctx.arc(x, y, 1.95, 0, Math.PI * 2)
      ctx.fill()
    }
    if (arrow && travelled > 74) {
      ctx.translate(arrow.x, arrow.y)
      ctx.rotate(arrow.r)
      ctx.beginPath()
      ctx.moveTo(-4, -3.5)
      ctx.lineTo(4, 0)
      ctx.lineTo(-4, 3.5)
      ctx.lineWidth = 1.7
      ctx.stroke()
    }
    ctx.restore()
  }
  track(peer, inks.target, [5, 3])
  track(own, inks[kind], [])
  if (obstacles && hulls?.length === 2) {
    locateHull(ctx, hulls[0], inks[kind])
    locateHull(ctx, hulls[1], inks.target)
  }
  const a = project(atTime(own, t)),
    b = project(atTime(peer, t))
  const line = visibleLine(a, b, view)
  if (line) {
    ctx.beginPath()
    ctx.moveTo(line[0], line[1])
    ctx.lineTo(line[2], line[3])
    ctx.strokeStyle = '#c7eafa9e'
    ctx.setLineDash([2, 4])
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.setLineDash([])
  }
  for (const [p, ink] of [
    [a, inks[kind]],
    [b, inks.target],
  ]) {
    const xy = point(p, view)
    if (!xy) continue
    const [x, y] = xy
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.PI * 0.25)
    ctx.strokeStyle = ink
    ctx.fillStyle = '#081b28cb'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.rect(-4, -4, 8, 8)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  const caption =
    obstacles && spanCaption(ctx, a, b, view, rangeAt(course, report.target, t), t, inks[kind], hulls, obstacles)
  ctx.restore()
  return caption
}

// Predicted separation over time, with the same instant highlighted on
// all profiles. No chart line is extrapolated through a blocked path.
export function rangeGraph(canvas, q, choice, second) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight
  if (width < 80 || height < 27) return
  const ctx = canvas.getContext('2d')
  if (canvas.width !== width * 2) canvas.width = width * 2
  if (canvas.height !== height * 2) canvas.height = height * 2
  const compact = height < 87 || width < 262
  const left = compact ? 39 : 46,
    right = width - 10,
    top = compact ? 7 : 11,
    base = height - (compact ? 15 : 20)
  const levels = height < 60 ? 1 : height < 90 ? 2 : 3
  const choices = ['current', 'matched', 'brake'].filter((k) => q?.[k])
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!q?.[choice]) return
  ctx.save()
  ctx.scale(2, 2)
  const values = choices.flatMap((k) => [...q[k].gaps, q[k].range]).filter(Number.isFinite)
  const min = Math.min(...values),
    max = Math.max(...values)
  const floor = Math.max(0, min - Math.max(0.07, (max - min) * 0.12))
  const ceil = Math.max(floor + 0.24, max + Math.max(0.07, (max - min) * 0.12))
  const x = (t) => left + (t * (right - left)) / 6
  const y = (d) => base - Math.min(1, Math.max(0, (d - floor) / (ceil - floor))) * (base - top)
  ctx.lineWidth = 0.6
  ctx.font = (compact ? '10px' : '11px') + ' system-ui'
  ctx.textAlign = 'right'
  ctx.strokeStyle = '#6992b23e'
  ctx.fillStyle = '#90a9c0'
  for (let i = 0; i <= levels; i++) {
    const v = floor + ((ceil - floor) * i) / levels
    ctx.beginPath()
    ctx.moveTo(left, y(v))
    ctx.lineTo(right, y(v))
    ctx.stroke()
    ctx.fillText(v.toFixed(v > 99 ? 1 : 2), left - 5, y(v) + 3)
  }
  ctx.textAlign = 'center'
  for (let t = 0; t <= 6; t++) {
    ctx.beginPath()
    ctx.moveTo(x(t), top)
    ctx.lineTo(x(t), base)
    ctx.stroke()
    ctx.fillText(t === 0 ? '现在' : t === 6 ? '6s' : String(t), x(t), height - 3)
  }
  const selected = q[choice]
  if (selected.close != null) {
    ctx.save()
    const strip = Math.min(base - 2, y(q.radius))
    ctx.fillStyle = '#ffaf4925'
    ctx.fillRect(left, strip, right - left, base - strip)
    ctx.strokeStyle = '#ffc36a'
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(left, strip)
    ctx.lineTo(right, strip)
    ctx.stroke()
    ctx.restore()
  }
  const at = Math.min(second, selected.end),
    gap = rangeAt(selected, q.target, at)
  const path = (k) => {
    const item = q[k]
    ctx.save()
    ctx.strokeStyle = inks[k]
    ctx.beginPath()
    for (const [i, d] of item.gaps.entries()) {
      if (i === 0) ctx.moveTo(left, y(d))
      else ctx.lineTo(x(i * 0.2), y(d))
    }
    if (k === choice) {
      ctx.lineWidth = 2.1
      ctx.lineJoin = 'round'
      ctx.stroke()
      ctx.lineTo(x(item.end), base)
      ctx.lineTo(left, base)
      ctx.closePath()
      const fog = ctx.createLinearGradient(0, top, 0, base)
      fog.addColorStop(0, inks[k] + '49')
      fog.addColorStop(1, inks[k] + '02')
      ctx.fillStyle = fog
      ctx.fill()
    } else {
      ctx.setLineDash(k === 'current' ? [3, 3] : k === 'brake' ? [8, 3] : [])
      ctx.globalAlpha = 0.72
      ctx.lineWidth = 1.3
      ctx.stroke()
    }
    if (item.cut) {
      ctx.fillStyle = '#ff9569'
      ctx.fillRect(x(item.end) - 2, y(item.gaps.at(-1)) - 2, 4, 4)
    }
    ctx.restore()
  }
  for (const k of choices) if (k !== choice) path(k)
  path(choice)
  if (selected.close != null) {
    const xx = x(selected.close),
      yy = Math.min(base - 2, y(q.radius))
    ctx.fillStyle = '#ffd482'
    ctx.beginPath()
    ctx.moveTo(xx, yy + 2)
    ctx.lineTo(xx - 4, yy - 5)
    ctx.lineTo(xx + 4, yy - 5)
    ctx.closePath()
    ctx.fill()
  }
  ctx.strokeStyle = '#d4ebff8e'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x(at), top - 4)
  ctx.lineTo(x(at), base + 4)
  ctx.stroke()
  ctx.fillStyle = '#071821'
  ctx.strokeStyle = inks[choice]
  ctx.lineWidth = 1.7
  ctx.beginPath()
  ctx.arc(x(at), y(gap), 3.5, 0, 2 * Math.PI)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}
