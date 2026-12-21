// Orthographic formation sight. Geometry is in km. Drag and zoom affect
// only this instrument, including while the main view is in flight.
import { distance, delta } from './orbitalframe.js'
const TAU = 2 * Math.PI
const number = (n) => String(n + 1).padStart(2, '0')
const km = (x) =>
  x === 0 ? '0 m' : Math.abs(x) < 1 ? Math.round(x * 1000) + ' m' : Number(x.toFixed(2)) + ' km'
const pale = '#a4c5d6',
  teal = '#89f6ef',
  amber = '#ffd494'
const aim = (yaw, pitch) => {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.cos(pitch),
    v = Math.sin(pitch)
  return ([x, y, z]) => [x * c - z * s, (x * s + z * c) * v - y * u, (x * s + z * c) * u + y * v]
}
function grid(points, w, h, angle, elevation) {
  const turn = aim(angle, elevation)
  const coords = points.map((d) => turn(d.at))
  const bounds = [0, 1].map((j) => {
    const xs = coords.map((v) => v[j])
    return [Math.min(...xs), Math.max(...xs)]
  })
  const unit = Math.min(...bounds.map(([a, b], i) => ((i ? h : w) - (i ? 84 : 88)) / Math.max(0.8, b - a)))
  const scale = Math.max(0.1, unit)
  const center = bounds.map(([lo, hi]) => (lo + hi) * 0.5)
  let gap = 80
  for (const [i, p] of coords.entries()) {
    for (let j = 0; j < i; j++) {
      gap = Math.min(gap, scale * Math.hypot(p[0] - coords[j][0], p[1] - coords[j][1]))
    }
  }
  return { turn, scale, center, gap }
}
function bestView(points, w, h, shape) {
  const y = shape === 3 ? 0.24 : shape === 4 ? 0.23 : -0.42
  const p = shape === 3 ? 0.26 : shape === 1 || shape === 5 ? 0.46 : 0.76
  let best = -Infinity,
    view
  for (const off of [0, 0.34, -0.4, 0.77, -0.78, 1.65, -1.43]) {
    for (const elev of [0, 0.27, -0.18]) {
      const g = grid(points, w, h, y + off, p + elev)
      const score =
        Math.min(g.gap, 46) + Math.min(g.scale, 80) * 0.06 - 7 * Math.abs(off) - 9 * Math.abs(elev)
      if (score > best) {
        best = score
        view = [y + off, p + elev]
      }
    }
  }
  return view
}
function neat(x) {
  const k = 10 ** Math.floor(Math.log10(x))
  return [1, 2, 5, 10].find((n) => n * k >= x) * k
}
function paint(el) {
  const { model, canvas } = el
  if (!model) return
  const { points, plan } = model
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!points.length || w < 100 || h < 110) return
  const ratio = Math.min(2, devicePixelRatio || 1)
  const W = Math.round(w * ratio),
    H = Math.round(h * ratio)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.lineJoin = 'round'
  const [yaw, pitch] = el.angle || bestView(points, w, h, plan.shape)
  el.view = [yaw, pitch]
  const g = grid(points, w, h, yaw, pitch)
  const focus = points.find((p) => p.i === el.selected) || points.find((p) => p.self) || points[0]
  const scale = g.scale * el.zoom
  const project = (p) => {
    const [x, y, z] = g.turn(p)
    return [w / 2 + (x - g.center[0]) * scale + el.pan[0], h / 2 + (y - g.center[1]) * scale + el.pan[1], z]
  }
  const [cx, cy] = project([0, 0, 0])
  function line(ns, color, thick = 1) {
    ctx.beginPath()
    for (const [x, y] of ns) ctx.lineTo(x, y)
    ctx.strokeStyle = color
    ctx.lineWidth = thick
    ctx.stroke()
  }
  const world = (ns, ...rest) => line(ns.map(project), ...rest)
  const text = (value, x, y, color = pale, align = 'left') => {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.font = '11px ui-monospace, Menlo, monospace'
    ctx.fillText(value, x, y)
  }
  const ring = (x, y, r, color, fill = false) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    if (fill) {
      ctx.fillStyle = color
      ctx.fill()
    } else {
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  const loop = (r, fn, color) =>
    world(
      Array.from({ length: 81 }, (_, i) => {
        const a = (TAU * i) / 80
        return fn(Math.cos(a) * r, Math.sin(a) * r)
      }),
      color,
    )
  const max = Math.max(0.3, ...points.map((p) => distance(p.at)))
  const tick = neat(32 / scale)
  const span = tick * Math.ceil(Math.max(4, Math.min(45, (max * 1.6) / tick)))
  const plane = plan.shape === 3 ? (a, b) => [a, b, 0] : (a, b) => [a, 0, b]
  for (let j = -Math.round(span / tick); j <= Math.round(span / tick); j++) {
    const color = j === 0 ? '#80d7ee60' : j % 5 === 0 ? '#68d9f72a' : '#8fdcf616'
    const k = j * tick
    world([plane(k, -span), plane(k, span)], color)
    world([plane(-span, k), plane(span, k)], color)
  }
  // Range rings, hull of the sphere or the nominal formation perimeter.
  if (plan.shape === 1) {
    loop(plan.size / 2, (x, y) => [x, y, 0], '#75d0e74a')
    loop(plan.size / 2, (y, z) => [0, y, z], '#75d0e74a')
    loop(plan.size / 2, plane, '#9de8fc8c')
  } else if (plan.shape === 2 || plan.shape === 3) {
    const r = plan.size / 2
    world([plane(-r, -r), plane(r, -r), plane(r, r), plane(-r, r), plane(-r, -r)], '#93effc66')
  } else if (plan.shape === 4) {
    for (const sign of [1, -1]) {
      world(
        [
          [0, 0, 0],
          [sign * 5 * Math.max(plan.gap / 2, plan.size / 10), 0, 5 * Math.max(plan.gap, plan.size * 0.065)],
        ],
        '#a6f2ff8c',
        1.5,
      )
    }
  } else {
    for (const k of [1, 2, 3]) loop(max * 0.4 * k, plane, '#9de8fc4c')
  }
  const objects = points.map((d) => ({ ...d, p: project(d.at) })).sort((a, b) => a.p[2] - b.p[2])
  ctx.setLineDash([3, 4])
  for (const {
    at: [x, y, z],
    p,
  } of objects) {
    if (!y || plan.shape === 3) continue
    const foot = project([x, 0, z])
    line([p, foot], '#8cdff471')
    ring(foot[0], foot[1], 2, '#9fdff3a6', true)
  }
  ctx.setLineDash([])
  if (focus.i) line([[cx, cy], project(focus.at)], '#f6d498a8')
  const active = objects.find((p) => p.i === focus.i)
  // The origin of the ruler is the commander. The numeral is the immutable
  // seat index, not the drawing order along the camera axis.
  el.hits = objects
  const all = [...objects.filter((d) => d !== active), active]
  const arrow = g.turn([0, 0, -1])
  const rotation = Math.hypot(arrow[0], arrow[1]) < 0.01 ? 0 : Math.atan2(arrow[0], -arrow[1])
  for (const d of all) {
    const [x, y] = d.p
    const picked = d === active
    const color = d.far
      ? '#ffac8f'
      : !d.i
        ? amber
        : d.self
          ? teal
          : d.vacant
            ? '#94cbe5'
            : d.ready
              ? '#b5fff2'
              : '#beddfb'
    ctx.save()
    ctx.translate(x, y)
    if (picked || d.self) {
      ring(0, 0, 13, color + '29', true)
      if (d.self) ring(0, 0, 12, color + 'bc')
      if (picked) {
        for (const t of [0, 1, 2, 3]) {
          ctx.rotate(Math.PI / 2)
          line(
            [
              [-14, -8],
              [-14, -14],
              [-8, -14],
            ],
            color,
            1.4,
          )
        }
      }
    }
    ctx.save()
    ctx.rotate(rotation)
    const r = (!d.i ? 10 : 7) * (picked ? 1.12 : 1)
    ctx.shadowColor = color
    ctx.shadowBlur = d.vacant ? 3 : 9
    ctx.beginPath()
    ctx.moveTo(0, -r)
    for (const [a, b] of [
      [0.82, 0.82],
      [0, 0.4],
      [-0.82, 0.82],
      [0, -1],
    ])
      ctx.lineTo(a * r, b * r)
    ctx.fillStyle = d.pending ? '#11232d' : color
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.strokeStyle = d.pending ? teal : '#041625'
    ctx.lineWidth = 1.25
    ctx.stroke()
    ctx.restore()
    const room = !objects.some(
      (o) => o.i !== d.i && o.p[0] - x > 0 && o.p[0] - x < 39 && Math.abs(o.p[1] - y) < 23,
    )
    if (picked || !d.i || (room && g.gap * el.zoom > 21)) {
      const label = number(d.i)
      const left = x > w - 42 || !room
      const a = left ? -35 : 17
      ctx.fillStyle = '#061420d9'
      ctx.fillRect(a - 1, -15, 17, 14)
      text(label, a + 1, -4, color)
    }
    ctx.restore()
  }
  const bar = neat(38 / scale),
    width = bar * scale
  line(
    [
      [14, h - 16],
      [14, h - 11],
      [14 + width, h - 11],
      [14 + width, h - 16],
    ],
    pale,
  )
  text(km(bar), 14, h - 22)
  text(
    (el.zoom === 1 ? '' : el.zoom.toFixed(1) + '×  ') + (w >= 370 ? '拖动旋转 · 滚轮缩放' : '拖动旋转'),
    w - 13,
    h - 12,
    '#9cb9c8',
    'right',
  )
  // Use textContent for pilot names. The selected position can be browsed
  // even when two ships overlap in a face-on projection.
  const [x, y, z] = focus.at
  const label = el.root.querySelector('.wp-name')
  label.textContent =
    number(focus.i) +
    '  ' +
    (focus.name || '阵位') +
    (focus.self ? ' · 我' : '') +
    (focus.i === 0 ? ' · 领航' : focus.pending ? ' · 待确认' : '')
  label.title = label.textContent
  const off = (n, a, b) => (Math.abs(n) < 0.0005 ? '' : (n > 0 ? a : b) + km(Math.abs(n)))
  const values = [off(x, '右', '左'), off(y, '上', '下'), off(z, '后', '前')].filter(Boolean)
  const detail = el.root.querySelector('.wp-bearing')
  detail.textContent = focus.i ? values.join('　') + '　·　距领航 ' + km(distance(focus.at)) : '领航舰为原点'
  detail.title = detail.textContent
  for (const btn of el.root.querySelectorAll('[data-wp-view]'))
    btn.setAttribute('aria-pressed', String(btn.dataset.wpView === el.mode))
}
function install(root) {
  const canvas = root.querySelector('canvas')
  const el = { root, canvas, mode: 'free', angle: null, pan: [0, 0], zoom: 1, hits: [], model: null }
  let drag = null
  const reset = (mode) => {
    el.mode = mode
    el.angle = mode === 'over' ? [0, Math.PI / 2] : mode === 'front' ? [0, 0] : null
    el.pan = [0, 0]
    el.zoom = 1
    paint(el)
  }
  const next = (step) => {
    const points = el.model.points
    const i = Math.max(
      0,
      points.findIndex((p) => p.i === el.selected),
    )
    el.selected = points[(i + step + points.length) % points.length].i
    paint(el)
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (b?.dataset.wpView) reset(b.dataset.wpView)
    if (b?.dataset.wpStep) next(Number(b.dataset.wpStep))
  })
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0) return
    e.stopPropagation()
    canvas.setPointerCapture(e.pointerId)
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      angle: el.view,
      pan: el.pan,
      shift: e.shiftKey,
      moved: false,
    }
  }
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) < 3 && !drag.moved) return
    drag.moved = true
    if (drag.shift) el.pan = [drag.pan[0] + dx, drag.pan[1] + dy]
    else {
      el.mode = 'free'
      el.angle = [drag.angle[0] + dx * 0.011, Math.max(-1.48, Math.min(1.56, drag.angle[1] - dy * 0.011))]
    }
    paint(el)
  }
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    if (!drag.moved) {
      const box = canvas.getBoundingClientRect()
      const dist = (d) => Math.hypot(e.clientX - box.left - d.p[0], e.clientY - box.top - d.p[1])
      const hit = [...el.hits].sort((a, b) => dist(a) - dist(b))[0]
      if (hit && dist(hit) < 21) {
        el.selected = hit.i
        paint(el)
      }
    }
    drag = null
  }
  canvas.onlostpointercapture = () => (drag = null)
  canvas.ondblclick = () => reset('free')
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      e.stopPropagation()
      const box = canvas.getBoundingClientRect()
      const k = Math.max(0.55, Math.min(8, el.zoom * Math.exp(-0.002 * e.deltaY))) / el.zoom
      el.zoom *= k
      el.pan = [e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2].map(
        (x, i) => x - (x - el.pan[i]) * k,
      )
      paint(el)
    },
    { passive: false },
  )
  canvas.onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === 'Home') reset('free')
    else next(e.key === 'ArrowRight' ? 1 : -1)
  }
  return el
}
const plots = new WeakMap()
export function updateWingPlot(root, model) {
  const el = plots.get(root) || install(root)
  plots.set(root, el)
  const key = JSON.stringify([model, root.clientWidth, root.clientHeight, devicePixelRatio])
  if (el.key === key) return
  el.key = key
  if (el.model?.id !== model.id) {
    el.zoom = 1
    el.angle = null
    el.mode = 'free'
    el.pan = [0, 0]
    el.selected = model.points.find((p) => p.self)?.i || 0
  }
  el.model = model
  if (!model.points.some((d) => d.i === el.selected)) el.selected = model.points[0]?.i || 0
  paint(el)
}
