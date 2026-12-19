// Oblique projected range and sky bearing are two views of one sample.
// Use the same linear scale for all orbit coordinates. A compressed
// or schematic star chart would change which way the beam should aim.
import { environment } from './regions.js'
import { dot, scale, observer, delta, sum } from './orbitalframe.js'
import { probeCone, bearingOf } from './beam.js'
import {
  disc,
  line,
  label,
  sky,
  plate,
  light,
  gold,
  frost,
  crosshair,
  reticle,
  fonts,
} from './skycontrol.js'
import { KM_AU, separation } from './astrometry.js'
const tau = Math.PI * 2
const white = '#dae9f9',
  blue = '#82bde7',
  pink = '#ed99c6',
  grey = '#94acc1'
const radians = Math.PI / 180
const ring = (n, fn) => Array.from({ length: n }, (_, i) => fn((tau * i) / n))
export function beamView(beam) {
  const { yaw } = bearingOf(beam.n)
  return { turn: (90 - (yaw ?? 45)) * radians - 0.53, tilt: 0.82, zoom: 1 }
}
export function volumeBox(w, h, beam, view, target) {
  const frame = observer(view.turn, view.tilt)
  const margin = w < 500 ? 16 : 28
  const padY = h < 280 ? 32 : 41
  const R = beam.rangeKm
  const coneExtent =
    beam.angle === 3600
      ? 1
      : Math.sin(
          Math.min(
            Math.PI / 2,
            Math.asin(Math.min(1, Math.abs(dot(beam.n, frame.down)))) + beam.angle * 0.05 * radians,
          ),
        )
  const r = Math.min(
    (w - margin * 2) * 0.47,
    ((h - 2 * padY) * 0.5) / Math.max(0.66, Math.cos(view.tilt), coneExtent),
  )
  let k = r / R
  const ox = w * 0.5,
    oy = h * 0.5
  const position = (d) => {
    const f = frame.project(d)
    return { x: ox + k * f[0], y: oy + k * f[1], z: f[2] * k }
  }
  if (target) {
    const v = frame.project(target.d)
    k = Math.min(
      k,
      (w / 2 - margin) / Math.max(Math.abs(v[0]), 1),
      (h / 2 - padY) / Math.max(Math.abs(v[1]), 1),
    )
  }
  k *= view.zoom
  return { ox, oy, k, frame, position, r: k * R }
}
// When following a fold keep the camera attached to the chord, not the
// receiver. The antenna and range ring travel together across the field.
// Drag and zoom still work in the same projection as a stationary scan.
export function passageBox(w, h, beam, view, pass) {
  const frame = observer(view.turn, view.tilt)
  const [a, b] = pass.ends.map((e) => e.point)
  const center = scale(sum(a, b), 0.5)
  const [dx, dy] = frame.project(delta(b, a))
  const breadth = Math.max(0.001, beam.rangeKm * 2)
  const k =
    view.zoom *
    Math.min(
      (w - (w < 480 ? 30 : 66)) / (Math.abs(dx) + breadth),
      (h - (h < 260 ? 60 : 86)) / (Math.abs(dy) + breadth),
    )
  const [u, v] = frame.project(delta(beam.eye, center))
  // Preserve focus on the ship when zooming towards a close reading.
  const alpha = Math.min(1, 1 / view.zoom)
  const ox = w * 0.5 + k * u * alpha,
    oy = h * 0.5 + k * v * alpha
  const position = (d) => {
    const [x, y, z] = frame.project(d)
    return { x: ox + x * k, y: oy + y * k, z: z * k }
  }
  return { ox, oy, k, r: k * beam.rangeKm, frame, position, flight: true }
}
function tracePass(c, frame, beam, pass, w, h) {
  const place = (q) => frame.position(delta(q, beam.eye))
  const [a, b] = pass.ends.map((e) => place(e.point))
  const { ox, oy } = frame
  c.save()
  c.beginPath()
  c.rect(0, 23, w, h - 48)
  c.clip()
  c.setLineDash([4, 5])
  line(c, a.x, a.y, b.x, b.y, '#ffd9799c', 1.4)
  c.setLineDash([])
  line(c, a.x, a.y, ox, oy, '#83fcf4ad', 1.6)
  for (const q of pass.rows) {
    const t = place(q.data.eye)
    if (Math.hypot(t.x - ox, t.y - oy) < 8) continue
    disc(c, t.x, t.y, 3.4, '#04111e')
    disc(c, t.x, t.y, 2, q.ends.some((e) => e.heard) ? frost : '#a0bfd8')
  }
  for (const [i, pt] of [a, b].entries()) {
    const shade = i ? gold : frost
    if (pt.x < -36 || pt.x > w + 36 || pt.y < 0 || pt.y > h) continue
    light(c, pt.x, pt.y, 28, shade, 0.28)
    disc(c, pt.x, pt.y, 13, shade + '9e', 1.1)
    if (pass.ends[i].hidden) reticle(c, pt.x, pt.y, 6, shade, 0)
  }
  c.restore()
}
export function angularBox(w, h, beam, view) {
  const radius = Math.min(w - 46, h - 70) * 0.5
  const limit = Math.min(180, Math.max(2, beam.angle * 0.063) / view.zoom)
  const k = radius / limit
  const ox = w * 0.5,
    oy = h * 0.5
  const position = (d) => {
    const x = dot(d, beam.right),
      y = -dot(d, beam.up),
      z = dot(d, beam.n)
    const flat = Math.hypot(x, y)
    const r = (k * Math.atan2(flat, z)) / radians
    return {
      x: ox + (flat ? (r * x) / flat : z < 0 ? r : 0),
      y: oy + (flat ? (r * y) / flat : 0),
      z,
    }
  }
  return { position, ox, oy, r: k * beam.angle * 0.05, k, radius, limit }
}

