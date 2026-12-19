import { spanText, rangeArc } from './rangeframe.js'
import { fireColors } from './firebands.js'
import { faceAngles } from './spatial.js'

const cyan = '#b0e6ff',
  gold = '#ffd399',
  jade = '#79ffde',
  violet = '#e4b7ff'
const tau = 2 * Math.PI
const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)

// The overlays share projectLocal with the hull and the throttle. Don't
// mirror contacts behind the camera, or carry a label around an edge.
export function rangePlot(ctx, state, s, project, w, h, right, hull) {
  const { radius, lines, yaw, sample, alpha } = state
  const { me, contact: c, drift, receiver, sensor, fire } = sample
  if (alpha < 0.02) return
  function point(p) {
    const v = project(p)
    return v.depth > 0.005 ? { x: v.x / v.depth, y: v.y / v.depth } : null
  }
  function ring(angle, r) {
    return point({ x: me.x + r * Math.sin(angle), y: me.y + r * Math.cos(angle), z: me.z })
  }
  const origin = point(me)
  if (!origin) return
  const narrow = w < 900
  const taken = []
  state.labels = []
  ctx.save()
  ctx.globalAlpha = alpha * (s.pointHelm?.active() ? 0.68 : 1)
  ctx.font = '500 ' + (narrow ? '10' : '11') + 'px "SF Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  function note(q, text, col = cyan, y = 0, x = 0, framed = false) {
    if (!q) return
    const u = q.x + x,
      v = q.y + y,
      half = Math.ceil(ctx.measureText(text).width / 2) + 5
    if (u - half < (narrow ? 4 : 55) || u + half > right || v < 26 || v > h - 50) return
    if (hull && u + half > hull.left && u - half < hull.right && v + 9 > hull.top && v - 9 < hull.bottom)
      return
    if (taken.some(([a, b, k]) => Math.abs(a - u) < half + k && Math.abs(v - b) < 20)) return
    taken.push([u, v, half])
    ctx.fillStyle = framed ? 'rgba(3,14,24,.91)' : 'rgba(4,19,32,.65)'
    ctx.fillRect(Math.floor(u) - half, Math.floor(v) - 8, half * 2, 16)
    if (framed) {
      ctx.fillStyle = col
      ctx.fillRect(Math.floor(u) - half, Math.floor(v) - 8, 1.5, 16)
    }
    ctx.fillStyle = col
    ctx.fillText(text, u, v + 0.5)
    if (framed) state.labels.push({ left: u - half, top: v - 9, right: u + half, bottom: v + 9 })
    return true
  }
  function stroke(a, b, col, thickness = 1, dash = []) {
    if (!a || !b) return
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.setLineDash(dash)
    ctx.lineWidth = thickness
    ctx.strokeStyle = col
    ctx.stroke()
    ctx.setLineDash([])
  }
  function diamond(p, col, r = 4) {
    if (!p) return
    ctx.beginPath()
    ctx.moveTo(p.x - r, p.y)
    ctx.lineTo(p.x, p.y - r)
    ctx.lineTo(p.x + r, p.y)
    ctx.lineTo(p.x, p.y + r)
    ctx.closePath()
    ctx.fillStyle = '#081723'
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = col
    ctx.stroke()
  }
  function chevron(q, a, col, r = 5) {
    ctx.save()
    ctx.translate(q.x, q.y)
    ctx.rotate(a)
    ctx.beginPath()
    ctx.moveTo(-r, -r * 0.78)
    ctx.lineTo(r, 0)
    ctx.lineTo(-r, r * 0.78)
    ctx.lineTo(-r * 0.42, 0)
    ctx.closePath()
    ctx.fillStyle = col
    ctx.lineWidth = 2
    ctx.strokeStyle = '#06121e'
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)
  const contact = c && point(c.position)
  const lift = c && point({ ...c.position, z: me.z })
  if (contact)
    taken.push(
      [contact.x, contact.y, 26],
      [contact.x, contact.y + 36, 49],
      [contact.x, contact.y + 55, 45],
    )
  taken.push([origin.x, origin.y, 21])
  function trace(plot, v, scale, tint, estimated, label, r = 4) {
    const from = point(plot)
    if (!from || !v) return
    const ahead = point({
      x: plot.x + v[0] * scale,
      y: plot.y + v[1] * scale,
      z: (plot.z || 0) + v[2] * scale,
    })
    if (!ahead || distance(ahead, from) < 13) return
    stroke(from, ahead, '#071019ba', 3.4)
    stroke(from, ahead, tint, 1.5, estimated ? [3, 3] : [9, 3])
    chevron(ahead, angle(from, ahead), tint, r)
    if (label && distance(ahead, from) > 55) note(ahead, label, tint, -14)
  }
  for (const p of state.tracks || []) {
    const vec = p.e.flightVector
    if (p.plot && vec) trace(p.plot, vec.v, 0.003, '#c7b6fcc9', vec.estimated)
  }
  trace(me, s.self.helm?.motion, 0.000003, '#bbecff', false, '+3 s')
  if (drift?.end) {
    const tint = drift.contact ? '#ff9c74' : jade
    let last = origin
    for (const v of drift.vertices) {
      const node = point(v)
      stroke(last, node, '#032024c4', 4)
      stroke(last, node, tint, 1.65)
      if (node && v !== drift.end) diamond(node, tint)
      last = node
    }
    if (last && distance(last, origin) > 11) {
      diamond(last, tint, 5.5)
      if (distance(last, origin) > 22) note(last, '停点', tint, -16, 0, true)
    }
  }
  if (c) {
    const cut = Math.min(1, radius / Math.max(0.00001, c.centerRange))
    const tip =
      cut < 1 ? point({ x: me.x + c.x * cut, y: me.y + c.y * cut, z: (me.z || 0) + c.z * cut }) : contact
    if (tip) {
      stroke(origin, tip, '#180d08a6', 3.5)
      stroke(origin, tip, gold, 1.15)
      if (cut < 1 && distance(origin, tip) > 20) chevron(tip, angle(origin, tip), gold)
    }
    if (cut === 1 && contact && lift && distance(contact, lift) > 5) {
      stroke(lift, contact, '#ffdaa4', 1.25, [4, 4])
      diamond(lift, gold, 4)
      if (distance(lift, contact) > 38)
        note(
          { x: (lift.x + contact.x) * 0.5, y: (lift.y + contact.y) * 0.5 },
          (c.z > 0 ? '+' : '−') + spanText(Math.abs(c.z)),
          gold,
          0,
          lift.x < origin.x ? -36 : 36,
          true,
        )
    }
    if ((!tip || (cut < 1 && Math.abs(c.elevation) > 0.12)) && c.aim != null) {
      const q = ring(c.aim, radius)
      if (q) chevron(q, angle(origin, q), gold, 6)
    }
    if (contact && Math.abs(c.elevation) > 0.035 && c.centerRange < radius * 1.22) {
      const projected = rangeArc(me, c, yaw, Math.ceil(6 + Math.abs(c.elevation) * 21)).map(point)
      const rim = projected.at(-1)
      if (rim && distance(contact, rim) > 9 && projected.every(Boolean)) {
        ctx.beginPath()
        ctx.moveTo(contact.x, contact.y)
        for (const p of projected) ctx.lineTo(p.x, p.y)
        ctx.strokeStyle = '#301d0edd'
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.strokeStyle = '#ffca81'
        ctx.lineWidth = 1.5
        ctx.stroke()
        stroke(lift, rim, '#ffbf6cbe', 1, [3, 3])
        diamond(rim, gold, 4)
        if (distance(contact, rim) > 42)
          note(rim, spanText(c.range), gold, 15, rim.x < origin.x ? -19 : 19, true)
      }
    }
    const trail = c.target.flightVector
    if (contact && trail) trace(c.position, trail.v, 0.003, violet, trail.estimated, '+3 s', 5)
  }
  // Keep actual projectiles distinct from the dashed velocity prediction.
  let labelledIn = false,
    labelledOut = false
  for (const flight of sample.flights || []) {
    const { head, tail, inbound, gap } = flight
    const span = Math.hypot(head.x - me.x, head.y - me.y, head.z - (me.z || 0))
    if (span > radius) continue
    const p = point(head),
      q = point(tail)
    if (!p || p.x < 0 || p.x > right || p.y < 0 || p.y > h) continue
    const tint = inbound ? '#ff8b79' : '#87f3ff'
    if (q && distance(p, q) > 0.2) {
      stroke(q, p, '#020911dc', 6)
      stroke(q, p, tint, 2)
      chevron(p, angle(q, p), tint, 5)
    } else diamond(p, tint, 4)
    if (inbound ? labelledIn : labelledOut) continue
    const mark =
      (inbound ? '来袭 ' : '在途 ') + (gap < 1 ? Math.round(gap * 1000) + ' m' : gap.toFixed(1) + ' km')
    const sign = p.x < origin.x ? -1 : 1
    const tagged = note(p, mark, tint, -14, sign * 47, true) || note(p, mark, tint, 17, -sign * 47, true)
    if (tagged) {
      if (inbound) labelledIn = true
      else labelledOut = true
    }
  }
  // Indicate the bow independently of drift. The two can point in
  // opposite directions when thrust reverses during a turn.
  const bearing = faceAngles(s.me?.face)?.bearing
  const direction = ring(bearing ?? yaw, radius * 0.2)
  const aim = direction ? angle(origin, direction) : -Math.PI * 0.5
  ctx.beginPath()
  ctx.arc(origin.x, origin.y, 13, 0, tau)
  ctx.strokeStyle = '#97ddf5ac'
  ctx.lineWidth = 1.3
  ctx.stroke()
  for (let i = 0; i < 4; i++) {
    const x = Math.sin((i * tau) / 4),
      y = Math.cos((i * tau) / 4)
    stroke(
      { x: origin.x + 10 * x, y: origin.y + 10 * y },
      { x: origin.x + 16 * x, y: origin.y + 16 * y },
      cyan,
      1.6,
    )
  }
  if (radius >= 4) chevron(origin, aim, '#ddfcff', 7)
  else if (bearing != null)
    chevron({ x: origin.x + 23 * Math.cos(aim), y: origin.y + 23 * Math.sin(aim) }, aim, cyan)
  function callout(km, label, color, sign) {
    if (!km || km > radius * 1.001) return
    for (const a of [0.89, 1.4, 2.0, 0.48, -1.1, -2.1]) {
      const p = ring(yaw + sign * a, km)
      if (p && distance(origin, p) > 27 && note(p, label, color, 0, 0, true)) return
    }
  }
  if (fire?.active) {
    const ink = fireColors[fire.shade]
    callout(fire.radius, fire.label + ' ' + spanText(fire.optimal), ink, 1)
    if (fire.outer) callout(fire.outer, '失准 +' + spanText(fire.falloff), ink, -1)
  }
  if (receiver && sensor <= radius) callout(sensor, '锁距 ' + spanText(receiver), '#91efff', -1)
  const stops = narrow || s.pointHelm?.active() ? 4 : 8
  for (let i = 0; i < stops; i++) {
    const a = (tau * i) / stops
    const name =
      i % (stops / 4)
        ? String((i * 360) / stops).padStart(3, '0') + '°'
        : ['N', 'E', 'S', 'W'][(i * 4) / stops]
    note(ring(a, radius * 1.056), name, i === 0 ? '#9effe6' : cyan, 0, 0, i === 0)
  }
  for (let i = 1; i * lines < radius * 1.001; i++) {
    const r = lines * i
    if (narrow && i % 2 === 1) continue
    const sign = c?.x * Math.cos(yaw) - (c?.y || 0) * Math.sin(yaw) < 0 ? 1 : -1
    note(ring(yaw + sign * 1.15, r), spanText(r))
  }
  ctx.restore()
}
