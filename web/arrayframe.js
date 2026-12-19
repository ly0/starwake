import { stars } from './galaxy.js'
import { seaAtlas, outerDigits, seaPoint } from './reach.js'
import { KM_AU } from './foldspeed.js'

export function planetList(s, q) {
  const n =
    q.realm >= 4096 ? seaAtlas(s.scene.sector.id, q.site)?.worlds?.length || 0 : stars[q.realm].planets
  return Array.from({ length: n }, (_, i) => {
    const raw = q.realm >= 4096 ? seaPoint(q.realm, i + 1) : null
    const pos = (raw ? [raw[0], raw[1], raw[6]] : stars[q.realm].bodies[i].slice(0, 3)).map((k) => k / KM_AU)
    return {
      id: i + 1,
      point: pos.map((k) => Math.round(k * 1000)),
      pos,
      name: outerDigits[i + 1],
      distance: Math.hypot(...pos),
    }
  })
}
export function anchorScan(v, plan, x) {
  if (!x) return
  v.sig = ''
  v.center = x.point
  v.planetFocus = x.id
  v.zoom = 'array'
  v.shift = null
  v.span = plan.ranges.indexOf(4)
  resetArray(v, 'focus')
}
// Array coordinates are signed thousandths of the selected radius.
// Scan results and the actual deployed layout always come from the server.
const arrangement = [
  [560, 0, 0],
  [-280, 485, 0],
  [-280, -485, 0],
  [0, 0, 550],
  [0, 0, -550],
  [-560, 0, 0],
  [280, -485, 0],
  [280, 485, 0],
]
const limited = (x, a, b) => Math.max(a, Math.min(b, x))
const index = (x) => limited(Math.round(x), 0, 7)
export function responseList(q, v) {
  return (q.rows || []).filter((r) =>
    v.list === 'known' ? r.known : v.list === 'lost' ? !r.known : v.list === 'mobile' ? r.snapshot : true,
  )
}
export function buildFrame(v, count, mode, span) {
  const n = limited(count || 0, 0, 8)
  const spacing = mode === 'spread' ? 1.6 : 1
  if (v.elements?.length === n) return v.elements.map(([x, y, z, o]) => [x, y, z, index(span + o)])
  return arrangement.slice(0, n).map((p) => [...p.map((x) => Math.round(x * spacing)), span])
}
export function rememberFrame(v, array, slot) {
  v.elements = array.map(([x, y, z, i]) => [x, y, z, i - slot])
}
export function frameEdit(v, plan, part, n, refresh) {
  const k = Number(v.antenna || 0)
  const layout = plan.layout.map((a) => a.slice())
  if (!layout[k]) return
  if (part === 'range') layout[k][3] = index(n)
  else layout[k][part] = limited(Math.round(n), -2000, 2000)
  rememberFrame(v, layout, plan.slot)
  refresh()
}
export function defaults(v) {
  v.planetFocus = 0
  v.elements = null
  v.antenna = 0
  v.turn = undefined
  v.tilt = undefined
  v.shift = null
}
export function resetArray(v, mode) {
  v.arrayMode = mode
  v.elements = null
  v.antenna = 0
}
// Keep capture state on the element. The containing window rebuilds the
// handlers while streaming, and each move must use the original projection.
export function controls(canvas, c, plan, geometry) {
  const { v, refresh } = c
  const { scale, cp, ct, st, sp, root, turn, pitch, points, hits, axis, planets } = geometry
  const limitedPoint = (n) => limited(Math.round(n), -256000, 256000)
  const basis = (dx, dy, depth = false) => {
    const a = dx / scale,
      b = -dy / scale
    if (depth) return [0, 0, b / Math.max(0.32, sp)]
    const z = Math.abs(cp) < 0.21 ? b / Math.max(0.21, sp) : 0
    const t = z ? 0 : b / Math.max(0.21, cp)
    return [a * ct + t * st, -a * st + t * ct, z]
  }
  const at = (ev) => [ev.offsetX, ev.offsetY]
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const match = (xy) =>
    hits.findLast(
      (p) =>
        distance(xy, [p.x, p.y]) < 10 ||
        (xy[0] >= p.tx && xy[0] < p.tx + p.length && xy[1] >= p.ty - 12 && xy[1] <= p.ty + 3),
    )
  const planet = (xy) => planets.findLast((q) => distance(xy, q.xy) < 8)
  const receiver = (xy) =>
    points
      .map((p, i) => [i, distance(xy, p)])
      .filter(([, n]) => n < 12)
      .sort((a, b) => a[1] - b[1])[0]?.[0]
  const center = plan.point.map((n) => n / 1000)
  const pan = (v.shift || [0, 0]).slice()
  const tell = (text) => {
    if (canvas.title !== text) canvas.title = text
  }
  const move = (ev, g) => {
    const [x, y] = at(ev),
      dx = x - g.x,
      dy = y - g.y
    if (!g.started && Math.hypot(dx, dy) < 3) return
    g.started = true
    const n = Math.hypot(x - root[0], y - root[1])
    const delta = basis(dx, dy, g.vertical)
    if (g.kind === 'turn') {
      v.projection = 'tilt'
      v.turn = turn + dx / 142
      v.tilt = limited(pitch + dy / 180, 0.05, Math.PI / 2)
    } else if (g.kind === 'pan') {
      v.shift = [pan[0] + dx, pan[1] + dy]
    } else if (g.kind === 'zoom') {
      v.span = index(plan.slot + Math.log2(Math.max(9, n) / Math.max(9, g.norm)))
    } else if (g.kind === 'all') {
      v.center = center.map((a, i) => limitedPoint((a + delta[i]) * 1000))
    } else {
      const f = limited(n / Math.max(12, g.norm), 0.12, 3.5)
      const array = plan.layout.map((p, i) =>
        p.map((z, j) => {
          if (j === 3 || (g.kind === 'point' && i !== g.index)) return z
          const value = g.kind === 'group' ? z * f : z + (delta[j] * 1e6) / plan.radius
          return limited(Math.round(value), -2000, 2000)
        }),
      )
      rememberFrame(v, array, plan.slot)
      if (g.kind === 'point') v.antenna = g.index
    }
    refresh()
  }
  canvas.oncontextmenu = (ev) => ev.preventDefault()
  canvas.onpointerdown = (ev) => {
    if (canvas._drag || ev.button > 2 || !plan.radius) return
    const xy = at(ev),
      idx = receiver(xy)
    const norm = distance(xy, root)
    const kind =
      ev.button === 2 || ev.button === 1
        ? 'pan'
        : ev.shiftKey && idx != null
          ? 'point'
          : ev.ctrlKey || ev.metaKey
            ? 'group'
            : ev.altKey
              ? 'zoom'
              : norm < 12 || idx != null
                ? 'all'
                : 'turn'
    const g = {
      kind,
      index: idx,
      norm,
      hit: match(xy),
      anchor: planet(xy),
      vertical: kind === 'all' && norm < 12 && Math.abs(xy[0] - root[0]) > 6 && axis !== 'top',
      x: xy[0],
      y: xy[1],
      id: ev.pointerId,
      move,
    }
    canvas.setPointerCapture(ev.pointerId)
    canvas._drag = g
    ev.stopPropagation()
  }
  canvas.onpointermove = (ev) => {
    const g = canvas._drag
    if (g) {
      if (g.id === ev.pointerId) g.move(ev, g)
      return
    }
    const xy = at(ev),
      pt = receiver(xy),
      hit = match(xy)
    tell(
      hit
        ? hit.r.code + ' · ' + (hit.r.title || hit.r.group || hit.r.form)
        : planet(xy)
          ? '行星 ' + planet(xy).name + ' · 点击以 4 AU 量程布阵'
          : pt != null
            ? '探针 ' + (pt + 1) + '　Shift 拖动单枚，Shift 滚轮改变单枚半径'
            : distance(xy, root) < 12
              ? '拖动阵列中心，双击居中'
              : '拖动旋转 · 右键平移 · 滚轮缩圈 · Ctrl 调整间距 · Alt 调整半径',
    )
  }
  canvas.onpointerup = (ev) => {
    const g = canvas._drag
    if (!g || g.id !== ev.pointerId) return
    canvas._drag = null
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId)
    if (g.started || g.kind === 'pan') return
    if (g.hit) {
      v.sig = g.hit.r.code
      v.center = g.hit.r.point
    } else if (g.anchor) {
      anchorScan(v, plan, g.anchor)
    } else if (g.index != null) {
      v.antenna = g.index
      v.custom = true
    } else if (g.kind === 'turn') {
      const d = basis(g.x - root[0], g.y - root[1])
      v.center = center.map((p, i) => limitedPoint((p + d[i]) * 1000))
    }
    refresh()
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (ev) => {
    if (canvas._drag?.id === ev.pointerId) canvas._drag = null
  }
  canvas.ondblclick = (ev) => {
    v.shift = null
    v.zoom = distance(at(ev), root) < 28 ? 'array' : v.zoom === 'array' ? 'all' : 'array'
    refresh()
  }
  canvas.onwheel = (ev) => {
    ev.preventDefault()
    const n = ev.deltaY > 0 ? 1 : -1
    const k = receiver(at(ev)) ?? v.antenna ?? 0
    if (ev.shiftKey && plan.layout[k]) {
      v.antenna = k
      v.custom = true
      frameEdit(v, plan, 'range', plan.layout[k][3] + n, refresh)
    } else {
      v.span = index(plan.slot + n)
      refresh()
    }
  }
}
