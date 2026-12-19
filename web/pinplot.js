import { environment } from './regions.js'
import { reaches } from './reach.js'
const hasLeg = site => site.hub.kind === 'fix' && !reaches(site.way)
import { drawMidcourse } from './markcourse.js'
import { atFacility } from './surveycraft.js'
import { graticule } from './nearplot.js'
import { metricStep } from './nearspace.js'
import { disc, light, reticle, line, label, sky, plate, frost, gold, fonts } from './skycontrol.js'
import { outlineHull } from './radialframe.js'
import { angleOf, siteFrame, silhouetteOf } from './pinframe.js'
import { sameFix } from './mooring.js'
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const ink = '#e0f2fd',
  muted = '#9db8ce'
const modes = { globe: '立体', section: '侧视', top: '俯视' }
const tau = Math.PI * 2

function ring(c, b, r, shade, fill, axis = 0) {
  c.beginPath()
  const z = axis === 1,
    y = axis === 2
  for (let i = 0; i <= 150; i++) {
    const a = (i * tau) / 150,
      d = r * Math.cos(a),
      p = r * Math.sin(a)
    const q = b.position([y ? 0 : d, z ? 0 : y ? d : p, axis ? p : 0])
    c.lineTo(q.x, q.y)
  }
  c.closePath()
  c.strokeStyle = shade
  c.lineWidth = 1
  if (fill) {
    c.fillStyle = fill
    c.fill()
  }
  c.stroke()
}
function stencil(c, b, tone) {
  const { x, y, points, k } = b
  if (!points.length) {
    reticle(c, x, y, 14, tone)
    return
  }
  c.beginPath()
  for (const [i, j] of outlineHull(points)) c.lineTo(x + i * k, y + j * k)
  c.closePath()
  c.fillStyle = '#203950dc'
  c.fill()
  c.strokeStyle = tone + '88'
  c.stroke()
  c.fillStyle = tone + '4b'
  for (const [i, j] of points) c.fillRect(x + i * k - 0.7, y + j * k - 0.7, 1.4, 1.4)
}
function ruler(c, b, w, h, mode, real) {
  const d = b.k,
    v = metricStep(d, w < 440 ? 28 : 46),
    y = h - 14
  line(c, 13, y, 13 + v * d, y, muted)
  for (const a of [13, 13 + v * d]) line(c, a, y - 3, a, y + 3, muted, 1.2)
  label(c, v + ' km', 19 + v * d, y, muted, 11)
  if (w >= 390) label(c, '等比 · ' + modes[mode] + (real ? '' : ' · 轮廓'), 14, 15, ink, 12, 500)
  label(
    c,
    w < 425 ? '拖动旋转' : '拖动旋转　·　滚轮缩放　·　双击回正',
    w - 14,
    y,
    muted,
    11,
    450,
    'right',
  )
  const x = w - 40,
    t = 52
  const tris = [
    [1, 0, 0, '东', '#7fc0ec'],
    [0, -1, 0, '北', '#84eace'],
    [0, 0, 1, '上', '#efc181'],
  ]
  for (const [east, north, up, tag, color] of tris) {
    const [u, v] = b.frame.project([east, north, up])
    if (Math.hypot(u, v) < 0.25) continue
    line(c, x, t, x + 17 * u, t + 17 * v, color + 'a0', 1.25)
    label(c, tag, x + 26 * u, t + 26 * v, color, 10, 500, 'center')
  }
  disc(c, x, t, 2.3, ink)
}
function draw(c, canvas, model, s, profile, view, w, h, redraw) {
  const { site, peers, here, me, present } = model
  const extras = peers.map((q) => q.v)
  if (here) extras.push(me)
  const b = siteFrame(site, view, w, h, profile, extras)
  const { x, y, k, pin, zero } = b
  const step = metricStep(k, 42)
  sky(c, w, h, plate(environment(site.id).sky, redraw), 0.16)
  graticule(c, w, h, x, y, k)
  const blue = site.gate ? '#97cdff' : '#8ae2d7'
  const wide = Math.hypot(w, h)
  const scale = Math.max(1, site.halo, site.km, ...extras.map((v) => Math.hypot(...v)))
  for (let n = step; n < Math.min(wide / k, step * 16); n += step) ring(c, b, n, '#85c9e522')
  for (const v of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]) {
    const [i, j] = b.frame.project(v)
    line(
      c,
      x - wide * i,
      y - wide * j,
      x + wide * i,
      y + wide * j,
      v[2] ? '#98daf050' : '#8abaef39',
    )
  }
  light(c, x, y, Math.min(275, Math.max(100, scale * k)), blue, 0.17)
  if (site.halo) {
    const radius = site.halo * k
    disc(c, x, y, radius, blue + '10')
    disc(c, x, y, radius, blue + '54', 1)
    ring(c, b, site.halo, blue + '99', blue + '10')
    ring(c, b, site.halo, blue + '3d', null, 1)
    ring(c, b, site.halo, blue + '3d', null, 2)
  }
  const shape = site.hub.kind === 'fix' ? null : atFacility(c, site.spot, b, s.catalog, 4.1, redraw)
  if (!shape?.real) stencil(c, b, blue)
  const span = Math.hypot(zero.x - pin.x, zero.y - pin.y)
  if (span > 4) {
    c.save()
    c.setLineDash([3, 4])
    line(c, x, y, zero.x, zero.y, '#94ceeca6', 1)
    line(c, zero.x, zero.y, pin.x, pin.y, '#f7bd6dcc', 1)
    c.restore()
    disc(c, zero.x, zero.y, 2.3, blue)
  }
  const hits = []
  const notes = []
  function leader(p, name, col, main) {
    const fontSize = main ? 12 : 11
    c.font = '500 ' + fontSize + 'px ' + fonts
    let title = name
    while (title.length > 5 && c.measureText(title).width > Math.min(185, w - 115))
      title = title.slice(0, -2) + '…'
    const width = c.measureText(title).width + 13
    if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) return
    const dir = p.x > w * 0.61 ? -1 : 1
    for (const dy of [-24, 25, -48, 48, -72, 72])
      for (const sign of [dir, -dir]) {
        const a = p.x + sign * 29,
          u = sign > 0 ? a : a - width,
          v = p.y + dy
        if (u < 5 || u + width > w - 6 || v < 49 || v > h - 39) continue
        if (v < 90 && u + width > w - 66) continue
        if (
          notes.some((r) => r[0] < u + width + 3 && u < r[2] + 3 && r[1] < v + 12 && v - 12 < r[3])
        )
          continue
        line(c, p.x, p.y, a, v, col + '8c')
        c.fillStyle = '#03101be3'
        c.fillRect(u, v - 10, width, 20)
        c.fillStyle = col
        c.fillRect(a - 1, v - 8, 1.5, 16)
        label(c, title, u + 6, v, col, fontSize, 500)
        const box = [u, v - 10, u + width, v + 10]
        notes.push(box)
        return box
      }
  }
  function vector(u, v, tone, weight = 1.25) {
    line(c, u.x, u.y, v.x, v.y, '#050e1ac4', 3)
    line(c, u.x, u.y, v.x, v.y, tone, weight)
  }
  vector({ x, y }, pin, gold + 'b8')
  const pilot = here ? b.position(me) : null
  if (pilot && !present) {
    c.save()
    c.setLineDash([5, 4])
    vector(pilot, pin, frost)
    c.restore()
    const flow = model.pass
    if (flow && Math.hypot(pilot.x - pin.x, pilot.y - pin.y) > 88) {
      const angle = Math.atan2(pin.y - pilot.y, pin.x - pilot.x)
      for (let i = 1; i < 8; i++) {
        const p = b.position(flow.path(flow.align + (flow.duration * i) / 8))
        c.save()
        c.translate(p.x, p.y)
        c.rotate(angle)
        if (i === 2 || i === 6) {
          line(c, -3, -4, 2, 0, frost, 1.6)
          line(c, -3, 4, 2, 0, frost, 1.6)
        } else line(c, 0, -3, 0, 3, '#a7e6ffb5', 1)
        c.restore()
      }
      const a = b.position(flow.point)
      if (flow.u > 0.06 && flow.u < 0.94 && Math.hypot(a.x - x, a.y - y) > 15) {
        c.save()
        c.setLineDash([2, 3])
        line(c, x, y, a.x, a.y, '#8ecdea90')
        c.restore()
        disc(c, a.x, a.y, 3, blue)
        if (w > 425) leader(a, flow.t.toFixed(1) + ' s · ' + flow.km.toFixed(2) + ' km', blue)
      }
    }
  }
  const join = here && Math.hypot(pilot.x - pin.x, pilot.y - pin.y) < 10
  const name = model.saved ? (present ? '本舰 · ' : join ? '同向 · ' : '') + site.fix.name : '本舰'
  for (const q of peers) {
    const p = b.position(q.v)
    if (p.x < 1 || p.y < 1 || p.x > w - 1 || p.y > h - 1) continue
    disc(c, p.x, p.y, 5, '#061424')
    reticle(c, p.x, p.y, 7, '#8babcc', Math.PI / 4)
    disc(c, p.x, p.y, 1.8, '#b7d7f4')
    hits.push({ ...p, index: q.index, name: q.name })
  }
  disc(c, x, y, 6, '#061320')
  disc(c, x, y, 3, blue)
  disc(c, x, y, 7, blue + '96', 1.2)
  if (pilot && !join) {
    light(c, pilot.x, pilot.y, 24, frost, 0.55)
    disc(c, pilot.x, pilot.y, 6, '#051525')
    disc(c, pilot.x, pilot.y, 4.5, frost)
    reticle(c, pilot.x, pilot.y, 9, frost)
  }
  light(c, pin.x, pin.y, 32, gold, 0.45)
  reticle(c, pin.x, pin.y, 12, gold, Math.PI / 4)
  disc(c, pin.x, pin.y, 4, '#081325')
  disc(c, pin.x, pin.y, 2.7, gold)
  leader(pin, name, gold, true)
  leader(
    { x, y },
    site.gate ? '门心' : site.port ? '停靠信标' : site.hub.kind === 'fix' ? '航区原点' : '设施信标',
    blue,
  )
  if (pilot && !join) leader(pilot, '本舰', frost)
  for (const q of hits) q.rect = leader(q, q.name, '#a0bed5')
  ruler(c, b, w, h, view.mode, site.hub.kind === 'fix' || shape?.real)
  Object.assign(canvas.dataset, {
    mode: view.mode,
    renderer: site.hub.kind === 'fix' ? 'reference' : shape?.real ? 'model' : 'bounds',
    range: site.km.toFixed(6),
    run: site.run.toFixed(6),
    height: site.n[2].toFixed(5),
    scale: k.toFixed(5),
    near: peers.length,
  })
  return hits
}

