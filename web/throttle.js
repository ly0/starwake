import { plotSpeed, speedForecast } from './speedforecast.js'
import { helmWatch } from './helmwatch.js'
import { drawBurn } from './thrustline.js'
import { rate } from './relative.js'
import { coastFor, drawCoast } from './coast.js'
import { regulated, selectedPower, governorTitle, controlAdvice } from './governor.js'
import { handBearing, speedMetres } from './vectorhelm.js'
import { flightDial, markerAngle } from './flightdial.js'
import {
  coastDrive,
  coastTicks,
  glide,
  pulseLeft,
  rangeLabel,
  thresholdTime,
  tonnes,
  topSpeed,
} from './propulsion.js'
import { flightCommand, sectionOf } from './spatial.js'
import { icon } from './icons.js'
const braking = (m) =>
  m.helm?.motion && m.helm.command && m.helm.motion.reduce((dot, v, i) => dot + v * m.helm.command[i], 0) < 0
export function motionLabel(m, label) {
  if (m.action === 'castoff') return m.helm?.departure?.phase === 'brake' ? '离港减速' : '引导离港'
  if (['approach', 'mine', 'hold'].includes(m.action) && braking(m) && m.speed) return '进场减速'
  if (m.action === 'mine' && !m.sensors?.extracting) {
    const t = m.sensors?.tracks.find((c) => c.id === m.target)
    return t?.left && !t.waiting ? '锁定矿脉' : m.speed ? '接近矿脉' : '准备采矿'
  }
  if (m.sensors?.fire && m.action === 'attack') return '锁定中'
  if (m.action === 'idle' && m.speed) return '滑行减速'
  if (m.action === 'cruise') return '巡航 ' + m.target + '%'
  if (m.helm?.percent && m.helm.percent < 100) return label + ' ' + m.helm.percent + '%'
  if (m.alignment?.runway) return '调整航位'
  return label
}
export function steeringLabel(m) {
  const a = m.alignment
  if (!a) return ''
  if (a.runway) return '调整航位'
  return `${m.speed} / ${Math.ceil(a.limit * 0.75)} m/s　${m.speed ? a.angle.toFixed(1) + '°' : '—'}　${(a.left / 5).toFixed(1)} s`
}

