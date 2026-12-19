// A true-scale slice through the two chart anchors. The horizontal
// coordinate is measured along their in-plane separation. Positive Z
// points up. A sphere is cut only if its actual radius spans this plane.
import { line, label, disc, light, frost, gold, fonts } from './skycontrol.js'
import { wayAt, bodyCode, gateDest, pigments } from './galaxy.js'
import { bearingName, KM_AU, separation } from './astrometry.js'
import { pathData } from './icons.js'
import { metricStep } from './nearspace.js'
const positive = (km) => (km === 0 ? '0 km' : separation(Math.abs(km) / KM_AU))
const angleText = (degrees) => (degrees > 0 ? '+' : '') + degrees.toFixed(2) + '°'
export function sectionThrough(star, i, j) {
  const a = wayAt(star, i),
    b = wayAt(star, j)
  const vx = b[0] - a[0],
    vy = b[1] - a[1]
  const dz = b[6] - a[6]
  const flat = Math.hypot(vx, vy),
    deep = Math.hypot(flat, dz)
  const cos = flat ? vx / flat : 1,
    sin = flat ? vy / flat : 0
  const bodies = []
  for (let [n, [x, y, z, r]] of star.bodies.entries()) {
    const u = x - a[0],
      v = y - a[1]
    const depth = -u * sin + v * cos
    if (Math.abs(depth) >= r) continue
    bodies.push({
      n: n + 5,
      u: u * cos + v * sin,
      dz: z - a[6],
      depth,
      r: Math.sqrt(r * r - depth * depth),
    })
  }
  return { flat, dz, deep, pitch: (Math.atan2(dz, flat) * 180) / Math.PI, bodies }
}

