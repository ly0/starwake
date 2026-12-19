import { icon, dist } from './icons.js'
import { forecastKeels } from './keelpanel.js'
import { vesselID, vesselInfo } from './vessels.js'
import { orbitOf } from './astrometry.js'
import { rate } from './relative.js'
import { pulseLeft } from './propulsion.js'
import { panelBounds } from './contactlabels.js'
import { comparison, surveyPower, trackedVessel } from './passcourse.js'
import { drawPassing, rangeAt, rangeGraph, inks } from './passplot.js'

const readings = [
  ['drive', '目标航速', 'm/s'],
  ['change', '变速', 'm/s²'],
  ['radial', '径向', 'm/s'],
  ['speed', '相对', 'm/s'],
]
const decisions = [
  ['current', '保持'],
  ['matched', '并航'],
  ['brake', '断推'],
]
const fmt = (n) => (n < 1 ? Math.round(n * 1000) + ' m' : n.toFixed(2) + ' km')
const seconds = (n) => n.toFixed(1) + ' s'
const blocked = (m) =>
  !m || m.docked || ['jump', 'align', 'receive', 'cross', 'slip', 'spool', 'standby'].includes(m.action)
const set = (el, str) => {
  if (el.textContent !== str) el.textContent = str
}
const short = (s) => Math.round(s) + ' m/s'
const address = '双方中心的三维间距，目标保持当前速度向量'
function controls() {
  return `<section class="pass-id">
   <img alt="" width="75" height="47"/><div><strong></strong><small></small></div>
   <button data-pass="pair" title="切换双舰同框" aria-pressed="false">${icon('fleet', 15)}同框</button>
   <button data-pass="trails" title="让两舰和双方六秒航迹同时入镜" aria-pressed="false">航迹</button></section>
   <div class="pass-data">${readings.map(([key, label, unit]) => `<div><small>${label}</small><b data-observed="${key}">—</b><small>${unit}</small></div>`).join('')}</div>
   <div class="pass-graph">
   <div><strong>间距预报 <small>km</small></strong><span><i></i>目标等速</span><b id="pass-now"></b></div>
   <canvas width="648" height="232" aria-label="当前、匹配与断推的六秒间距预报"></canvas>
   <div class="pass-cursor"><button data-pass="closest" title="跟踪选中方案下的最近点" aria-pressed="false">近点</button><input id="pass-second" type="range" min="0" max="6" step=".1" value="6" aria-label="查看几秒后的预计间距"/><output for="pass-second">6.0 s</output></div>
   </div>
   <div class="pass-rows" title="${address}">
    <div><span>选择预报</span><span>最近间距</span><span>时刻</span><span id="pass-then">6 秒后</span></div>
    ${decisions.map(([id, title]) => `<button type="button" data-path="${id}" style="--t:${inks[id]}" aria-pressed="false"><span><i></i><b>${title}</b></span><span>—</span><span>—</span><span>—</span></button>`).join('')}
   </div>
   <div class="pass-status" id="pass-status"></div>
   <div class="pass-announcement" role="status"></div>
   <div class="pass-helm">
    <button data-pass="brake" title="执行断推并停止当前自动任务 [空格]">${icon('stop', 15)}断推</button>
    <button data-pass="match" aria-describedby="pass-status" title="按目标当前速度向量设置巡航。会中断原航线，不会自动跟随。">${icon('fleet', 16)}<b>并航</b></button>
   </div>
   <div class="pass-note">并航只调整一次航向和推力。持续跟随可按 E。</div>`
}

