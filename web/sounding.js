import { localLimitKM } from './flightbounds.js'
import {
  oblique,
  slant,
  toWorld,
  passage,
  flyby,
  add,
  staging,
  viewport,
  previewFrame,
  cruiseTime,
  intercept,
  plumb,
  clamp,
} from './pilotspace.js'
import { sectionOf, range3, centerRange, liftOf, flightCommand } from './spatial.js'
import { envelope } from './elevation.js'
import { structure } from './dimensions.js'
import { underway } from './astrometry.js'
import { modelOffset } from './proportions.js'

import { pencil } from './soundlabels.js'
import { ferryWatch, ferryPanel } from './ferrywatch.js'

function statusText(cut, radius) {
  if (!radius) return '航标'
  return {
    through: '穿过范围',
    outside: '全程在外',
    inside: '全程在内',
    touch: '触及边界',
    enter: '终点在内',
    leave: '驶出范围',
  }[cut.kind]
}
const number = (x) => x.toFixed(2)
const signed = (x) => (x > 0 ? '+' : '') + number(x)
const home = (s) =>
  s.entities.find((e) => e.kind === 'station' || e.kind === 'gate' || e.kind === 'landmark')
const address = (s) => s.scene?.sector.id + '/' + (s.scene?.sector.orbit || 0)
const usable = (s) =>
  s.me &&
  s.self &&
  !s.me.docked &&
  !s.self.docked &&
  !s.tactical &&
  !underway(s) &&
  s.self.action !== 'spool'