function path(c, arr, stroke, weight = 1, fill = null, loop = true) {
  if (!arr.length) return
  c.beginPath()
  for (const p of arr) c.lineTo(p.x, p.y)
  if (loop) c.closePath()
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = weight
    c.stroke()
  }
}
function grid(c, box, beam, w, h) {
  const { position, ox, oy, k, r } = box
  const R = beam.rangeKm
  const p = (angle, rad = R, z = 0) => position([Math.sin(angle) * rad, -Math.cos(angle) * rad, z])
  c.save()
  for (let i = 0; i < 24; i++) {
    const d = p((i * tau) / 24)
    line(c, ox, oy, d.x, d.y, i % 6 ? '#88d1f818' : '#98c9e54d')
  }
  for (let i = 1; i <= 4; i++) {
    path(
      c,
      ring(120, (t) => p(t, (R * i) / 4)),
      i === 4 ? '#82dbe577' : '#82c8e02b',
      i === 4 ? 1.2 : 0.8,
      i === 4 ? '#35678211' : null,
    )
  }
  for (let i = 0; i < 180; i++) {
    const a = (tau * i) / 180,
      v = p(a),
      q = p(a, R - (i % 5 ? 3 : 6) / k)
    line(c, v.x, v.y, q.x, q.y, i % 5 ? '#92c7e256' : '#9dc4df9c')
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8,
      q = p(a, R + 13 / k)
    if (q.x < 12 || q.x > w - 12 || q.y < 18 || q.y > h - 19) continue
    label(
      c,
      i % 2 ? i * 45 + '°' : ['北', '东', '南', '西'][i / 2],
      q.x,
      q.y,
      i % 2 ? grey : blue,
      10,
      500,
      'center',
    )
  }
  const top = position([0, 0, R]),
    base = position([0, 0, -R])
  c.setLineDash([2, 5])
  line(c, top.x, top.y, base.x, base.y, '#78a7dc4c')
  c.restore()
  if (r > 60 && w > 410) {
    for (let i = 1; i <= 4; i++) {
      const m = (R * i) / 4,
        v = p(2.36, m)
      const t = separation(m / KM_AU)
      if (v.x > 40 && v.x < w - 40 && v.y > 24 && v.y < h - 24 && r > t.length * 24)
        label(c, t, v.x, v.y + 5, '#8aadc280', 10, 400, 'center')
    }
  }
}