export function passingDesk(s, { view, toast, act, makeSpace, fold }) {
  const panel = document.querySelector('#overview')
  const root = panel.querySelector('#passing')
  const back = panel.querySelector('#pass-back')
  const enable = panel.querySelector('#open-watch')
  const openLabel = enable.title
  let contact = '',
    q = null,
    choice = 'current',
    at = 6,
    track = false
  let pending = null,
    framing = false
  const el = (q) => root.querySelector(q)
  root.innerHTML = controls()
  const slider = el('#pass-second'),
    canvas = el('canvas')
  const go = el('[data-pass=match]')
  const active = () => !!contact
  const orderChoice = () => q?.[choice]
  const fresh = () => (track && orderChoice() ? orderChoice().near : at)
  const paired = () => active() && view.wingFocus() === contact
  function syncCamera() {
    if (!paired()) framing = false
    for (const mode of ['pair', 'trails']) {
      const button = el('[data-pass=' + mode + ']')
      const state = String(paired() && framing === (mode === 'trails'))
      if (button.getAttribute('aria-pressed') !== state) button.setAttribute('aria-pressed', state)
    }
    el('[data-pass=trails]').disabled = !view.available || !orderChoice()
  }
  function close() {
    if (!active()) return false
    if (paired()) view.leaveWorld()
    contact = ''
    framing = false
    pending = q = null
    root.hidden = true
    back.hidden = true
    panel.classList.remove('passing')
    enable.title = openLabel
    delete root.dataset.focus
    delete root.dataset.mode
    return true
  }
  function framePair(mode) {
    observe()
    if (!active() || !view.available) return
    const fit = mode === 'trails'
    const leave = paired() && (!mode || framing === fit)
    if (!paired() || leave) {
      view.leaveWorld()
      if (!leave) view.pair(s.scene.sector.id, orbitOf(s), contact)
    }
    framing = fit && !leave
    syncCamera()
    if (framing && innerWidth < 900) fold('List', true)
  }
  function traces(id, mid) {
    const selected = orderChoice()
    if (!active() || !framing || id !== contact || !selected) return
    return [selected.path, q.target].map((p) =>
      p.course.slice(0, selected.gaps.length).map((v) => [v.x - mid.x, v.z - mid.y, -v.y - mid.z]),
    )
  }
  function toggle() {
    if (close()) return
    const peer = s.target()
    if (!trackedVessel(peer)) return toast('请在本地选择一艘飞行中的舰船', false)
    if (blocked(s.self) || !s.features?.inertia) return toast('进入常规航行后可使用并航仪', false)
    contact = peer.id
    pending = null
    choice = 'current'
    at = 6
    track = false
    root.hidden = false
    back.hidden = false
    panel.classList.add('passing')
    enable.title = '编辑总览方案 [Alt+O]'
    if (panel.classList.contains('collapsed')) {
      makeSpace()
      fold('List', false)
    }
    el('.pass-id img').src = 'media/hulls/' + vesselID(peer) + '.webp'
    el('.pass-id strong').textContent = peer.name
    el('.pass-id strong').title = peer.name
    el('.pass-id small').textContent = vesselInfo(vesselID(peer), s.catalog)?.name || '本地舰船'
    el('[data-pass=pair]').disabled = !view.available
    syncCamera()
    root.scrollTop = 0
    refresh()
  }

  function observe() {
    if (!active()) return
    const peer = s.target()
    if (!trackedVessel(peer) || peer.id !== contact || blocked(s.self) || s.filter === 'system' || !s.me) close()
  }
  function redraw() {
    const picked = orderChoice(),
      cursor = fresh()
    slider.disabled = !picked
    slider.value = cursor.toFixed(1)
    slider.setAttribute('aria-valuetext', seconds(cursor))
    set(el('output'), seconds(cursor))
    el('[data-pass=closest]').disabled = !picked
    el('[data-pass=closest]').setAttribute('aria-pressed', String(track))
    set(el('#pass-then'), cursor === 0 ? '现在' : cursor.toFixed(1) + ' s 后')
    for (const [key] of decisions) {
      const row = el('[data-path=' + key + ']')
      const f = q?.[key]
      row.disabled = !f
      row.setAttribute('aria-pressed', String(!!f && key === choice))
      if (key === 'current') set(row.querySelector('b'), q?.mode === 'straight' ? '等速' : '保持')
      if (key === 'matched') set(row.querySelector('b'), q?.order?.short ? '同向' : '并航')
      row.classList.toggle('close-pass', f?.close != null)
      set(row.children[1], f ? fmt(f.range) : '—')
      set(row.children[2], f ? seconds(f.near) : '—')
      set(row.children[3], f ? (cursor <= f.end + 1e-8 ? fmt(rangeAt(f, q.target, cursor)) : f.cut || '—') : '—')
    }
    rangeGraph(canvas, q, choice, cursor)
    root.dataset.mode = choice
    root.style.setProperty('--pass-tone', inks[choice])
    root.style.setProperty('--pass-progress', ((cursor / 6) * 100).toFixed(2) + '%')
  }
  function refresh() {
    observe()
    if (!active()) return
    const m = s.self,
      other = s.target()
    const sample = other.flightVector
    const d = s.brief?.stats?.drive
    const local = d && s.throttle.inspect(s, d, surveyPower(d, m, sample))
    q = d && !local?.status ? comparison(d, m, s.me, other, sample, local?.probe) : null
    forecastKeels(s, other, q)
    const power = q?.order
    root.dataset.focus = contact
    set(el('#pass-now'), dist(other.distance))
    const measured = {
      drive: sample ? (sample.estimated ? '≈' : '') + Math.round(Math.hypot(...sample.v)) : '—',
      change: rate(other, 'speedChange'),
      radial: rate(other.vector, 'radial'),
      speed: rate(other.vector, 'speed'),
    }
    for (const [key, value] of Object.entries(measured)) set(el('[data-observed="' + key + '"]'), value)
    if (q && !orderChoice()) choice = 'current'
    syncCamera()
    const note = el('.pass-status')
    const report = orderChoice()
    const cut = report?.cut
    const close = report?.close
    const warning = power?.short || cut || q?.matched?.cut || close != null
    const changing = pulseLeft(m) > 0 && power
    const after = changing ? ' · ' + seconds(pulseLeft(m)) + ' 后限速 ' + short(power.cold) : ''
    const hint = power ? (power.short ? '目标更快，同向上限 ' : '巡航目标 ') + short(power.cap) + after : ''
    const feedback = pending && performance.now() < pending.until ? pending.text : ''
    note.classList.toggle('alert', !!warning)
    let message =
      local?.status ||
      (!sample
        ? '等待目标航速'
        : !q
          ? '等待本舰速度更新'
          : cut
            ? '预报在 ' + seconds(report.end) + ' 后截止 · ' + cut
            : q.matched?.cut
              ? '并航预报提前截止 · ' + q.matched.cut
              : q.estimated
                ? '接驳航速由相邻位置估算，仅供观察'
                : !power
                  ? '目标低于最小巡航档，可断推滑行'
                  : hint)
    if (close != null && !cut && !q?.matched?.cut)
      message = `${close < 0.1 ? '两舰贴近' : '约 ' + seconds(close) + ' 后贴近'} · 外廓合计 ${Math.round(q.radius * 1000)} m`
    if (feedback && !warning) message = feedback
    const status = note.dataset.messageType
    if (status !== message) {
      set(note, message)
      note.dataset.messageType = message
    }
    const caption = el('.pass-note')
    set(
      caption,
      close != null
        ? '黄色标记为接触预警。目标转向后，预报随之更新。'
        : q?.mode === 'straight'
          ? '等速线不推演自动转向。并航一次会切换到手动巡航。'
          : '并航只调一次航向和推力。持续保持间距按 E。',
    )
    go.disabled = !power || !!q.matched?.cut || !!local?.status || !q?.matched
    const blockedText = q?.matched?.cut
      ? '航迹受阻'
      : local?.status
        ? '等待轮廓'
        : q?.estimated
          ? '仅可观察'
          : sample
            ? '无可用档位'
            : '等待航速'
    const title = go.disabled ? blockedText : (power.short ? '同向 ' : '并航 ') + power.value + '%'
    set(go.querySelector('b'), title)
    // Announce state changes and orders without reading out shifting
    // speeds every time the server publishes a new sample.
    set(el('.pass-announcement'), go.disabled ? blockedText : feedback)
    redraw()
  }
  function command(kind) {
    if (!active()) return
    refresh()
    if (!active()) return
    if (kind === 'brake') {
      if (!act('stop')) return
      pending = { text: '已下达断推指令，余速将逐渐衰减', until: performance.now() + 2200 }
    } else {
      if (go.disabled || !q?.order) return
      const { axis, value } = q.order
      if (!s.throttle.parallel(axis, value)) return
      pending = { text: '已下达同向巡航指令 · ' + value + '% 推力', until: performance.now() + 2200 }
    }
    choice = 'current'
    refresh()
  }
  // Space stays a flight command even just after dragging the cursor
  // or clicking a preview. Enter activates the focused control.
  function key(ev) {
    if (!active() || ev.isComposing || ev.shiftKey || ev.metaKey || ev.ctrlKey) return false
    if (!root.contains(ev.target) && ev.target !== back) return false
    const stop = !ev.altKey && ev.code === 'Space'
    if (!stop && !(ev.altKey && ev.code === 'KeyR')) return false
    ev.preventDefault()
    if (!ev.repeat) {
      if (stop) command('brake')
      else close()
    }
    return true
  }
  back.addEventListener('click', () => {
    close()
    enable.focus({ preventScroll: true })
  })
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b || !active() || b.disabled) return
    if (b.dataset.path) {
      choice = b.dataset.path
      refresh()
    }
    const action = b.dataset.pass
    if (action === 'closest') {
      track = !track
      redraw()
    }
    if (action === 'pair' || action === 'trails') framePair(action)
    if (action === 'match' || action === 'brake') command(action)
  })
  slider.oninput = () => {
    track = false
    at = slider.valueAsNumber
    redraw()
  }
  const label = { after: 0, last: -1 }
  function draw(ctx, project, w, h, right, focus, hulls, marks) {
    if (!active() || !q || document.body.classList.contains('cinema') || (focus && focus !== contact)) return
    const phone = w < 900
    const rect = { left: phone ? 8 : 62, right: right - 5, top: phone ? 66 : 36, bottom: h - (phone ? 107 : 130) }
    if (focus && (performance.now() >= label.after || w !== label.w || h !== label.h)) {
      label.panels = panelBounds()
      label.panels.push(document.querySelector('.local-pair').getBoundingClientRect())
      label.w = w
      label.h = h
      label.after = performance.now() + 120
    }
    label.marks = marks
    label.id = contact
    return drawPassing(ctx, project, rect, q, choice, fresh(), hulls, focus ? label : null)
  }
  return { active, toggle, close, observe, refresh, draw, framePair, traces, key }
}
