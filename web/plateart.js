import { wayAt, starTints, pigments, orbitalCode, surveyChart } from './galaxy.js'
import { projection, angularPlate } from './plategraph.js'
import { angle, lens, radians } from './parallax.js'
import { KM_AU, separation } from './astrometry.js'
import { plate, sky, light, disc, line } from './skycontrol.js'
import { projectOrbit } from './orbitalframe.js'
import { environment } from './regions.js'
import { optics } from './telescope.js'
const jade = '#75ece1',
  amber = '#ffc684',
  ink = '#e6f1f7',
  quiet = '#91abbc'
const faces = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft Yahei",sans-serif'
const tau = Math.PI * 2
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
function type(c, x, y, name, size = 11, tint = ink, align = 'center', weight = 500) {
  c.font = weight + ' ' + size + 'px ' + faces
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = tint
  c.shadowColor = '#000'
  c.shadowBlur = 4
  c.fillText(name, x, y)
  c.shadowBlur = 0
}
function cap(c, x, y, txt, tint) {
  c.font = '600 11px ' + faces
  const w = c.measureText(txt).width + 16
  c.fillStyle = '#06101cdd'
  c.fillRect(x - w / 2, y - 11, w, 22)
  c.fillStyle = tint
  c.fillRect(x - w / 2, y - 11, 2, 22)
  type(c, x + 1, y, txt, 11, tint, 'center', 600)
}
function tick(c, x, y, r, color, lines = 4, rotation = 0) {
  for (let i = 0; i < lines; i++) {
    const t = (i * tau) / lines + rotation
    const dx = Math.cos(t),
      dy = Math.sin(t)
    line(c, x + dx * (r - 3), y + dy * (r - 3), x + dx * (r + 4), y + dy * (r + 4), color)
  }
}
function ruler(c, x, y, px, length, unit) {
  const n = Math.log10(length)
  const base = 10 ** Math.floor(n)
  const interval = base * ([5, 2, 1].find((q) => q <= length / base) || 1)
  const size = (px * interval) / length
  if (!Number.isFinite(size) || size < 1) return
  const color = '#aacddd'
  line(c, x, y, x + size, y, color)
  for (let i = 0; i <= 10; i++)
    line(c, x + (size * i) / 10, y, x + (size * i) / 10, y - (i % 5 === 0 ? 6 : 3), color)
  type(c, x + size * 0.5, y - 16, Number(interval.toPrecision(2)) + unit, 10, color)
}
function dust(c, w, h, id) {
  let a = 49279 + id
  const rng = () => (a = Math.imul(a, 48271) >>> 0) / 4294967296
  c.save()
  for (let i = 0; i < Math.min(1750, (w * h) / 238); i++) {
    const x = rng() * w,
      y = rng() * h,
      p = rng() ** 12
    c.fillStyle = 'rgba(202,227,255,' + (0.05 + 0.74 * p) + ')'
    c.fillRect(x, y, 0.48 + p, 0.48 + p)
  }
  c.restore()
}
function back(c, w, h, id, again) {
  sky(c, w, h, plate(environment(id).sky, again), 0.29)
  dust(c, w, h, id)
  const g = c.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#04111cee')
  g.addColorStop(0.26, '#05122120')
  g.addColorStop(0.73, '#06142510')
  g.addColorStop(1, '#030c15f6')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}
function shine(c, x, y, tint, size) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  light(c, x, y, 55 * size, tint, 0.24)
  light(c, x, y, 14 * size, tint, 0.67)
  const length = 50 * size
  const ray = c.createLinearGradient(x - length, y, x + length, y)
  ray.addColorStop(0, tint + '00')
  ray.addColorStop(0.5, tint + 'b0')
  ray.addColorStop(1, tint + '00')
  line(c, x - length, y, x + length, y, ray, 1)
  disc(c, x, y, 2.45 * size, '#ffffff')
  c.restore()
}
function arc(c, frame, orb, ink, bright) {
  const { ax, ay, bx, by, x, y, start } = projectOrbit(frame.camera, orb)
  for (let pass = 0; pass < 2; pass++) {
    c.beginPath()
    for (let i = 0; i <= 125; i++) {
      const t = start + Math.PI * (pass + i / 125)
      const co = Math.cos(t),
        si = Math.sin(t)
      const [u, v] = frame.toScreen([x + ax * co + bx * si, y + ay * co + by * si, 0])
      if (i === 0) c.moveTo(u, v)
      else c.lineTo(u, v)
    }
    c.strokeStyle = pass === 0 ? bright : ink
    c.lineWidth = 1
    c.stroke()
  }
}
function point(c, pos, port, color, chosen) {
  const [x, y] = pos
  const r = chosen ? 8 : 3.5
  if (chosen) light(c, x, y, 36, color, 0.3)
  c.save()
  c.translate(x, y)
  if (port) c.rotate(Math.PI / 4)
  c.beginPath()
  if (port) c.rect(-r + 0.5, -r + 0.5, 2 * r - 1, 2 * r - 1)
  else c.arc(0, 0, r, 0, tau)
  c.fillStyle = '#0a1d29'
  c.fill()
  c.strokeStyle = color
  c.lineWidth = chosen ? 1.8 : 1.2
  c.stroke()
  c.restore()
  if (chosen) {
    tick(c, x, y, 15, color, 4)
    disc(c, x, y, 2.6, color)
  }
}
const recordColor = (q, i) => (q.q.shadow ? '#f8906e' : i ? amber : jade)
const letters = ['A', 'B']
function labelSite(c, point, w, h, name, tint, i) {
  const x = clamp(point[0], 52, w - 52)
  const up = point[1] < h / 2
  const y = clamp(point[1] + (up ? -1 : 1) * 37, 37, h - 36)
  line(c, point[0], point[1] + (up ? -18 : 18), x, y, tint + '99')
  cap(c, x, y, letters[i] + '   ' + name, tint)
}