function cone(c, beam, box, phase) {
  const { ox, oy, position, r } = box
  const a = beam.angle * 0.05 * radians
  const R = beam.rangeKm
  if (beam.angle === 3600) {
    const glow = c.createRadialGradient(ox, oy, 0, ox, oy, r)
    glow.addColorStop(0, '#00718404')
    glow.addColorStop(0.87, '#0095ae1a')
    glow.addColorStop(1, '#469ccc30')
    disc(c, ox, oy, r, glow)
    disc(c, ox, oy, r, '#8dcadb73', 1)
    for (let k = 0; k < 6; k++)
      path(
        c,
        ring(88, (t) =>
          position([
            R * Math.cos((k * tau) / 12) * Math.cos(t),
            R * Math.sin((k * tau) / 12) * Math.cos(t),
            R * Math.sin(t),
          ]),
        ),
        '#78bbd52d',
        0.7,
      )
    for (const u of [-0.72, -0.4, 0.4, 0.72]) {
      const d = R * Math.sqrt(1 - u * u)
      path(
        c,
        ring(88, (t) => position([d * Math.sin(t), d * Math.cos(t), u * R])),
        '#78bbd533',
        0.7,
      )
    }
    if (phase > 0 && phase < 1) disc(c, ox, oy, r * phase, '#84e1efb0', 1.3)
    return
  }
  const at = (t, z = R, angle = a) => position(scale(probeCone(beam, angle, t), z))
  const mouth = ring(104, (t) => at(t))
  const axis = position(scale(beam.n, R))
  const layer = c.createRadialGradient(ox, oy, 0, ox, oy, r)
  layer.addColorStop(0, '#9df8ff0f')
  layer.addColorStop(0.32, '#31bce11c')
  layer.addColorStop(0.86, '#5fcfff16')
  layer.addColorStop(1, '#77faff3f')
  for (let i = 0; i < mouth.length; i++) {
    const p = mouth[i],
      q = mouth[(i + 1) % mouth.length]
    path(c, [{ x: ox, y: oy }, p, q], null, 0, layer)
    if (i % 13 === 0) line(c, ox, oy, p.x, p.y, '#8fdcf569', 0.8)
  }
  for (let i = 1; i < 6; i++)
    path(
      c,
      ring(76, (t) => at(t, (R * i) / 6)),
      '#99ecef35',
      0.7,
    )
  path(c, mouth, '#91fcffb8', 1.15, '#93eaff15')
  for (let i = 0; i < 4; i++)
    path(
      c,
      Array.from({ length: 35 }, (_, j) => at((tau * i) / 8, R, a * (j / 17 - 1))),
      '#83dbf582',
      0.75,
      null,
      false,
    )
  if (phase > 0 && phase < 1) {
    path(
      c,
      ring(98, (t) => at(t, R * phase)),
      '#c8ffff',
      1.35,
      '#75edff36',
    )
    const q = position(scale(beam.n, R * phase))
    light(c, q.x, q.y, 21, '#75ecf5', 0.4)
  }
  c.save()
  c.setLineDash([5, 4])
  line(c, ox, oy, axis.x, axis.y, '#c1f9ffb8', 1.05)
  c.restore()
  crosshair(c, axis.x, axis.y, 4, '#8bd8de')
}
function angles(c, box, w, h, phase) {
  const { ox, oy, r, k, radius } = box
  const step =
    box.limit > 90
      ? 30
      : box.limit > 45
        ? 15
        : box.limit > 25
          ? 10
          : box.limit > 12
            ? 5
            : box.limit > 5
              ? 2
              : box.limit > 2
                ? 1
                : 0.5
  const extended = Math.hypot(w / 2, h / 2)
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12
    line(
      c,
      ox,
      oy,
      ox + extended * Math.cos(a),
      oy + extended * Math.sin(a),
      i % 3 ? '#aacffa1f' : '#aecff14f',
    )
  }
  for (let i = step; i * k <= extended && i <= 180; i += step) {
    disc(c, ox, oy, i * k, '#8db0ca3b', 0.8)
    if (i * k < h / 2 - 23) label(c, i + '°', ox + 5, oy - i * k + 7, grey, 10)
  }
  for (let i = 0; i < 120; i++) {
    const a = (tau * i) / 120,
      dx = Math.cos(a),
      dy = Math.sin(a),
      inner = radius - (i % 5 ? 3 : 7)
    line(c, ox + inner * dx, oy + inner * dy, ox + radius * dx, oy + radius * dy, '#a3c7e4a4')
  }
  disc(c, ox, oy, r, '#70effb18')
  disc(c, ox, oy, r, '#75ebf39e', 1.1)
  if (phase > 0 && phase < 1) disc(c, ox, oy, phase * r, '#b1fcffc4', 1)
  reticle(c, ox, oy, 9, '#80d6e6')
}
function symbol(c, x, y, kind, color, small) {
  const r = small ? 3 : 5
  c.save()
  c.translate(x, y)
  c.strokeStyle = color
  c.fillStyle = '#051120'
  c.lineWidth = 1.35
  if (kind === 'station') {
    c.fillRect(-r, -r, r * 2, r * 2)
    c.strokeRect(-r, -r, r * 2, r * 2)
    disc(c, 0, 0, r * 0.4, color)
  } else if (kind === 'gate') {
    disc(c, 0, 0, r + 1, '#030c14')
    disc(c, 0, 0, r + 1, color, 1.5)
    for (const x of [-1, 1]) line(c, x * (r - 2), 0, x * (r + 3), 0, color, 1.4)
  } else if (kind === 'trader') {
    path(
      c,
      [
        { x: 0, y: -6 },
        { x: 4, y: 4 },
        { x: 0, y: 2 },
        { x: -4, y: 4 },
      ],
      color,
      1.25,
      '#102032',
    )
  } else {
    disc(c, 0, 0, small ? 1.8 : 2.75, color)
    if (!small) disc(c, 0, 0, 5, color + '85', 0.8)
  }
  c.restore()
}
function note(c, p, tone, w, h, taken, dense) {
  const { x, y, i, title } = p
  if (!title) return
  const brief = dense ? 11 : 12
  c.font = '500 ' + brief + 'px ' + fonts
  const dx = Math.ceil(c.measureText(title).width) + 12
  const left = x > w * 0.64
  const top = y > h - 62
  for (const [sx, sy] of [
    [1, -1],
    [1, 1],
    [-1, -1],
    [-1, 1],
    [1, -2],
    [1, 2],
    [-1, -2],
    [-1, 2],
  ]) {
    const side = left ? -sx : sx,
      offset = top ? -Math.abs(sy) : sy
    const u = x + (side < 0 ? -dx - 15 : 15),
      v = y + offset * 21 - 9
    if (u < 5 || v < 26 || u + dx > w - 4 || v + 18 > h - 25) continue
    if (taken.some((b) => b[0] < u + dx + 4 && u < b[2] + 4 && b[1] < v + 21 && v < b[3] + 4))
      continue
    const edge = side > 0 ? u : u + dx
    line(c, x, y, edge, v + 9, tone + '75')
    c.fillStyle = i < 0 ? '#160f1eda' : '#020d19c9'
    c.fillRect(u, v, dx, 18)
    c.fillStyle = tone
    c.fillRect(edge - 1, v + 2, 1.5, 14)
    label(c, title, u + 6, v + 9, tone, brief, 500)
    taken.push([u, v, u + dx, v + 18])
    p.rect = [u, v, u + dx, v + 18]
    return
  }
}

