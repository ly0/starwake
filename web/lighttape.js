import { shipModel } from './shipkeys.js'
import { hullAxes } from './hullaxes.js'
import { convex } from './quayprofile.js'
import { plateWidth } from './proportions.js'
import { hasPassed } from './lightplan.js'

// Linear distance in the full course. The strip does not accelerate or
// change scale when the pilot cuts power.
export function lightTape(canvas, r, f) {
  const { width: w, height: h } = canvas.getBoundingClientRect()
  if (!w || !h) return
  const px = Math.min(devicePixelRatio, 2.5)
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
    canvas.width = Math.round(w * px)
    canvas.height = Math.round(h * px)
  }
  const g = canvas.getContext('2d')
  g.setTransform(px, 0, 0, px, 0, 0)
  g.clearRect(0, 0, w, h)
  const h2 = Math.round(h * 0.5) + 0.5
  const x = (m) => 10 + (w - 22) * Math.max(0, Math.min(1, m / (r.target + Math.max(2200, r.target * 0.087))))
  const here = x(r.at * 0.001)
  const target = x(r.target)
  const tip = x(f.point)
  const bar = (x1, y1, x2, y2, color, size = 1) => {
    g.beginPath()
    g.strokeStyle = color
    g.lineWidth = size
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  for (let i = 0; i <= 100; i++) {
    const t = 10 + (w - 22) * i * 0.01
    const d = i % 10 === 0 ? 7 : i % 5 === 0 ? 4 : 2
    bar(t, h2 - d, t, h2 + d, '#98c8d54a')
  }
  bar(x(0), h2, w - 12, h2, '#8ebdd560')
  bar(x(0), h2, here, h2, '#6aeeff', 2)
  g.setLineDash([4, 3])
  bar(here, h2, tip, h2, '#e3f6ffaf', 2)
  g.setLineDash([])
  for (const m of [1100, 460, 140]) {
    g.fillStyle = '#ffc36b3d'
    g.fillRect(x(r.target - m), h2 - 8, x(r.target + m) - x(r.target - m), 16)
  }
  bar(target, 1, target, h - 1, '#ffc471', 2)
  const diamond = (at, y, color, width) => {
    g.beginPath()
    g.moveTo(at, y - width)
    g.lineTo(at + width, y)
    g.lineTo(at, y + width)
    g.lineTo(at - width, y)
    g.closePath()
    g.fillStyle = '#0a1b25'
    g.fill()
    g.lineWidth = 1.5
    g.strokeStyle = color
    g.stroke()
  }
  for (const gate of r.gates)
    if (gate.mark) {
      const t = x(gate.mark)
      bar(t, h2 - 11, t, h2 + 11, '#85bcdb')
      diamond(t, h2, '#9be3fa', 3)
    }
  if (r.stage === 'power' && f.left > 0 && f.left < 100) {
    g.fillStyle = '#93aabd'
    const mark = x(f.cut)
    g.beginPath()
    g.moveTo(mark - 3, h - 2)
    g.lineTo(mark + 3, h - 2)
    g.lineTo(mark, h - 7)
    g.fill()
  }
  bar(tip, h2 - 11, tip, h2 - 1, '#edfaff')
  diamond(tip, h2 - 9, '#ffffff', 4)
  g.fillStyle = '#65e4fa'
  g.beginPath()
  g.moveTo(here - 6, h2 + 7)
  g.lineTo(here + 7, h2)
  g.lineTo(here - 6, h2 - 7)
  g.lineTo(here - 3, h2)
  g.fill()
}

