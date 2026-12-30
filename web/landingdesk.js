import { elevation } from './monumentprofile.js'
import { setSampling } from './displaybudget.js'
import { coreTarget, fieldSubject } from './specimen.js'
import { directory, siteCode, nearbyBuilding } from './fieldnames.js'
import { cargoDeck, nextCargoView, onTower, towerKeys, towerStart, patrolStart } from './factorymark.js'
import { hasCloudSea } from './cloudsea.js'
import { canAim } from './gimbal.js'
import { orbitOf } from './astrometry.js'
import { celestialIndex } from './ephemerides.js'
import { icon, escapeHTML as esc } from './icons.js'
import {
  action,
  available,
  observationTarget,
  observationGroup,
  embark,
  helpCard,
  getLandLight,
  setLandLight,
  setPreload,
  journal,
  position,
  range,
  typeOf,
} from './flightcards.js'
import { controls, deltaView, landingHUD } from './landinghud.js'
import { rangeBearing } from './geodesy.js'
import { hasSand, windSkies, sandReport } from './wadi.js'
import { hasRain, trialSkies, rainfallLabel, localOutlook, atAltitude } from './rainfield.js'
import { exerciseSky } from './fieldsky.js'
import { flightBuffer } from './flightbuffer.js'
import { acceptsControls, flightHold } from './flightprogram.js'

const axes = [
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyI',
  'KeyK',
  'ArrowUp',
  'ArrowDown',
  'Comma',
  'Period',
  'ShiftLeft',
]
const hotkeys = {
  ArrowLeft: 'previous',
  ArrowRight: 'next',
  KeyN: 'next',
  KeyF: 'gear',
  KeyV: 'orbit',
  KeyH: 'direct',
  KeyC: 'scan',
  KeyY: 'native',
  KeyX: 'brake',
  KeyR: 'course',
  KeyU: 'hud',
  Digit0: 'pilot',
  Numpad0: 'pilot',
  KeyB: 'lens',
  F2: 'aperture',
  F3: 'skyMenu',
  F4: 'polarize',
  KeyZ: 'yardcam',
  Digit1: 'watch1',
  Digit2: 'watch2',
  Digit3: 'watch3',
  Digit4: 'watch4',
  KeyT: 'frame',
  KeyG: 'place',
  KeyO: 'observe',
  Digit5: 'flowerView',
  Numpad5: 'flowerView',
  Digit6: 'traffic',
  Numpad6: 'traffic',
  Minus: 'tower-',
  NumpadSubtract: 'tower-',
  Equal: 'tower=',
  NumpadAdd: 'tower=',
  Digit7: 'factory',
  Numpad7: 'factory',
  Digit9: 'inspectMill',
  Numpad9: 'inspectMill',
  Digit8: 'circuit',
  Numpad8: 'circuit',
  BracketLeft: 'memberBack',
  BracketRight: 'memberNext',
  KeyJ: 'book',
  KeyL: 'map',
  KeyP: 'map',
  Slash: 'help',
  F1: 'help',
  Home: 'reset',
  KeyM: 'sticks',
}
function companion(c) {
  if (!c.moon) return
  const index = celestialIndex(c.sector, c.way)
  const b = index?.current
  const parent = b && index.planets.find((p) => p.no === b.no)
  if (!parent) return
  const offset = [0, 2, 1].map((i) => (parent.center[i] - b.center[i]) * 1000)
  return { offset, radius: parent.r * 1000, terrain: parent.terrain }
}
function preview(c) {
  const yaw = rangeBearing(c.home, c.samples[0].at, c.radius).az
  return {
    at: c.home,
    height: c.start,
    phase: 'depart',
    yaw,
    pitch: 0.07,
    bank: -0.073,
    gear: 0,
    tilt: 0.183,
    lift: 0.17,
    thrust: 0.32,
    groundSpeed: 0,
  }
}
const lightStatus = {
  warming: 'WebGL · 正在准备 WebGPU',
  standby: 'WebGL · 高空',
  balanced: 'WebGPU · 自动',
  high: 'WebGPU · 精细',
  compat: 'WebGL · 兼容',
  unavailable: 'WebGL · WebGPU 不可用',
  address: 'WebGL · 需本机或 HTTPS',
  lost: 'WebGL · 设备已断开',
  remote: 'WebGL · 轨道视图',
}

