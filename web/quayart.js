// The same sky camera drives the WebGL scene and the contact overlay.
// The 2D fallback uses this projection too, including height and depth.
import { drawScan } from './profilescan.js'
import { convex, hullOutline } from './quayprofile.js'

const ice = '#ace7fb',
  brass = '#ffce82',
  jade = '#87f2cf'
const tau = 2 * Math.PI
export function rangeText(km) {
  return km < 1
    ? (Math.round((km * 1000) / 10) * 10).toLocaleString('en-US') + ' m'
    : km.toFixed(2) + ' km'
}
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const sub = (a, b) => a.map((v, i) => v - b[i])
const norm = (v, alt) => {
  const n = Math.hypot(...v)
  return n > 0.0001 ? v.map((a) => a / n) : alt
}
const fit = (x, a, b) => Math.min(b, Math.max(x, a))
const font = 'system-ui, sans-serif'
function arc(ctx, x, y, r, colour) {
  ctx.strokeStyle = colour
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.stroke()
}

// Through the two endpoints and as close to face-on as possible.
// Only the great circle of the access sphere in that plane is drawn.
export function accessCircle(p, q, r, v) {
  const u = norm(sub(q, p), v.X)
  const t = norm(cross(v.Z, u), v.Y)
  const at = (angle) =>
    v.project(p.map((x, i) => x + r * (u[i] * Math.cos(angle) + t[i] * Math.sin(angle))))
  return { at, edge: at(0) }
}
function segment(ctx, a, b, color, width = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}
function span(ctx, f, a, b, measure) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy)
  if (d < 0.3) return
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.85)'
  ctx.shadowBlur = 4
  ctx.setLineDash([4, 5])
  segment(ctx, a, b, brass)
  ctx.setLineDash([])
  if (measure) {
    const { hub, chosen, v } = f
    const { at, edge } = accessCircle(hub.p, chosen.p, hub.r, v)
    ctx.lineWidth = 1.1
    ctx.beginPath()
    for (let j = 0; j <= 112; j++) {
      const q = at((tau * j) / 112)
      if (!j) ctx.moveTo(q.x, q.y)
      else ctx.lineTo(q.x, q.y)
    }
    ctx.strokeStyle = '#7ae0ffb0'
    ctx.stroke()
    if (Math.hypot(...sub(chosen.p, hub.p)) > hub.r) {
      segment(ctx, b, edge, ice, 2)
      ctx.fillStyle = ice
      ctx.beginPath()
      ctx.arc(edge.x, edge.y, 2.6, 0, tau)
      ctx.fill()
    } else segment(ctx, b, a, ice, 2)
  }
  for (const o of [a, b]) {
    segment(
      ctx,
      { x: o.x + (dy * 4) / d, y: o.y - (dx * 4) / d },
      { x: o.x - (dy * 4) / d, y: o.y + (dx * 4) / d },
      '#ffffffbf',
    )
  }
  if (d > 94) {
    const text = rangeText(f.distance)
    ctx.font = '600 12px ' + font
    const half = ctx.measureText(text).width / 2 + 8
    const x = fit((a.x + b.x) * 0.5, half + 5, f.box.w - half - 5)
    const y = (a.y + b.y) * 0.5
    ctx.fillStyle = '#05111ecf'
    ctx.fillRect(x - half, y - 11, 2 * half, 22)
    ctx.fillStyle = brass
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, x, y + 0.5)
  }
  ctx.restore()
}
function label(ctx, f, p, text, secondary, color, occupied) {
  const { box } = f,
    small = box.w < 570 || box.h < 440
  const size = small ? 11 : 13,
    line = size + 4
  ctx.font = '550 ' + size + 'px ' + font
  const width = Math.min(
    Math.max(92, box.w * 0.37),
    Math.max(ctx.measureText(text).width, ctx.measureText(secondary).width) + 21,
  )
  const height = 2 * line + 9
  const turn = p.x > box.w * 0.55 ? -1 : 1
  const dirs = small
    ? [
        [0, -1],
        [0, 1],
        [turn, 0],
        [-turn, 0],
      ]
    : [
        [turn, -1],
        [turn, 1],
        [-turn, -1],
        [-turn, 1],
        [0, -1],
        [0, 1],
      ]
  for (const [dx, dy] of dirs) {
    const x = fit(p.x + dx * (p.rx + width / 2 + 21) - width / 2, 6, box.w - width - 6)
    const y = fit(
      p.y + dy * (p.ry + height / 2 + 16) - height / 2,
      box.top - 6,
      box.bottom + 6 - height,
    )
    if (
      occupied.some(
        (a) =>
          a.x < x + width + 5 && a.x + a.w > x - 5 && a.y < y + height + 5 && a.y + a.h > y - 5,
      )
    )
      continue
    const b = { x: fit(p.x, x, x + width), y: fit(p.y, y, y + height) }
    segment(ctx, p, b, color + '86')
    ctx.fillStyle = '#05101ed6'
    ctx.fillRect(x, y, width, height)
    ctx.fillStyle = color
    ctx.fillRect(x, y, 1.5, height)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 3
    ctx.fillText(text, x + 9, y + line * 0.5 + 4, width - 16)
    ctx.font = '500 ' + (size - 1) + 'px ' + font
    ctx.fillStyle = '#d9eaf5'
    ctx.fillText(secondary, x + 9, y + line * 1.5 + 4, width - 16)
    occupied.push({ x, y, w: width, h: height })
    return
  }
}
function fallback(ctx, f, glass = false) {
  const { v, hub, box } = f
  const c = v.project(hub.center)
  ctx.fillStyle = '#020813ad'
  ctx.fillRect(0, 0, box.w, box.h)
  if (glass) return
  const ticks = hub.span > 6 ? 2 : 1
  const spans = f.group.facility ? 16 : 9
  const line = (a, b) => {
    const p = v.project(a),
      q = v.project(b)
    if (p.z > 0 && q.z > 0) segment(ctx, p, q, '#90d8ff17')
  }
  const base = f.group.facility ? hub.p : f.chosen.p
  const at = (x, z) => [base[0] + x * ticks, base[1], base[2] + z * ticks]
  for (let i = -spans; i <= spans; i++) {
    line(at(-spans, i), at(spans, i))
    line(at(i, -spans), at(i, spans))
  }
  if (f.group.facility && c.z > 0) drawScan(ctx, f)
}
function bracket(ctx, p, colour, active, small) {
  ctx.save()
  if (!small) {
    ctx.shadowColor = '#061020'
    ctx.shadowBlur = 5
  }
  const outline = active && p.outline
  const center = outline
    ? { x: (outline.left + outline.right) / 2, y: (outline.top + outline.bottom) / 2 }
    : p
  ctx.translate(center.x, center.y)
  ctx.strokeStyle = colour
  ctx.lineWidth = active ? 1.55 : 1
  const r = p.pad
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    if (active) {
      const x = i % 2 === 0 ? p.rx : p.ry,
        y = i % 2 === 0 ? p.ry : p.rx
      const size = Math.min(16, x * 0.45, y * 0.45)
      ctx.moveTo(x - size, y)
      ctx.lineTo(x, y)
      ctx.lineTo(x, y - size)
    } else {
      ctx.moveTo(r * 0.56, r * 0.44)
      ctx.lineTo(r, 0)
      ctx.lineTo(r * 0.56, -r * 0.44)
    }
    ctx.rotate(Math.PI * 0.5)
  }
  ctx.stroke()
  ctx.restore()
}
export function drawQuay(ctx, f, flat) {
  if (f.mode === 'glass') return glass(ctx, f, flat)
  const { v, box, group, hub, chosen, other, mode } = f
  const small = box.w < 560 || box.h < 450
  const project = (q) => {
    const p = v.project(q.p)
    p.id = q.id
    p.pad = 8
    if (q !== hub && (flat || q === chosen || q === other)) {
      p.outline = hullOutline(q, v, flat)
      const o = p.outline
      p.rx = Math.max(9, (o.right - o.left) * 0.5 + 6)
      p.ry = Math.max(9, (o.bottom - o.top) * 0.5 + 6)
    } else p.rx = p.ry = p.pad
    return p
  }
  const list = group.contacts.map(project)
  const a = list.find((p) => p.id === chosen.id),
    b = other === hub ? project(hub) : list.find((p) => p.id === other.id)
  const occupied = [...list, ...(other === hub ? [b] : [])].map((p) => ({
    x: (p.outline ? (p.outline.left + p.outline.right) * 0.5 : p.x) - p.rx,
    y: (p.outline ? (p.outline.top + p.outline.bottom) * 0.5 : p.y) - p.ry,
    w: 2 * p.rx,
    h: 2 * p.ry,
  }))
  ctx.save()
  ctx.lineWidth = 1
  if (flat) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, box.top - 10, box.w, box.bottom - box.top + 20)
    ctx.clip()
    fallback(ctx, f)
    for (const p of list) {
      const edge = convex(p.outline.pts)
      if (edge.length < 3) continue
      const colour = p.id === f.self ? jade : p.id === b.id ? brass : ice
      ctx.fillStyle = colour + '48'
      ctx.strokeStyle = colour + 'da'
      ctx.beginPath()
      for (const q of edge) ctx.lineTo(q.x, q.y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }
  if (f.ink) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, box.top - 9, box.w, box.bottom - box.top + 18)
    ctx.clip()
    if (f.ink && (mode === 'range' || mode === 'gap')) {
      span(ctx, f, a, b, mode === 'range')
      occupied.push({ x: (a.x + b.x) / 2 - 36, y: (a.y + b.y) / 2 - 13, w: 72, h: 26 })
    }
    for (let i = 0; i < list.length; i++) {
      const p = list[i],
        e = group.contacts[i].e
      if (p.z < 0.01 || p.id === a.id || p.id === b.id) continue
      const tone =
        e.id === f.self
          ? jade
          : e.kind === 'player'
            ? ice
            : e.kind === 'guard'
              ? '#94b4ff'
              : e.kind === 'pirate'
                ? '#ff8c72'
                : '#e6be83'
      p.pad = group.contacts.length > 48 ? 3 : 5
      bracket(ctx, p, tone, false, small)
    }
    if (group.facility && hub === other) {
      arc(ctx, b.x, b.y, 8, brass)
      ctx.fillStyle = brass
      ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3)
    } else if (other !== chosen) bracket(ctx, b, brass, true, small)
    bracket(ctx, a, jade, true, small)
    if (box.bottom - box.top > 165) {
      label(ctx, f, a, chosen.id === f.self ? '本舰' : chosen.e.name, f.caption, jade, occupied)
      if (other !== chosen)
        label(
          ctx,
          f,
          b,
          other === hub ? (hub.gate ? '门心' : '停靠信标') : other.e.name,
          mode === 'ships' || mode === 'gap'
            ? '相距 ' + rangeText(f.distance)
            : '距舰 ' + rangeText(f.distance),
          brass,
          occupied,
        )
    }
    ctx.restore()
  }
  ctx.restore()
  return list
}

