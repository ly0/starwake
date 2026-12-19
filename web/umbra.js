// A fold may connect points on opposite sides of a planet. Show the
// physical section through the centre and the course instead of extending
// an exterior observation model to a point inside an opaque sphere.
import { wayAt, bodyName, pigments, starTints } from './galaxy.js'
import { formatLength } from './lightyear.js'
import { line, label, disc, light, fonts } from './skycontrol.js'
import { stellarRadius } from './parallax.js'
import { crossings } from './course.js'

export function shadowBands(ctx, course, p) {
  const list = crossings(course, stellarRadius[course.star.star])
  if (!list.length) return
  const y = p.y
  for (const { first, last } of list) {
    const x = p.x(first),
      z = p.x(last)
    if (z - x < 1.2) continue
    ctx.save()
    ctx.fillStyle = '#f5b76b30'
    ctx.fillRect(x, y - 6, z - x, 12)
    line(ctx, x, y - 7, x, y + 7, '#ffd191cf', 1.2)
    line(ctx, z, y - 7, z, y + 7, '#ffd191cf', 1.2)
    ctx.restore()
  }
}
// The circle is a geometrical reference. No assumptions are made about
// the composition, density, or lighting of a planetary interior.
export function sectionView(canvas, cut, course, progress, dpr, expanded = false) {
  const { star, km } = course
  const { way, offset, radius, chord, x: axis } = cut
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const c = canvas.getContext('2d')
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  const name = way === 4 ? star.name + '主星' : bodyName(star.id, way)
  const accent = way === 4 ? starTints[star.star] : pigments[wayAt(star, way)[4]]
  const compact = w < 720 || h < 300
  const padding = compact ? Math.max(8, Math.min(h * 0.19, 50)) : 55
  const r = Math.max(0.01, Math.min(w * (expanded ? 0.248 : 0.31), h * 0.49 - padding))
  const k = r / radius,
    x = w / 2,
    y = h * 0.5 + (compact && h > 300 ? 13 : 0)
  const start = x - chord * k,
    end = x + chord * k
  const px = x + (progress * km - axis) * k,
    py = y + offset * k
  const edge = '#c3d7e4'
  const gold = '#ffcd86'
  const teal = '#94f5fe'
  const length = chord * 2
  const lapse = Math.max(0, Math.min(length, progress * km - (axis - chord)))
  const small = compact ? 10.5 : 12
  light(c, x, y, r * 1.45, accent, 0.33)
  const ink = c.createRadialGradient(x, y, 0, x, y, r)
  ink.addColorStop(0, '#08131f')
  ink.addColorStop(0.86, '#07121ff2')
  ink.addColorStop(1, '#173348fa')
  disc(c, x, y, r, ink)
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.clip()
  for (let i = -2 * r; i <= 2 * r; i += 9) {
    line(c, x + i - r, y + r, x + i + r, y - r, accent + '20', 0.78)
  }
  c.setLineDash([2, 5])
  for (const j of [0.25, 0.5, 0.75]) disc(c, x, y, r * j, accent + '59', 0.72)
  c.restore()
  disc(c, x, y, r, accent + 'ac', 1.4)
  disc(c, x, y, r + 2, accent + '66', 0.6)
  for (let j = 0; j < 96; j++) {
    const a = (j / 48) * Math.PI,
      l = j % 8 === 0 ? 9 : 3
    line(
      c,
      x + (r + 3) * Math.cos(a),
      y + (r + 3) * Math.sin(a),
      x + (r + l + 3) * Math.cos(a),
      y + (r + l + 3) * Math.sin(a),
      accent + '98',
      0.7,
    )
  }
  c.save()
  c.setLineDash([4, 4])
  line(c, x, y, x, py, '#bbcfebac')
  line(c, px, py, x, y, teal, 1.1)
  c.restore()
  if (py - y > 16) {
    const at = x + Math.sign(x - px || 1) * 8
    if (!compact && py - y > 44)
      label(c, formatLength(offset), at, (y + py) / 2, edge, 11, 440, at < x ? 'right' : 'left')
    line(c, x - 5, py - 5, x - 5, py, edge)
    line(c, x - 5, py - 5, x, py - 5, edge)
  }
  disc(c, x, y, 2, edge)
  if (h > 275) label(c, '球心', x, y - 14, edge, small, 460, 'center')
  const left = compact ? 7 : w * 0.075,
    right = w - left
  line(c, left, py, start, py, '#85dce586', 1.15)
  line(c, start, py, end, py, gold, 1.4)
  line(c, end, py, right, py, '#85dce586', 1.15)
  if (px > start) line(c, start, py, Math.min(end, px), py, teal, 2)
  for (const [u, s] of [
    [start, -1],
    [end, 1],
  ]) {
    disc(c, u, py, 3, gold)
    if (h > 245) {
      line(c, u, py, u + s * 14, py - 17, gold + 'a3')
      const tx = u + s * 18,
        align = s < 0 ? 'right' : 'left'
      label(c, s < 0 ? '入界' : '出界', tx, py - 20, gold, small, 520, align)
    }
  }
  light(c, px, py, 20, teal, 0.68)
  disc(c, px, py, 5, '#fff')
  disc(c, px, py, 7.5, teal, 1)
  if (!compact) {
    const cap = Math.max(75, x - r - 165)
    label(c, '折航截面', cap, 82, teal, 13, 500, 'center')
    label(c, name, cap, 106, '#e4f1fa', 16, 530, 'center')
    label(c, '半径　' + formatLength(radius), cap, 130, edge, 12, 430, 'center')
    label(c, '弦长　' + formatLength(length), w - cap, 85, edge, 13, 490, 'center')
    label(
      c,
      '通过　' + ((100 * lapse) / length).toFixed(1) + '%',
      w - cap,
      108,
      gold,
      15,
      510,
      'center',
    )
    label(
      c,
      expanded ? '航标连线 · 天体截面' : '航线投影进入天体，暂停外部取景',
      x,
      h - 21,
      edge,
      12,
      400,
      'center',
    )
  } else {
    c.font = '500 12px ' + fonts
    if (c.measureText(name).width < w * 0.26)
      label(c, name, w * 0.14, y - r * 0.43, edge, 11, 500, 'center')
  }
}