const button = (id, label, tip = label) => `<button data-sound="${id}" title="${tip}">${label}</button>`
const readout = (name, label) => `<div><small>${label}</small><b data-read="${name}"></b></div>`
export function soundings(s, { view, route, send, toast, makeSpace, act, select, panel }) {
  const root = document.querySelector('#soundings')
  const plane = document.querySelector('#viewport')
  let panelHeight = null
  const sizing = new ResizeObserver(([entry]) => {
    panelHeight = entry.borderBoxSize?.[0]?.blockSize || root.offsetHeight || null
  })
  sizing.observe(root)
  const toggle = document.querySelector('[data-lift="volume"]')
  root.innerHTML = `
 <header><svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.1" viewBox="0 0 22 22">
 <ellipse cx="11" cy="13" rx="10" ry="5"/><ellipse cx="11" cy="13" rx="5.4" ry="2.6"/><path d="M11 3v10l8 4M7 7l4-4 4 4"/></svg>
 <strong>空间标尺</strong><kbd>SHIFT T</kbd>
 ${button('fold', '收起', '精简观察面板')}${button('exit', '×', '关闭空间标尺')}
 </header>
 <div class="sound-ref"><div><small>测距原点</small><button data-sound="home"></button></div>${button('orient', '回正', '恢复视角 [R]')}</div>
 <div class="sound-live">${readout('run', '平距')}${readout('z', '高差')}${readout('range', '直距')}</div>
 <section class="sound-throat"><i></i><span data-read="safety"></span></section>
 <div class="sound-perspective">${button('slant', '斜视')}${button('up', '俯视')}${button('side', '侧视')}${button('expand', '−', '拉远')}${button('shrink', '+', '拉近')}</div>
 ${ferryPanel}
 <section class="sound-draft">
 <div class="sound-hint" data-read="hint"></div>
 <div class="sound-pass" title="以信标为中心，按直线航段估算。穿过范围不会自动过门或停靠。"><span data-read="closest"></span><b data-read="passing"></b></div>
 <div class="sound-plan">
  <div class="sound-position">${readout('east', '东向')}${readout('north', '北向')}${readout('height', '高度')}</div>
  <div class="sound-adjust">${button('down', '−', '下降 1 km')}<input type="range" min="-${localLimitKM}" max="${localLimitKM}" step="0.25" value="0" aria-label="落点高度" />${button('raise', '+', '上升 1 km')}</div>
  <div class="sound-eta"><span data-read="trip"></span><b data-read="time"></b></div>
 </div>
 <div class="sound-buttons">${button('place', '标记落点', '点目标位置，拖动高低')}${button('snap', '取本舰', '以本舰位置预览垂直升降')}${button('clear', '清除')}${button('go', '飞往落点')}</div>
 </section>
 <footer>${button('rise', '上方 8 km', '预览航标上方 8 km')}${button('lower', '下方 8 km', '预览航标下方 8 km')}${button('flyby', '掠过', '预览飞向航标另一侧，保持本舰高度')}${button('stop', '停止', '停止航行 [Ctrl+空格]')}</footer>`
  const by = (k) => root.querySelector('[data-sound="' + k + '"]')
  const cell = (k) => root.querySelector('[data-read="' + k + '"]')
  const slider = root.querySelector('input')
  const set = (el, v) => {
    if (el.textContent !== v) el.textContent = v
  }
  const ferries = ferryWatch(s, root, { by, cell, set }, (action, lane) => {
    if (action === 'desk') return panel.open('cargo', { tab: 'packets', line: lane.line.code })
    if (!s.entities.some((e) => e.id === lane.ship)) return toast('这艘班轮已离开航区', false)
    close()
    select(lane.ship)
    act('focusTarget')
  })
  const current = () => !root.hidden
  let origin,
    base,
    facility,
    orientation,
    chosen,
    hold,
    frame,
    draft,
    placing = false,
    hover,
    flight,
    last,
    tilt = false
  const folded = () => root.classList.contains('sound-short')
  const display = (on) => {
    root.classList.toggle('sound-short', on)
    by('fold').setAttribute('aria-expanded', String(!on))
    set(by('fold'), on ? '展开' : '收起')
  }
  function pin(on) {
    placing = on
    hover = null
    hold = null
    document.body.classList.toggle('marking', on)
    root.dataset.placing = String(on)
    by('place').setAttribute('aria-pressed', String(on))
    if (on) display(false)
  }

  function release() {
    if (hold && plane.hasPointerCapture(hold.id)) plane.releasePointerCapture(hold.id)
    hold = null
  }
  function close() {
    if (!current()) return
    release()
    pin(false)
    root.hidden = true
    toggle.setAttribute('aria-pressed', 'false')
    document.body.classList.remove('sounding')
    frame = facility = draft = last = flight = null
    ferries.clear()
  }
  function horizon() {
    const lane = ferries.active()
    const azimuth = lane ? Math.atan2(lane.n[2], lane.n[0]) + 0.21 : oblique(facility, base, s.me)
    // An oblique bearing shows both the side wall and the gate aperture.
    orientation = { yaw: azimuth, pitch: lane ? 0.43 : slant(facility), zoom: 1 }
    tilt = false
    chosen = 'slant'
  }
  function open() {
    slider.min = -localLimitKM
    slider.max = localLimitKM
    if (!view.available) return toast('此设备可在战术俯视图与升降航仪中量距', false)
    if (s.self?.docked) return toast('离港后可打开空间标尺', false)
    if (!s.self || !home(s) || underway(s) || s.self.action === 'spool')
      return toast('到达后可打开空间标尺', false)
    if (document.body.classList.contains('cinema')) act('hide')
    makeSpace()
    s.finder?.close(false)
    if (s.gateWatch?.open()) s.gateWatch.toggle()
    s.vertical?.close()
    view.mode(false)
    base = home(s)
    origin = address(s)
    ferries.init(base)
    const { id, orbit } = s.scene.sector
    const site = structure(id, orbit || 0, s.catalog)
    let r = site ? 0.1 : 1.4
    if (site) for (const pt of site.points) r = Math.max(r, Math.hypot(...pt))
    const offset = modelOffset(base, site?.style)
    facility = {
      point: add(toWorld(base), offset),
      r,
      gate: site?.gate,
      axis: site?.axis,
      yaw: site?.yaw,
    }
    horizon()
    pin(false)
    by('home').textContent = base.name
    by('home').title = '选中' + base.name
    root.hidden = false
    toggle.setAttribute('aria-pressed', 'true')
    display(false)
    document.body.classList.add('sounding')
    refresh()
  }
  function position(p) {
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +liftOf(p).toFixed(2) }
  }
  function propose(p) {
    release()
    pin(false)
    ferries.clear()
    draft = position(p)
    display(false)
    refresh()
  }
  function adjust(z) {
    if (!draft) return
    draft.z = clamp(Math.round(z * 100) / 100, -localLimitKM, localLimitKM)
    refresh()
  }
  function plan(rendered, w, h) {
    if (!current()) return null
    if (!usable(s) || address(s) !== origin || !s.entities.some((e) => e.id === base.id)) {
      close()
      return null
    }
    const screen = viewport(w, h, w < 900 ? 54 : 45, !folded(), panelHeight)
    if (hold && (hold.w !== w || hold.h !== h)) {
      release()
      hover = null
    }
    const focusPoint = hold?.pivot || draft || flight
    const lane = ferries.active()
    const extra = lane ? [lane.near, lane.far, ...(lane.reverse || [])] : null
    const f = staging(base, rendered, focusPoint, facility, orientation, screen, extra)
    f.lane = lane
    if (hold && hold.w === w && hold.h === h) {
      f.screen = hold.camera.screen
      f.focus = hold.camera.focus
      f.range = hold.camera.range
      f.scale = hold.camera.scale
      f.spacing = hold.camera.spacing
    }
    f.destination = hover || draft || flight ? toWorld(hover || draft || flight) : null
    f.service = envelope(base)
    f.inside = f.service > 0 && centerRange(base, s.me) <= f.service
    f.cut = f.destination ? passage(rendered, hover || draft || flight, base, f.service) : null
    f.frame = previewFrame(f)
    f.command = !!flight && !draft && !hover
    f.marking = placing
    frame = f
    refresh()
    return f
  }
  function refresh() {
    if (!current() || !s.me) return
    ferries.update()
    if (flight) {
      if (s.self.action === 'move') flight.active = true
      else if (flight.active || performance.now() - flight.start > 2600) flight = null
    }
    const p = hover || draft
    const d = sectionOf(s.me, base)
    const service = envelope(base)
    const blocked = service > 0 && d.range > service
    const step = frame?.spacing
    const signature = [
      s.scene.frame,
      step,
      placing,
      !!hold,
      p?.x,
      p?.y,
      p?.z,
      flight?.x,
      chosen,
      tilt,
      folded(),
      s.self.action,
    ].join(',')
    if (last === signature) return
    last = signature
    for (const k of ['z', 'range', 'run']) set(cell(k), k === 'z' ? signed(d.z) : number(d[k]))
    const gate = base.kind === 'gate'
    set(cell('range').previousElementSibling, gate ? '距门心' : '直距')
    const info = gate ? '门缘 ' + number(range3(s.me, base)) + ' / 2.50 km' : service ? '停靠 1.00 km' : '作业航标'
    set(
      cell('safety'),
      info +
        (service
          ? blocked
            ? '　还差 ' + number(d.range - service) + ' km'
            : '　已进入'
          : '　中心高度 0 km'),
    )
    root.dataset.inside = String(!blocked && service > 0)
    root.dataset.draft = String(!!p)
    root.dataset.travel = String(!!flight)
    set(cell('step'), step ? '环距 ' + step + ' km' : '')
    const hint = placing
      ? hold
        ? '上下拖动调高度，松手预览'
        : '点在标尺上，按住上下拖动调高度'
      : draft
        ? service
          ? '相对信标 · km　过门或停靠须另下令'
          : '位置相对航标 · 单位 km'
        : flight
          ? '航行中 · 还剩 ' + number(range3(s.me, flight)) + ' km'
          : '拖动画面旋转，滚轮缩放。先标记，再出发。'
    set(cell('hint'), hint)
    const segment = p || flight
    if (segment) {
      const cut = passage(s.me, segment, base, service)
      root.dataset.passage = cut.kind
      set(cell('closest'), (gate ? '距门缘最近 ' : '距信标最近 ') + number(Math.max(0, cut.closest - (base.rimM || 0) / 1000)) + ' km')
      set(cell('passing'), statusText(cut, service))
      root.querySelector('.sound-pass').title =
        '以信标为中心，估计在范围内飞行 ' + number(cut.distance) + ' km。过门或停靠需要单独下达指令。'
    }
    if (p) {
      set(cell('east'), signed(p.x - base.x))
      set(cell('north'), signed(p.y - base.y))
      set(cell('height'), signed(p.z))
      slider.value = String(p.z)
      slider.setAttribute('aria-valuetext', signed(p.z) + ' km')
      set(cell('trip'), '航程 ' + number(range3(s.me, p)) + ' km')
      const eta = cruiseTime(s.me, p, s.self.maxSpeed, s.brief?.stats?.drive)
      set(cell('time'), eta != null ? '常速 ' + eta.toFixed(1) + ' s' : '')
    }
    set(by('place'), placing ? '取消标记' : p ? '重选' : '标记落点')
    for (const mode of ['slant', 'side', 'up'])
      by(mode).setAttribute('aria-pressed', String(mode === chosen && !tilt))
    by('go').disabled = placing || !draft || range3(s.me, draft) < 0.0049
    by('go').hidden = !draft || placing
    by('snap').hidden = !!draft || placing
    by('clear').hidden = !draft || placing
    slider.disabled = placing
    by('down').disabled = placing || draft?.z <= -localLimitKM
    by('raise').disabled = placing || draft?.z >= localLimitKM
  }
  function depart() {
    if (!draft || placing || !usable(s) || origin !== address(s)) return
    if (range3(draft, s.me) < 0.0049) return
    route.interrupt()
    const { x, y, z } = draft
    if (!send('move', flightCommand(s.scene.sector, { x, y, z }))) return
    flight = { x, y, z, start: performance.now() }
    draft = null
    if (innerWidth < 900) display(true)
    refresh()
  }

  function rotate(dx, dy) {
    if (hold) return
    orientation.yaw -= dx * 0.006
    orientation.pitch = clamp(orientation.pitch + dy * 0.005, 0.09, 1.525)
    tilt = true
  }
  function scale(amount) {
    if (!hold) orientation.zoom = clamp(orientation.zoom * Math.exp(amount * 0.0017), 0.16, 3)
  }
  function escape() {
    if (!current()) return false
    if (placing) {
      release()
      pin(false)
    } else if (ferries.active()) {
      ferries.clear()
      horizon()
    } else if (draft) draft = null
    else close()
    refresh()
    return true
  }
  function pointAt(ev) {
    if (!placing || !frame) return null
    const q = intercept(frame.frame, ev.clientX, ev.clientY)
    return q ? position(q) : null
  }
  // Only enter placement mode explicitly. A miss cannot send a regular
  // double-click order. The captured floor point is frozen during a pull.
  function pick(ev) {
    if (!current()) return false
    if (!placing) {
      if (ferries.active() && ev.type === 'dblclick') return true
      if (ev.type === 'dblclick' && !ev.target.closest('button')) {
        const q = frame && intercept(frame.frame, ev.clientX, ev.clientY)
        if (q) propose(q)
        else toast('点在 ±' + localLimitKM + ' km 航区内预览', false)
        return true
      }
      return false
    }
    if (ev.type === 'contextmenu') {
      release()
      pin(false)
      refresh()
      return true
    }
    if (ev.type === 'pointerdown' && ev.button === 0 && !hold) {
      const p = pointAt(ev)
      if (p) {
        const screen = frame.screen
        hold = {
          floor: p,
          camera: frame,
          pivot: draft,
          start: ev.clientY,
          id: ev.pointerId,
          w: screen.w,
          h: screen.h,
        }
        hover = p
        plane.setPointerCapture(ev.pointerId)
      } else toast('此处超出航区，请旋转或缩放后再试', false)
    }
    if (ev.type === 'pointermove') {
      if (!hold) hover = pointAt(ev)
      else if (hold.id === ev.pointerId) {
        const change = ev.clientY - hold.start
        const old = hold.camera.frame
        const pp = old.image(toWorld(hold.floor))
        const y = pp.y + change
        // Near the vertical axis a plumb line projects to a point.
        // Use a linear scale for height here so a tiny gesture cannot
        // send a preview to the upper or lower edge of the volume.
        const height = hold.camera.pitch > 1.26 ? -change * hold.camera.scale : plumb(old, hold.floor, y)
        const z =
          Math.abs(change) < 4 ? 0 : clamp(Math.round(height * 4) / 4, -localLimitKM, localLimitKM)
        hover = { ...hold.floor, z }
      }
    }
    if (ev.type === 'pointerup' && hold?.id === ev.pointerId && hover) {
      const p = hover
      propose(p)
    }
    if ((ev.type === 'lostpointercapture' || ev.type === 'pointercancel') && hold?.id === ev.pointerId) {
      hover = null
      hold = null
    }
    return true
  }
  root.addEventListener('click', (ev) => {
    const d = ev.target.closest('button')
    if (!d || d.disabled || !current()) return
    const id = d.dataset.sound
    if (id === 'exit') return close()
    if (ferries.route(id)) {
      if (['local', 'track', 'previous', 'next'].includes(id)) {
        horizon()
        last = null
        refresh()
      }
      return
    }
    if (id === 'fold') display(!folded())
    if (id === 'home') select(base.id)
    if (id === 'orient') horizon()
    if (id === 'stop') {
      flight = null
      act('stop')
    }
    if (id === 'go') return depart()
    if (id === 'place') {
      release()
      pin(!placing)
    }
    if (id === 'clear') {
      draft = null
      pin(false)
    }
    if (id === 'raise' || id === 'down') adjust(liftOf(draft) + (id === 'raise' ? 1 : -1))
    if (id === 'snap') propose(s.me)
    if (id === 'flyby') propose(flyby(s.me, base))
    if (id === 'rise' || id === 'lower') propose({ ...base, z: id === 'rise' ? 8 : -8 })
    if (id === 'expand' || id === 'shrink') scale(id === 'expand' ? 155 : -155)
    if (['slant', 'up', 'side'].includes(id)) {
      chosen = id
      tilt = false
      orientation.pitch =
        id === 'side' ? 0.128 : id === 'up' ? 1.514 : ferries.active() ? 0.43 : slant(facility)
    }
    refresh()
  })
  slider.addEventListener('input', () => adjust(Number(slider.value)))
  return {
    plan,
    current,
    vessel: () => ferries.active()?.ship,
    pick,
    placing: () => placing,
    rotate,
    scale,
    close,
    escape,
    horizon,
    toggle: () => (current() ? close() : open()),
    trace: (code) => {
      if (!current()) open()
      if (!current()) return
      if (placing || draft) return toast('先清除落点预览，再打开班轮航迹', false)
      ferries.trace(code)
      display(false)
      horizon()
      last = null
      refresh()
    },
    draw: (c, points) => {
      if (current() && frame) pencil(c, frame, points, base, s.me, hover || draft || flight)
    },
  }
}
