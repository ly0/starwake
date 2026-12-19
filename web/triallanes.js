import { shipModel } from './shipkeys.js'
import { trialCourse } from './trialcourse.js'
import { trialWorld } from './trialworld.js'
import { rangeLabel } from './propulsion.js'
import { hullAxes } from './hullaxes.js'

const palette = [0xf3c286, 0x68dfff]
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const colours = ['#f3c286', '#68dfff']
const numeric = (v) => Math.round(v).toLocaleString('en-US')
const assign = (el, text) => {
  if (el.textContent !== text) el.textContent = text
}
const ruler = (m) => [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((x) => x >= m) || 5000

// On a machine without WebGL, use a tactical drawing of the same
// tracks and hull support points. Projection is orthographic, top down.
function tactical(canvas) {
  const ctx = canvas.getContext('2d')
  const geometry = new Map()
  function load(id) {
    if (geometry.has(id)) return geometry.get(id)
    const a = hullAxes[shipModel(id)],
      points = []
    for (let i = 0; i < a.length; i += 3) points.push([a[i] * 1e-7, a[i + 2] * 1e-7])
    points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    const cross = ([x, y], [u, v], [a, b]) => (u - x) * (b - y) - (v - y) * (a - x)
    function border(vertices) {
      const stack = []
      for (const point of vertices) {
        while (stack.length >= 2 && cross(stack.at(-2), stack.at(-1), point) <= 0) stack.pop()
        stack.push(point)
      }
      return stack.slice(0, -1)
    }
    const path = new Path2D()
    for (const [x, y] of [...border(points), ...border(points.reverse())]) path.lineTo(x, y)
    path.closePath()
    geometry.set(id, path)
    return path
  }
  function resize(w, h, dpr) {
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  function draw({ left, top, w, h }, craft, q, view) {
    const { x, y, yaw, effort, axis } = q
    const { scale, stride, azimuth, zoom } = view
    const px = (Math.min(w / 22, h / 17) * scale) / zoom
    ctx.save()
    ctx.translate(left, top)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
    ctx.fillStyle = '#071626'
    ctx.fillRect(0, 0, w, h)
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-azimuth - 0.58)
    const span = Math.hypot(w, h)
    ctx.scale(px, px)
    ctx.lineWidth = 1 / px
    for (const [step, color] of [
      [stride, '#224359'],
      [stride * 5, '#38637b'],
    ]) {
      const r = span / px
      ctx.strokeStyle = color
      ctx.beginPath()
      for (let n = -Math.ceil(r / step); n <= Math.ceil(r / step); n++) {
        ctx.moveTo(n * step - (x % step), -r)
        ctx.lineTo(n * step - (x % step), r)
        ctx.moveTo(-r, n * step + (y % step))
        ctx.lineTo(r, n * step + (y % step))
      }
      ctx.stroke()
    }
    const color = colours[craft.index]
    if (effort) {
      ctx.strokeStyle = color
      ctx.lineWidth = 3 / px
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo(-axis[0] * craft.length * 0.76, axis[1] * craft.length * 0.76)
      ctx.stroke()
    }
    ctx.rotate(-yaw)
    const k = craft.length / 10
    ctx.scale(k, k)
    ctx.lineWidth = 1.25 / (px * k)
    ctx.fillStyle = '#183b51'
    ctx.strokeStyle = color
    const shape = load(craft.id)
    ctx.fill(shape)
    ctx.stroke(shape)
    ctx.beginPath()
    ctx.moveTo(0, -0.33)
    ctx.lineTo(1.3, 0)
    ctx.lineTo(0, 0.33)
    ctx.stroke()
    ctx.restore()
    return 1 / px
  }
  return { load, resize, draw }
}

export const laneMarkup = `<section class="db-lanes" hidden>
 <div class="db-deck" aria-label="两舰联动视角，拖动环视，滚轮缩放">
 <div class="db-cameras" aria-hidden="true">
 ${[0, 1]
   .map(
     (i) => `<div class="db-face db-fit-${i}">
 <div class="db-tag">${i ? '试装' : '本舰'}<span></span></div>
 <b class="db-velocity"></b>
 <span class="db-metre"></span><span class="db-state"></span>
 </div>`,
   )
   .join('')}
 </div>
 </div>
 <div class="db-diff"><b></b><span class="db-projection"></span>
 <button data-lab="minus" aria-label="拉远镜头" title="拉远" type="button">−</button>
 <button data-lab="plus" aria-label="拉近镜头" title="拉近" type="button">＋</button>
 <button data-lab="reset" type="button" title="重置双舰镜头">复位</button>
 </div></section>`

export function lanes() {
  const canvas = document.createElement('canvas')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let stage, host, section, cameras, crafts, plan, rows, screen, drag, w, h
  const camera = { azimuth: -0.58, pitch: 0.245, zoom: 1 }
  const view = { ...camera, t: 0, playing: false, rate: 1 }
  const repaint = () => {
    if (host?.isConnected && screen && plan) draw(view.t, view.playing, view.rate)
  }
  let pending
  function prepare(profiles) {
    if (!stage) {
      stage = trialWorld(canvas, repaint)
      canvas.dataset.lens = stage ? '3d' : 'tactical'
      if (!stage) stage = tactical(canvas)
    }
    if (!pending) pending = stage.warm?.(profiles.map((p) => p.id)).catch(() => {}) || Promise.resolve()
    return pending
  }
  function mount(node, profiles, catalog) {
    section = node
    host = node.querySelector('.db-deck')
    screen = node.querySelector('.db-diff b')
    host.setAttribute('aria-busy', 'true')
    const session = host
    const ready = prepare(profiles).then(() => {
      if (session !== host) return
      session.setAttribute('aria-busy', 'false')
      repaint()
      // Defer playback until the newly compiled fleet has actually
      // crossed a paint boundary, even on a cold WebGL context.
      return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    })
    host.prepend(canvas)
    const tacticalOnly = canvas.dataset.lens === 'tactical'
    node.querySelector('.db-projection').textContent = tacticalOnly ? '等比例俯视' : '等比跟拍 · 拖动环视'
    crafts = profiles.map((p, i) => ({
      ...p,
      index: i,
      paint: palette[i],
      length: catalog.hulls[p.id].length,
    }))
    view.scale = 10 / Math.max(...crafts.map((c) => c.length))
    view.stride = ruler(2.6 / view.scale)
    view.reduced = reduce.matches
    Object.assign(view, camera)
    cameras = Array.from(host.querySelectorAll('.db-face')).map((el, i) => {
      el.querySelector('.db-tag span').textContent = crafts[i].name
      stage.load(crafts[i].id)
      return {
        speed: el.querySelector('.db-velocity'),
        state: el.querySelector('.db-state'),
        bar: el.querySelector('.db-metre'),
      }
    })
    return ready
  }
  function setPlan(next) {
    plan = next
    for (let i = 0; i < 2; i++) crafts[i].course = trialCourse(next.mode, next.traces[i])
  }
  function resize(saver = false) {
    if (!host || section.hidden) return
    w = host.clientWidth
    h = host.clientHeight
    if (!w || !h) return
    const dpr = Math.min(saver ? 1 : 1.75, devicePixelRatio || 1)
    stage.resize(w, h, dpr)
    const vertical = w <= 650
    const x = vertical ? w : Math.floor(w / 2),
      y = vertical ? Math.floor(h / 2) : h
    rows = [0, 1].map((i) => ({
      w: vertical || !i ? x : w - x,
      h: !vertical || !i ? y : h - y,
      left: i && !vertical ? x : 0,
      top: i && vertical ? y : 0,
      bottom: vertical && !i ? h - y : 0,
    }))
    section.classList.toggle('db-upright', vertical)
  }
  function draw(t, playing, rate) {
    if (!plan || !rows || !host || section.hidden || host.getAttribute('aria-busy') === 'true') return
    view.t = t
    view.rate = rate
    view.playing = playing
    const poses = crafts.map((c) => c.course.pose(t))
    // The camera advances continuously. Both the HUD and the chart read
    // the last completed 200 ms step, even during fast playback.
    const tick = clamp(Math.floor(5 * t + 1e-9), 0, plan.ticks)
    const points = plan.traces.map((trace) => trace.points[tick])
    for (let i = 0; i < 2; i++) {
      const pose = poses[i],
        panel = cameras[i]
      const unit = stage.draw(rows[i], crafts[i], pose, view)
      const metres = ruler(unit * (w < 500 ? 29 : 40))
      panel.bar.style.width = (metres / unit).toFixed(2) + 'px'
      assign(panel.bar, numeric(metres) + ' m')
      const label = plan.mode === 'reverse' ? points[i].vx : points[i].speed
      assign(panel.speed, numeric(label) + ' m/s')
      const pushing = pose.axis[0] * Math.cos(pose.yaw) + pose.axis[1] * Math.sin(pose.yaw)
      assign(
        panel.state,
        !pose.effort
          ? pose.speed
            ? '滑行'
            : '静止'
          : pose.hot
            ? '增压'
            : pushing < -0.58
              ? '反推'
              : pushing < 0.87
                ? '侧推'
                : '主推',
      )
    }
    const delta = points[1].walk - points[0].walk
    const gap = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)
    const desc =
      Math.abs(delta) < 0.5
        ? '航程相同'
        : '试装' + (delta < 0 ? '少飞 ' : '多飞 ') + rangeLabel(Math.abs(delta))
    const label = plan.mode === 'reverse' || plan.mode === 'corner' ? '两舰相距 ' + rangeLabel(gap) : desc
    assign(screen, label)
    screen.title = desc + '　两舰相距 ' + rangeLabel(gap)
  }
  function pan(ev) {
    if (!drag || drag.id !== ev.pointerId) return
    view.azimuth = drag.yaw - (ev.clientX - drag.x) * 0.009
    view.pitch = clamp(drag.pitch + (ev.clientY - drag.y) * 0.007, 0.015, 1.46)
    repaint()
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    drag = { id: e.pointerId, yaw: view.azimuth, pitch: view.pitch, x: e.clientX, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', pan)
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel'])
    canvas.addEventListener(type, (e) => {
      if (drag?.id === e.pointerId) drag = null
    })
  function zoom(scale) {
    view.zoom = clamp(view.zoom * scale, 0.56, 3.5)
    repaint()
  }
  function reset() {
    Object.assign(view, camera)
    repaint()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * 0.0014))
    },
    { passive: false },
  )
  canvas.addEventListener('dblclick', reset)
  function close() {
    pending = null
    canvas.remove()
    host = section = cameras = crafts = plan = screen = rows = drag = null
  }
  return { prepare, mount, setPlan, resize, draw, zoom, reset, close }
}