function guide(c, box, beam, target, w, h, angular) {
  const { ox, oy, k, position } = box
  const dense = w < 490
  const name = angular ? '沿轴 · 等角距' : box.flight ? '沿程 · 等比例' : '轨道 · 等比例'
  const away = target && !target.inside
  const { yaw, pitch } = bearingOf(beam.n)
  const tilt = (pitch > 0 ? '+' : '') + pitch.toFixed(1) + '°'
  const direction =
    (yaw == null ? '' : (dense ? '' : '方位 ') + yaw.toFixed(1) + '°　') +
    (dense ? '' : '仰角 ') +
    tilt
  c.fillStyle = '#040e18c9'
  c.fillRect(0, 0, w, 23)
  c.fillRect(0, h - 25, w, 25)
  label(c, name, 12, 12, grey, 11, 500)
  label(c, direction, w - 11, 12, white, 11, 500, 'right')
  const initial = 44 / k
  const base = Math.pow(10, Math.floor(Math.log10(initial)))
  const step = [1, 2, 5, 10].find((n) => n * base >= initial) * base
  const size = step * k
  const y = h - 12
  line(c, 12, y, 12 + size, y, grey)
  for (const x of [12, 12 + size]) line(c, x, y - 3, x, y + 3, grey)
  const unit = angular ? +step.toPrecision(2) + '°' : separation(step / KM_AU)
  label(c, unit, 18 + size, y, grey, 10.5)
  const angle = beam.angle === 3600 ? '全向' : beam.angle / 10 + '°'
  const state = away
    ? '超出 ' + separation((target.km - beam.rangeKm) / KM_AU)
    : angular
      ? '张角 ' + angle
      : '范围 ' + separation(beam.rangeKm / KM_AU)
  label(c, state, w - 12, y, away ? '#efb78d' : frost, 11, 550, 'right')
  if (!angular) {
    light(c, ox, oy, 27, '#8bf9ff', 0.6)
    const arrow = position(scale(beam.n, beam.rangeKm))
    c.save()
    c.translate(ox, oy)
    c.rotate(Math.atan2(arrow.y - oy, arrow.x - ox))
    path(
      c,
      [
        { x: 9, y: 0 },
        { x: -6, y: 5 },
        { x: -3, y: 0 },
        { x: -6, y: -5 },
      ],
      white,
      1,
      '#73dfe8',
    )
    c.restore()
    disc(c, ox, oy, 11, '#91d7dd8c', 1)
  }
}
export function diagram(canvas, model, phase, redraw, pass = null) {
  const { beam, sites, view, aim, shown, focus, live, hover } = model
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(2, devicePixelRatio)
  if (w < 120 || h < 130) return []
  const c = canvas.getContext('2d', { alpha: false })
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr)
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  sky(c, w, h, plate(environment(model.id).sky, redraw), 0.21)
  const chosen = sites.find((x) => x.i === focus)
  const angular = view.mode === 'axial'
  const box = angular
    ? angularBox(w, h, beam, view)
    : pass
      ? passageBox(w, h, beam, view, pass)
      : volumeBox(w, h, beam, view, chosen)
  const { position, ox, oy } = box
  if (angular) angles(c, box, w, h, phase)
  else {
    grid(c, box, beam, w, h)
    cone(c, beam, box, phase)
    if (pass) tracePass(c, box, beam, pass, w, h)
  }
  const taken = [[ox - 13, oy - 13, ox + 13, oy + 13]]
  const rows = sites.map((q) => {
    const p = position(q.d)
    const up = q.i === hover || q.i === focus || (pass && (q.i === pass.from || q.i === pass.to))
    const hit = live && shown?.has(q.i)
    const shade =
      q.i === aim ? gold : !q.inside ? '#7c879a' : hit ? frost : q.active ? '#92bbda' : '#7287a0'
    const priority =
      (pass && (q.i === pass.from || q.i === pass.to) ? 360 : 0) +
      (up ? 128 : 0) +
      (q.i === aim ? 100 : 0) +
      (hit ? 32 : 0) +
      (q.kind === 'gate' ? 16 : q.kind === 'station' ? 10 : 1)
    return { ...q, ...p, shade, priority, up, hit }
  })
  if (live) {
    for (const tr of model.traffic) {
      const q = beam.measure(tr.point)
      const p = position(q.d)
      const up = model.code === tr.line.code
      rows.push({
        ...q,
        ...p,
        i: -1,
        code: tr.line.code,
        kind: 'trader',
        title: tr.line.code,
        shade: pink,
        priority: up ? 300 : 51,
        up,
        hit: true,
      })
      if (!angular && tr.start) {
        const a = position(beam.measure(tr.start).d),
          b = position(beam.measure(tr.finish).d)
        c.save()
        c.setLineDash([3, 5])
        line(c, a.x, a.y, b.x, b.y, pink + (up ? '98' : '3b'), 1)
        c.restore()
      }
    }
  }
  const visible = rows.filter((q) => q.x >= 6 && q.x <= w - 6 && q.y >= 26 && q.y < h - 27)
  visible.sort((a, b) => a.priority - b.priority || b.km - a.km)
  if (!angular) {
    for (const q of visible) {
      if (q.kind === 'landmark' && !q.up) continue
      const b = position([q.d[0], q.d[1], 0])
      if (Math.hypot(b.x - q.x, b.y - q.y) < 5) continue
      line(c, b.x, b.y, q.x, q.y, q.shade + '65')
      disc(c, b.x, b.y, 2, q.shade + '93')
    }
    const sun = position(scale(beam.eye, -1))
    if (sun.x >= 0 && sun.x < w && sun.y > 19 && sun.y < h - 19) {
      light(c, sun.x, sun.y, 32, '#ffbb74', 0.74)
      disc(c, sun.x, sun.y, 3.7, '#ffebbd')
    }
  }
  for (const q of visible) {
    const { shade, x, y, up, kind } = q
    if (up || q.i === aim || (q.hit && kind !== 'landmark'))
      light(c, x, y, up ? 26 : 15, shade, 0.48)
    symbol(c, x, y, kind, shade, !up && !q.hit)
    if (up) reticle(c, x, y, 11, shade, Math.PI / 4)
  }
  visible.reverse()
  for (const q of visible) {
    if (!q.up && q.kind === 'landmark') continue
    note(c, q, q.shade, w, h, taken, w < 520)
  }
  guide(c, box, beam, chosen, w, h, angular)
  canvas.dataset.hits = visible.length
  canvas.dataset.mode = view.mode
  canvas.dataset.sites = visible.filter((q) => q.hit && q.i >= 0).length
  return visible
}
export function pickProbe(contacts, x, y) {
  let best,
    d = 13
  for (const p of contacts) {
    const q = Math.hypot(x - p.x, y - p.y)
    if (q < d) {
      d = q
      best = p
    }
    const b = p.rect
    if (b && x >= b[0] && y >= b[1] && x < b[2] && y <= b[3]) return p
  }
  return best
}