function iconFor(star, i) {
  return gateDest(star, i) != null
    ? 'gate'
    : wayAt(star, i)[5]
      ? 'station'
      : i < 5
        ? 'echo'
        : 'planet'
}
function anchor(c, x, y, tint, token, size) {
  light(c, x, y, 4.4 * size, tint, 0.52)
  disc(c, x, y, size, '#041221')
  disc(c, x, y, size, tint, 1.2)
  disc(c, x, y, size + 4, tint + '60', 0.75)
  c.save()
  c.translate(x, y)
  c.scale(size / 16, size / 16)
  c.translate(-12, -12)
  c.lineWidth = 1.6
  c.lineJoin = 'round'
  c.strokeStyle = tint
  c.stroke(new Path2D(pathData(token)))
  c.restore()
}
function name(c, x, y, txt, tint, max, align) {
  const size = max < 128 ? 11 : 12.5
  c.font = '500 ' + size + 'px ' + fonts
  if (c.measureText(txt).width > max) {
    const parts = txt.split(' · ')
    if (parts.length > 1) txt = parts.at(-1)
    if (c.measureText(txt).width > max)
      txt = txt.slice(0, Math.max(2, Math.floor(max / size) - 1)) + '…'
  }
  label(c, txt, x, y, tint, size, 500, align)
}
function skycut(c, star, cut, w, h, px, x, y) {
  for (const body of cut.bodies) {
    const u = x + body.u * px,
      v = y - body.dz * px,
      r = body.r * px
    if (u + r < 0 || v + r < 0 || u - r > w || v - r > h || r < 1) continue
    const a = wayAt(star, body.n)
    const color = pigments[a[4]]
    c.save()
    const g = c.createRadialGradient(u - r * 0.3, v - r * 0.4, 0, u, v, r)
    g.addColorStop(0, color + '83')
    g.addColorStop(0.76, color + '26')
    g.addColorStop(1, color + '68')
    disc(c, u, v, r, g)
    disc(c, u, v, r, color + 'a0', 1)
    if (r > 26 && u > 28 && v > 110 && u < w - 34 && v < h - 100 && Math.hypot(u - x, v - y) > 64)
      label(c, bodyCode(a), u, v, color, 12, 500, 'center')
    c.restore()
  }
}
export function drawSection(c, star, runtime, i, j, w, h, trip) {
  const cut = sectionThrough(star, i, j)
  const compact = w < 565 || h < 430
  const short = h < 355
  const margin = compact ? Math.max(33, w * 0.103) : Math.min(115, w * 0.138)
  const bottom = short ? 95 : compact ? 116 : 152
  const top = short ? 78 : compact ? 105 : 147
  const usable = Math.max(48, h - bottom - top)
  const px = Math.min(
    (w - 2 * margin) / Math.max(0.00001, cut.flat),
    usable / Math.max(0.00001, Math.abs(cut.dz)),
  )
  const dx = cut.flat * px,
    dy = -cut.dz * px
  const x = (w - dx) * 0.5,
    y = top + (usable - dy) * 0.5
  const u = x + dx,
    v = y + dy
  const unit = metricStep(px, compact ? 30 : 49),
    step = unit * px
  const size = compact ? 10 : 14
  c.save()
  c.fillStyle = '#06122282'
  c.fillRect(0, 0, w, h)
  for (let a = x % step; a < w; a += step) line(c, a, 0, a, h, '#7298b220', 1)
  for (let b = y % step; b < h; b += step) line(c, 0, b, w, b, '#7298b220', 1)
  skycut(c, star, cut, w, h, px, x, y)
  c.save()
  c.setLineDash([3, 5])
  line(c, 10, y, w - 10, y, '#97dbef59', 1)
  line(c, u, top - 23, u, h - bottom + 25, '#9dc0dc58', 1)
  c.restore()
  const shade = c.createLinearGradient(x, y, u, v)
  shade.addColorStop(0, '#68dfda1a')
  shade.addColorStop(1, '#94bcdb33')
  c.fillStyle = shade
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, y)
  c.lineTo(u, v)
  c.closePath()
  c.fill()
  line(c, x, y, u, y, '#8fc3d6a8', 1)
  line(c, u, y, u, v, '#b3c6f4d4', 1.2)
  if (Math.abs(dy) > 24 && dx > 23) {
    const corner = Math.sign(dy) * 9
    line(c, u - 9, y, u - 9, y + corner, '#8fc3d6bd', 1)
    line(c, u - 9, y + corner, u, y + corner, '#8fc3d6bd', 1)
  }
  const ink = c.createLinearGradient(x, y, u, v)
  ink.addColorStop(0, frost)
  ink.addColorStop(1, gold)
  line(c, x, y, u, v, ink, 1.85)
  if (!compact && dx > 200 && Math.abs(dy) > 19) {
    c.save()
    const a = Math.atan2(dy, dx)
    c.strokeStyle = '#92d8df90'
    c.beginPath()
    c.arc(x, y, Math.min(dx * 0.27, 145), Math.min(a, 0), Math.max(a, 0))
    c.stroke()
    c.restore()
  }
  anchor(c, x, y, frost, iconFor(star, i), size)
  anchor(c, u, v, gold, iconFor(star, j), size)
  const sign = dy < 0 ? -1 : 1
  const left = x > w * 0.28
  const right = u < w * 0.72
  const first = bearingName(runtime, i, star.id)
  const second = bearingName(runtime, j, star.id)
  const slack = compact ? 11 : 21
  name(
    c,
    left ? x - size - 10 : x - size,
    left ? y : y + sign * (size + slack),
    first,
    frost,
    left ? x - size - 18 : w * 0.45,
    left ? 'right' : 'left',
  )
  name(
    c,
    right ? u + size + 10 : u + size,
    right ? v : v - sign * (size + slack),
    second,
    gold,
    right ? w - u - size - 18 : w * 0.45,
    right ? 'left' : 'right',
  )
  const midX = (x + u) / 2,
    midY = (y + v) / 2
  if (dx > 125) {
    label(
      c,
      positive(cut.flat),
      midX,
      y - sign * (compact ? 16 : 24),
      '#a7c9d6',
      compact ? 10 : 12,
      500,
      'center',
    )
  }
  if (Math.abs(dy) > (compact ? 57 : 74) && dx > 90) {
    const value = positive(cut.dz)
    const outside = w - u > 91
    if (outside || dx > 260)
      label(
        c,
        value,
        u + (outside ? 11 : -11),
        midY,
        '#b0c8ed',
        compact ? 10 : 12,
        500,
        outside ? 'left' : 'right',
      )
  }
  const range = positive(cut.deep)
  const text = (compact ? '' : '直距  ') + range
  c.font = '600 ' + (compact ? 12 : 15) + 'px ' + fonts
  const half = c.measureText(text).width * 0.5 + 10
  const ox = midX,
    oy = midY
  if (Math.hypot(dx, dy) > Math.min(2 * half + 45, 128)) {
    c.fillStyle = '#091d2e'
    c.fillRect(ox - half, oy - 13, half * 2, 26)
    c.strokeStyle = '#99d8d98c'
    c.lineWidth = 1
    c.strokeRect(ox - half, oy - 13, half * 2, 26)
    label(c, text, ox, oy, '#e3feff', compact ? 12 : 15, 600, 'center')
  }
  if (
    trip &&
    !trip.aligning &&
    ((trip.from === i && trip.to === j) || (trip.to === i && trip.from === j))
  ) {
    const progress = trip.from === i ? trip.at / trip.au : 1 - trip.at / trip.au
    const a = x + dx * progress,
      b = y + dy * progress
    light(c, a, b, 21, '#6cf3ff')
    disc(c, a, b, 4, '#ffffff')
    label(c, '本舰', a, b - 23, '#b4ffff', 12, 500, 'center')
  }
  if (!short && w > 395) {
    const ax = 26,
      ay = h - 77
    line(c, ax, ay, ax + 22, ay, '#94ceda')
    line(c, ax, ay, ax, ay - 22, '#94ceda')
    line(c, ax, ay - 22, ax - 4, ay - 17, '#94ceda')
    line(c, ax, ay - 22, ax + 4, ay - 17, '#94ceda')
    label(c, 'Z', ax, ay - 33, '#99d4db', 10, 500, 'center')
  }
  c.restore()
  return { dt: cut, step, label: positive(unit), angle: angleText(cut.pitch) }
}