// A longitudinal strip chart for machines without WebGL. It uses the very same
// light marks and interpolated ship centre. A hull icon is enlarged for
// readability, and every distance is measured from the centre pip.
const shapes = new Map()
function profile(id) {
  if (!shapes.has(id)) {
    const a = hullAxes[id]
    const pts = []
    for (let i = 0; i < a.length; i += 3) pts.push({ x: a[i] * 1e-7, y: a[i + 2] * 1e-7 })
    const path = new Path2D()
    for (const p of convex(pts)) path.lineTo(p.x, p.y)
    path.closePath()
    const plate = new Image()
    plate.src = 'media/plan/ship' + id + '.webp'
    shapes.set(id, { path, plate, wide: plateWidth('ship', id) })
  }
  return shapes.get(id)
}
const wrap = Math.PI * 2
export function lightSection(s, r, me, g, w, h, t) {
  const done = r.stage === 'finish'
  const side = done && w >= 760
  const top = done
    ? 72
    : h <= 480
      ? 99
      : w < 716
        ? h < 695
          ? 163
          : 215
        : Math.min(246, h * 0.12 + (r.index === 1 ? 118 : 94))
  const bottom = done ? (side ? h - 74 : h - 375) : h - (h < 481 ? 138 : h < 626 && w >= 716 ? 145 : 210)
  const left = side ? Math.min(w * 0.57, 478 + w * 0.04) : 0
  const width = w - left
  const mid = top + Math.max(0, (bottom - top) * 0.49)
  const available = bottom - top
  const height = Math.min(132, Math.max(18, available * 0.285), width * 0.146)
  const tight = available < 152
  const named = available >= 103
  const inner = width < 545
  const y = mid
  const room = Math.max(2200, r.target * 0.09, r.at * 0.001 - r.target + 200)
  const scale = (width * 0.82) / (r.target + room)
  const x = (m) => left + width * 0.099 + scale * m
  const [a, b, c] = r.axis
  const [x0, y0, z0] = r.base
  const step = ((me.x - x0 * 1e-6) * a + (me.y - y0 * 1e-6) * b + ((me.z || 0) - z0 * 1e-6) * c) * 1000
  const progress = done ? r.at * 0.001 : Math.max(0, Math.min(r.at * 0.001, step))
  const ship = x(progress)
  const end = x(r.target)
  const text = (msg, at, down, colour, size = 12, align = 'center') => {
    g.textAlign = align
    g.font = '500 ' + size + 'px ui-monospace, system-ui, sans-serif'
    g.fillStyle = colour
    g.fillText(msg, at, down)
  }
  const dot = (u, v, rx, ry, colour, size = 1, fill = false, start = 0, stop = wrap) => {
    g.beginPath()
    g.ellipse(u, v, rx, ry, 0, start, stop)
    g.lineWidth = size
    if (fill) {
      g.fillStyle = colour
      g.fill()
    } else {
      g.strokeStyle = colour
      g.stroke()
    }
  }
  const line = (x1, y1, x2, y2, colour, size = 1) => {
    g.strokeStyle = colour
    g.lineWidth = size
    g.beginPath()
    g.moveTo(x1, y1)
    g.lineTo(x2, y2)
    g.stroke()
  }
  const fog = (x, y, R, tint, alpha) => {
    const film = g.createRadialGradient(x, y, 1, x, y, R)
    film.addColorStop(0, tint + alpha)
    film.addColorStop(1, tint + '00')
    g.fillStyle = film
    g.fillRect(x - R, y - R, R * 2, R * 2)
  }
  g.save()
  g.fillStyle = '#030e1bd8'
  g.fillRect(0, 0, w, h)
  if (available < 28) {
    g.restore()
    return
  }
  fog(left + width * 0.36, y, Math.min(width * 0.84, h * 0.78), '#1c5171', '77')
  fog(end, y, Math.min(h * 0.42, width * 0.26), '#82523a', '52')
  // Uniform survey pitch, expressed in ground kilometres.
  const kmStep =
    [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100].find((v) => v * scale * 1000 > Math.max(48, width / 20)) || 100
  const span = 1000 * kmStep * scale
  const unit = height / 4
  const tick = Math.max(2, Math.min(5, height * 0.034))
  for (let n = -3; n <= 3; n++)
    line(left, y + n * unit, x(r.target + room) + width * 0.065, y + n * unit, '#83d5e510')
  for (let m = 0; m <= r.target + room; m += kmStep * 1000) {
    const p = x(m)
    line(p, y - height, p, y + height, '#89c4cb20')
    for (let i = 0; i < 10; i++) {
      const u = p + span * 0.1 * i,
        v = !i ? 2 : i === 5 ? 1.3 : 0.65
      line(u, y + unit * 3 - tick * v, u, y + unit * 3 + tick * v, '#87c1d463')
    }
  }
  line(x(0), y - height * 0.74, x(0), y + height * 0.74, '#93d5ea73')
  line(x(0), y, x(r.target + room), y, '#cdeefa5a')
  line(x(0), y, ship, y, '#78e6fb', 1.33)
  if (named) text(inner ? '起点' : '0.00 km', x(0), y + height + 16, '#acceeb', inner ? 11 : 12)
  // The inner three stop tolerances remain true scale, even when the
  // central stripe at the end of a long boosted track becomes subpixel.
  for (const m of [1100, 460, 140]) {
    const glow = g.createLinearGradient(0, y - height, 0, y + height)
    glow.addColorStop(0, '#ffb95405')
    glow.addColorStop(0.5, '#ffb66140')
    glow.addColorStop(1, '#ffb95405')
    g.fillStyle = glow
    g.fillRect(x(r.target - m), y - height, m * 2 * scale, 2 * height)
  }
  const gate = (cx, hue, solid, passed = false) => {
    const rx = Math.min(height * 0.21, width * 0.036)
    const hi = height * (solid ? 0.84 : 0.62)
    fog(cx, y, hi * 1.34, hue, solid ? '36' : '1d')
    line(cx, y - hi - tick, cx, y + hi + tick, hue + 'd2', solid ? 1.7 : 1)
    dot(cx, y, rx, hi, hue + '5a', 1)
    dot(cx, y, rx * 0.85, hi * 0.91, hue + '32', 0.6)
    for (let j = 0; j < 4; j++) {
      const begin = (j * wrap) / 4 + 0.17
      dot(cx, y, rx + 3, hi + 4, hue, solid ? 2.4 : 1.6, false, begin, begin + 1.2)
    }
    for (const sign of [-1, 1]) {
      const limit = y + sign * (hi + 4)
      line(cx - 8, limit, cx + 8, limit, hue, 1.3)
      dot(cx, limit, 2.4, 2.4, '#fff4d9', 1, true)
      fog(cx, limit, 15, hue, '85')
    }
    if (passed) dot(cx, y, rx, hi, hue + '13', 1, true)
  }
  gate(end, '#ffcd81', true)
  if (named) {
    text(
      inner ? '停船线' : '停船线　' + (r.target / 1000).toFixed(2) + ' km',
      end,
      y - height - 7,
      '#ffce89',
      inner ? 11 : 13,
    )
    if (!tight)
      text(
        inner ? (r.target / 1000).toFixed(2) + ' km' : '± 140  /  460  /  1100 m',
        end,
        y + height + 18,
        '#e4bd86',
        inner ? 11 : 12,
      )
  }
  for (const [i, light] of r.gates.entries())
    if (light.mark) {
      const mark = x(light.mark)
      const v = r.through?.[i]
      const col = v ? (hasPassed(light, v) ? '#7ef4c1' : '#ff986e') : '#7addff'
      gate(mark, col, false, !!v)
      if (named)
        text(
          '0' + (i + 1) + (inner ? '' : '　' + (light.mark / 1000).toFixed(2) + ' km'),
          mark,
          y - height - 7,
          col,
          inner ? 11 : 13,
        )
      if (!tight)
        text(
          (v ? v : light.max ? light.min + '–' + light.max : '≥ ' + light.min) + ' m/s',
          mark,
          y + height + 18,
          col,
          inner ? 10 : 12,
        )
    }
  if (r.cut) {
    const mark = x(r.cutAt * 0.001)
    const q =
      mark > end - width * 0.16 ||
      r.gates.some((k) => k.mark && Math.abs(x(k.mark) - mark) < (inner ? 63 : 96))
    const up = Math.min(y - 18, y - height * (q ? 0.48 : 0.82))
    g.setLineDash([3, 3])
    line(mark, y, mark, up, '#bddce9ad')
    g.setLineDash([])
    dot(mark, y, 3, 3, '#c5edff', 1)
    if (!q && named) text('断推', mark, up - 6, '#bad8ec', 11)
  }
  const burning = r.stage === 'power'
  const k = Math.max(2.45, Math.min(width / 109, height * 0.14, 12))
  const force = burning ? (s.self.helm?.percent || 100) / 100 : 0
  g.save()
  g.translate(ship, y)
  g.scale(k, k)
  if (burning) {
    const hot = s.self.boostTicks > 0
    const len = (hot ? 21 : 12) * Math.sqrt(force) * (1 + Math.sin(12 * t) * 0.037)
    const jet = g.createLinearGradient(-4 - len, 0, -4, 0)
    jet.addColorStop(0, '#7adaff00')
    jet.addColorStop(0.72, hot ? '#edaa66a8' : '#61b4ffc2')
    jet.addColorStop(1, '#f6feff')
    g.fillStyle = jet
    g.beginPath()
    g.moveTo(-4, -0.58)
    g.lineTo(-5 - len, 0)
    g.lineTo(-4, 0.58)
    g.fill()
  }
  const { path, plate, wide } = profile(shipModel(s.self.class || 0))
  if (plate.naturalWidth) {
    g.imageSmoothingQuality = 'high'
    g.shadowColor = '#74caffde'
    g.shadowBlur = 6
    g.drawImage(plate, -wide / 2, -wide / 2, wide, wide)
  } else {
    g.fillStyle = '#c5f5ff'
    g.fill(path)
    g.strokeStyle = '#58cbe5'
    g.lineWidth = 1 / k
    g.stroke(path)
  }
  g.restore()
  dot(ship, y, 3.1, 3.1, '#052237', 1, true)
  dot(ship, y, 1.35, 1.35, '#ffffff', 1, true)
  if (!inner && !tight && available > 245) {
    text('航线图', x(0), y - height - 4, '#8eaff0', 12)
    text('每格 ' + kmStep + ' km　·　船形放大', x(0), y + height + 48, '#92bdce', 12, 'left')
  }
  g.restore()
}
