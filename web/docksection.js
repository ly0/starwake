// The longitudinal cut and the axial view share a physical origin. X is
// distance into the open cylinder in km. No game state is written here.
import { escapeHTML, icon } from './icons.js'
import { portFit, metres } from './stationfit.js'
import { serviceBay } from './stationgauge.js'

const duration = 9200
const smooth = (t) => t * t * (3 - 2 * t)
const radius = serviceBay.bore / 2000
const stop = serviceBay.depth / 2000
const guard = serviceBay.margin / 1000
const clamp = (n, l, h) => Math.max(l, Math.min(h, n))
export function sectionReading(catalog, plates, permit) {
  if (plates.length !== 2) return
  const port = plates.find((p) => p.site && !p.site.gate && !p.site.yard)
  const ship = plates.find((p) => !p.site)
  if (!port || !ship) return
  const fit = portFit(catalog, ship)
  if (!fit) return
  const go = permit === 'yes' && fit.fits
  const swept = fit.span / 2000
  const start = -swept - 0.58 - serviceBay.lead / 1000
  return { port, ship, fit, go, swept, start, end: go ? stop : -swept - guard }
}

export function sectionFrame(state, w, h, u, axial) {
  const { start, end, swept, go } = state
  const x = start + (end - start) * smooth(u)
  const stacked = w < 780 || w / h < 1.12
  const aside = stacked ? 0 : clamp(0.221 * w, 239, 340)
  const bottom = stacked ? (h < 430 ? 82 : 108) : 54
  const width = w - aside,
    height = h - bottom
  const min = Math.min(-5.75, start - swept - 0.61)
  const max = serviceBay.depth / 1000 + 1.36
  const bounds = axial ? 2 * Math.max(5.25, swept + 0.94) : max - min
  const fullHeight = 2 * Math.max(5.08, swept + 0.52)
  const inset = height < 328 ? 26 : 52
  const k = Math.max(
    0.01,
    Math.min((width - (width < 470 ? 24 : 80)) / bounds, Math.max(50, height - inset * 2) / fullHeight),
  )
  const cx = width * 0.5 - (axial ? 0 : (max + min) * k * 0.5)
  const cy = height * 0.5
  const status = !go
    ? state.fit.fits
      ? '未获准入'
      : '超出净空'
    : x < -swept
      ? '接近坞口'
      : x < swept
        ? '通过坞口'
        : u < 0.998
          ? '移入泊位'
          : '停稳'
  return { cx, cy, k, w, h, width, height, x, axial, u, status, stacked, inset }
}
const colors = {
  ink: '#deedf7',
  ice: '#82dff2',
  faint: '#7e9bb4',
  amber: '#ffd197',
  red: '#ff9686',
  green: '#8bf6d5',
}
function overlay(c, under, f, state) {
  const { cx, cy, k, w, h, width, height, x, axial, inset } = f
  const { swept, go } = state
  const X = (q) => cx + q * k,
    Y = (q) => cy + q * k
  const fine = height < 335 || width < 530
  const font = (fine ? '10' : '12') + 'px system-ui,sans-serif'
  function path(canvas, points, stroke, dash = []) {
    canvas.beginPath()
    for (let j = 0; j < points.length; j++) canvas[j ? 'lineTo' : 'moveTo'](...points[j])
    canvas.setLineDash(dash)
    canvas.strokeStyle = stroke
    canvas.stroke()
    canvas.setLineDash([])
  }
  const line = (a, b, stroke, dash) => path(c, [a, b], stroke, dash)
  const circle = (x, y, r, color, dash = []) => {
    c.setLineDash(dash)
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.strokeStyle = color
    c.stroke()
    c.setLineDash([])
  }
  const label = (text, x, y, color = colors.ink, angle = 0) => {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.font = font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const m = c.measureText(text).width + 14
    c.fillStyle = '#071321e8'
    c.fillRect(-m / 2, -10, m, 20)
    c.fillStyle = color
    c.fillText(text, 0, 0)
    c.restore()
  }
  const range = (x1, x2, y, text, color, flip = false) => {
    c.save()
    if (flip) c.transform(0, 1, -1, 0, y, 0)
    const d = flip ? 0 : y
    line([x1, d], [x2, d], color)
    for (const p of [x1, x2]) line([p, d - 5], [p, d + 5], color)
    if (flip) c.restore()
    if (text) {
      if (flip) label(text, y, (x1 + x2) * 0.5, color, -Math.PI * 0.5)
      else label(text, (x1 + x2) * 0.5, y, color)
    }
    if (!flip) c.restore()
  }
  under.clearRect(0, 0, w, h)
  c.clearRect(0, 0, w, h)
  c.save()
  c.beginPath()
  c.rect(0, 0, width, height)
  c.clip()
  const gap = k * (k < 20 ? 2 : 1)
  if (gap > 2) {
    for (let i = cx % gap; i <= width; i += gap)
      path(
        under,
        [
          [i, 0],
          [i, height],
        ],
        '#9ae7ff13',
      )
    for (let i = cy % gap; i <= height; i += gap)
      path(
        under,
        [
          [0, i],
          [width, i],
        ],
        '#9ae7ff13',
      )
  }
  const tone = go ? colors.green : colors.red
  const at = axial ? cx : X(x)
  if (axial) {
    circle(cx, cy, k * radius, colors.ice)
    circle(cx, cy, k * (radius - guard), colors.amber + 'bd', [5, 5])
    for (let i = 0; i < 72; i++) {
      const q = (i * Math.PI) / 36
      const r = (n) => [cx + Math.cos(q) * n, cy + Math.sin(q) * n]
      line(r(radius * k + 2), r(radius * k + (i % 9 ? 6 : 12)), i % 9 ? '#badaea6b' : colors.ice)
    }
    range(X(-radius), X(radius), inset / 2, 'Ø ' + metres(serviceBay.bore), colors.ice)
  } else {
    const d = serviceBay.depth / 1000
    for (const sign of [-1, 1]) {
      const wall = Y(sign * radius)
      line([cx, wall], [X(d), wall], colors.ice + 'bd')
      const a = Y(sign * (radius - guard))
      line([cx, a], [X(d), a], colors.amber + 'ac', [5, 5])
      c.fillStyle = '#f4b85819'
      c.fillRect(cx, Math.min(wall, a), k * d, k * guard)
    }
    line([cx, inset * 0.55], [cx, height - inset * 0.73], colors.ice + 'd0', [8, 4])
    line([X(d), inset * 0.55], [X(d), Y(radius) + 10], colors.ice + 'aa', [4, 4])
    range(cx, X(d), inset * 0.5, '净深 ' + metres(serviceBay.depth), colors.ice)
    const left = Math.min(width - 12, X(d) + clamp(k * 0.81, 15, 44))
    range(Y(-radius), Y(radius), left, fine ? '' : 'Ø ' + metres(serviceBay.bore), colors.ice, true)
    if (go && x < stop - 0.1) {
      line([at + swept * k + 2, cy], [X(stop + swept), cy], colors.ice + '87', [6, 6])
      line([X(stop + swept), cy], [X(stop + swept) - 7, cy - 4], colors.ice)
      line([X(stop + swept), cy], [X(stop + swept) - 7, cy + 4], colors.ice)
    }
    if (!fine) label('坞口', cx, height - inset * 0.41, colors.ice)
  }
  circle(at, cy, swept * k, tone, [5, 5])
  if (!fine || k * swept > 14) {
    for (let j = 0; j < 4; j++) {
      c.beginPath()
      c.arc(at, cy, swept * k + 2, (j * Math.PI) / 2 - 0.137, (j * Math.PI) / 2 + 0.137)
      c.strokeStyle = tone
      c.stroke()
    }
  }
  if (k * swept < 4) {
    line([at - 6, cy], [at + 6, cy], tone)
    line([at, cy - 6], [at, cy + 6], tone)
  }
  let y = cy + swept * k + 20
  const size = axial ? state.fit.beam || state.fit.span : state.fit.length
  const measure = axial ? (state.fit.beam ? '舰宽 ' : '回转直径 ') : '舰长 '
  const x1 = at - size * 0.0005 * k,
    x2 = at + size * 0.0005 * k
  if (!fine || x2 - x1 > 74) range(x1, x2, Math.min(height - 16, y), measure + metres(size), tone)
  if (!fine) {
    label('1 km', 54, height - 24, colors.faint)
    range(90, 90 + k, height - 24, '', colors.faint)
  }
  c.restore()
}