// Orthographic drawing of the entire sighting, centred on the baseline.
// Other installations are shown by symbols; sizes are not to scale.
function orbitBoard(c, w, h, pair, state, again) {
  const id = pair.a.field.id,
    star = surveyChart(id, pair.a.field.historical || pair.b.field.historical)
  const frame = projection(star, pair, w, h, state.yaw, state.tilt)
  const { project, sites, ephemeris } = frame
  back(c, w, h, id, again)
  const A = project(frame.a),
    B = project(frame.b),
    ends = [A, B]
  const sun = project([0, 0, 0])
  for (let i = star.planets - 1; i >= 0; i--) {
    const p = ephemeris.paths[i]
    const active = wayAt(star, pair.a.way)[2] === i + 1 || wayAt(star, pair.b.way)[2] === i + 1
    arc(c, frame, p, active ? '#84c4dc49' : '#86aed527', active ? '#a9dcff87' : '#97c8f253')
    const [x, y] = project(ephemeris.bodies[i])
    const tint = pigments[star.ways[i + 5][4]]
    light(c, x, y, 9, tint, 0.33)
    disc(c, x, y, 2.5, tint)
  }
  shine(c, sun[0], sun[1], starTints[star.star], 1.21)
  const hits = []
  const inside = ([x, y]) => x >= 12 && x < w - 12 && y >= 18 && y < h - 30
  for (const [i, wpt] of star.ways.entries()) {
    if ((!wpt[5] && i < star.gates[0]) || i === pair.a.way || i === pair.b.way) continue
    const pos = project(sites[i])
    if (!inside(pos) || ends.some((p) => Math.hypot(pos[0] - p[0], pos[1] - p[1]) < 22)) continue
    const port = !!wpt[5]
    point(c, pos, port, '#8daec8', false)
    hits.push({ x: pos[0], y: pos[1], way: i })
  }
  // Extend rays in their observed directions. These are projections
  // onto the chart, so the apparent angle here is not used for grading.
  for (const [i, node] of [pair.a, pair.b].entries()) {
    const [x, y] = ends[i]
    const [u, z, v] = node.q.n
    const [dx, dy] = frame.camera.project([u, v, z])
    const hue = recordColor(node, i)
    const dist = Math.hypot(dx, dy)
    if (dist < 0.02) continue
    const k = Math.hypot(w, h) / dist
    const g = c.createLinearGradient(x, y, x + dx * k * 0.62, y + dy * k * 0.62)
    g.addColorStop(0, hue + 'bd')
    g.addColorStop(1, hue + '00')
    c.setLineDash([3, 5])
    line(c, x, y, x + dx * k, y + dy * k, g)
    c.setLineDash([])
    c.save()
    c.translate(x, y)
    c.rotate(Math.atan2(dy, dx))
    line(c, 42, -3, 49, 0, hue)
    line(c, 42, 3, 49, 0, hue)
    c.restore()
  }
  const grad = c.createLinearGradient(A[0], A[1], B[0], B[1])
  grad.addColorStop(0, jade)
  grad.addColorStop(0.51, ink)
  grad.addColorStop(1, amber)
  line(c, A[0], A[1], B[0], B[1], '#78deff18', 8)
  line(c, A[0], A[1], B[0], B[1], grad, 1.7)
  for (const [i, node] of [pair.a, pair.b].entries()) {
    const p = ends[i]
    const tint = recordColor(node, i)
    point(c, p, node.port ?? !!wayAt(star, node.way)[5], tint, true)
    labelSite(c, p, w, h, orbitalCode(star, node.way), tint, i)
    hits.unshift({ x: p[0], y: p[1], way: node.way, eye: i })
  }
  if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 153)
    cap(c, w / 2, h / 2, separation(pair.span / KM_AU), ink)
  ruler(c, 20, h - 18, Math.min(80, w * 0.23), Math.min(80, w * 0.23) / frame.au, ' AU')
  type(c, w - 16, h - 18, '拖动旋转　双击复位', 10, quiet, 'right')
  return hits
}
function angleBoard(c, w, h, pair) {
  const { a, b, frame } = angularPlate(pair, w, h)
  const cx = w / 2,
    cy = h / 2
  c.fillStyle = '#02070c'
  c.fillRect(0, 0, w, h)
  const k = (frame.focal * radians) / 3600
  const step = [1, 5, 10, 20, 30, 60, 100, 200].find((n) => k * n >= 36) || 300
  for (let i = -1; i <= 1; i += 2) {
    for (let d = step; d * k < Math.hypot(w, h) / 2; d += step) {
      const r = d * k
      if (i === 1) disc(c, cx, cy, r, '#84c7ec22', 1)
      for (let j = -1; j <= 1; j += 2) {
        line(c, cx + i * r, cy, cx + i * r, cy + j * 4, '#83b2c778')
        line(c, cx, cy + j * r, cx + i * 4, cy + j * r, '#83b2c778')
      }
    }
  }
  line(c, 0, cy, w, cy, '#85c6de39')
  line(c, cx, 0, cx, h, '#85c6de39')
  const hits = []
  const narrow = Math.hypot(b.x - a.x, b.y - a.y) < 86
  const alpha = Math.atan2(b.y - a.y, b.x - a.x)
  const width = clamp(w * 0.55, 90, 204)
  const dx = width * Math.cos(alpha),
    dy = width * Math.sin(alpha)
  c.setLineDash([3, 5])
  line(c, cx - dx, cy - dy, cx + dx, cy + dy, '#c2e7f56a')
  c.setLineDash([])
  for (const [i, node] of [pair.a, pair.b].entries()) {
    const { x, y } = i ? b : a
    const hue = recordColor(node, i)
    if (!node.q.shadow) shine(c, x, y, node.q.tint, narrow ? 0.72 : 1.09)
    else {
      line(c, x - 5, y - 5, x + 5, y + 5, hue)
      line(c, x + 5, y - 5, x - 5, y + 5, hue)
    }
    const gap = narrow ? 8 : 18
    disc(c, x, y, gap, hue + '8d', 1)
    tick(c, x, y, gap, hue, 4, Math.PI / 4)
    const side = i ? 1 : -1
    const tx = clamp(x + side * (narrow ? 70 : 0), 60, w - 60)
    const ty = clamp(y + (narrow ? side * 36 : y < cy ? -42 : 42), 39, h - 39)
    line(c, x, y, tx, ty, hue + '50')
    cap(
      c,
      tx,
      ty,
      letters[i] + '   ' + (node.q.shadow ? '有遮挡' : node.kind === 'saved' ? '实测' : '预报'),
      hue,
    )
    hits.push({ x, y, eye: i, way: node.way })
  }
  type(c, w - 18, h - 17, '同一视场 · 标记为星心', 10, quiet, 'right')
  ruler(c, 18, h - 16, 80, 80 / k, '″')
  type(c, cx, 20, '仰角  +', 10, quiet)
  type(c, w - 14, cy - 13, '方位  +', 10, quiet, 'right')
  return hits
}

