// Angular separation from a tracked body to the fixed direction of
// flight. The beacon is a navigation label, never enlarged geometry.
import { angle, offset, eclipse } from './parallax.js'
import { wayAt, gateDest } from './galaxy.js'
import { line, fonts } from './skycontrol.js'
export function nearBearing(course, fraction, reverse = false) {
  const {
    star,
    from,
    to,
    km,
    frame: { right: r },
  } = course
  const sign = reverse ? -1 : 1,
    way = reverse ? from : to
  const distance = (reverse ? fraction : 1 - fraction) * km
  if (distance <= 0) return null
  const name = gateDest(star, way) != null ? '门址' : wayAt(star, way)[5] ? '站址' : '航点'
  const n = [r[0] * sign, r[2] * sign, r[1] * sign]
  return { n, distance, radius: 0, half: 0, name, reverse, way }
}
function diamond(c, x, y, hue, blocked) {
  c.save()
  c.translate(x, y)
  c.shadowColor = '#000'
  c.shadowBlur = 4
  c.strokeStyle = hue
  c.lineWidth = 1.32
  if (blocked) c.setLineDash([3, 3])
  c.beginPath()
  c.moveTo(0, -8)
  c.lineTo(8, 0)
  c.lineTo(0, 8)
  c.lineTo(-8, 0)
  c.closePath()
  c.stroke()
  if (!blocked) {
    c.fillStyle = hue
    c.fillRect(-1, -1, 2, 2)
  }
  c.restore()
}
function reading(c, x, y, txt, hue, w, h, point = null) {
  c.font = '500 12px ' + fonts
  const len = c.measureText(txt).width + 14
  const left = Math.max(5, Math.min(w - len - 5, x - len / 2))
  const cy = Math.min(h - 37, Math.max(38, y))
  if (point) {
    const dx = point.x - left - len / 2,
      dy = point.y - cy
    const k = Math.max(1, Math.hypot(dx, dy))
    line(c, point.x - (dx / k) * 10, point.y - (dy / k) * 10, left + len / 2, cy, hue + '92')
  }
  c.fillStyle = '#03101bec'
  c.fillRect(left, cy - 10, len, 20)
  c.strokeStyle = hue + '38'
  c.strokeRect(left + 0.5, cy - 9.5, len - 1, 19)
  c.fillStyle = hue
  c.textBaseline = 'middle'
  c.fillText(txt, left + 7, cy)
}
export function guideBearing(canvas, field, view, q, dpr) {
  const { width: w, height: h } = view
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  canvas.dataset.type = 'none'
  if (!q) return
  const delta = offset(view.f, q.n)
  const blocked = eclipse(q, field.discs)?.full
  const name = (blocked ? '遮挡 · ' : '') + q.name
  const hue = blocked ? '#ffb986' : q.reverse ? '#97ecf2' : '#ffda91'
  const txt = name + '　' + angle(delta)
  const p = view.project(q.n)
  const small = w < 610 || h < 300
  const top = w < 736 && h > 265 ? 89 : 54
  const low = h - (h > 260 ? 62 : 37)
  const center = h / 2
  if (p && p.x > 13 && p.x < w - 13 && p.y > 15 && p.y < h - 15) {
    diamond(c, p.x, p.y, hue, blocked)
    canvas.dataset.type = blocked ? 'blocked' : 'visible'
    if (h < 165) return
    const dx = p.x < w * 0.5 ? -1 : 1
    const side = p.y < center ? -1 : 1
    const y = Math.max(top, Math.min(low, p.y + side * 33))
    reading(c, p.x + dx * 72, y, small ? name : txt, hue, w, h, p)
    return
  }
  const [dx, dy] = view.local(q.n)
  const a = Math.atan2(-dy, dx)
  const cx = w / 2,
    co = Math.cos(a),
    si = Math.sin(a)
  const scale = Math.min(
    (cx - 21) / Math.max(1e-10, Math.abs(co)),
    Math.max(9, center - (si < 0 ? top : 62)) / Math.max(1e-10, Math.abs(si)),
  )
  const x = cx + co * scale,
    y = center + si * scale
  c.save()
  c.translate(x, y)
  c.rotate(a)
  line(c, -5, -5, 0, 0, hue, 1.5)
  line(c, -5, 5, 0, 0, hue, 1.5)
  c.restore()
  if (h > 245 && w > 470)
    reading(c, x - co * 72, y - si * 22, (delta > Math.PI / 2 ? '后方 · ' : '') + txt, hue, w, h)
  canvas.dataset.type = 'edge'
}