const board = new WeakMap()
export function renderPin(canvas, model, s, choose) {
  let m = board.get(canvas)
  if (m) return m.sync(model)
  let current,
    view = { mode: 'globe' },
    frame = 0,
    hover = [],
    press,
    profile,
    last
  const post = () => {
    if (!frame && canvas.isConnected) frame = requestAnimationFrame(paint)
  }
  function paint() {
    frame = 0
    if (!canvas.isConnected) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      k = Math.min(devicePixelRatio, 2)
    if (w < 150 || h < 138) return
    const W = Math.round(w * k),
      H = Math.round(h * k)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
    }
    const c = canvas.getContext('2d', { alpha: false })
    c.setTransform(k, 0, 0, k, 0, 0)
    hover =
      view.mode === 'leg'
        ? drawMidcourse(c, canvas, current, w, h, k, post)
        : draw(c, canvas, current, s, profile, view, w, h, post)
  }
  const controls = canvas.closest('.pin-graphic')
  function buttons() {
    controls.querySelector('[data-pin-mode=leg]').hidden = !hasLeg(current.site)
    controls.querySelector('.pin-zoom').hidden = view.mode === 'leg'
    canvas.style.cursor = view.mode === 'leg' ? 'zoom-in' : 'grab'
    canvas.setAttribute(
      'aria-label',
      view.mode === 'leg'
        ? '深空航标到两端的等比航程，点击查看局部坐标'
        : '航标空间位置，拖动旋转，滚轮缩放',
    )
    for (const b of controls.querySelectorAll('[data-pin-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.pinMode === view.mode))
  }
  const lens = (rate) => {
    if (view.mode === 'leg') {
      if (rate <= 1) return
      mode('globe')
      return
    }
    view.zoom = clamp((view.zoom || 1) * rate, 0.48, 6)
    post()
  }
  function mode(v) {
    view = { mode: v }
    buttons()
    post()
  }
  function pick(e) {
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top
    return hover.find(
      (q) =>
        Math.hypot(x - q.x, y - q.y) < 10 ||
        (q.rect && q.rect[0] <= x && x <= q.rect[2] && q.rect[1] <= y && y <= q.rect[3]),
    )
  }
  controls.onclick = (e) => {
    const t = e.target.closest('button')
    if (!t) return
    if (t.dataset.pinMode) mode(t.dataset.pinMode)
    if (t.dataset.pinScale) lens(+t.dataset.pinScale)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    lens(Math.exp(clamp(-e.deltaY, -260, 260) * 0.002))
  }
  canvas.ondblclick = () => mode(hasLeg(current.site) ? 'leg' : 'globe')
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || press) return
    if (view.mode === 'leg') {
      mode('globe')
      return
    }
    canvas.setPointerCapture(e.pointerId)
    const { yaw, tilt } = angleOf(current.site, view)
    press = { x: e.clientX, y: e.clientY, id: e.pointerId, yaw, tilt }
  }
  canvas.onpointermove = (e) => {
    if (view.mode === 'leg') return
    if (!press) {
      canvas.style.cursor = pick(e) ? 'pointer' : 'grab'
      return
    }
    if (press.id !== e.pointerId) return
    const u = e.clientX - press.x,
      v = e.clientY - press.y
    if (Math.hypot(u, v) < 5 && !press.drag) return
    press.drag = true
    canvas.style.cursor = 'grabbing'
    const tilt = clamp(press.tilt + v * 0.008, -Math.PI * 0.5, Math.PI * 0.5)
    view = { mode: 'globe', yaw: press.yaw + u * 0.009, tilt, zoom: view.zoom }
    buttons()
    post()
  }
  canvas.onpointerup = (e) => {
    if (e.pointerId !== press?.id) return
    const tap = !press.drag
    press = null
    canvas.style.cursor = 'grab'
    const q = tap && pick(e)
    if (q) choose(q.index)
  }
  canvas.onpointercancel = () => {
    press = null
  }
  const resize = new ResizeObserver(post)
  resize.observe(canvas)
  const sync = (next) => {
    if (!current || current.site.id !== next.site.id || current.site.way !== next.site.way) {
      profile = silhouetteOf(next.site, s.catalog)
      view = { mode: hasLeg(next.site) ? 'leg' : 'globe' }
    } else if (
      current.saved !== next.saved ||
      (next.saved && !sameFix(current.site.fix, next.site.fix))
    ) {
      view = { mode: view.mode }
    }
    current = next
    buttons()
    const key = JSON.stringify([
      next.site.fix,
      next.me,
      next.present,
      !!next.pass,
      next.saved,
      next.peers,
      s.saver,
    ])
    if (last !== key || !canvas.dataset.renderer) post()
    last = key
  }
  board.set(canvas, { sync })
  sync(model)
}