export function throttle(s, { send, route, act, toast }) {
  const cursor = handBearing(s)
  const ring = document.querySelector('.speed'),
    hub = ring.parentElement
  const tab = document.createElement('button'),
    box = document.createElement('section')
  tab.id = 'drive-tab'
  tab.type = 'button'
  tab.hidden = true
  tab.title = '航速控制 · 设置推力和查看减速余程 [Alt+A]'
  tab.setAttribute('aria-label', '航速控制')
  tab.setAttribute('aria-controls', 'drive-console')
  tab.setAttribute('aria-expanded', 'false')
  tab.innerHTML = icon('boost', 13) + '<span>推力</span>'
  box.id = 'drive-console'
  box.hidden = true
  box.setAttribute('aria-label', '航速控制')
  box.innerHTML = `<header>${icon('boost', 17)} 航速控制 <button type="button" data-lights title="港外试航 [Alt+U]" hidden>试航</button><button type="button" data-coast aria-pressed="true" title="标出此刻切断推力的预计停点">停点</button><button type="button" data-forecast aria-pressed="false" title="切换 12 秒实录和 6 秒航速预报。琥珀线预报航迹，短刻度间隔一秒，红线标出可能接触站壁或门框的时刻。青色短横线提示最初的断推余量，未计输入延迟。">预报</button><span data-helm="mode"></span><button type="button" data-close-helm aria-label="关闭航速控制">${icon('close', 16)}</button></header>
  <div class="helm-heading"><span>实速 <b data-helm="speed"></b> m/s</span><span data-helm="setting"></span></div>
  <svg viewBox="0 0 284 52" class="helm-trace" role="img" aria-label="近 12 秒实际航速">
  <path class="d-grid" d="M0 1H284M0 13H284M0 25H284M0 37H284M0 49H284M71 0V49M142 0V49M213 0V49"/>
  <path class="d-fill"/><path class="d-ref"/><path class="d-proposal"/>
  <text class="d-past" x="3" y="10">12 s</text>
  <g class="d-future">
    <rect x="142" y="1" width="141" height="48"/>
    <path class="d-division" d="M142 0V50"/><path class="d-reaction"/>
    <path class="d-expiry"/><path class="d-terminal"/>
    <path class="d-forecast"/><circle class="d-end" r="2.6"/>
    <text x="278" y="10" text-anchor="end">+6 s</text>
  </g>
  <path class="d-impact"/><circle class="d-current" r="2.2" cx="282"/></svg>
  <div class="helm-scale"><span data-helm="rate"></span><span data-helm="forecast" title="按当前航向、推力、剩余增压和附近设施的形状试算。预测止于第一次可能的接触。" hidden></span><span data-helm="limit"></span></div>
  <div class="helm-order"><label for="drive-slider">推力</label><input type="range" min="0" max="100" step="1" value="0" id="drive-slider" aria-label="沿当前航向设定推力百分比" title="松手下达指令，按 Esc 取消试调，按空格断推"/><output for="drive-slider"></output></div>
  <div class="helm-steps">${[0, 25, 50, 75, 100].map((n) => `<button type="button" data-thrust="${n}">${n ? n + '%' : '停车'}</button>`).join('')}</div>
  <div class="helm-rudder"><button type="button" data-aim="along" title="以选中目标此刻的方位为新航向，持续巡航">${icon('approach', 14)} 转向目标</button><button type="button" data-aim="reverse">${icon('repeat', 14)} 反向推进</button></div>
  <div class="helm-foot"><span title="当前速度下切断推力的滑行距离和时间。预估考虑剩余增压时间、港口、星门和航区边界"><span data-helm="drift">滑行余程</span> <b data-helm="distance"></b> <i data-helm="time"></i></span><span data-helm="tau" title="静止起步至 75% 巡航速度"></span></div>
  <div class="helm-advice" data-helm="advice"></div>
  <div class="helm-track" hidden>
    <span title="负值接近，正值远离">径向 m/s<b data-helm="radial"></b></span>
    <span title="垂直于视线的相对速度">横向 m/s<b data-helm="cross"></b></span>
    <span title="横向速度除以距离">角速 rad/s<b data-helm="angular"></b></span>
  </div>`
  hub.append(tab, box)
  const $ = (q) => box.querySelector(q)
  const slider = $('input'),
    aim = $('[data-aim=along]')
  const steering = box.querySelectorAll('[data-thrust], [data-aim], #drive-slider')
  const coastButton = $('[data-coast]')
  const forecastButton = $('[data-forecast]')
  const chart = $('.helm-trace')
  const readout = $('[data-helm=forecast]')
  const watch = helmWatch(() => {
    if (!box.hidden) refresh()
    s.passing?.refresh()
  })
  let track = null
  let forecast = false,
    dialDraft = null
  // Keep the active range command and its shortcut together. On compact
  // bridges the expanded instruments occupy its usual position.
  const bearing = document.querySelector('#bearing')
  const anchor = document.createComment('range shortcut')
  bearing.before(anchor)
  const telemetry = $('.helm-track')
  let driftPlan = null,
    showCoast = true
  const counter = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  counter.id = 'helm-marker'
  counter.setAttribute('d', 'M77 1H83L80 12Z')
  counter.setAttribute('fill', '#ffcf89')
  counter.style.display = 'none'
  ring.querySelector('svg').append(counter)
  let rect = null
  function position() {
    const size = ring.offsetWidth,
      centre = ring.offsetLeft + size / 2
    tab.style.left = Math.round(innerWidth < 900 ? centre + size * 0.46 : centre - size * 0.49) + 'px'
    tab.style.top = Math.round(ring.offsetTop + ring.offsetHeight - Math.max(21, size * 0.19)) + 'px'
    const bounds = hub.getBoundingClientRect(),
      left = bounds.left,
      room = innerWidth - left,
      slide = innerWidth >= 1520 ? 196 : innerWidth >= 1250 ? 144 : 0,
      half = box.offsetWidth / 2 || Math.min(158, (innerWidth - 18) / 2)
    box.style.setProperty('--helm-room', Math.max(122, Math.floor(bounds.top - 10)) + 'px')
    box.style.left =
      Math.round(
        Math.max(
          half + 6 - left,
          Math.min(innerWidth < 630 ? innerWidth * 0.5 - left : centre + slide, room - half - 6),
        ),
      ) + 'px'
    rect = box.hidden ? null : box.getBoundingClientRect()
  }
  const resize = new ResizeObserver(position)
  resize.observe(hub)
  resize.observe(ring)
  resize.observe(box)
  window.addEventListener('resize', position)
  const trace = []
  let lastSite,
    pending,
    editing = false,
    held = null,
    cancelled = false,
    order
  const blocked = (m) =>
    !m ||
    m.docked ||
    ['slip', 'cross', 'receive'].includes(m.action) ||
    !s.features?.inertia ||
    !s.brief?.stats?.drive
  function cancelSlider() {
    if (held === null && !editing) return false
    cancelled = true
    held = null
    editing = false
    order = undefined
    return true
  }
  function close() {
    if (box.hidden) return false
    cancelSlider()
    box.hidden = true
    track = null
    anchor.after(bearing)
    editing = false
    tab.setAttribute('aria-expanded', 'false')
    return true
  }
  function toggle() {
    if (close()) return
    if (blocked(s.self)) return toast('离港后可控制常规推进', false)
    tab.setAttribute('aria-expanded', 'true')
    box.append(bearing)
    box.hidden = false
    box.scrollTop = 0
    position()
    order = undefined
    refresh()
  }
  function set(key, val) {
    const el = $('[data-helm=' + key + ']')
    if (el.textContent !== val) el.textContent = val
  }
  function orderLabel() {
    $('output').textContent = slider.value + '%'
    slider.style.setProperty('--setting', slider.value + '%')
    slider.setAttribute('aria-valuetext', slider.value + '%')
  }
  // One server step can contain several quick inputs. Apply a second
  // nudge (or turn) to the last requested setting until its echo arrives.
  function setting(or) {
    if (pending && performance.now() < pending.until) return pending.value
    return selectedPower(s.self, or)
  }
  function nudge(delta) {
    if (blocked(s.self)) return false
    const n = setting(s.self.action === 'idle' ? 0 : 100)
    const next = Math.max(0, Math.min(100, n + delta))
    if (next !== n) adjust(next)
    return true
  }
  function steer(axis) {
    if (blocked(s.self) || !s.scene) return toast('抵达后再改变航向', false)
    const value = setting(100) || 100
    adjust(value, 'along', axis)
  }
  function adjust(value, mode = '', direction) {
    if (blocked(s.self) || !s.scene) return
    if (s.self.helm?.ballast) return toast('本轮推进锁定，按 Alt+A 查看滑行停点', false)
    if (!value) {
      pending = undefined
      return act('stop')
    }
    const opts = flightCommand(s.scene.sector, { value, mode })
    if (!mode && regulated(s)) {
      opts.mode = s.self.action
      opts.target = s.self.target
      if (send('trim', opts)) pending = { value, until: performance.now() + 700 }
      return
    }
    if (direction) Object.assign(opts, direction)
    else if (mode === 'along') {
      const target = s.target()
      if (!target || !s.me) return toast('请先选择本航区的目标', false)
      const { x, y, z, range } = sectionOf(target, s.me)
      if (range < 0.001) return toast('与该目标已在同一位置', false)
      Object.assign(opts, { x: x / range, y: y / range, z: z / range })
    }
    route.interrupt()
    if (send('cruise', opts)) {
      pending = { value, until: performance.now() + 700 }
      cursor.issue(opts)
      return true
    }
    return false
  }
  const refreshDial = flightDial(
    ring,
    () => !blocked(s.self) && !s.self.helm?.ballast,
    () => topSpeed(s),
    adjust,
    (value) => {
      dialDraft = value
      if (!box.hidden && !blocked(s.self)) refresh()
    },
  )
  // A native range can send change on release, even if Escape closed
  // the panel or the pilot pressed Stop while the mouse was still down.
  // Discard that gesture until a new press or range keystroke.
  slider.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || !ev.isPrimary) return
    held = ev.pointerId
    cancelled = false
  })
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== held) return
      held = null
      // Returning to the original notch does not always emit change.
      requestAnimationFrame(() => {
        if (held === null && editing) {
          editing = false
          order = undefined
          refresh()
        }
      })
    },
    true,
  )
  function cancelDraft() {
    if (cancelSlider()) refresh()
  }
  window.addEventListener('blur', cancelDraft)
  slider.addEventListener('pointercancel', cancelDraft)
  slider.addEventListener('input', () => {
    if (cancelled || box.hidden) {
      slider.value = order ?? 0
      return
    }
    editing = true
    orderLabel()
    refresh()
  })
  slider.addEventListener('change', () => {
    editing = false
    if (!cancelled && !box.hidden) adjust(Number(slider.value))
    else order = undefined
    refresh()
  })
  slider.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && cancelSlider()) {
      ev.preventDefault()
      ev.stopPropagation()
      refresh()
    } else if (ev.key === ' ' && !ev.altKey && !ev.metaKey) {
      ev.preventDefault()
      cancelDraft()
      if (!ev.repeat) adjust(0)
    } else if (held === null && /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(ev.key))
      cancelled = false
  })
  box.addEventListener('click', (ev) => {
    const button = ev.target.closest('button')
    if (!button || button.disabled || bearing.contains(button)) return
    if (button.hasAttribute('data-lights')) return s.lightDesk.open()
    if (button.hasAttribute('data-close-helm')) return close()
    if (button === forecastButton) {
      forecast = !forecast
      refresh()
      return
    }
    if (button === coastButton) {
      showCoast = !showCoast
      coastButton.setAttribute('aria-pressed', String(showCoast))
      return
    }
    if (button.dataset.aim) return adjust(Number(slider.value) || 100, button.dataset.aim)
    adjust(+button.dataset.thrust)
  })
  tab.addEventListener('click', toggle)

  function refresh() {
    const m = s.self,
      d = s.brief?.stats?.drive
    const site = s.scene?.sector.id + '/' + (s.scene?.sector.orbit || 0)
    const auto = !['idle', 'cruise'].includes(m?.action)
    const manual = m?.action === 'cruise'
    const guided = regulated(s)
    const controlled = manual || guided
    const n = selectedPower(m, guided ? 100 : 0)
    const hidden = blocked(m)
    const ballast = m?.helm?.ballast
    if (ballast) {
      cancelSlider()
      pending = undefined
      cursor.cancel()
    }
    refreshDial()
    cursor.update()
    // The gold pointer and small readout track actual commanded effort.
    // The selected upper limit is still shown on the control slider.
    const load =
      guided && m.helm?.command
        ? Math.min(100, Math.hypot(...m.helm.command) / (10 * Math.max(1, topSpeed(s))))
        : 0
    const marker = guided ? load : controlled ? n : m?.alignment ? 75 : 0
    const reverse = guided && braking(m)
    counter.setAttribute('fill', reverse ? '#ff986c' : '#ffcf89')
    tab.title = guided
      ? '当前' + (reverse ? '反推 ' : '推力 ') + Math.round(load) + '% · 设定上限 ' + n + '% [Alt+A]'
      : '航速控制 · 设置推力和查看减速余程 [Alt+A]'
    if (lastSite !== site || hidden || pending?.value === n || pending?.until <= performance.now())
      pending = undefined
    if (lastSite !== site || hidden) {
      cancelSlider()
      trace.length = 0
    }
    lastSite = site
    tab.hidden = hidden
    counter.style.display = marker && !hidden ? '' : 'none'
    if (hidden) {
      close()
      return
    }
    const limit = topSpeed(s),
      frame = s.scene.frame,
      speed = m.speed
    coastButton.hidden = !s.features?.trim
    driftPlan = coastFor(d, s.me, m)
    const drift = driftPlan || glide(coastDrive(d, m), speedMetres(m), coastTicks(m) / 5)
    const distance = rangeLabel(drift.metres),
      time = drift.time.toFixed(1) + ' s'
    const contact = driftPlan?.contact ? `收油后 ${rangeLabel(driftPlan.approach)} 处可能碰壁` : ''
    const mass = ballast ? tonnes(ballast.mass) : ''
    if (ballast) tab.title = '推进锁定 · 查看实际质量和滑行余程 [Alt+A]'
    ring.disabled = !!ballast
    ring.title = ballast
      ? `推进锁定 · 运行质量 ${mass}　实速 ${speed} m/s　按本轮结束后停机估算，滑行余程约 ${distance} · ${time} ${contact}`
      : `外圈调速 · 中心停车 [空格]　${speed} / ${limit} m/s　滑行余程约 ${distance} · ${time} ${contact}`
    if (marker) counter.setAttribute('transform', `rotate(${markerAngle(marker)} 80 80)`)
    if (trace.length && frame < trace.at(-1).frame) trace.length = 0
    if (frame !== trace.at(-1)?.frame)
      trace.push({ frame, speed, measured: speedMetres(m), touch: !!m.helm?.contact })
    else if (m.helm?.contact) trace.at(-1).touch = true
    while (trace[0]?.frame < frame - 60) trace.shift()
    const impact = trace.findLast((x) => x.touch)
    const recent = impact && frame - impact.frame < 12
    const label = ballast
      ? speed
        ? '滑行'
        : '停稳'
      : recent
        ? '擦碰'
        : guided
          ? (reverse ? '−' : '') + Math.round(load) + '%'
          : controlled
            ? n + '%'
            : '推力'
    tab.classList.toggle('glancing', !!recent)
    if (tab.lastElementChild.textContent !== label) tab.lastElementChild.textContent = label
    if (box.hidden) return
    const locked = guided && s.entities?.find((e) => e.id === m.target)
    telemetry.hidden = !locked
    if (locked) for (const key of ['radial', 'cross', 'angular']) set(key, rate(locked.vector, key))
    const preview = dialDraft ?? (editing ? Number(slider.value) : null)
    const manualOnly = !ballast && !auto && !!s.features?.trim
    const setting = manualOnly ? (preview ?? n) : n
    const predict = manualOnly && (forecast || preview !== null)
    const local = predict ? watch.inspect(s, d, setting) : {}
    const ahead = predict && !local.status ? speedForecast(d, m, s.me, setting, undefined, local.probe) : null
    track = ahead?.course?.length ? ahead : null
    const warning = track?.cut === '擦碰'
    const caution = warning
      ? (local.gate ? '门框' : '站体') +
        ' · ' +
        (contact
          ? preview !== null
            ? '试调和断推都可能擦碰'
            : '现在断推仍可能擦碰'
          : (preview !== null ? '试调 · ' : '') +
            (track.cutUntil > 0 ? `约 ${(track.cutUntil / 5).toFixed(1)} s 内断推可避开` : '需立即断推'))
      : ''
    box.classList.toggle('burn-strike', warning)
    box.classList.toggle('burn-wait', !!local.status)
    forecastButton.hidden = !manualOnly
    forecastButton.setAttribute('aria-pressed', String(forecast))
    readout.hidden = !ahead && !local.status
    const state = ballast
      ? '推进锁定'
      : manual
        ? '手动巡航'
        : guided
          ? governorTitle(m)
          : auto
            ? '自动操舵'
            : speed
              ? '滑行减速'
              : '静止'
    const hot = m.boost > 0
    set(
      'mode',
      recent ? '擦碰 · ' + impact.speed + ' m/s' : hot ? '增压 ' + pulseLeft(m).toFixed(1) + ' s' : state,
    )
    set('speed', ballast ? speedMetres(m).toFixed(2) : String(speed))
    set(
      'setting',
      ballast
        ? '运行质量 ' + mass
        : guided
          ? `限速 ${Math.round((n * limit) / 100)} m/s`
          : auto
            ? state
            : `${ahead && preview !== null ? '试调' : '设定'} ${Math.round((setting * limit) / 100)} m/s`,
    )
    slider.setAttribute('aria-label', guided ? '保持当前目标，调整限速百分比' : '沿当前航向设定推力百分比')
    set('limit', ballast ? '质量 ×' + +(ballast.mass / d.mass).toFixed(2) : '上限 ' + limit + ' m/s')
    set('drift', contact ? '擦碰余程' : driftPlan?.boundary ? '触边余程' : '滑行余程')
    box.classList.toggle('coast-wall', !!driftPlan?.boundary)
    box.classList.toggle('coast-strike', !!contact)
    box.classList.toggle('glancing', !!recent)
    set('distance', distance)
    set('time', time)
    const tauLabel = $('[data-helm=tau]')
    tauLabel.title = ballast ? '该设备当前周期的剩余时间' : '静止起步至 75% 巡航速度'
    set(
      'tau',
      ballast
        ? '本轮 ' + ((ballast.ticks + 1) / 5).toFixed(1) + ' s'
        : '75% · ' + thresholdTime(d).toFixed(1) + ' s',
    )
    const prev = trace.at(-2)
    const acceleration = prev
      ? ballast
        ? +(((speedMetres(m) - prev.measured) * 5) / Math.max(1, frame - prev.frame)).toFixed(2)
        : Math.round(((speed - prev.speed) * 5) / Math.max(1, frame - prev.frame))
      : 0
    set('rate', (acceleration > 0 ? '+' : '') + acceleration + ' m/s²')
    const guidance = guided && controlAdvice(s)
    set(
      'advice',
      caution ||
        contact ||
        (ballast &&
          (speed ? '按本轮结束后停机估算，续燃时重新计算' : '推进锁定中 · 周期结束后才能重新加速')) ||
        (m.alignment
          ? steeringLabel(m)
          : guided
            ? guidance.text
            : auto
              ? '调整推力会接管自动操舵'
              : !manual
                ? '沿舰首方向加速 · 空格切断推力'
                : cursor.report() || '保持当前航向 · 空格切断推力'),
    )
    const advice = $('[data-helm=advice]')
    advice.title = warning
      ? '按最新舰位试算。青色线段标示预计仍能滑行避开的时间，未计网络或反应延迟，请提前收油。'
      : ''
    advice.classList.toggle('shortfall', !!(guidance?.shortfall && !contact))
    for (const control of steering) {
      const disable = !!ballast || (control === aim && (!s.target() || s.target() === s.me))
      if (control.disabled !== disable) control.disabled = disable
    }
    if (!editing && order !== n) {
      order = n
      slider.value = n
      orderLabel()
    }
    for (const el of box.querySelectorAll('[data-thrust]'))
      el.setAttribute('aria-pressed', String(!ballast && (guided || !auto) && +el.dataset.thrust === n))
    const labelAhead = plotSpeed(
      chart,
      trace,
      frame,
      speed,
      limit,
      ballast ? 0 : limit * (controlled ? n / 100 : 0.75),
      ahead,
    )
    set('forecast', local.status || labelAhead)
  }
  // Clear the ship and exhaust on narrow screens. Only the viewing
  // frustum moves. Picking, labels and range calculations share that camera.
  function shift(w, h, cx, cy) {
    if (box.hidden || !rect || document.body.classList.contains('cinema')) return 0
    if (cx + Math.min(w * 0.13, 155) < rect.left || cx - w * 0.11 > rect.right) return 0
    return Math.min(0, Math.max(h * 0.255, rect.top - Math.min(h * 0.16, 144)) - cy)
  }
  const draw = (ctx, project, w, h, right) => cursor.draw(ctx, project, w, h, right, !box.hidden)
  function coast(ctx, project, origin, w, h, right) {
    if (box.hidden || document.body.classList.contains('cinema')) return
    if (track) drawBurn(ctx, track, project, origin, w, h, right, rect, s.tactical)
    if (!showCoast || !driftPlan) return
    drawCoast(ctx, driftPlan, project, origin, w, h, right, rect, s.self.action === 'idle', s.tactical)
  }
  function reset() {
    cancelSlider()
    watch.clear()
    track = null
    driftPlan = null
    pending = undefined
    cursor.cancel()
    trace.length = 0
  }
  function parallel(axis, value) {
    if (blocked(s.self) || s.self.helm?.ballast || !s.scene || !(value >= 1 && value <= 100)) return false
    cancelSlider()
    return adjust(value, 'along', { x: axis[0], y: axis[1], z: axis[2] })
  }
  return { refresh, toggle, close, shift, steer, nudge, draw, coast, reset, parallel, inspect: watch.inspect }
}
