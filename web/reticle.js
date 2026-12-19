// Subpixel bodies get reticles. No marker changes the apparent radius of
// a physical body. Collision checks suppress secondary names, not targets.
import { angle, offset, angles, heading, radians } from './parallax.js'
import { focusPoints, orbitalRay, orbitalPhase } from './remotelens.js'
import { showCompanions } from './zoomgrams.js'
import { drawOutline } from './graticule.js'
const aqua = '#8aeee9',
  amber = '#fed499',
  white = '#d5e5ed',
  ink = '#829fb3'
const circle = Math.PI * 2
function line(ctx, x, y, u, v, c, width = 1) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.strokeStyle = c
  ctx.lineWidth = width
  ctx.stroke()
}
function type(ctx, x, y, text, color = white, size = 11, align = 'left') {
  ctx.font = `500 ${size}px -apple-system,"PingFang SC",system-ui,sans-serif`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.shadowColor = '#020811'
  ctx.shadowBlur = 6
  ctx.fillText(text, x, y)
  ctx.shadowBlur = 0
}
function path(ctx, view, chart, q, active) {
  if (!q.path) return
  const extent = (q.path.radius * view.focal) / q.distance
  if (extent < 5 || extent > 60 * view.width) return
  const parts = Math.min(270, Math.ceil(18 + Math.sqrt(extent) * 2.5))
  const limb = orbitalPhase(chart, q) - Math.PI * 0.5
  const width = active ? 1.22 : 0.93
  for (let side = 0; side < 2; side++) {
    ctx.beginPath()
    let pen = false
    for (let k = 0; k <= parts; k++) {
      const p = view.project(orbitalRay(chart, q, limb + Math.PI * (side + k / parts)))
      if (!p || Math.max(Math.abs(p.x), Math.abs(p.y)) > 1e6) {
        pen = false
        continue
      }
      if (pen) ctx.lineTo(p.x, p.y)
      else ctx.moveTo(p.x, p.y)
      pen = true
    }
    ctx.strokeStyle =
      (active ? '#8fced0' : '#91b9d4') + (active ? (side ? 'b2' : '67') : side ? '67' : '36')
    ctx.lineWidth = width
    if (!q.radius) ctx.setLineDash([3, 5])
    ctx.stroke()
    ctx.setLineDash([])
  }
}
// Angular grid on two perpendicular tangent axes of the current camera.
// Use the tangent rather than assuming pixels are always proportional to
// arcseconds. At wide field angles the spacing increases near the rim.
function calibrate(ctx, view, chart) {
  const { width: w, height: h, focal } = view
  const span = Math.min(w, h)
  if (span < 310) return
  const grad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    0,
    w * 0.5,
    h * 0.5,
    0.63 * Math.max(w, h),
  )
  grad.addColorStop(0, '#14455c69')
  grad.addColorStop(0.63, '#0d32464b')
  grad.addColorStop(1, '#081d3000')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)
  const sun = view.project(chart.sun.n)
  if (
    sun &&
    !chart.sun.shadow &&
    Math.tan(chart.sun.half) * focal < 2 &&
    Math.abs(sun.x) < 2 * w &&
    Math.abs(sun.y) < 2 * h
  ) {
    const light = chart.sun.tint
    if (/^#[a-f0-9]{6}$/i.test(light)) {
      const r = span * 0.245
      const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, r)
      halo.addColorStop(0, light + '54')
      halo.addColorStop(0.34, light + '1e')
      halo.addColorStop(1, light + '00')
      ctx.fillStyle = halo
      ctx.fillRect(sun.x - r, sun.y - r, r * 2, r * 2)
    }
  }
  const raw = (Math.atan(Math.min(100, span * 0.17) / focal) * 3600) / radians
  const unit = Math.pow(10, Math.floor(Math.log10(raw)))
  const step =
    (unit * (raw / unit < 1.5 ? 1 : raw / unit < 3.5 ? 2 : raw / unit < 7.5 ? 5 : 10) * radians) /
    3600
  const axis = (width) => {
    const n = Math.floor(Math.atan((width * 0.5) / focal) / step)
    return Array.from(
      { length: n * 2 + 1 },
      (_, i) => width * 0.5 + focal * Math.tan((i - n) * step),
    )
  }
  const xs = axis(w),
    ys = axis(h)
  ctx.save()
  ctx.setLineDash([1.5, 5])
  for (const x of xs) line(ctx, x, 0, x, h, '#84cad332')
  for (const y of ys) line(ctx, 0, y, w, y, '#84cad332')
  ctx.setLineDash([])
  ctx.beginPath()
  for (const x of xs)
    for (const y of ys) {
      ctx.moveTo(x - 2.4, y)
      ctx.lineTo(x + 2.4, y)
      ctx.moveTo(x, y - 2.4)
      ctx.lineTo(x, y + 2.4)
    }
  ctx.strokeStyle = '#b8d5dc45'
  ctx.lineWidth = 0.88
  ctx.stroke()
  ctx.restore()
}
function scale(ctx, view) {
  const x = 23,
    y = view.height - 67,
    width = Math.min(114, view.width * 0.21)
  const step = offset(view.unproject(x, y), view.unproject(x + width, y))
  line(ctx, x, y, x + width, y, '#91becaaa')
  for (let i = 0; i < 11; i++)
    line(ctx, x + (i * width) / 10, y - 1, x + (i * width) / 10, y + (i % 5 ? 2 : 6), ink)
  type(ctx, x + width / 2, y - 11, angle(step), white, 10, 'center')
}
function target(ctx, q, p, color, active, r) {
  const { x, y } = p
  const gate = q.type === 'gate',
    port = q.type === 'port'
  const dashed = q.shadow?.full
  const k = active ? 8 : 4
  ctx.save()
  ctx.translate(x, y)
  if (!dashed && (active || (q.radius && r < 2))) {
    const breadth = active ? (gate || port ? 23 : 36) : 12
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, breadth)
    fade.addColorStop(0, color + (active ? '4c' : '30'))
    fade.addColorStop(1, color + '00')
    ctx.fillStyle = fade
    ctx.fillRect(-breadth, -breadth, breadth * 2, breadth * 2)
  }
  ctx.beginPath()
  if (dashed) ctx.setLineDash([3, 3])
  ctx.lineWidth = active ? 1.42 : 1
  ctx.strokeStyle = color
  ctx.fillStyle = '#081422cd'
  if (gate || port) {
    if (gate) ctx.rotate(Math.PI / 4)
    const e = k * (gate ? 0.81 : 1)
    ctx.rect(-e, -e, 2 * e, 2 * e)
    ctx.fill()
    ctx.stroke()
    if (active && !dashed) {
      ctx.fillStyle = color
      ctx.fillRect(-2, -2, 4, 4)
    }
  } else {
    if (r < 1.6 && !dashed) {
      ctx.arc(0, 0, q.type === 'stellar' ? 2.5 : 1.55, 0, circle)
      ctx.fillStyle = color
      ctx.fill()
    }
    if (active && r < 18) {
      ctx.beginPath()
      ctx.arc(0, 0, Math.max(k, r + 4), 0, circle)
      ctx.stroke()
    }
  }
  if (active && r < 18) {
    ctx.setLineDash([])
    for (let j = 0; j < 4; j++) {
      line(ctx, k + 5, 0, k + 11, 0, color)
      ctx.rotate(Math.PI / 2)
    }
  }
  ctx.restore()
}