export const sectionPanel = () => `<aside class="lf-station-section" hidden aria-label="坞口净空">
 <div class="lf-dimensions"></div>
 <div class="lf-rehearse">
  <button type="button" data-section-op="play" aria-label="暂停"></button>
  <output data-bay-stage></output>
  <input type="range" min="0" max="1000" value="0" aria-label="入坞示意进度">
  <button type="button" data-section-op="long" aria-pressed="true">纵剖面</button>
  <button type="button" data-section-op="axis" aria-pressed="false">正视坞口</button>
 </div>
</aside>`

export function bayStudy(dialog, game, view, ink, lines, reduced) {
  const button = dialog.querySelector('[data-bench=section]')
  const pane = dialog.querySelector('.lf-station-section')
  const slider = pane.querySelector('input')
  const b = (k) => pane.querySelector('[data-section-op="' + k + '"]')
  const stage = pane.querySelector('output')
  const info = pane.querySelector('.lf-dimensions')
  let state,
    u = 0,
    playing = false,
    axial = false,
    active = false,
    lastText = ''
  function play(v) {
    playing = v
    const title = v ? '暂停' : u >= 1 ? '回放' : '继续'
    const control = b('play')
    control.innerHTML = icon(v ? 'pause' : u >= 1 ? 'repeat' : 'play', 14) + title
    control.setAttribute('aria-label', title)
  }
  function select(plates) {
    state = sectionReading(game.catalog, plates, dialog.dataset.berth)
    button.hidden = !state
  }
  function open() {
    if (!state || active) return
    const { fit, ship, port, go } = state
    const pair = (a, n) => `<div><dt>${a}</dt><dd>${n}</dd></div>`
    const gap = fit.side
    info.innerHTML = `<strong>${escapeHTML(ship.name)}<small>${escapeHTML(ship.part)}</small></strong>
      <p>${escapeHTML(port.name)}</p>
      <dl>${pair('舰船全长', metres(fit.length))}${pair('回转直径', metres(fit.span))}
      ${pair('坞口直径', metres(fit.bore))}${pair('可用净深', metres(fit.depth))}
      ${pair(gap < 0 ? '单侧超出' : '单侧余量', metres(Math.abs(Math.floor(gap))))}
      ${pair('单侧预留', metres(fit.margin))}</dl>
      <div class="lf-section-legend"><i></i>舰体回转范围<i></i>安全边界</div>
      <p>${go ? '舰体居中时，两侧和前后均有足够空间。' : fit.fits ? '尺寸通过，当前泊位不接收本舰。' : '舰体超过泊位净空，仅展示外侧位置。'}</p>
      <small>等比例示意 · 无航行指令</small>`
    active = true
    u = reduced.matches ? 1 : 0
    axial = false
    pane.hidden = false
    button.textContent = '返回同尺'
    button.setAttribute('aria-pressed', 'true')
    dialog.dataset.section = 'long'
    play(!reduced.matches)
    for (const k of ['long', 'axis']) b(k).setAttribute('aria-pressed', k === 'long')
  }
  function close() {
    if (!active) return
    pane.hidden = true
    button.textContent = '坞口剖面'
    button.setAttribute('aria-pressed', 'false')
    active = playing = false
    delete dialog.dataset.section
    delete dialog.dataset.bayStep
    delete dialog.dataset.bayX
  }
  function op(action) {
    if (action === 'play') {
      if (u >= 1) u = 0
      play(!playing)
    } else if (action === 'long' || action === 'axis') {
      axial = action === 'axis'
      dialog.dataset.section = action
      for (const k of ['long', 'axis']) b(k).setAttribute('aria-pressed', k === action)
    }
  }
  pane.addEventListener('click', (e) => op(e.target.closest('[data-section-op]')?.dataset.sectionOp))
  slider.addEventListener('input', () => {
    play(false)
    u = +slider.value / 1000
  })
  function draw(w, h, ms, dt) {
    if (playing && !document.hidden) {
      u = clamp(u + (dt * 1000) / duration, 0, 1)
      if (u >= 1) play(false)
    }
    const f = sectionFrame(state, w, h, u, axial)
    const value = String(Math.round(1000 * u))
    if (slider.value !== value) slider.value = value
    const caption =
      f.status + (f.width > 620 ? ' · ' + (f.x < 0 ? '坞外 ' : '入坞 ') + metres(Math.abs(f.x) * 1000) : '')
    if (lastText !== caption) stage.textContent = lastText = caption
    slider.setAttribute('aria-valuetext', caption)
    pane.style.setProperty('--bay-width', f.width + 'px')
    pane.style.setProperty('--bay-height', f.height + 'px')
    pane.classList.toggle('across', f.stacked)
    dialog.dataset.bayStep = value
    dialog.dataset.bayX = String(Math.round(f.x * 1000))
    dialog.dataset.pxKm = f.k.toFixed(4)
    overlay(ink, lines, f, state)
    view.section(state, f, ms / 1000)
  }
  return {
    select,
    open,
    close,
    draw,
    op,
    get playing() {
      return playing
    },
    get active() {
      return active
    },
  }
}