export function landingDesk(s, { send, toast, route, audio, flyLift }) {
  function overhead() {
    if (!flyLift || !seat || s.self?.docked || s.self?.descent || seat.way !== orbitOf(s) ||
        seat.sector !== s.scene?.sector?.id) return
    return s.entities?.find((e) => e.kind === 'beacon' && e.variant === 9182)
  }
  s.landLight = getLandLight()
  const root = document.createElement('dialog')
  root.id = 'sw-landing'
  root.setAttribute('aria-label', '行星登陆与低空考察')
  document.body.append(root)
  const el = (sel) => root.querySelector(sel)
  const track = flightBuffer()
  let weather,
    planetOffset = 0
  function showWeather(conditions) {
    s.localRain = state && conditions ? conditions.rain : 0
    if (!weather || !state || !conditions) return
    const out = el('[data-air-weather]')
    if (out) {
      const hidden = state.height > 4600
      if (out.hidden !== hidden) out.hidden = hidden
      const label = conditions.sand
        ? sandReport(conditions)
        : conditions.above
          ? '高空无降水'
          : rainfallLabel(conditions.falling, conditions.dim, conditions.cold)
      const wet =
        conditions.wet > 0.28 && conditions.falling < 0.018 && conditions.cold < 0.14 ? ' · 地表湿润' : ''
      const value = label + wet
      if (out.textContent !== value) out.textContent = value
      const brief = el('[data-sky-brief]')
      if (brief) {
        if (brief.hidden !== hidden) brief.hidden = hidden
        if (brief.textContent !== label) brief.textContent = label
      }
    }
    if (page === 'help') {
      const info = el('[data-air-forecast]')
      let value
      if (conditions.sand) value = sandReport(conditions, true)
      else if (conditions.above && state.at) {
        const below = atAltitude(conditions, view.c.level(state.at))
        const surface = below.above ? '无降水' : rainfallLabel(below.falling, below.dim, below.cold)
        value = '高空无降水 · 地表' + surface
      } else value = localOutlook(conditions)
      if (info && info.textContent !== value) info.textContent = value
    }
  }
  let plan,
    state,
    seat,
    view,
    ready,
    hud,
    page = '',
    atlas,
    charts,
    dir,
    maps,
    slot = 0,
    observer = 0,
    pendingFlower = 0,
    shown = 0,
    prefetchFailed = false,
    deferredAt,
    generation = 0,
    waiting = false
  let raf,
    resize,
    presses,
    stick = 0,
    hold = 0,
    link,
    drag,
    hangar,
    prompted = false,
    warning = '',
    warnUntil = 0,
    lastRadio = '',
    hudVisible = true
  const pointers = new Map()
  const active = () => root.open
  const call = (mode, extra = {}) => {
    if (!seat) return false
    return send('descent', {
      mode,
      origin: seat.sector + 1,
      item: seat.way,
      ref: state?.ref || 0,
      ...extra,
    })
  }
  function warn(text) {
    warning = text
    warnUntil = performance.now() + 3400
    const node = el('.da-notice')
    if (!node) return
    node.textContent = warning
    node.hidden = !warning
  }
  function resetInput(sendReset = true) {
    clearInterval(presses)
    pointers.clear()
    stick = hold = 0
    if (link && state && sendReset) call('input', { value: 0 })
    link = 0
    for (const b of root.querySelectorAll('.da-held')) b.classList.remove('da-held')
  }
  function pushInput(again = false) {
    if (!state || state.legs) return
    const mask = stick | hold
    if (!again && mask === link) return
    if (mask && !link) presses = setInterval(() => pushInput(true), 231)
    if (!mask) clearInterval(presses)
    link = mask
    call('input', { value: mask })
  }
  function dismount() {
    weather = null
    s.localRain = 0
    ++generation
    resetInput(false)
    cancelAnimationFrame(raf)
    resize?.disconnect()
    hud?.dispose?.()
    atlas?.dispose()
    maps?.dispose()
    view?.dispose()
    if (root.open) root.close()
    root.replaceChildren()
    root.className = ''
    root.removeAttribute('data-mode')
    root.removeAttribute('data-phase')
    track.clear()
    view = plan = hud = state = seat = drag = atlas = maps = dir = hangar = resize = null
    ready = waiting = prompted = false
    page = lastRadio = warning = ''
    pendingFlower = observer = 0
    shown = warnUntil = 0
    deferredAt = undefined
    hudVisible = true
  }
  function open(c) {
    if (root.open) return
    const sector = c?.sector ?? s.scene?.sector?.id,
      way = c?.way ?? orbitOf(s)
    if (sector == null || !way) return toast('请先到达临空轨道', false)
    seat = { sector, way, factory: c?.factory, field: c?.field, vista: c?.vista || 0 }
    s.planetDesk?.close()
    root.dataset.mode = 'prep'
    root.innerHTML = `<div class="da-screen"><canvas class="da-sky" aria-label="登陆舰外部视角"></canvas>
      <div class="da-captioning"></div>
      <section class="da-instruments"></section>
      <div class="da-overlay" hidden></div>
      <div class="da-notice" role="alert" hidden></div>
      <div class="da-lock" hidden><strong role="alert"></strong>${action('evac', '接管母舰', 'shield')}</div>
      <div class="da-link">${icon('signalNode', 21)} 正在连接近地测绘站…</div>
    </div><aside class="da-prep"></aside>
    <div class="da-exit">${action('close', '关闭', 'close')}</div>`
    root.showModal()
    attachCamera(el('.da-sky'))
    waiting = true
    if (!call('read')) dismount()
  }
  function focusSelection() {
    if (state) return
    const group = el('.da-prep .da-lots')
    const selected = group?.querySelector('[aria-current=true]')
    if (!selected) return
    // A preselected gate may be in the second or third district. Use
    // list-local offsets, including on rotation into the short layout.
    let row = selected
    if (seat.vista && group.clientHeight >= 3 * selected.offsetHeight) {
      row = group.querySelector('[data-air="site-' + (slot * 3 + 1) + '"]') || selected
      group.scrollTop = row.offsetTop
    } else {
      group.scrollTop = selected.offsetTop - Math.max(0, (group.clientHeight - selected.offsetHeight) / 2)
    }
  }
  function updateList() {
    if (!plan || state) return
    el('.da-prep').innerHTML = embark(plan, slot, seat.vista)
    const caption = el('.da-captioning')
    const prior = caption.querySelector('.da-elevation')
    const enlarged = prior?.getAttribute('aria-expanded') === 'true'
    prior?.remove()
    const site = plan.chart.monuments?.find((m) => m.index === seat.vista)
    if (site) {
      caption.insertAdjacentHTML('beforeend', elevation(site, enlarged))
      const button = caption.querySelector('.da-elevation')
      if (button && view && ready && !prompted) {
        import('./monumentscan.js')
          .then(({ scan }) => {
            if (!state && view && button.isConnected) return scan(view, site, button)
          })
          .catch((e) => console.warn('入口图采用主结构轮廓', e.message))
      }
    }
    focusSelection()
    for (const button of root.querySelectorAll('.da-prep .da-pair [data-air]'))
      button.disabled = !ready || !!plan.held || prompted
    if (plan.held) {
      el('.da-warning').insertAdjacentHTML('beforeend', action('check', '重新检查', 'reset'))
    }
  }
  function showProgress(error) {
    const node = el('.da-link')
    if (!node) return
    node.hidden = false
    node.innerHTML = `<strong>${esc(error)}</strong><div>${action('reload', '重试', 'reset')}${state ? action('return', '返舰', 'dock') : action('close', '关闭', 'close')}</div>`
  }
  function start() {
    if (!state || !plan || hud) return
    root.dataset.mode = 'fly'
    root.classList.add('da-flight')
    const panel = el('.da-instruments')
    panel.innerHTML = controls(plan)
    hud = landingHUD(panel, plan)
    view?.reset()
    route.interrupt()
    audio.cue('castoff')
    paint()
  }
  function follow(q) {
    pendingFlower = 0
    observer = q?.id || 0
    view?.observe(observer)
    if (observer > 0 && state.target !== q.kind + 13) call('select', { value: q.kind + 13 })
    paint()
  }
  function paint() {
    if (!state || !hud) return
    const found = observer && fieldSubject(plan.chart, state, observer)
    if (observer && (!found || !view || deltaView(view, state, found) > 2750 || state.legs)) {
      pendingFlower = observer = 0
      view?.observe(0)
    }
    root.dataset.phase = state.phase
    if (view?.serviceCamera()===8 && !nearbyBuilding(plan.chart,state)) view.centreCamera()
    if (
      view?.serviceCamera() && view.serviceCamera()!==8 &&
      (state.phase !== 'ground' ||
        state.surface?.site < 0 ||
        state.service?.length !== 2 ||
        (view.serviceCamera() > 8
          ? !cargoDeck(plan.chart, state)
          : view.serviceCamera() === 7
          ? !plan.chart.ports?.mills?.[state.surface?.site]
          : view.serviceCamera() >= 3 && state.crew?.length !== 4))
    )
      view.reset()
    const pilot = el('[data-air=pilot]')
    const seated = !!view?.frontSeat()
    if (pilot.getAttribute('aria-pressed') !== String(seated)) {
      root.classList.toggle('da-seated', seated)
      pilot.setAttribute('aria-pressed', String(seated))
      pilot.title = seated ? '回到机外　0 · 点仪表放大 · Home 回正' : '第一人称驾驶　0'
      pilot.setAttribute('aria-label', seated ? '回到机外' : '第一人称驾驶')
      pilot.querySelector('span').textContent = seated ? '回到机外' : '驾驶席'
      el('.da-sky').setAttribute('aria-label', seated ? '登陆舰第一人称驾驶视角' : '登陆舰外部视角')
    }
    hud.update(
      state, observer ? found : null, '', view?.serviceCamera() || 0, view?.bloom(),
      view?.millCamera?.() || 0, view?.holdTower?.(), view?.patrols, view?.reversePatrol, view?.eyeFocus(),
    )
    if (atlas && page === 'map') atlas.update(state)
    else maps?.prime(state)
    if (page === 'book' && lastRadio !== bookKey()) showBook()
  }
  async function craft() {
    const id = ++generation
    const c = plan.chart
    const canvas = el('.da-sky')
    ready = false
    shown = 0
    root.classList.remove('da-ready')
    const boot = el('.da-link')
    boot.hidden = false
    boot.textContent = '正在连接矶鹬 26　·　装入地貌与飞行仪表'
    try {
      // The close chart shares terrain samples with the 3D view. Keep that
      // data off the orbital entry path, then fetch both views in parallel.
      const [mod, atlasPages, { chartCache }] = await Promise.all([
        import('./landscape.js'),
        import('./flightatlas.js'),
        import('./chartcache.js'),
      ])
      if (id !== generation) return
      const model = await mod.landscape(canvas, c, companion(c), s.landLight, plan.supplies)
      if (id !== generation) {
        model.dispose()
        return
      }
      charts = atlasPages
      view = model
      if (!state) view.drag(-0.89, -0.18)
      resize = new ResizeObserver(() => {
        scaleCanvas()
        focusSelection()
      })
      resize.observe(canvas)
      scaleCanvas()
      maps = chartCache(model.c)
      if (state) maps.prime(state)
      model.startAtlas((...args) => {
        if (id === generation) maps.source(...args)
      })
      const preparing = model.prepare(state || hangar, s.landPreload, !state)
      if (!state && parent !== window && sessionStorage.swGuest) audio.prepare()
      await preparing
      if (id === generation && view === model) draw(performance.now())
    } catch (e) {
      if (id === generation) failure(e)
    }
  }
  function failure(err) {
    ready = false
    if (!root.open) return
    console.warn('行星视图初始化失败', err?.message)
    showProgress('无法打开三维视图。请检查 Chrome 图形加速和网络连接。')
    if (!state) updateList()
  }
  let density
  function scaleCanvas() {
    const canvas = el('.da-sky')
    if (!view || !canvas?.clientWidth || !canvas.clientHeight) return
    density = devicePixelRatio || 1
    view.resize(canvas.clientWidth, canvas.clientHeight, density, s.saver, s.crisp)
  }
  function showGroundSpan() {
    const status = el('[data-light-status]')
    const mode = view?.lightStatus?.()
    if (status && mode && status.dataset.mode !== mode) {
      status.dataset.mode = mode
      status.textContent = lightStatus[mode]
    }
    const pixels = el('[data-ground-pixels]')
    const canvas = el('.da-sky')
    if (pixels && canvas?.clientWidth && canvas.clientHeight) {
      const scale = Math.round(100 * canvas.width / (canvas.clientWidth * density))
      const size = canvas.width + ' × ' + canvas.height + ' · ' + scale + '%' + (s.saver ? ' · 节能' : '')
      if (pixels.textContent !== size) pixels.textContent = size
    }
    const label = el('[data-ground-span]')
    if (!label) return
    const meters = view?.groundSpan?.() || 0
    if (label.dataset.meters === String(meters)) return
    label.dataset.meters = String(meters)
    label.hidden = !meters
    label.textContent = meters ? '精细地形边长 ' + meters.toLocaleString('zh-CN') + ' m' : ''
  }
  function draw(now) {
    if (!view || !root.open) return
    if (warning && now > warnUntil) warn('')
    // A parked craft can share a GPU with another pilot's arrival. Only
    // defer the view. Input, network updates and flight remain independent.
    const parked = ready && state?.phase === 'ground'
    if (
      document.hidden ||
      (page && now - shown < 92) ||
      (!state && now - shown < 31) ||
      (parked && view.busyAtRest(now / 1000, s.landLight))
    ) {
      raf = requestAnimationFrame(draw)
      return
    }
    if (density !== (devicePixelRatio || 1)) scaleCanvas()
    const q = state ? track.pose(now) : hangar
    try {
      const clock = weather && { seconds: weather.offset + now / 1000, preset: weather.preset }
      const drawn = view.render(q, now / 1000, {
        cut: !shown,
        parked,
        controls: state,
        preload: s.landPreload,
        quality: s.landLight,
        weather: clock,
        planetTime: now / 1000 + planetOffset,
        instruments: hudVisible,
      })
      // Picking a member updates the card before the ground window
      // moves. Take a snapshot of the new patch after a successful draw.
      if (pendingFlower && drawn !== false && view.observed() === pendingFlower) {
        pendingFlower = 0
        if (!view.flowerView()) warn('附近没有能看清的花丛，换一只跟拍或稍后再试')
        paint()
      }
      if (drawn !== false) showWeather(view.conditions())
      if (page === 'help' && drawn !== false) showGroundSpan()
      if (state && hud && hudVisible) {
        const button = el('[data-air=lens]')
        const power = view.lens()
        const value = power.toFixed(1)
        if (button && button.dataset.zoom !== value) {
          button.dataset.zoom = value
          button.setAttribute('aria-pressed', String(!!power))
          const name = hasCloudSea(plan.chart) ? '轨道' : '机腹'
          button.querySelector('span').textContent = power ? name + ' ' + value + '×' : name + '镜头'
          button.title = power ? '返回机外　B' : name + '镜头　B'
        }
      }
      if (drawn === false) deferredAt ??= now
      else deferredAt = undefined
      if (drawn !== false && !ready && shown && (!state || q.height >= 6650 || view.groundReady())) {
        ready = true
        el('.da-link').hidden = true
        root.classList.add('da-ready')
        if (!state) updateList()
      }
      if (hud && hudVisible && state)
        hud.draw(q, view, now / 1000, observer, deferredAt == null ? undefined : now - deferredAt)
    } catch (e) {
      failure(e)
      return
    }
    if (deferredAt == null) {
      shown = now
      prefetchFailed = false
    }
    raf = requestAnimationFrame(draw)
  }
  function attachCamera(canvas) {
    const hit = (e) => {
      if (state && view?.frontSeat() && !page && deferredAt == null) {
        const b = canvas.getBoundingClientRect()
        const x = ((e.clientX - b.left) / b.width) * 2 - 1
        const y = 1 - ((e.clientY - b.top) / b.height) * 2
        // A label from the previous frame may still be moving off this display.
        const meter = view.panelAt(x, y)
        if (meter) return meter
      }
      if (
        !state ||
        deferredAt != null ||
        page ||
        observer ||
        !hudVisible ||
        state.auto ||
        state.recall ||
        state.legs ||
        state.reading
      )
        return
      const k = hud?.pick(e.clientX, e.clientY)
      if (k != null && k !== state.target) return k
    }
    let pinch
    canvas.addEventListener('pointerdown', (e) => {
      if (page) return
      if (drag) {
        if (view?.frontSeat() && !pinch && e.pointerType === 'touch' && e.pointerId !== drag.id) {
          pinch = { id: e.pointerId, x: e.clientX, y: e.clientY }
          drag.tap = drag.marker = undefined
          canvas.setPointerCapture(e.pointerId)
        }
        return
      }
      hud?.sky.close()
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, marker: e.button === 0 ? hit(e) : undefined }
      // Once the HUD is hidden, a touch pilot needs a way back
      // without interrupting a drag across the windscreen.
      if (!hudVisible && e.pointerType === 'touch') drag.tap = [e.clientX, e.clientY]
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) {
        canvas.classList.toggle('da-pointing', hit(e) != null)
        return
      }
      if (pinch && view?.frontSeat()) {
        const span = () => Math.max(12, Math.hypot(drag.x - pinch.x, drag.y - pinch.y))
        const point = e.pointerId === pinch.id ? pinch : e.pointerId === drag.id ? drag : null
        if (!point) return
        const before = span()
        point.x = e.clientX
        point.y = e.clientY
        view.zoom(before / span())
        return
      }
      if (drag.id !== e.pointerId || !view) return
      if (drag.tap && Math.hypot(drag.tap[0] - e.clientX, drag.tap[1] - e.clientY) > 5) drag.tap = null
      if (drag.marker != null) {
        if (Math.hypot(drag.x - e.clientX, drag.y - e.clientY) <= 5) return
        drag.marker = undefined
        canvas.classList.remove('da-pointing')
      }
      const k = 3.2 / Math.max(431, canvas.clientHeight)
      view.drag((drag.x - e.clientX) * k, (e.clientY - drag.y) * k)
      drag.x = e.clientX
      drag.y = e.clientY
    })
    canvas.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) return
      if (drag.tap && !hudVisible && drag.marker == null) return actionKey('hud')
      if (drag.marker == null) return
      const k = drag.marker
      drag.marker = undefined
      if (k === hit(e) && Math.hypot(drag.x - e.clientX, drag.y - e.clientY) <= 5) {
        canvas.classList.remove('da-pointing')
        if (k.traffic) actionKey('traffic')
        else if (typeof k === 'object') view.inspectPanel(k)
        else choose(k)
        audio.cue('click')
      }
    })
    canvas.addEventListener('lostpointercapture', (e) => {
      if (drag?.id === e.pointerId) drag = null
      if (!drag || e.pointerId === pinch?.id) pinch = null
    })
    canvas.addEventListener('dblclick', () => view?.centreCamera())
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (page) return
        e.preventDefault()
        view?.zoom(Math.exp(Math.min(0.65, Math.max(-0.65, 0.00155 * e.deltaY))))
      },
      { passive: false },
    )
    canvas.addEventListener('webglcontextlost', (e) => {
      if (canvas !== el('.da-sky')) return
      e.preventDefault()
      cancelAnimationFrame(raf)
      failure(Error('GPU 上下文已丢失'))
    })
  }
  function message(m) {
    if (!root.open) return
    if (m.type === 'fieldDirectory') {
      dir = m
      if (page === 'book') showBook(true)
      return
    }
    if (m.type === 'descentDenied') {
      prompted = false
      if (waiting && !state) {
        dismount()
        toast(m.message, false)
        return
      }
      if (waiting && state) {
        showProgress(m.message)
        return
      }
      warn(m.message)
      updateList()
      return
    }
    if (m.type !== 'descentChart' || m.chart.sector !== seat.sector || m.chart.way !== seat.way) return
    if (plan && state) {
      // Keep the live camera, terrain and open map bound to their chart.
      plan.chart.monuments=m.chart.monuments
      plan.chart.buildings=m.chart.buildings
      plan.chart.ports=m.chart.ports
      seat.version=m.chart.ports?.surfaceVersion || 0
      seat.requestedAt=undefined
      waiting=false
      return
    }
    waiting = false
    const first = !plan
    const training = window.parent !== window && sessionStorage.swGuest
    const brief = training && s.trainingField
    const pad =
      brief && brief.way === seat.way && brief.sector === seat.sector && m.chart.sites[brief.pad]
        ? brief.pad
        : 0
    if (first && training && !seat.vista && !seat.field && !Number.isInteger(seat.factory))
      seat.vista = Number(sessionStorage.swTrialVista) || 0
    const tour = m.chart.monuments?.find((a) => a.index === seat.vista)
    if (!tour) seat.vista = 0
    const area = tour ? Math.floor((tour.index - 1) / 3) : pad
    plan = training ? exerciseSky(m, sessionStorage.swFieldLight, area) : m
    if (first)
      planetOffset =
        (plan.chart.terrain === 2 || plan.chart.terrain === 3) && Number.isFinite(m.weatherMS)
          ? (m.weatherMS - performance.now()) / 1000
          : 0
    const sand = hasSand(plan.chart)
    if ((sand || hasRain(plan.chart)) && Number.isFinite(m.weatherMS)) {
      const saved = training && (sand ? sessionStorage.swTrialDust : sessionStorage.swTrialSky)
      const preset = training && Object.hasOwn(sand ? windSkies : trialSkies, saved)
        ? saved
        : (training && seat.vista) || (brief?.tour && !sand) ? 'clear' : 'auto'
      if (!weather || first)
        weather = {
          sand,
          training: !!training,
          preset,
          automatic: !saved && !brief?.tour,
          offset: (m.weatherMS - performance.now()) / 1000,
        }
    } else weather = null
    const c = plan.chart
    seat.version=c.ports?.surfaceVersion || 0
    if (first) {
      const destination = Number.isInteger(seat.factory) && c.sites?.[seat.factory] ? seat.factory : area
      slot = available(m, destination) ? destination : 3
      if(seat.field){
        const i=directory(c).findIndex(a=>siteCode(a)===seat.field)
        if(i>=0) slot=20+i
        else toast('设施目录已变更，请重新选择目的地',false)
      }
      hangar = preview(c)
      el('.da-captioning').innerHTML =
        `<div><span>${icon('lift', 21)} 行星考察　/　${typeOf(c)}</span><h2>${esc(c.name)}</h2>
        <small>母舰轨道　${range(c.start)}　·　${position(c.home, 2)}</small></div>
        <footer>${action('reset', '复位视角', 'reset')}${
          overhead() ? action('skyway', '穿越太空电梯轨道港', 'lift', '', 'da-accent') :
            '<span>拖动环视　·　滚轮缩放</span>'
        }</footer>`
      start()
      craft()
    }
    updateList()
  }
  function sync(m) {
    if (!m.descent) {
      if (state) {
        const safe = state.phase === 'board' || state.recall
        dismount()
        audio.cue(safe ? 'arrival' : 'incoming')
        return
      }
      if (root.open && seat && (seat.sector !== s.scene?.sector?.id || seat.way !== orbitOf(s) || m.docked))
        dismount()
      return
    }
    const d = m.descent
    if (!seat || seat.sector !== d.sector || seat.way !== d.way || (state && d.ref !== state.ref)) {
      dismount()
      open(d)
    }
    if (!root.open) return
    const prev = state
    track.record(d, performance.now())
    state = d
    // The mother ship remains in real combat even during scene warmup,
    // first-person flight, map inspection or HUD-free photography.
    const alarm = el('.da-lock')
    alarm.hidden = !d.alert
    if (d.alert && (prev?.alert?.site !== d.alert.site || prev?.alert?.left !== d.alert.left)) {
      alarm.querySelector('strong').textContent = `${'ABC'[d.alert.site]} 轨防御台 · ${d.alert.left
        ? '母舰被锁定，' + d.alert.left + ' 秒后开火'
        : '导弹来袭，请立即撤离'}`
    }
    if (plan && d.ports) {
      plan.chart.ports=d.ports
      const now=performance.now()
      if ((d.ports.surfaceVersion||0)!==seat.version && (seat.requestedAt==null || now-seat.requestedAt>2100)) {
        seat.requestedAt=now
        call('read')
      }
    }
    // A hidden tab can keep receiving flight fixes while animation frames
    // are suspended. Only the workers need these positions. Leave the
    // playback cursor and view anchored at the last displayed frame.
    if (
      ready &&
      document.hidden &&
      !prefetchFailed &&
      prev?.tick < d.tick &&
      d.phase === 'air' &&
      !observer
    ) {
      try {
        view?.prefetch?.(d, s.landPreload)
      } catch (e) {
        // An unavailable worker must not interrupt the flight link.
        prefetchFailed = true
        console.warn('后台地表预载暂停', e?.message)
      }
    }
    // The server clears its input on every leg. Discard local holds too so
    // neither key repeat nor touch can resume thrust at the next handover.
    if (d.legs && (link || hold || stick)) resetInput(false)
    if (prev && prev.phase !== d.phase) clearHold()
    if (!prev) start()
    else if (prev.log.seen !== d.log.seen) {
      audio.cue('reward')
      if (page === 'book') call('directory', { value: dir?.page || 0 })
    } else if (prev.phase !== d.phase) {
      if (d.phase === 'ground') audio.cue('arrival')
      if (d.phase === 'coast') audio.cue('jump')
      if (d.phase === 'entry' || d.phase === 'lift') audio.cue('receiver')
    }
    paint()
  }
  function bookKey() {
    return [state.log.visits, state.log.seen, state.log.handed].join(':')
  }
  function showBook(directoryOnly = false) {
    const layer = el('.da-overlay')
    // Directory replies arrive after the journal opens. Keep the animal
    // and sample buttons under the pointer while replacing the other list.
    const recent = directoryOnly && layer.querySelector('.da-chapters section:last-child')
    if (recent && lastRadio === bookKey()) {
      const sheet = document.createElement('template')
      sheet.innerHTML = journal(plan, state, dir)
      const contents = sheet.content.querySelector('.da-chapters section:last-child')
      const scroll = recent.scrollTop
      recent.replaceChildren(...contents.childNodes)
      recent.scrollTop = scroll
      return
    }
    const before = [...layer.querySelectorAll('.da-chapters section')].map((n) => n.scrollTop)
    layer.innerHTML = journal(plan, state, dir)
    for (const [i, b] of [...layer.querySelectorAll('.da-chapters section')].entries())
      b.scrollTop = before[i] || 0
    lastRadio = bookKey()
  }
  function flip(key = '') {
    hud?.sky.close()
    if (!state || !plan) return
    resetInput()
    atlas?.dispose()
    atlas = null
    page = page === key ? '' : key
    const layer = el('.da-overlay')
    layer.replaceChildren()
    layer.hidden = !page
    if (!page) return
    if (page === 'book') {
      showBook()
      call('directory', { value: dir?.page || 0 })
    }
    if (page === 'help') {
      layer.innerHTML = helpCard(s.landPreload, s.landLight, weather)
      el('[data-land-crisp]').checked = !!s.crisp
      showGroundSpan()
      if (weather && view) showWeather(view.conditions())
    }
    if (page === 'map' && view) {
      layer.innerHTML = charts.pageMap(plan, state, view.c)
      atlas = charts.planetMap(
        layer,
        plan,
        view.c,
        state,
        (k) => choose(k),
        ([x, y]) => {
          if (blocked()) return false
          if (observer) follow()
          call('point', { x, y })
          return true
        },
        maps,
      )
    }
  }
  let caution = ''
  function clearHold() {
    if (warning && warning === caution) warn('')
    caution = ''
  }
  function blocked(key) {
    const text = flightHold(state, key)
    if (!text) return false
    caution = text
    warn(text)
    return true
  }
  function choose(k) {
    if (!plan) return
    if (!state) {
      seat.vista = 0
      slot = k
      updateList()
      return
    }
    if (blocked()) return
    if (page === 'book') flip()
    if (observer) follow()
    call('select', { value: k })
  }
  function actionKey(key) {
    if (!root.open) return
    if (key === 'reload') {
      if (!view && !plan) {
        waiting = true
        call('read')
        return
      }
      cancelAnimationFrame(raf)
      resize?.disconnect()
      const old = el('.da-sky'),
        canvas = old.cloneNode(false)
      old.replaceWith(canvas)
      attachCamera(canvas)
      view?.dispose()
      view = null
      maps?.dispose()
      maps = null
      drag = null
      pendingFlower = observer = 0
      if (page) flip()
      craft()
      return
    }
    if (key === 'elevation' && !state) {
      const drawing = el('.da-elevation')
      drawing.setAttribute('aria-expanded', String(drawing.getAttribute('aria-expanded') !== 'true'))
      return
    }
    if (key === 'reset') {
      view?.centreCamera()
      paint()
      return
    }
    if (key === 'evac' && state?.alert) {
      resetInput(false)
      call('evac')
      return
    }
    if (key === 'return' && state) {
      if (page) flip()
      if (observer) follow()
      resetInput()
      call('return')
      return
    }
    if (!state) {
      if (key === 'close' && !prompted) return dismount()
      if (key === 'skyway' && !prompted && plan) {
        const lift = overhead()
        if (!lift) return toast('当前轨道没有可用的太空电梯', false)
        dismount()
        return flyLift(lift.id)
      }
      if (!plan) return
      if (key === 'check') {
        waiting = true
        call('read')
        return
      }
      if (key === 'monuments' || key.startsWith('site-')) {
        const sites = plan.chart.monuments || []
        const target =
          key === 'monuments'
            ? sites.find((a) => a.index === seat.vista) ||
              sites.find((a) => Math.floor((a.index - 1) / 3) === slot) ||
              sites[0]
            : sites.find((a) => a.index === Number(key.slice(5)))
        if (!target) return
        seat.vista = target.index
        slot = Math.floor((seat.vista - 1) / 3)
        updateList()
        return
      }
      if (key === 'facilities' && directory(plan.chart).length) return choose(20)
      if (key === 'ports' || key === 'signals') {
        seat.vista = 0
        slot = key === 'ports' ? 0 : 3
        updateList()
        return
      }
      const series = key === 'series' && seat.vista > 0
      if (series) key = 'launch'
      if ((key !== 'launch' && key !== 'manual') || prompted || plan.held || !ready) return
      if (weather?.training && weather.automatic)
        weather.preset = key === 'launch' && seat.vista ? 'clear' : 'auto'
      if (seat.vista && key === 'launch' && sessionStorage.swGuest && parent !== window)
        plan.chart.sun = exerciseSky(plan, sessionStorage.swFieldLight, slot).chart.sun
      route.interrupt()
      const field=slot>=20 && directory(plan.chart)[slot-20]
      if(slot>=20 && !field) return
      prompted = call('launch', {
        note: 'acceptRisk',
        value: s.self.class || 0,
        ...(field ? {slot:20, x:field.at[0], y:field.at[1]} : {slot}),
        pulse: series ? 2 : key === 'launch' ? 1 : 0,
        lane: key === 'launch' ? seat.vista : 0,
      })
      updateList()
      return
    }
    if (!ready) return
    if (key === 'hide') return flip()
    if (['map', 'help', 'book'].includes(key)) return flip(key)
    if (key === 'prior' || key === 'more')
      return call('directory', { value: (dir?.page || 0) + (key === 'prior' ? -1 : 1) })
    // On a staffed pad 5 opens the lift tour. Keep the flower lens
    // while following a field subject, even within the port boundary.
    if (key === 'flowerView' && !observer && cargoDeck(plan.chart, state))
      key = onTower(view?.serviceCamera()) ? 'holdTower' : 'towerView'
    if (onTower(view?.serviceCamera())) {
      if (/^watch[1-4]$/.test(key)) key = 'tower' + key.slice(-1)
      if (key === 'traffic') key = 'tower6'
    }
    const station = key.startsWith('tower') ? towerKeys.findIndex((label) => String(label) === key.slice(5)) : -1
    if (key === 'towerView' || key === 'holdTower' || station >= 0) {
      if (!view || page || !cargoDeck(plan.chart, state)) return
      if (key === 'towerView') {
        if (observer) follow()
        view.serviceCamera(towerStart)
      } else if (onTower(view.serviceCamera())) {
        if (key === 'holdTower') view.holdTower(!view.holdTower())
        else {
          const mode = towerStart + station
          if (mode >= patrolStart && !view.patrols?.[mode - patrolStart]) return
          view.serviceCamera(mode)
        }
      }
      paint()
      return
    }
    if (key === 'galleryView' || key === 'pinView' || key === 'walkView') {
      if (!view || page || !cargoDeck(plan.chart, state) || view.serviceCamera() < 9) return
      const mode = key === 'galleryView' ? 11 : key === 'pinView' ? 12 : 13
      view.serviceCamera(view.serviceCamera() === mode ? 9 : mode)
      paint()
      return
    }
    if (key === 'lookCargo' || (key === 'inspectMill' && view?.serviceCamera() !== 7)) {
      if (!view || page || !cargoDeck(plan.chart, state)) return
      if (observer) follow()
      view.serviceCamera(nextCargoView(view.serviceCamera()))
      paint()
      return
    }
    if (key === 'inspectMill') {
      if (page || state.phase !== 'ground' || view?.serviceCamera() !== 7) return
      const site = plan.chart.ports?.mills?.[state.surface?.site]
      if (site) {
        view.millCamera(site)
        paint()
      }
      return
    }
    if (key === 'factory') {
      if (!view || (page && page !== 'map')) return
      const base=state.phase==='ground' && plan.chart.ports?.mills?.[state.surface?.site] && state.crew?.length===4
      const next=base?7:nearbyBuilding(plan.chart,state)?8:0
      if (!next) return
      const leave = !page && view.serviceCamera() === next
      if (page) flip()
      if (observer) follow()
      view.serviceCamera(leave ? 0 : next)
      paint()
      return
    }
    if (key === 'visit' && page === 'map') {
      const value = atlas?.vista
      if (!value || blocked()) return
      flip()
      if (observer) follow()
      if (view?.serviceCamera()) view.serviceCamera(0)
      resetInput()
      call('visit', { value })
      return
    }
    if (key === 'plot' || (key === 'course' && page === 'map')) {
      if (blocked('course')) return
      flip()
      call('course')
      return
    }
    if (key === 'next' || key === 'previous') {
      for (let q = 1; q <= 21; q++) {
        const k = (state.target + (key === 'next' ? q : -q) + 21) % 21
        if (k === 19 ? state.log.fieldSet : k < 19 && available(plan, k)) return choose(k)
      }
    }
    if (key === 'brake') {
      if (blocked(key)) return
      resetInput()
      call('brake')
      return
    }
    if (page) {
      atlas?.command(key)
      return
    }
    if (key === 'skyMenu' || key === 'dropStar' || key.startsWith('body/')) {
      if (!view?.lens() || !hudVisible || observer || !hud) return
      if (key === 'skyMenu') return hud.sky.open(view)
      if (!view.aimOrbit(key === 'dropStar' ? null : key.slice(5))) return warn('目标中心已移出镜头范围')
      hud.sky.close(true)
      return
    }
    if (['aperture', 'frame', 'place'].includes(key) && hasCloudSea(plan.chart)) return
    if (key === 'polarize') {
      if (view?.lens() && !observer) view.polarize()
      return
    }
    if (key === 'eyeFocus' || (key === 'flowerFocus' && !view?.bloom()) ||
        (key === 'aperture' && view?.eyeFocus() !== undefined)) {
      if (page || !view) return
      if (view.eyeFocus(true) == null) return warn('追焦需要 WebGPU 光照，可在 F1 选择自动或精细')
      paint()
      return
    }
    if (key === 'flowerFocus' || (key === 'aperture' && view?.bloom())) {
      if (page || !view?.bloom()) return
      if (!view.flowerFocus()) return warn('景深需要 WebGPU 光照，可在飞行手册里选择精细')
      paint()
      return
    }
    if (key === 'aperture') {
      if (!view?.lens() || observer) return
      if (!view.focusLens())
        warn(
          view.opticReading()?.picture?.warming
            ? '镜头正在准备'
            : '景深需要低空 WebGPU 光照，请在 F1 选择自动或精细',
        )
      return
    }
    if (key === 'frame' || key === 'place') {
      if (!view?.lens() || observer) return
      if (key === 'frame') {
        if (!view.trackLens()) warn('目标超出镜头范围，请选择附近的地表目标')
        return
      }
      if (!hudVisible || blocked()) return
      if (state.auto) return warn('请先按 X 解除引导，再标记地表')
      if (deferredAt != null) return warn('等待地表更新')
      const fix = view.soundLens()
      if (!fix) return warn('未测到地表 · 向下看，测程 12 km')
      call('point', { x: fix.at[0], y: fix.at[1] })
      return
    }
    if (/^watch[1-4]$/.test(key)) {
      if (
        !view ||
        page ||
        state.phase !== 'ground' ||
        !(state.surface?.site >= 0) ||
        state.crew?.length !== 4
      )
        return
      if (observer) follow()
      const mode = Number(key.slice(-1)) + 2
      view.serviceCamera(view.serviceCamera() === mode ? 0 : mode)
      paint()
      return
    }
    if (key === 'traffic') {
      if (!page && view?.frontSeat()) view.lookAtTraffic(state)
      return
    }
    if (key === 'pilot') {
      if (!view || page) return
      if (observer) follow()
      view.frontSeat(!view.frontSeat())
      paint()
      return
    }
    if (key === 'yardcam') {
      const site = state.surface?.site
      if (!view || page || state.phase !== 'ground' || !(site >= 0) || state.service?.length !== 2) return
      if (observer) follow()
      view.serviceCamera(view.serviceCamera() >= 3 ? 1 : (view.serviceCamera() + 1) % 3)
      paint()
      return
    }
    if (key === 'lens') {
      if (!view || !canAim(state, state, hasCloudSea(plan.chart))) return
      if (observer) follow()
      view.lens(!view.lens())
      paint()
      return
    }
    if (key === 'flowerView') {
      if (observer <= 0 || !view || page || plan.chart.terrain !== 7) return
      if (view.bloom()) {
        view.flowerView()
        paint()
        return
      }
      const target = fieldSubject(plan.chart, state, observer)
      if ((target?.kind === 3 || target?.kind === 4) && !blocked('observe')) pendingFlower = observer
      return
    }
    if (key === 'memberBack' || key === 'memberNext') {
      if (observer <= 0 || !view || page || blocked('observe')) return
      if (view.bloom()) {
        view.nextBloom(key === 'memberNext' ? 1 : -1)
        paint()
        return
      }
      const current = fieldSubject(plan.chart, state, observer)
      const group = observationGroup(plan.chart, state, current)
      const i = group.findIndex((q) => q.id === observer)
      if (i < 0 || group.length < 2) return
      // Only the camera changes. Keep the selected species, scan
      // queue and pilot's course untouched.
      pendingFlower = 0
      observer = group[(i + group.length + (key === 'memberNext' ? 1 : -1)) % group.length].id
      view.observe(observer)
      paint()
      return
    }
    if (key === 'observe') {
      if (blocked(key)) return
      if (observer) return follow()
      const candidate = observationTarget(plan.chart, state)
      if (!candidate && coreTarget(state.target)) {
        if (state.candidate === state.target && state.err?.startsWith('山脊遮挡')) return warn(state.err)
        return warn('靠近所选岩芯至 1 km 内 · R 引导，X 悬停')
      }
      if (!candidate) return warn('请在低空接近至 2.5 km 内 · Y 追踪，R 引导')
      follow(candidate)
      return
    }
    if (key === 'hud') {
      hud?.sky.close()
      hudVisible = !hudVisible
      el('.da-sky')?.classList.remove('da-pointing')
      root.classList.toggle('da-hidden', !hudVisible)
      return
    }
    if (key === 'sticks') {
      root.classList.toggle('da-sticks')
      return
    }
    if (key === 'direct' && ['air', 'ground'].includes(state.phase)) key = 'orbit'
    if (
      key === 'circuit' &&
      (page || (!state.vista && (!plan.chart.terminal || !(plan.chart.ports?.built & 1))))
    )
      return
    if (!['gear', 'native', 'course', 'direct', 'orbit', 'scan', 'circuit'].includes(key)) return
    if (blocked(key)) return
    if (key === 'scan' && view?.bloom()) return warn('按 5 回到跟拍，再扫描动物')
    if (key === 'scan' && observer < 0 && state.candidate !== -observer)
      return warn('请等待阵列对准所选岩芯')
    if (key !== 'scan') {
      if (observer) follow()
      if (key === 'circuit' && view?.serviceCamera()) view.serviceCamera(0)
      resetInput()
    }
    call(key)
  }
  root.addEventListener('change', (e) => {
    if (e.target.matches('select[data-land-preload]')) setPreload(s, e.target)
    if (e.target.matches('select[data-land-light]')) setLandLight(s, e.target)
    if (e.target.matches('[data-land-crisp]')) {
      setSampling(s, 'crisp', e.target.checked)
      scaleCanvas()
    }
    if (
      weather?.training &&
      e.target.matches('select[data-land-sky]') &&
      Object.hasOwn(weather.sand ? windSkies : trialSkies, e.target.value)
    ) {
      weather.automatic = false
      weather.preset = e.target.value
      if (weather.sand) sessionStorage.swTrialDust = weather.preset
      else sessionStorage.swTrialSky = weather.preset
    }
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-air],[data-fix]')
    if (b) {
      if (b.dataset.fix != null) choose(Number(b.dataset.fix))
      else actionKey(b.dataset.air)
      audio.cue('click')
    } else if (e.target === el('.da-overlay')) flip()
  })
  root.addEventListener('contextmenu', (e) => e.preventDefault())
  root.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-stick]')
    if (!b || !acceptsControls(state, Number(b.dataset.stick))) return
    b.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, b)
    b.classList.add('da-held')
    stick |= 1 << Number(b.dataset.stick)
    pushInput()
  })
  root.addEventListener('lostpointercapture', (e) => {
    const b = pointers.get(e.pointerId)
    if (!b) return
    pointers.delete(e.pointerId)
    b.classList.remove('da-held')
    stick = 0
    for (const v of pointers.values()) stick |= 1 << Number(v.dataset.stick)
    pushInput()
  })
  function cancel() {
    if (!state) return actionKey('close')
    if (page) return flip()
    if (view?.bloom()) return actionKey('flowerView')
    if (observer) return follow()
    if (!hudVisible) return actionKey('hud')
    if (view?.serviceCamera()) return actionKey('reset')
    if (view?.frontSeat()) return actionKey('pilot')
    if (hud?.sky.close(true)) return
    if (view?.lens()) return view.lens(false)
    actionKey('help')
  }
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    cancel()
  })
  function key(e) {
    if (!root.open) return
    if (e.metaKey || e.ctrlKey || e.altKey) {
      if (link) resetInput()
      return
    }
    e.stopImmediatePropagation()
    // Arrow keys on graphics controls must not steer or change waypoints.
    if (
      e.target.matches?.('select[data-land-preload], select[data-land-light], select[data-land-sky], input[data-land-crisp]') &&
      !['Escape', 'F1'].includes(e.code)
    )
      return
    if (e.code === 'Tab' || ((e.code === 'Enter' || e.code === 'Space') && e.target.closest?.('button')))
      return
    e.preventDefault()
    const down = e.type === 'keydown'
    if (e.repeat) return
    if (e.code === 'Escape') {
      if (down) cancel()
      return
    }
    if (!state || !ready) return
    if (down && hudVisible && hud?.sky.move(e.code)) return
    const index = e.code === 'ShiftRight' ? 12 : axes.indexOf(e.code)
    if (index !== -1) {
      if (down && (page || !acceptsControls(state, index))) return
      if (down && observer) follow()
      if (down) hold |= 1 << index
      else hold &= ~(1 << index)
      pushInput()
    } else if (down && hotkeys[e.code]) actionKey(hotkeys[e.code])
  }
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, key, true)
  window.addEventListener('blur', () => {
    if (root.open) resetInput()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && root.open) resetInput()
  })
  return {
    open,
    active,
    scoreChart: () => plan?.chart,
    message,
    sync,
    disconnect() {
      if (root.open) dismount()
    },
  }
}