export function reticle(canvas, view, state, labels, cursor, dpr, fallback) {
  const { chart, mode, key } = state
  const { width: w, height: h } = view
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const focus = focusPoints(chart, key, mode)
  const short = w < 550 || h < 390
  const targets = [],
    rects = []
  if (fallback) drawOutline(ctx, chart.field, view)
  function pick(x, y) {
    if (!labels) return null
    const insert = state.insets.find((p) => Math.hypot(x - p.x, y - p.y) < p.r + 4)
    if (insert) return insert.subject
    const box = rects.find((v) => x >= v.x && x <= v.x + v.w && y >= v.y && y <= v.y + v.h)
    if (box) return box.q
    let nearest = 15,
      q
    for (const t of targets) {
      const d = Math.hypot(x - t.p.x, y - t.p.y)
      if (d < nearest) {
        q = t.q
        nearest = d
      }
    }
    if (q) return q
    const n = view.unproject(x, y)
    return chart.bodies.find((q) => !q.shadow?.full && offset(n, q.n) < q.half)
  }
  if (!labels) return { pick }
  const showAll = mode === 'region'
  const insetOverlap = (x, y, dx, dy) =>
    state.insets.some((s) => {
      const u = Math.abs(s.x - x) - dx,
        v = Math.abs(s.y - y) - dy
      return (
        Math.hypot(Math.max(0, u), Math.max(0, v)) < s.r + 12 ||
        (u < s.r + 6 && v < s.r + (s.compact ? 22 : 29))
      )
    })
  if (mode !== 'disc' && mode !== 'host') calibrate(ctx, view, chart)
  if (mode !== 'disc') {
    if (showAll || mode === 'pair' || mode === 'local')
      for (const q of chart.planets) path(ctx, view, chart, q, focus.includes(q))
    for (const q of focus)
      if ((q.type === 'moon' || !q.radius || mode === 'host') && q.path)
        path(ctx, view, chart, q, true)
  }
  const points = focus.map((q) => view.project(q.n))
  if (
    focus.length === 2 &&
    points.every((p) => p && Math.max(Math.abs(p.x), Math.abs(p.y)) < 1e6)
  ) {
    const [a, b] = points
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy)
    const start = Math.max(view.focal * Math.tan(focus[0].half) + 3, 22),
      end = Math.max(view.focal * Math.tan(focus[1].half) + 3, 22)
    if (len > start + end) {
      const x = dx / len,
        y = dy / len
      ctx.setLineDash([5, 4])
      line(ctx, a.x + x * start, a.y + y * start, b.x - x * end, b.y - y * end, '#adedefaa')
      ctx.setLineDash([])
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2
      line(ctx, mx + y * 6, my - x * 6, mx - y * 6, my + x * 6, '#deffff')
      if (len > 200 && !short) {
        const z = angle(offset(focus[0].n, focus[1].n))
        const direction = x >= 0 ? -1 : 1
        type(ctx, mx - y * direction * 21, my + x * direction * 21, z, aqua, 12, 'center')
      }
    }
  }
  const order = new Set(
    [...focus]
      .reverse()
      .concat(chart.gate, chart.sun, chart.planets, chart.ports, chart.gates, chart.bodies),
  )
  const named = []
  for (const q of order) {
    const p = view.project(q.n)
    if (!p || p.x < 2 || p.x > w - 2 || p.y < 2 || p.y > h - 2) continue
    const active = focus.includes(q),
      r = view.focal * Math.tan(q.half)
    if (!active && insetOverlap(p.x, p.y, 4, 4)) continue
    if (!active && targets.some((m) => Math.hypot(m.p.x - p.x, m.p.y - p.y) < (m.active ? 22 : 12)))
      continue
    const color = active
      ? q === focus.at(-1)
        ? aqua
        : amber
      : q.type === 'gate'
        ? '#acb4ff'
        : q.type === 'port'
          ? '#dfb97c'
          : q.tint
    if (q.shadow?.full && !active && !showAll) continue
    targets.push({ p, q, r, active })
    if (r > Math.min(w, h) * 0.15 && active) continue
    target(ctx, q, p, q.shadow?.full ? '#c1a0a2' : color, active, r)
    if (
      active ||
      (!short && (showAll || q.type === 'planet' || q === chart.gate || q === chart.sun)) ||
      q === chart.ports[0]
    )
      named.push({ p, q, r, active, color })
  }
  // Reserve the toolbar and the measurement footer, then place names in
  // priority order. A label never covers the other end of a short baseline.
  for (const { q, p, r, color, active } of named) {
    const size = active ? (short ? 11 : 13) : 10.5
    const text = q.alias + (q.shadow?.full ? ' · 遮挡' : '')
    ctx.font = `500 ${size}px -apple-system,"PingFang SC",system-ui,sans-serif`
    const width = ctx.measureText(text).width + 12
    const step = active ? Math.max(28, r + 18) : 16
    const sx = p.x > w / 2 ? -1 : 1,
      sy = p.y > h / 2 ? -1 : 1
    const candidates = [
      [0, sy],
      [0, -sy],
      [sx, 0],
      [-sx, 0],
      [sx, sy],
      [-sx, -sy],
      [-sx, sy],
      [sx, -sy],
    ]
    for (const [s, t] of candidates) {
      const x = p.x + s * (step + width / 2) - width / 2,
        y = p.y + t * step - 10
      if (x < 7 || x + width > w - 7 || y < 45 || y + 20 > h - 48) continue
      if (insetOverlap(x + width / 2, y + 10, width / 2, 10)) continue
      if (
        rects.some(
          (v) => x < v.x + v.w + 5 && x + width + 5 > v.x && y < v.y + v.h + 4 && y + 24 > v.y,
        )
      )
        continue
      if (
        targets.some(
          (v) =>
            v.q !== q && v.p.x > x - 9 && v.p.x < x + width + 9 && v.p.y > y - 10 && v.p.y < y + 30,
        )
      )
        continue
      rects.push({ q, x, y, w: width, h: 20 })
      ctx.fillStyle = active ? '#03111ddd' : '#030e18a6'
      ctx.fillRect(x, y, width, 20)
      type(
        ctx,
        x + width / 2,
        y + 10,
        text,
        q.shadow?.full ? '#ffcaab' : active ? color : '#b3c8d7',
        size,
        'center',
      )
      break
    }
  }
  showCompanions(ctx, state.insets)
  if (h > 325 && !insetOverlap(23 + Math.min(57, w * 0.105), h - 72, Math.min(57, w * 0.105), 12))
    scale(ctx, view)
  if (w >= 675 && h > 345) {
    const n = cursor ? angles(view.unproject(cursor.x, cursor.y)) : view
    type(
      ctx,
      w - 20,
      h - 70,
      (cursor ? '指针　' : '中心　') +
        heading(n.yaw) +
        '　' +
        heading(Math.abs(n.pitch)).replace(/^/, n.pitch < 0 ? '−' : '+'),
      ink,
      11,
      'right',
    )
  }
  if (!points.some((p) => p && p.x >= 0 && p.x < w && p.y >= 0 && p.y < h))
    type(ctx, w / 2, h - 58, '目标在视野外　·　R 重新取景', amber, 11, 'center')
  return { pick }
}