// Optical marks are in the sensor plane. One degree always encloses
// exactly one degree at the observer, independently of range and zoom.
function angleText(deg) {
  if (deg >= 1) return deg.toFixed(deg < 10 ? 2 : 1) + '°'
  return deg >= 1 / 60 ? (deg * 60).toFixed(1) + '′' : (deg * 3600).toFixed(1) + '″'
}
function glass(ctx, f, flat) {
  const { v, box: b, group, chosen, hub, other } = f
  const { ox: x, oy: y } = v
  const w = b.right - b.left,
    h = b.bottom - b.top,
    compact = w < 590 || h < 260
  const pins = []
  ctx.save()
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.rect(0, b.top - 8, b.w, h + 16)
  ctx.clip()
  if (flat) fallback(ctx, f, true)
  const detailed = flat && drawScan(ctx, f)
  const on = (p) => p.z > v.near && p.x > 0 && p.x < b.w && p.y > b.top - 8 && p.y < b.bottom + 8
  const list = group.contacts
    .map((q) => ({ q, p: v.project(q.p) }))
    .filter((row) => row.p.z > v.near)
    .sort((a, b) => b.p.z - a.p.z)
  for (const { q, p } of list) {
    if (flat && (!detailed || q !== other)) {
      const pts = hullOutline(q, v, true).pts.filter((r) => r.z > v.near)
      const edge = convex(pts)
      if (edge.length >= 3) {
        ctx.beginPath()
        for (const q of edge) ctx.lineTo(q.x, q.y)
        ctx.closePath()
        ctx.fillStyle = q === other ? '#ffbf6561' : '#83ccff48'
        ctx.strokeStyle = q === other ? brass : '#93caffc2'
        ctx.fill()
        ctx.stroke()
      }
    }
    if (!on(p) || !f.ink || q === other) continue
    pins.push({ ...p, id: q.id })
    if (p.k * q.length > 21) continue
    bracket(ctx, { ...p, pad: 5 }, q.id === f.self ? jade : ice + 'a3', false, compact)
  }
  if (!f.ink) {
    ctx.restore()
    return pins
  }
  const center = v.project(v.center)
  const instrument = v.project(hub.p)
  ctx.shadowColor = '#010713'
  ctx.shadowBlur = 4
  if (on(instrument) && (!hub.gate || other !== hub)) {
    pins.push({ ...instrument, id: hub.id })
    if (Math.hypot(instrument.x - x, instrument.y - y) > 12) {
      arc(ctx, instrument.x, instrument.y, 6, brass)
      ctx.fillStyle = brass
      ctx.fillRect(instrument.x - 1.1, instrument.y - 1.1, 2.2, 2.2)
      if (other === hub && h > 160 && instrument.y > b.top + 37 && instrument.y < b.bottom - 37) {
        ctx.textAlign = instrument.x < b.w * 0.5 ? 'left' : 'right'
        ctx.textBaseline = 'middle'
        ctx.font = '12px ' + font
        const loc = instrument.x + (instrument.x < b.w * 0.5 ? 12 : -12)
        ctx.lineWidth = 3
        ctx.lineJoin = 'round'
        ctx.strokeStyle = '#071524cb'
        ctx.strokeText('停靠信标', loc, instrument.y)
        ctx.fillText('停靠信标', loc, instrument.y)
      }
    }
  }
  if (f.panned && on(center)) arc(ctx, center.x, center.y, 6, jade)
  // Four interrupted centre lines leave the actual object visible at unity.
  ctx.save()
  ctx.translate(x, y)
  for (let i = 0; i < 4; i++) {
    const lim = i % 2 ? h / 2 : w / 2
    segment(ctx, { x: 9, y: 0 }, { x: Math.min(19, lim), y: 0 }, '#d3f8ffda', 1.3)
    segment(ctx, { x: 30, y: 0 }, { x: lim * 0.82, y: 0 }, '#bde9f82c')
    ctx.rotate(Math.PI * 0.5)
  }
  ctx.restore()
  const pitch = Math.min(h * 0.24, w * 0.126, 100)
  const step =
    [
      1 / 3600,
      2 / 3600,
      5 / 3600,
      10 / 3600,
      20 / 3600,
      30 / 3600,
      1 / 60,
      2 / 60,
      5 / 60,
      10 / 60,
      15 / 60,
      30 / 60,
      1,
      2,
      5,
      10,
      15,
      30,
      45,
    ]
      .filter((a) => Math.tan((a * Math.PI) / 180) * v.focal <= pitch)
      .pop() || 1 / 3600
  const spacing = (step * Math.PI) / 180
  if (w > 255 && h > 100)
    for (let sign of [-1, 1]) {
      for (let i = 1; i < 128 && spacing * i * 0.2 < 1.5; i++) {
        const dx = Math.tan(spacing * i * 0.2) * v.focal
        if (dx > w * 0.388) break
        if (dx < 26) continue
        const l = i % 5 === 0 ? 5 : 2.5
        segment(
          ctx,
          { x: x + sign * dx, y: y - l },
          { x: x + sign * dx, y: y + l },
          i % 5 ? '#b9e8f447' : '#b9e8f4ab',
        )
      }
    }
  function text(s, l, t, tone = ice, align = 'left', max = w / 2 - 4) {
    ctx.textAlign = align
    ctx.font = (compact ? '550 11px ' : '550 13px ') + font
    ctx.textBaseline = 'middle'
    const n = Math.min(max, ctx.measureText(s).width)
    const edge = align === 'right' ? l + 7 : l - 7
    const end = align === 'right' ? edge - n - 44 : edge + n + 44
    const shade = ctx.createLinearGradient(edge, t, end, t)
    shade.addColorStop(0, '#02101cdc')
    shade.addColorStop(n / (n + 44), '#04111cbf')
    shade.addColorStop(1, '#04111c00')
    ctx.fillStyle = shade
    ctx.fillRect(edge, t - 10, end - edge, 20)
    ctx.fillStyle = tone
    ctx.fillText(s, l, t, max)
  }
  const unit = v.zoom.toFixed(v.zoom < 10 ? 2 : 1) + '×'
  const which = f.panned ? '自由' : f.auto ? '跟踪' : v.zoom === 1 ? '原视角' : '定倍'
  const tone = f.auto ? jade : brass
  text(which + '  ' + unit, b.left, b.top + 7, tone)
  text('横向视场  ' + angleText(v.sensor), b.right, b.top + 7, ice, 'right')
  if (h > 112) {
    const dock = other === hub && !hub.gate
    const origin = chosen.id === f.self ? '本舰' : chosen.e.name
    const data = dock
      ? '站心 ' + rangeText(v.d)
      : other === hub
        ? '门心 ' + rangeText(v.d)
        : '舰心 ' + rangeText(v.d)
    text(origin + '  ›  ' + data, b.left, b.bottom - 6, brass)
    const angle =
      v.width != null ? '视角宽高  ' + angleText(v.width) + ' × ' + angleText(v.height) : null
    const right = v.limited
      ? '近距 · 局部视野'
      : angle && w >= 550
        ? angle
        : '大格  ' + angleText(step)
    text(right, b.right, b.bottom - 6, v.limited ? brass : ice, 'right')
    if (!compact && h > 240 && w >= 550 && angle && !v.limited)
      text('大格  ' + angleText(step), b.right, b.top + 29, '#acc5d9', 'right')
  }
  ctx.restore()
  return pins
}