function compare(c, w, h, pair, renderer, dpr) {
  const half = Math.floor(w / 2)
  const hits = []
  const cone = Math.max(pair.a.q.fit.cone, pair.b.q.fit.cone)
  c.fillStyle = '#040a14'
  c.fillRect(0, 0, w, h)
  for (const [i, node] of [pair.a, pair.b].entries()) {
    const { field, q } = node
    const hue = recordColor(node, i)
    const x = i * half,
      center = x + half / 2
    const camera = lens(q.yaw, q.pitch, cone, half, h)
    const radius = Math.tan(q.half) * camera.focal
    if (renderer) {
      renderer.optics.draw({ ...field, discs: [...field.discs, q] }, camera, dpr)
      c.drawImage(renderer.canvas, x, 0, half, h)
    } else {
      if (!q.shadow) {
        light(c, center, h / 2, radius * 1.62, q.tint, 0.37)
        disc(c, center, h / 2, radius, q.spectral === 5 ? '#060912' : q.tint)
      }
      disc(c, center, h / 2, radius, hue, 1)
      type(c, center, h - 44, '轮廓预览', 11, quiet)
    }
    tick(c, center, h / 2, radius + 10, hue, 4)
    cap(
      c,
      center,
      29,
      letters[i] + '   ' + (q.shadow ? '星面遮挡' : node.kind === 'saved' ? '已读数' : '未读数'),
      hue,
    )
    type(c, center, h - 22, '视直径  ' + angle(2 * q.half), 11, ink)
    hits.push({ x: center, y: h / 2, eye: i, way: node.way, width: half })
  }
  line(c, half, 0, half, h, '#85c6de48')
  return hits
}
function display(canvas) {
  const parent = canvas.parentElement
  const ctx = canvas.getContext('2d')
  const state = { yaw: 0, tilt: 0.86 }
  let frame = 0,
    mode,
    pair,
    resolution,
    renderer,
    outline = false,
    ended = false
  let hits = [],
    down,
    key
  function invalidate() {
    if (!frame && !ended && canvas.isConnected) frame = requestAnimationFrame(render)
  }
  function render() {
    frame = 0
    if (!pair || ended || !canvas.isConnected) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w < 40 || h < 48) return
    const dpr = resolution
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (mode === 'discs') {
      if (!renderer && !outline) {
        const temp = document.createElement('canvas')
        try {
          renderer = { canvas: temp, optics: optics(temp, invalidate) }
        } catch {
          outline = true
        }
      }
      hits = compare(ctx, w, h, pair, renderer, dpr)
    } else if (mode === 'parallax') hits = angleBoard(ctx, w, h, pair)
    else hits = orbitBoard(ctx, w, h, pair, state, invalidate)
    canvas.dataset.rendered = mode
    canvas.dataset.renderer = mode === 'discs' ? (outline ? 'outline' : 'webgl') : 'chart'
  }
  function set(opts) {
    pair = opts.pair
    mode = opts.mode
    resolution = opts.dpr
    canvas._select = opts.select
    if (key === opts.key) return
    key = opts.key
    invalidate()
  }
  function hit(e) {
    const { left, top } = canvas.getBoundingClientRect()
    const x = e.clientX - left,
      y = e.clientY - top
    let best = Infinity,
      found
    for (const q of hits) {
      const gap = Math.hypot(x - q.x, y - q.y)
      if ((gap < 17 || (q.width && Math.abs(q.x - x) <= q.width / 2)) && gap < best) {
        best = gap
        found = q
      }
    }
    return found
  }
  canvas.onpointerdown = (e) => {
    if (e.button || down) return
    canvas.setPointerCapture(e.pointerId)
    down = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      a: state.yaw,
      b: state.tilt,
    }
  }
  canvas.onpointermove = (e) => {
    if (!down) {
      const q = hit(e)
      canvas.style.cursor = q ? 'pointer' : mode === 'map' ? 'grab' : 'crosshair'
      canvas.title = q
        ? (q.eye != null ? '查看天体观测' : '切换测点') +
          ' · ' +
          orbitalCode(
            surveyChart(pair.a.field.id, pair.a.field.historical || pair.b.field.historical),
            q.way,
          )
        : ''
      return
    }
    if (down.id !== e.pointerId) return
    const dx = e.clientX - down.x,
      dy = e.clientY - down.y
    if (Math.hypot(dx, dy) > 4) down.moved = true
    if (mode !== 'map' || !down.moved) return
    canvas.style.cursor = 'grabbing'
    state.yaw = down.a + dx * 0.009
    state.tilt = clamp(down.b + dy * 0.008, -1.5, 1.5)
    invalidate()
  }
  canvas.onpointerup = (e) => {
    if (!down || down.id !== e.pointerId) return
    const tap = !down.moved
    down = null
    if (tap) {
      const q = hit(e)
      if (q) canvas._select(q)
    }
  }
  canvas.onpointercancel = canvas.onlostpointercapture = () => {
    down = null
  }
  canvas.ondblclick = (e) => {
    if (hit(e) || mode !== 'map') return
    state.yaw = 0
    state.tilt = 0.86
    invalidate()
  }
  const watcher = new ResizeObserver(invalidate)
  watcher.observe(parent)
  const detach = new MutationObserver(() => {
    if (canvas.isConnected) return
    ended = true
    watcher.disconnect()
    detach.disconnect()
    cancelAnimationFrame(frame)
    renderer?.optics.close()
    renderer = canvas._select = null
  })
  detach.observe(document.querySelector('#content'), { childList: true, subtree: true })
  return { set }
}
export function drawPlate(canvas, pair, mode, saver, select) {
  const dpr = saver ? 1 : Math.min(devicePixelRatio, 2)
  const key = [
    mode,
    dpr,
    pair.a.q.remote,
    ...[pair.a, pair.b].flatMap((v) => [v.field.id, v.way, v.kind, ...v.field.origin]),
  ].join('/')
  if (!canvas._plate) canvas._plate = display(canvas)
  canvas._plate.set({ pair, mode, dpr, key, select })
}
