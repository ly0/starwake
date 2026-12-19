// A proposed relative orbit, in the same local km as the flight model.
// The server may subsequently rotate its plane for facility clearance.
import { rim, liftOf } from './spatial.js'
import { normalFor } from './wingpace.js'

const tau = 2 * Math.PI
const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x]
const unit = (v, fallback) => {
  const length = Math.hypot(...v)
  return length < 1e-8 ? fallback : v.map((n) => n / length)
}

export function coursePlane(me, target, km, normal) {
  const arm = unit([me.x - target.x, me.y - target.y, liftOf(me) - liftOf(target)], [1, 0, 0])
  const tangent =
    unit(cross(normal, arm), null) ||
    unit(cross(normal, Math.abs(normal[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1]), [0, 1, 0])
  const basis = unit(cross(tangent, normal), arm)
  const radius = km + rim(target)
  const onRay = (dir) => ({
    x: target.x + radius * dir[0],
    y: target.y + radius * dir[1],
    z: liftOf(target) + radius * dir[2],
  })
  return {
    radius,
    stop: onRay(arm),
    at(t) {
      const c = Math.cos(t),
        s = Math.sin(t)
      return onRay(basis.map((x, i) => x * c + tangent[i] * s))
    },
  }
}

// Subdivide before perspective division. Rejecting a segment when just
// one endpoint is behind the eye leaves big gaps at close range. Clipping
// the eye plane first also keeps very large coordinates out of Canvas.
export function courseSegment(a, b, width, height) {
  let lo = 0,
    hi = 1
  const z = a.depth ?? 1,
    w = b.depth ?? 1
  const trim = (left, right) => {
    if (left < 0 && right < 0) return false
    if (left < 0) lo = Math.max(lo, left / (left - right))
    else if (right < 0) hi = Math.min(hi, left / (left - right))
    return lo <= hi
  }
  if (
    !trim(z - 0.003, w - 0.003) ||
    !trim(a.x, b.x) ||
    !trim(a.y, b.y) ||
    !trim(width * z - a.x, width * w - b.x) ||
    !trim(height * z - a.y, height * w - b.y)
  )
    return
  const xy = (t) => {
    const denom = z + (w - z) * t
    return [(a.x + (b.x - a.x) * t) / denom, (a.y + (b.y - a.y) * t) / denom]
  }
  return [...xy(lo), ...xy(hi)]
}

function screen(p) {
  const z = p.depth ?? 1
  return z > 0.003 ? [p.x / z, p.y / z] : null
}

export function courseHalo(ctx, s, flight, me, points, project, w, h) {
  if (!flight || !me) return
  const point = points.find((p) => p.e.id === flight.id)
  if (!point) return
  const e = { ...point.e, x: point.plot.x, y: point.plot.y, z: liftOf(point.plot) }
  const normal = normalFor({ me, self: s.self }, e, flight.km)
  const plane = coursePlane(me, e, flight.km, normal)
  const arc = flight.op === 'orbit'
  const tone = arc ? '#86f1ee' : '#ffcf85'
  const target = project(e)
  const end = project(arc ? plane.at(0) : plane.stop)
  const here = project(me)
  const path = (values) => {
    let last
    ctx.beginPath()
    for (let n = 1; n < values.length; n++) {
      const cut = courseSegment(values[n - 1], values[n], w, h)
      if (!cut) {
        last = null
        continue
      }
      if (!last || Math.abs(cut[0] - last[2]) + Math.abs(cut[1] - last[3]) > 0.02) ctx.moveTo(cut[0], cut[1])
      ctx.lineTo(cut[2], cut[3])
      last = cut
    }
  }
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = tone
  ctx.fillStyle = tone
  ctx.lineWidth = 1.15
  ctx.globalAlpha = 0.86
  ctx.setLineDash([6, 5])
  path([here, end, target])
  ctx.stroke()
  let label = screen(end)
  const site = screen(target)
  const clear = (p) =>
    p &&
    (!site || Math.hypot(site[0] - p[0], site[1] + 21 - p[1]) > 118) &&
    !points.some(
      (v) => (v.important || v.label) && Math.abs(v.x - p[0]) < 96 && Math.abs(v.y + 21 - p[1]) < 52,
    ) &&
    p[0] > 92 &&
    p[0] < w - (w >= 900 ? 408 : 88) &&
    p[1] > 90 &&
    p[1] < h - (h > 620 ? 164 : 92) &&
    Math.hypot(p[0] - flight.x, p[1] - flight.y) > flight.radius + 74
  if (arc || flight.op === 'hold') {
    const ring = Array.from({ length: 145 }, (_, i) => project(plane.at((i * tau) / 144)))
    ctx.setLineDash(arc ? [] : [4, 8])
    path(ring)
    ctx.strokeStyle = '#061121'
    ctx.globalAlpha = 0.65
    ctx.lineWidth = arc ? 3.5 : 2.8
    ctx.stroke()
    ctx.globalAlpha = arc ? 0.94 : 0.55
    ctx.strokeStyle = tone
    ctx.lineWidth = arc ? 1.45 : 1
    ctx.stroke()
    ctx.setLineDash([])
    for (let i = 6; i < 144; i += 18) {
      const p = screen(ring[i]),
        q = screen(ring[i + 1])
      if (!p || !q || p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) continue
      if (!clear(label) && clear(p)) label = p
      if (!arc || Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.25) continue
      ctx.save()
      ctx.translate(...p)
      ctx.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]))
      ctx.beginPath()
      ctx.moveTo(-4, -3.5)
      ctx.lineTo(3, 0)
      ctx.lineTo(-4, 3.5)
      ctx.lineWidth = 1.75
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.setLineDash([])
  const mark = screen(end)
  if (mark && mark[0] >= 0 && mark[0] <= w && mark[1] >= 0 && mark[1] <= h) {
    ctx.globalAlpha = 0.96
    ctx.lineWidth = 1.55
    ctx.beginPath()
    ctx.arc(...mark, 6, 0, tau)
    ctx.stroke()
    ctx.fillRect(mark[0] - 1.5, mark[1] - 1.5, 3, 3)
  }
  if (clear(label) && w > 510) {
    const line = (arc ? '环绕参考' : '预选间距') + '   ' + flight.km + ' km'
    ctx.font = '500 12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const wide = Math.ceil(ctx.measureText(line).width / 2) + 10
    ctx.globalAlpha = 0.92
    ctx.fillStyle = '#081621'
    ctx.fillRect(label[0] - wide, label[1] - 33, wide * 2, 22)
    ctx.fillStyle = tone
    ctx.fillText(line, label[0], label[1] - 21)
  }
  ctx.restore()
}
