import { castingTiles } from './plotmodel.js'
import { quayLines, lightLanes, azimuth, bayNumber } from './quayline.js'
const plots = new WeakMap()
const tau = Math.PI * 2
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const norm = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
const km = (v) => v.map((m) => m / 1000)
const anchor = (p) => [p.east, p.north, p.up]
const gap = (a, b, c) => norm(anchor(a), b.center) - b.rim - c.rim
export const neighbours = (a, c) =>
  (c.marks || [])
    .filter((m) => m.way === a.way)
    .map((m) => ({
      ...m,
      gap: gap(a, m, c),
      margin: gap(a, m, c) - m.limit * 1000,
    }))
    .sort((a, b) => a.margin - b.margin || a.ref - b.ref)
const origin = [0, 0, 0]
const dim = '#8aa9bd',
  ice = '#8ce7f2',
  warm = '#ffd49a',
  red = '#ff947f',
  mint = '#8bf3c5'
function camera(w, h, model, view) {
  const { chart, plan } = model
  const ref = chart.marks?.find((m) => m.ref === plan.ref)
  const radius = ref ? ref.limit + (ref.rim + chart.rim) / 1000 : chart.limit
  const a = km(ref?.center || origin),
    b = km(anchor(plan))
  const aim = b.map((v, i) => v * 0.46 + a[i] * 0.54)
  const base = Math.max(160, radius * 0.92, norm(a, b))
  const scale = Math.min(w * 0.57, h * 0.76) / base
  return { aim, scale: scale * view.zoom }
}
function painter(canvas) {
  const g = canvas.getContext('2d')
  let current,
    frame = 0,
    drag,
    hit,
    dead = false
  const reset = () => ({ yaw: -0.44, tilt: 0.58, zoom: 1 })
  let view = reset(),
    previous
  const schedule = () => {
    if (!dead && !frame) frame = requestAnimationFrame(draw)
  }
  const tile = castingTiles(canvas, schedule)
  const resize = new ResizeObserver(schedule)
  resize.observe(canvas)
  // The element survives server refreshes, but a closed chart must not
  // retain its geometry, observers or an off-screen GL context.
  const life = new MutationObserver(() => {
    if (canvas.isConnected) return
    dead = true
    resize.disconnect()
    life.disconnect()
    cancelAnimationFrame(frame)
    tile.close()
  })
  life.observe(document.querySelector('#content') || document.body, { childList: true, subtree: true })
  function line(a, b, color, weight = 1, pattern = []) {
    g.beginPath()
    g.moveTo(...a)
    g.lineTo(...b)
    g.strokeStyle = color
    g.lineWidth = weight
    g.setLineDash(pattern)
    g.stroke()
    g.setLineDash([])
  }
  function circle(at, r, color, fill, weight = 1) {
    g.beginPath()
    g.arc(...at, Math.max(0.5, r), 0, tau)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (color) {
      g.lineWidth = weight
      g.strokeStyle = color
      g.stroke()
    }
  }
  function mark(at, points, color, fill) {
    g.beginPath()
    for (const [x, y] of points) g.lineTo(at[0] + x, at[1] + y)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    g.strokeStyle = color
    g.lineWidth = 1.3
    g.stroke()
  }
  function text(at, caption, color, align = 'left', size = 11, strong = false) {
    g.font = (strong ? '600 ' : '') + size + 'px "SF Pro Text","PingFang SC",system-ui'
    g.textAlign = align
    g.textBaseline = 'middle'
    g.lineWidth = 3
    g.strokeStyle = '#061322cc'
    g.strokeText(caption, ...at)
    g.fillStyle = color
    g.fillText(caption, ...at)
  }
  const diamond = [
    [0, -6],
    [6, 0],
    [0, 6],
    [-6, 0],
  ]
  function draw() {
    frame = 0
    if (dead || !canvas.isConnected || !current) return
    const { plan, chart } = current
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      f = Math.min(devicePixelRatio || 1, 2)
    if (w < 10 || h < 10) return
    if (canvas.width !== Math.round(w * f) || canvas.height !== Math.round(h * f)) {
      canvas.width = Math.round(w * f)
      canvas.height = Math.round(h * f)
    }
    g.setTransform(f, 0, 0, f, 0, 0)
    const light = g.createRadialGradient(w * 0.35, h * 0.42, 4, w * 0.46, h * 0.47, w * 0.92)
    light.addColorStop(0, '#102a40')
    light.addColorStop(0.51, '#091727')
    light.addColorStop(1, '#030911')
    g.fillStyle = light
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < Math.min(750, w * 0.8); i++) {
      g.fillStyle = ['#94c3e55a', '#d7f1fb30', '#98c0fc25', '#b3c7cb40'][i % 4]
      const r = i % 26 === 0 ? 1.7 : 0.88
      g.fillRect(
        (((257 * i + i * i * 1.7) % 1613) / 1613) * w,
        (((131 * i + i * i * 2.3) % 1061) / 1061) * h,
        r,
        r,
      )
    }
    const pose = drag?.pose || camera(w, h, current, view)
    const { aim, scale } = pose
    const { yaw, tilt } = view,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      u = Math.sin(tilt),
      v = Math.cos(tilt)
    const project = ([x, y, z]) => {
      x -= aim[0]
      y -= aim[1]
      z -= aim[2]
      return [w / 2 + (x * c + y * s) * scale, h * 0.52 + ((x * s - y * c) * u - z * v) * scale]
    }
    const other = neighbours(plan, chart),
      ref = other.find((q) => q.ref === plan.ref)
    const at = km(anchor(plan)),
      base = km(ref?.center || origin)
    const target = project(at),
      home = project(base)
    const blocked = current.error || other[0]?.margin < -0.0001
    const tone = blocked ? red : mint
    const pointWidth = Math.min(125, Math.max(68, w * 0.164))
    function portScene(center, diam, face, focus) {
      const [cx, cy] = center
      const lines = quayLines(chart, plan.bearing, tile.apertures?.(chart.item))
      const half = diam * 0.5
      const aim = ([x, y, z]) => [
        cx + (x * c + y * s) * half,
        cy + ((x * s - y * c) * u - z * v) * half,
        (x * s - y * c) * v + z * u,
      ]
      const data = { g, project: aim, lines, diam, focus, paintLabel: true, text }
      lightLanes({ ...data, after: false })
      if (tile.paint(g, chart.item, face, yaw, tilt, cx, cy, diam)) {
        canvas.dataset.mounted = 'cast'
      } else {
        circle(center, diam * 0.25, ice, '#244965')
        mark(center, diamond, tone, '#04131e')
      }
      lightLanes({ ...data, after: true })
    }
    const face = chart.item === 5349 ? chart.face : [(plan.bearing || 360) * 100, 0]
    if (current.detail >= 0) {
      const lane = quayLines(chart, plan.bearing)[current.detail]
      const top = canvas.offsetTop < 32 ? 42 : 0
      const floor = h - 48
      const cx = w * 0.5,
        cy = (top + floor) / 2
      // Keep both ends of a vertical pair of routes visible in top view,
      // including their numbers above the lower selector.
      const span = Math.max(1.06, 1.53 * u + 0.22 * v)
      const diameter = Math.min((floor - top - 32) / span, (w - 42) / 1.56) * Math.min(2, view.zoom)
      const half = diameter * 0.5
      const plate = (r, a) => [cx + Math.sin(a) * r * half, cy + Math.cos(a) * r * half * u]
      const halo = g.createRadialGradient(cx, cy, 1, cx, cy, Math.max(2, half * 1.4))
      halo.addColorStop(0, '#2276a252')
      halo.addColorStop(1, '#15384d00')
      circle([cx, cy], half * 1.4, null, halo)
      for (const size of [1, 1.27]) {
        g.beginPath()
        g.ellipse(cx, cy, half * size, half * size * u, 0, 0, tau)
        g.lineWidth = 1
        g.strokeStyle = size === 1 ? '#71c6e84a' : '#8dd6f526'
        g.stroke()
      }
      for (let j = 0; j < 72; j++) {
        const a = (j / 72) * tau - yaw
        line(plate(1.27, a), plate(j % 6 ? 1.245 : 1.195, a), j % 6 ? '#7caac652' : '#9ad0ef99')
        if (j % 18 === 0) text(plate(1.37, a), ['南', '东', '北', '西'][j / 18], ice, 'center', 11, true)
      }
      portScene([cx, cy], diameter, face, current.detail)
      if (w > 490) {
        text([w - 15, 25], '出港航道   ' + bayNumber(current.detail + 1), '#efd39d', 'right', 12, true)
        text([w - 15, 45], current.name.slice(0, 19), ice, 'right', 11)
      }
      hit = { pose, detail: true }
      canvas.dataset.lanes = String(chart.doors.length)
      canvas.setAttribute(
        'aria-label',
        '出港航道 ' + (current.detail + 1) + '，朝向 ' + azimuth(lane.angle) + '，拖动调整视角',
      )
      return
    }
    delete canvas.dataset.lanes
    const step = [5, 10, 20, 50, 100, 200, 500, 1000].find((n) => n * scale >= 46) || 1000
    const edge = chart.fence
    g.save()
    const fade = g.createLinearGradient(0, 0, 0, h)
    fade.addColorStop(0, '#88caff04')
    fade.addColorStop(0.5, '#87b9e22d')
    fade.addColorStop(1, '#668def08')
    for (let i = -Math.floor(edge / step); i <= Math.floor(edge / step); i++) {
      const n = i * step
      line(project([-edge, n, 0]), project([edge, n, 0]), i === 0 ? '#8cd5ff68' : fade)
      line(project([n, -edge, 0]), project([n, edge, 0]), i === 0 ? '#8cd5ff68' : fade)
    }
    for (const n of [-edge, edge]) {
      line(project([-edge, n, 0]), project([edge, n, 0]), '#aaccdf55', 1, [3, 5])
      line(project([n, -edge, 0]), project([n, edge, 0]), '#aaccdf55', 1, [3, 5])
    }
    g.restore()
    function ring(center, radius, colour, turn = 0, dashed = false) {
      g.beginPath()
      for (let j = 0; j <= 96; j++) {
        const a = (j * tau) / 96
        const r = radius * Math.sin(a)
        const p = project([
          center[0] + Math.cos(a) * radius,
          center[1] + r * Math.cos(turn),
          center[2] + r * Math.sin(turn),
        ])
        if (j) g.lineTo(...p)
        else g.moveTo(...p)
      }
      g.lineWidth = 1
      g.strokeStyle = colour
      if (dashed) g.setLineDash([3, 4])
      g.stroke()
      g.setLineDash([])
    }
    for (const m of other.toReversed()) {
      const p = km(m.center),
        pt = project(p),
        active = m.ref === plan.ref || m.ref === other[0].ref
      if (!active && m.margin > 0) continue
      const r = m.limit + (m.rim + chart.rim) / 1000,
        pixels = r * scale
      const color = m.margin < -0.0001 ? red : warm
      const hull = g.createRadialGradient(pt[0], pt[1], 0.04 * pixels, pt[0], pt[1], pixels)
      hull.addColorStop(0, color + '04')
      hull.addColorStop(0.9, color + '0b')
      hull.addColorStop(1, color + '25')
      circle(pt, pixels, color + '8f', hull)
      for (let j = -2; j <= 2; j++) {
        const a = j * 0.42,
          b = [p[0], p[1], p[2] + Math.sin(a) * r]
        ring(b, r * Math.cos(a), color + (j === 0 ? 'af' : '41'))
      }
      ring(p, r, color + '42', Math.PI / 2, true)
      if (pt[1] + pixels < h - 33)
        text([pt[0], pt[1] + pixels + 10], m.limit + ' km 禁建区', color, 'center', 10)
    }
    const foot = project([at[0], at[1], 0])
    ring([at[0], at[1], 0], 24 / scale, ice + '87')
    line(foot, target, ice, 1, [2, 3])
    line(home, target, tone, 1.4, [6, 4])
    const components = other.map((m) => ({ p: project(km(m.center)), m }))
    // Paint ancillary fixtures before the two placeable symbols.
    for (const { p, m } of components) {
      if (m.ref === plan.ref) continue
      mark(p, diamond, m.margin < 0 ? red : warm, '#131921')
      text([p[0] + 11, p[1]], m.title.slice(0, 14), m.margin < 0 ? red : dim)
    }
    function brackets([x, y], r, col) {
      for (const d of [-1, 1])
        for (const j of [-1, 1]) {
          const a = [x + r * d, y + r * j]
          line(a, [a[0] - d * 9, a[1]], col)
          line(a, [a[0], a[1] - j * 9], col)
        }
    }
    const image = (id, face, center, diam, tint) => {
      const [x, y] = center
      const glow = g.createRadialGradient(x, y, 1, x, y, diam * 0.66)
      glow.addColorStop(0, tint + '38')
      glow.addColorStop(1, tint + '00')
      circle(center, diam * 0.66, null, glow)
      if (!tile.paint(g, id, face, yaw, tilt, x, y, diam)) mark(center, diamond, tint, '#04131e')
      else {
        canvas.dataset.mounted = 'cast'
        circle(center, 2, null, '#e6f1ffbd')
      }
    }
    if (ref)
      image(ref.item, ref.face, home, current.scale ? (ref.rim * scale) / 500 : pointWidth * 0.88, warm)
    else mark(home, diamond, ice, '#0f2030')
    if (Math.hypot(home[0] - target[0], home[1] - target[1]) > pointWidth * 0.74) {
      text(
        [home[0], home[1] + pointWidth * 0.49 + 4],
        ref?.title.slice(0, w < 400 ? 8 : 15) || '轨位原点',
        warm,
        'center',
        12,
        true,
      )
    }
    const dir = (face?.[0] * Math.PI) / 18000
    if (dir) {
      const pitch = (face[1] * Math.PI) / 18000,
        t = (Math.cos(pitch) * pointWidth * 0.86) / scale
      const end = project([
        at[0] + Math.sin(dir) * t,
        at[1] + Math.cos(dir) * t,
        at[2] + (Math.sin(pitch) * pointWidth * 0.86) / scale,
      ])
      const alpha = Math.atan2(end[1] - target[1], end[0] - target[0])
      line(target, end, tone + 'b3')
      mark(
        end,
        [
          [0, 0],
          [Math.cos(alpha - 0.45) * -8, Math.sin(alpha - 0.45) * -8],
          [Math.cos(alpha + 0.45) * -8, Math.sin(alpha + 0.45) * -8],
        ],
        tone,
        tone,
      )
    }
    const diam = current.scale ? (chart.rim * scale) / 500 : pointWidth
    if (chart.doors?.length) portScene(target, diam, face, -1)
    else image(chart.item, face, target, diam, tone)
    brackets(target, pointWidth * 0.45, tone)
    const [tx, ty] = target
    const dy = ty > pointWidth * 0.65 + 38 ? -1 : 1
    const z = [tx, ty + dy * (pointWidth * 0.47 + 28)]
    line([tx, ty + dy * pointWidth * 0.47], z, ice)
    circle(z, 10, ice, '#091d2e')
    mark(
      z,
      [
        [0, -6],
        [-3, -2],
        [3, -2],
      ],
      ice,
      ice,
    )
    mark(
      z,
      [
        [0, 6],
        [-3, 2],
        [3, 2],
      ],
      ice,
      ice,
    )
    text(
      [tx, ty - dy * (pointWidth * 0.47 + 13)],
      current.name.slice(0, w < 420 ? 8 : 15),
      tone,
      'center',
      12,
      true,
    )
    if (current.scale && current.checked && !chart.contract && chart.arrival) {
      const land = project(km(chart.arrival))
      for (const r of chart.vessel) circle(target, r * scale, ice + '9a', ice + '07')
      line(target, land, ice, 1, [1, 4])
      circle(land, 3, ice, '#0c2939')
      if (chart.here !== plan.way) text([land[0] - 6, land[1] + 10], '投放位', ice, 'right')
    }
    if (chart.boat && chart.here === plan.way) {
      const me = project(km(chart.boat))
      line(me, target, ice + 'b4', 1, [4, 3])
      mark(
        me,
        [
          [0, -7],
          [5, 5],
          [0, 3],
          [-5, 5],
        ],
        ice,
        '#11668f',
      )
      text([me[0] + 10, me[1] - 7], '本舰', ice)
    }
    const cx = 42,
      cy = h - 45
    circle([cx, cy], 27, '#679cbb57', '#04152488')
    for (const [axis, label, col] of [
      [[1, 0, 0], '东', ice],
      [[0, 1, 0], '北', warm],
      [[0, 0, 1], '上', dim],
    ]) {
      const [u1, v1] = project(axis),
        [u0, v0] = project(origin)
      const dx = ((u1 - u0) * 29) / scale,
        dy = ((v1 - v0) * 29) / scale
      if (Math.hypot(dx, dy) < 9) continue
      line([cx, cy], [cx + dx * 0.73, cy + dy * 0.73], col)
      text([cx + dx, cy + dy], label, col, 'center', 10)
    }
    const bar = step * scale
    if (bar < w * 0.42) {
      const x = w - 19 - bar,
        y = h - 22
      line([x, y], [x + bar, y], ice)
      for (let j = 0; j < 3; j++)
        line([x + (j * bar) / 2, y], [x + (j * bar) / 2, y - (j === 1 ? 3 : 6)], ice)
      text([x + bar * 0.5, y - 15], step + ' km', ice, 'center')
    }
    hit = { pose, tx, ty, z, scale, c, s, u, v, pointWidth }
    canvas.setAttribute(
      'aria-label',
      '三维选址图，' +
        (blocked ? '净距不足' : '锚点') +
        '，东 ' +
        at[0] +
        '，北 ' +
        at[1] +
        '，上 ' +
        at[2] +
        ' 公里',
    )
  }
  function detect(e) {
    if (!hit) return ''
    if (hit.detail) return 'orbit'
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    if (Math.hypot(x - hit.z[0], y - hit.z[1]) <= 17) return 'height'
    if (Math.abs(x - hit.tx) <= hit.pointWidth * 0.55 && Math.abs(y - hit.ty) <= hit.pointWidth * 0.55)
      return 'plane'
    return 'orbit'
  }
  const lens = (by) => {
    view.zoom = clamp(view.zoom * by, 0.32, 6)
    schedule()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (!drag) lens(Math.exp(-clamp(e.deltaY, -280, 280) * 0.002))
  }
  canvas.onpointerdown = (e) => {
    if (drag || e.button !== 0 || !hit) return
    e.preventDefault()
    const mode = !hit.detail && e.shiftKey ? 'height' : detect(e)
    drag = {
      ...hit,
      ...view,
      x: e.clientX,
      y: e.clientY,
      mode,
      id: e.pointerId,
      start: anchor(current.plan),
    }
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    const cursors = { height: 'ns-resize', orbit: 'grab', plane: 'move' }
    canvas.style.cursor = cursors[drag?.mode || detect(e)] || 'grab'
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (drag.mode === 'orbit') {
      view.yaw = drag.yaw + dx * 0.009
      view.tilt = clamp(drag.tilt + dy * 0.006, 0.16, Math.PI * 0.5 - 0.001)
    } else {
      const { start, scale, s, c, u, v } = drag
      const a = dx / scale,
        b = dy / (scale * u)
      const next =
        drag.mode === 'height'
          ? [start[0], start[1], start[2] - (dy / scale / Math.max(0.35, v)) * 1000]
          : [start[0] + (a * c + b * s) * 1000, start[1] + (a * s - b * c) * 1000, start[2]]
      const step = e.altKey ? 1 : 1000
      current.place(
        next.map((n) => Math.round(n / step) * step),
        false,
      )
    }
    schedule()
  }
  canvas.onlostpointercapture = (e) => {
    if (drag?.id !== e.pointerId) return
    const moved = drag.mode !== 'orbit'
    drag = null
    if (moved) current.place(anchor(current.plan), true)
    schedule()
  }
  const adjust = (cmd) => {
    if (cmd === 'quay' && current.detail >= 0) {
      const direction = quayLines(current.chart, current.plan.bearing)[current.detail].axis
      view = { yaw: Math.atan2(direction[0], -direction[1]) - 0.91, tilt: 0.54, zoom: 1 }
    }
    if (cmd === 'fit') view = reset()
    if (cmd === 'top') {
      view.yaw = 0
      view.tilt = Math.PI / 2 - 0.001
    }
    if (cmd === 'side') {
      view.yaw = 0
      view.tilt = 0.16
    }
    if (cmd === 'in' || cmd === 'out') lens(cmd === 'in' ? 1.27 : 1 / 1.27)
    schedule()
  }
  canvas.ondblclick = () => adjust('fit')
  return {
    set(model) {
      const close = previous && model.detail < 0
      const show = model.detail >= 0 && !previous
      if (close) {
        view = previous
        previous = null
        drag = null
      }
      if (show) {
        previous = view
        view = reset()
        drag = null
      }
      current = model
      if (show) adjust('quay')
      schedule()
    },
    adjust,
  }
}
export function mountPlot(canvas, model) {
  if (!plots.has(canvas)) plots.set(canvas, painter(canvas))
  plots.get(canvas).set(model)
}
export function cameraOrder(cmd) {
  plots.get(document.querySelector('.pl-board canvas'))?.adjust(cmd)
}
