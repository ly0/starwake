import { portActivity, portWorker } from './harborcraft.js'
import { scanFraction } from './scanclock.js'
import { renderScale, reportDisplay } from './displaybudget.js'
import { layerNames } from './plating.js'
import { contactPressure, attentionText, paintPressure, paintIdentity, warrant } from './mandate.js'
import { protectedMark, watchMark } from './watchplan.js'
import { localLimitKM } from './flightbounds.js'
import { liftOf, altitude, levelText, crossRadius, rim } from './spatial.js'
import { foldClock } from './foldspeed.js'
import { rangeDesk } from './rangedesk.js'
import { localDial } from './localdial.js'
import { northY, gridPoint, gridDestination, ownMark } from './gridnorth.js'
import { pointHelm } from './pointhelm.js'
import { flightPlate } from './flightplate.js'
import { flightStrip } from './flightstrip.js'
import { drawTiming } from './linecaption.js'
import { lineState } from './racepath.js'
import { arrivalCard } from './arrivalcard.js'
import { contactLabels, fieldBearing, maskedPoint } from './contactlabels.js'
import { contactStack } from './contactstack.js'
import { lossNotices } from './targetloss.js'
import { lockBox } from './lockbox.js'
import { rocketTrace } from './rockettrack.js'
import { flightPhase, pigments } from './plasma.js'
import { effects as firingLabels } from './salvos.js'
import { arrivalTime, bracketName, contactStyle, paintContactIcon, writeReading } from './ui.js'
import { lightSection } from './lighttape.js'
import { keelOnGrid } from './keelglow.js'
import { rescuePlot } from './lifeboats.js'
import { bandRings } from './claimband.js'
import { novaRadius } from './surge.js'
import { flightPaths } from './motion.js'
import { portMeter } from './portmeter.js'
import { orbitalView } from './orbit.js'
import { portExposure } from './portflash.js'
import { icon, dist } from './icons.js'
import { courseHalo } from './coursehalo.js'
import { drawSurvey } from './orescan.js'
import { oreTones } from './oreplan.js'

const $ = (s) => document.querySelector(s)
const tau = Math.PI * 2,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// A fitted rack can rise well above the dial. Sample its real CSS bounds
// at HUD cadence and immediately on rotation. Tall desktops only need the
// side clearances when inspecting a display.
function bridgeRoom(seat, t, w, h) {
  if (w <= h || document.body.classList.contains('cinema')) return
  if (h > 620 && (w < 900 || !seat.reading())) return
  const last = seat.room
  if (last && last.w === w && last.h === h && t - last.t < 0.125) return last
  const mid = w * 0.5
  let edge = mid
  if (w >= 900) {
    for (const el of document.querySelectorAll('#radio, #mission, #overview')) {
      const r = el.getBoundingClientRect()
      // At full magnification the tallest screen covers 38% of the view.
      if (h > 620 && (r.top > h * 0.7 || r.bottom < h * 0.3)) continue
      const gap = Math.max(mid - r.right, r.left - mid)
      if (r.width && r.height && gap > 0) edge = Math.min(edge, gap - 6)
    }
  }
  if (h > 620) return { w, h, t, edge }
  let bottom = h
  const controls = '.vitals, .vitals .stats, #safety-button, #modules, #equipment, #dc-open, .viewtools'
  for (const el of document.querySelectorAll(controls)) {
    const r = el.getBoundingClientRect()
    if (r.width && r.height && r.top > h * 0.35 && r.left < mid + h * 0.44 && r.right > mid - h * 0.44)
      bottom = Math.min(bottom, r.top - 6)
  }
  let top = Math.min(h * 0.3, w < 900 ? 96 : 56)
  // The route can occupy a second row below the system name.
  for (const el of document.querySelectorAll('.system-heading, #near-route')) {
    const r = el.getBoundingClientRect()
    if (r.width && r.height && r.right > mid - h * 0.62 && r.left < mid + h * 0.62)
      top = Math.max(top, Math.min(h * 0.39, r.bottom + 6))
  }
  return { w, h, t, top, bottom, edge }
}
function seeded(s) {
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export function startScene(s, select, move, tacticalSpace, sensors) {
  const quietKeels = matchMedia('(prefers-reduced-motion: reduce)')
  const strip = flightStrip($('#flightStrip'))
  const canvas = $('#world'),
    sky = $('#sky'),
    effects = $('#effects'),
    ctx = effects.getContext('2d')
  const phaseOf = foldClock()
  const portLight = portExposure(canvas)
  const touches = new Map()
  const seatButton = $('[data-act=helmSeat]')
  let gl, helm, consoleClick = false
  let boardingLift = ''
  function seatChange(seat) {
    if (helm?.shock?.stage && !helm.guest) s.damageDesk?.general?.(0)
    helm = seat
    consoleClick = false
    touches.clear()
    drag = null
    const action = seat ? '返回机外视角' : '进入第一人称驾驶'
    seatButton.setAttribute('aria-pressed', String(!!seat))
    seatButton.setAttribute('aria-label', action)
    seatButton.title = action + (seat ? ' [0] · 拖动环视 · 点仪表放大 · 点雷达回波选中目标 · Home 回正' : ' [0]')
  }
  try {
    const follow = $('#sight-follow')
    gl = orbitalView(canvas, phaseOf, (on) => {
      follow.setAttribute('aria-pressed', String(on))
      follow.querySelector('span').textContent = on ? '跟镜中' : '跟镜'
      follow.title = (on ? '停止跟镜，保持当前视角' : '留在本舰，跟随选中对象') + ' [Shift+C]'
    }, seatChange, portLight)
  } catch (err) {
    console.warn('3D renderer unavailable, tactical mode enabled', err)
  }
  if (!gl) $('[data-act=reel]').hidden = true
  const viewport = $('#viewport')
  const radar = $('#radar').getContext('2d'),
    markers = $('#markers')
  const flight = flightPlate(radar, phaseOf)
  const plotLocal = localDial(radar)
  let w,
    h,
    cx,
    cy,
    dpr,
    drag,
    stamp = 0,
    saver, crisp, density
  const readout = arrivalCard(markers)
  const arrange = contactLabels()
  const overlaps = contactStack(s, viewport, markers, arrange.panels, sensors, () => gl?.reserveShip())
  const ending = lossNotices(s, markers)
  const captions = []
  const nodes = new Map(),
    r = seeded(565),
    dust = Array.from({ length: 380 }, () => [r(), r(), r()])
  s.tactical = !gl
  s.engagement = gl?.engagement
  const dial = (s.rangeDial = rangeDesk(s, gl))
  function resize() {
    w = innerWidth
    h = innerHeight
    cx = w * (w < 900 ? 0.5 : 0.46)
    cy = h * (w < 780 ? 0.465 : 0.472)
    density=devicePixelRatio || 1
    saver=s.saver
    crisp=s.crisp
    dpr=Math.min(1.65,renderScale(w,h,density,false,false))
    gl?.resize(w,h,renderScale(w,h,density,saver,crisp),saver)
    effects.width = w * dpr
    effects.height = h * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  window.addEventListener('resize', resize)
  function mode(on) {
    overlaps.clear()
    dial.close(true)
    const before = s.tactical
    s.tactical = on || !gl
    if (s.tactical !== before) tacticalSpace?.(s.tactical)
    touches.clear()
    if (s.tactical) {
      reportDisplay(s,gl?'战术视图 · 按 T 返回三维外景':'无法启动 WebGL 2 · 当前使用战术视图')
      gl?.leaveSeat()
      gl?.clearBerth()
      gl?.followSight(false)
      delete canvas.dataset.grains
      s.portMeter?.reset()
      gl?.reel.set(false)
      s.wayGlass?.hide()
      s.soundings?.close()
      s.finder?.close(false)
      gl?.leaveWorld()
      gl?.clearPassage()
      s.gateWatch?.quiet()
      s.foldWatch?.quiet()
      s.passage = null
    }
    document.body.classList.toggle('tactical', s.tactical)
    canvas.style.visibility = s.tactical ? 'hidden' : 'visible'
    sky.hidden = !s.tactical
    drag = null
  }
  mode(s.tactical)
  // Frame the real grid, including pilots outside the original 48 km.
  // Keep a larger view until contacts are clearly inside the next ring.
  let halfGrid = 48,
    manualGrid = 48
  function fitGrid() {
    let need = 0
    for (const e of s.entities) {
      if (e.docked || e.action === 'cross') continue
      need = Math.max(need, Math.abs(e.x), Math.abs(e.y))
    }
    const link = s.self?.tether
    if (link?.source && (link.active || link.block === 'range')) {
      const yard = s.entities.find(e => e.id === link.source)
      if (yard && s.me) {
        const cut = crossRadius(rim(yard) + rim(s.me) + 10, altitude(s.me,yard))
        if (cut) need = Math.max(need, Math.abs(yard.x) + cut, Math.abs(yard.y) + cut)
      }
    }
    const fit = Math.min(localLimitKM, Math.max(manualGrid, 24 * Math.ceil((need + 2) / 24)))
    if (fit < halfGrid && need > fit - 6 && halfGrid <= fit + 24) return
    halfGrid = fit
    const v = String(fit)
    if (effects.dataset.reach !== v) effects.dataset.reach = v
  }
  const chart = () => Math.min(w * (w < 900 ? 0.86 : 0.435), h * 0.58) / (halfGrid * 2)
  const ruler = (s.pointHelm = pointHelm(s,gl,move))
  const meter = (s.portMeter = portMeter(s, viewport, ctx))
  function fly(ev) {
    if (s.lightDesk?.active()) return
    const [x, y] = s.tactical
      ? gridDestination(ev.clientX, ev.clientY, cx, cy, chart())
      : gl.dest(ev.clientX, ev.clientY)
    move(clamp(x, -localLimitKM, localLimitKM), clamp(y, -localLimitKM, localLimitKM))
  }
  // Translate mesh hits to the same semantic button as overview and
  // bracket gestures, so Ctrl-click and context menus share one path.
  let press = null
  for (const type of [
    'pointerdown',
    'pointermove',
    'pointerup',
    'pointercancel',
    'lostpointercapture',
    'contextmenu',
    'dblclick',
    'click',
  ]) {
    viewport.addEventListener(
      type,
      (ev) => {
        if (!s.soundings?.pick(ev)) return
        ev.stopImmediatePropagation()
        ev.preventDefault()
        press = null
        drag = null
      },
      true,
    )
  }
  // A large hull can cover the sky underneath a menu. Consume the click
  // used to close it before mesh picking can switch the overview or steer.
  let dismissal = null
  let dismissedFirstClick = false
  const selection = lockBox(s,viewport,nodes,{
    enabled:()=>dismissal==null && !drag && !dial.active() && !s.scope?.active() &&
      !s.lightDesk?.active() && !s.soundings?.current() && !s.wayGlass?.active() &&
      !s.finder?.active() && !s.panSearch?.active() && !sensors.movingKey(),
    pick:(x,y)=>helm && gl.bridgeHit(x,y) ? undefined : gl?.pick(x,y),
    tap:(id,drop)=>drop?sensors.release(id):sensors.pin(id),
    submit:sensors.submitBox,
  })
  for (const type of ['click', 'contextmenu', 'dblclick']) {
    viewport.addEventListener(type, (ev) => {
      if (s.lightDesk?.active()) {
        ev.preventDefault()
        return
      }
      if (ev.target.closest('button')) return
      if (s.tactical) {
        if (type === 'contextmenu') s.skyMenu?.show(ev)
        return
      }
      // A close-up can move the display away from the pointer before
      // the second click of a double click. Keep both halves on deck.
      if (type === 'click' && ev.detail < 2) consoleClick = false
      if (consoleClick && (type === 'dblclick' || (type === 'click' && ev.detail >= 2))) {
        ev.preventDefault()
        return
      }
      if (type === 'click') {
        if (press?.sensorDone) {
          ev.preventDefault()
          return
        }
        const dismiss = dismissal !== null && ev.pointerId === dismissal
        dismissal = null
        if (ev.detail < 2 || dismiss) dismissedFirstClick = dismiss
        if (dismiss) {
          ev.preventDefault()
          return
        }
      } else if (type === 'dblclick' && dismissedFirstClick) {
        dismissedFirstClick = false
        ev.preventDefault()
        return
      }
      if (
        type !== 'contextmenu' && press &&
        (press.multi || press.dragged || Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 5)
      ) return
      if (type === 'click' && ev.button === 0 && meter.point(ev.clientX / w, ev.clientY / h)) return
      if (helm) {
        const touch = (ev.pointerType || press?.pointerType) === 'touch'
        const hit = gl.bridgeHit(ev.clientX, ev.clientY, touch)
        if (hit) {
          ev.preventDefault()
          if (type !== 'click' || ev.button !== 0) return
          consoleClick = true
          if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || press?.sensor) return
          if (hit.id != null) {
            if (s.selected !== hit.id) select(hit.id, s.overviewDesk?.independent())
          } else if (hit.panel) helm.inspect(hit.panel)
          return
        }
      }
      const node = nodes.get(gl.pick(ev.clientX, ev.clientY))
      if (!node) {
        if (type === 'contextmenu' || (type === 'click' && (ev.pointerType || press?.pointerType) === 'touch')) {
          const hit = gl.celestial(ev.clientX, ev.clientY)
          if (hit) s.bodyMenu?.show(ev, hit)
          else if (type === 'contextmenu') s.skyMenu?.show(ev)
        }
        if (type === 'dblclick') {
          if (s.self?.docked) gl.reset()
          else if (!ev.shiftKey && s.features?.inertia && s.throttle) {
            ev.preventDefault()
            s.throttle.steer(gl.bearingAt(ev.clientX, ev.clientY))
          } else fly(ev)
        }
        return
      }
      ev.preventDefault()
      if (type === 'contextmenu' && ev.button === 0 && press?.sensor)
        press.sensorDone = true
      node.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: ev.clientX,
          clientY: ev.clientY,
          ctrlKey: ev.ctrlKey || (type === 'click' && !!press?.sensor),
          shiftKey: type === 'click' && press?.sensor ? press.release : ev.shiftKey,
          metaKey: ev.metaKey,
          button: ev.button,
        }),
      )
    })
  }
  // Read the menus before document-level capture closes them. Let that
  // dismissal run, but don't send a movement for the very same press.
  window.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.button !== 0 || !ev.isPrimary) return
      dismissal = null
      if (!viewport.contains(ev.target) || ev.target.closest('button')) return
      if (!overlaps.dismissed(ev) &&
          !document.querySelector('#context:not([hidden]),#sky-menu:not([hidden]),#body-menu:not([hidden])')) return
      if (s.tactical) ev.preventDefault()
      else dismissal = ev.pointerId
    },
    true,
  )
  viewport.addEventListener('pointerdown', (ev) => {
    if (ev.defaultPrevented || ev.button !== 0) return
    const button = ev.target.closest('button')
    if (button) {
      // A moving bracket can cross the start of a camera drag. Keep
      // taps on the original ship, then hand movement to the viewport
      // once it exceeds the same tolerance as a normal 3D mesh pick.
      if (s.tactical || !ev.isPrimary || !button.matches('.marker[data-entity]') ||
          dial.active() || s.lightDesk?.active() || s.soundings?.current()) return
      press = { x: ev.clientX, y: ev.clientY, pointerType: ev.pointerType, marker: ev.pointerId }
      button.setPointerCapture(ev.pointerId)
      return
    }
    if (s.tactical) {
      if (s.lightDesk?.active() || s.self?.action === 'cross') return
      if (ev.pointerType === 'touch') {
        if (touches.size >= 2) return
        const finger = {
          x: ev.clientX,
          y: ev.clientY,
          u: ev.clientX,
          v: ev.clientY,
          tap: touches.size === 0,
        }
        touches.set(ev.pointerId, finger)
        viewport.setPointerCapture(ev.pointerId)
        if (touches.size === 2) {
          const [a, b] = touches.values()
          a.tap = b.tap = false
          a.scale = Math.max(16, Math.hypot(a.x - b.x, a.y - b.y)) * halfGrid
        }
        return
      }
      return fly(ev)
    }
    if ((helm || gl?.watchingBay()) && ev.pointerType === 'touch') {
      if (touches.size >= 2) return
      touches.set(ev.pointerId, { u: ev.clientX, v: ev.clientY })
      if (touches.size === 2) {
        drag = null
        press = { multi: true }
        viewport.setPointerCapture(ev.pointerId)
        return
      }
    }
    if (dial.touch(ev, 'start')) {
      drag = null
      press = { x: ev.clientX, y: ev.clientY, pointerType: ev.pointerType, multi: !ev.isPrimary }
      viewport.setPointerCapture(ev.pointerId)
      return
    }
    press = { x: ev.clientX, y: ev.clientY, pointerType: ev.pointerType,
      sensor: ev.ctrlKey || ev.metaKey, release: ev.shiftKey }
    drag = [ev.clientX, ev.clientY]
    viewport.setPointerCapture(ev.pointerId)
  })
  viewport.addEventListener('pointermove', (ev) => {
    if (dial.touch(ev, 'move')) return
    const finger = touches.get(ev.pointerId)
    if (finger && (helm || (!s.tactical && gl?.watchingBay()))) {
      const [a, b] = touches.values()
      const span = () => Math.max(16, Math.hypot(a.u - b.u, a.v - b.v))
      const before = b && span()
      finger.u = ev.clientX
      finger.v = ev.clientY
      if (b) return helm ? helm.zoom(span() / before) : gl.zoomBay(before / span())
    }
    if (s.tactical && finger) {
      finger.u = ev.clientX
      finger.v = ev.clientY
      if (Math.hypot(finger.u - finger.x, finger.v - finger.y) > 7) finger.tap = false
      if (touches.size === 2) {
        const [a, b] = touches.values()
        const target = a.scale / Math.max(12, Math.hypot(a.u - b.u, a.v - b.v))
        manualGrid = clamp(24 * Math.round(target / 24), 48, localLimitKM)
      }
      return
    }
    if (press?.marker === ev.pointerId && !s.tactical && (ev.buttons & 1)) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) <= 5) return
      delete press.marker
      press.dragged = true
      drag = [press.x, press.y]
      viewport.setPointerCapture(ev.pointerId)
    }
    if (!drag) return
    // A flying marker can move just before the press. Keep the same
    // tap threshold when the background receives it, and remember a
    // completed drag even if the cursor comes back to the origin.
    if (press && !press.dragged && !dial.active() && !s.soundings?.current()) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) <= 5) return
      press.dragged = true
    }
    s.vertical?.free()
    if (s.soundings?.current()) s.soundings.rotate(ev.clientX - drag[0], ev.clientY - drag[1])
    else if (dial.active()) dial.drag(ev.clientX - drag[0], ev.clientY - drag[1])
    else gl.drag(ev.clientX - drag[0], ev.clientY - drag[1])
    drag = [ev.clientX, ev.clientY]
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    viewport.addEventListener(name, (ev) => {
      // Transferring capture from a bracket fires a bubbling loss event.
      // It must not end the viewport drag we have just begun.
      if (name === 'lostpointercapture' && ev.target !== viewport) return
      if (press?.marker === ev.pointerId) delete press.marker
      dial.touch(ev, 'end')
      drag = null
      const finger = touches.get(ev.pointerId)
      if (!finger) return
      touches.delete(ev.pointerId)
      if (
        s.tactical &&
        s.self?.action !== 'cross' &&
        name === 'pointerup' &&
        finger.tap &&
        Math.hypot(ev.clientX - finger.x, ev.clientY - finger.y) < 7
      )
        fly(ev)
    })
  viewport.addEventListener(
    'wheel',
    (ev) => {
      if (s.tactical && s.lightDesk?.active()) return
      const amount = ev.deltaY * (ev.deltaMode === 1 ? 24 : 1)
      if (s.soundings?.current()) s.soundings.scale(amount)
      else if (dial.active()) dial.wheeling(amount)
      else if (!s.tactical) gl.wheel(amount)
      else if (amount) manualGrid = clamp(halfGrid + Math.sign(amount) * 24, 48, localLimitKM)
    },
    { passive: true },
  )
  const reset = () => {
    gl?.reel.set(false)
    gl?.reset()
    manualGrid = 48
    mode(false)
  }
  const pair = (id, way, key) => {
    mode(false)
    gl?.requestWorld(id, way, key)
  }
  const focus = (id, axis) => {
    mode(false)
    return gl?.focus(id, axis)
  }
  function marker(p) {
    const { e, x, y, d } = p,
      active = e.id === s.selected
    let n = nodes.get(e.id)
    if (!n) {
      n = document.createElement('button')
      n.className = 'marker'
      n.innerHTML =
        '<div class="lock"><span class="scan-index" aria-hidden="true"></span></div><span class="symbol"></span><div class="tag"><b></b><small></small><div></div><em class="scan-clock"></em></div><i class="glance" aria-hidden="true"></i>'
      n.onclick = () => select(e.id, s.overviewDesk?.independent())
      n.dataset.entity = e.id
      markers.append(n)
      nodes.set(e.id, n)
    }
    if (n._reading !== e || n._reader !== s.self || n._fleet !== s.fleet ||
        n._marks !== s.social?.book?.marks || n._catalog !== s.catalog || n._rescue !== s.scene?.rescue?.id) {
      n._catalog = s.catalog
      n._rescue = s.scene?.rescue?.id
      n._reading = e
      n._marks = s.social?.book?.marks
      n._reader = s.self
      n._fleet = s.fleet
      const w = warrant(s,e)
      paintIdentity(n,w)
      const mark = contactStyle(s, e, w)
      paintContactIcon(n.children[1], mark, 16)
      n._hullLabel = mark.vessel?.label
      if (portWorker(e)) {
        if (n.dataset.portShip !== String(e.class)) n.dataset.portShip = e.class
      } else if (n.dataset.portShip) delete n.dataset.portShip
      if (n._tone !== mark.tone) {
        n.style.setProperty('--c', mark.tone || '')
        n._tone = mark.tone
      }
    }
    const tracking = s.sensorTrack?.(e.id)
    const large = (helm && n.matches(':hover')) || active || (p.traced && !s.tactical) || s.route?.selected() === e.id || (p.direction === undefined && (p.label || !!tracking))
    n.toggleAttribute('data-aimed', !!tracking && !!s.fireControl?.aimsAt(e.id))
    const markerClass =
      'marker ' +
      e.kind +
      (s.route?.selected() === e.id ? ' plotted' : '') +
      (active ? ' selected' : '') +
      (p.minuscule ? ' point-contact' : '') +
      (s.pinned?.(e.id) ? ' pinned' : s.acquiring?.(e.id) ? ' acquiring' : '') +
      (p.projection ? ' showing-projection' : '') +
      (p.berth ? ' berth-contact' : '') +
      (p.mineral ? ' assayed' : '') +
      (large ? ' labeled' : '') +
      (s.tactical && halfGrid > 48 && active ? ' remote-grid' : '') +
      (p.direction !== undefined ? ' bearing' : '') +
      (x > w * 0.63 ? ' flip' : '')
    if (n.className !== markerClass) n.className = markerClass
    n.toggleAttribute('data-linked', !!p.traced)
    if (tracking?.left || tracking?.waiting) {
      const countdown = tracking.waiting ? '等待靠近' : (tracking.left / 5).toFixed(1) + ' s'
      if (n.dataset.scan !== countdown || n._sweepTotal !== tracking.total) {
        n.dataset.scan = countdown
        n._sweepTotal = tracking.total
        n.style.setProperty('--scan-end', String(scanFraction(tracking)))
        n.querySelector('.scan-clock').textContent = tracking.waiting ? '等待进入锁距' : '锁定中 ' + countdown
      }
    } else if (n.dataset.scan) {
      delete n.dataset.scan
      delete n._sweepTotal
      n.style.removeProperty('--scan-end')
      n.querySelector('.scan-clock').textContent = ''
    }
    if (tracking?.channel) {
      if (Number(n.dataset.channelSlot) !== tracking.channel) {
        n.dataset.channelSlot = tracking.channel
        n.querySelector('.symbol').dataset.channelSlot = tracking.channel
        n.querySelector('.tag').dataset.channelSlot = tracking.channel
      }
    } else if (n.dataset.channelSlot) {
      delete n.dataset.channelSlot
      delete n.querySelector('.symbol').dataset.channelSlot
      delete n.querySelector('.tag').dataset.channelSlot
    }
    if (p.direction !== undefined) n.style.setProperty('--dir', p.direction + 'rad')
    if (n.hidden !== !p.show) n.hidden = !p.show
    if (n.hidden) {
      if (n.dataset.pressure) paintPressure(n, '', n.children[1])
      return
    }
    n._bracketX=Math.round(x)
    n._bracketY=Math.round(y)
    n.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
    const label = n.querySelector('b'),
      range = n.querySelector('small')
    const name = bracketName(e)
    if (label.textContent !== name) label.textContent = name
    const remaining = arrivalTime(s, e)
    const height = s.me ? altitude(e, s.me) : 0
    let extra = portWorker(e) ? ' · ' + portActivity(e) : ''
    if (p.mineral) {
      const count = s.assay.workers.get(e.id) || 0
      extra = (count || height ? '\n' : ' · ') + e.hp + ' 份' + (count ? ' · ' + count + ' 艘同采' : '')
      const tone = oreTones[e.variant || 0]
      if (n.style.getPropertyValue('--sample') !== tone) n.style.setProperty('--sample', tone)
    }
    const text =
      (remaining ? '保护 ' + remaining + 's · ' : '') +
      dist(d) +
      (height && (active || s.tactical) ? ' · ' + levelText(height) : '') +
      extra
    writeReading(range, text)
    if ((s.tactical ? halfGrid > 48 && active : large) && !p.projection)
      captions.push({
        node: n,
        x: Math.round(x),
        y: Math.round(y),
        selected: active,
        displays: helm?.screens,
        // Never slide a clickable name away from the cursor that raised it.
        traced: p.traced && !s.combatLinks?.onMarker(),
        covered: p.covered,
        flip: x > w * 0.63,
      })
    const pressure = contactPressure(s,e)
    paintPressure(n,pressure,n.children[1])
    const title = e.name + (n._hullLabel ? ' · ' + n._hullLabel : '') + (n.dataset.seal ? ' · ' + n.dataset.seal : '') + ' · ' + text + (pressure ? ' · ' + attentionText[pressure] : '')
    if (n.title !== title) n.title = title
    const health = n.querySelector('.tag div')
    const hideHealth = !(e.maxHp && (p.mineral || (e.kind !== 'asteroid' && (active || e.action === 'attack'))))
    if (health.hidden !== hideHealth) health.hidden = hideHealth
    if (!hideHealth) health.style.width = (100 * e.hp) / e.maxHp + '%'
  }
  function timingLine(c, timing, me, scale, radius, k, mini) {
    if (timing) {
      const x = timing.x - me.x,
        y = me.y - timing.y,
        r = timing.radius
      const ink = timing.passed ? '#70fce1' : timing.armed ? '#83dcff' : '#fbc77f'
      c.save()
      if (mini) {
        c.beginPath()
        c.ellipse(0, 0, radius, radius * k, 0, 0, tau)
        c.clip()
      }
      c.translate(x * scale, y * scale * k)
      c.strokeStyle = c.fillStyle = ink
      c.globalAlpha *= timing.alpha
      c.lineWidth = mini ? 2 : 1.2
      c.setLineDash([mini ? 6 : 7, mini ? 4 : 3])
      c.beginPath()
      c.ellipse(0, 0, r * scale, r * scale * k, 0, 0, tau)
      c.stroke()
      c.setLineDash([])
      if (!mini) {
        c.font = '12px system-ui'
        c.textAlign = 'center'
        c.fillText(
          (timing.armed ? '起航区' : timing.passed ? '已过线' : '计时线') + ' · ' + r.toFixed(1) + ' km',
          0,
          -r * scale - 8,
        )
      }
      const d = Math.hypot(x, y, liftOf(me))
      if (!timing.armed && !timing.passed && d > r) {
        c.beginPath()
        c.moveTo(-x * scale, -y * scale * k)
        c.lineTo((-x * scale * r) / d, (-y * scale * k * r) / d)
        c.stroke()
        c.beginPath()
        c.arc((-x * scale * r) / d, (-y * scale * k * r) / d, mini ? 4 : 3, 0, tau)
        c.fill()
      }
      c.restore()
    }
  }
  function grid(c, bx, by, scale, me, t) {
    c.save()
    c.translate(bx, by)
    c.strokeStyle = '#77c9eb47'
    c.lineWidth = 1
    {
      const size = halfGrid * scale,
        step = halfGrid / 6,
        scaleNote = step + ' km 每格'
      c.fillStyle = '#03102287'
      c.fillRect(-size, -size, 2 * size, 2 * size)
      c.strokeRect(-size, -size, 2 * size, 2 * size)
      c.lineWidth = 0.5
      for (let i = -5 * step; i <= 5 * step; i += step) {
        c.beginPath()
        c.moveTo(-size, i * scale)
        c.lineTo(size, i * scale)
        c.moveTo(i * scale, -size)
        c.lineTo(i * scale, size)
        c.stroke()
      }
      c.fillStyle = '#aed7e5'
      // Keep the scale clear of the system badge and the overview on
      // small displays. No offset is applied to the tactical coordinates.
      if (w < 900 && by + size + 34 < h - 186) {
        c.save()
        c.font = '12px system-ui'
        c.textAlign = 'center'
        const footer =
          (me.z ? levelText(me.z) + ' · ' : '') +
          scaleNote +
          '　·　' +
          (navigator.maxTouchPoints ? '轻点航行　双指缩放' : '点击航行　滚轮缩放')
        c.fillStyle = '#cee4f7'
        c.fillText(footer, 0, size + 24, 2 * size)
        c.restore()
      } else if (by - size < (w < 900 ? 181 : 93)) {
        c.save()
        c.font = '11px system-ui'
        c.textAlign = 'right'
        const text = (me.z ? levelText(me.z) + ' · ' : '') + scaleNote
        const length = c.measureText(text).width
        const y = Math.max(-size + 16, (w < 900 ? 121 : 44) - by)
        c.fillStyle = '#051420ce'
        c.fillRect(size - length - 12, y - 12, length + 11, 17)
        c.fillStyle = '#c2e2f0'
        c.fillText(text, size - 6, y)
        c.restore()
      } else {
        c.font = '12px system-ui'
        c.textAlign = 'center'
        c.fillText(
          me.z
            ? '战术俯视 · 等高航行 · ' + levelText(me.z) + ' · ' + scaleNote
            : '战术视图   /   点击空白处航行   ·   ' + scaleNote + (gl ? '   ·   T 返回' : ''),
          0,
          -size - 18,
        )
      }
      c.save()
      c.fillStyle = '#b6eaf3'
      c.textAlign = 'center'
      c.font = '600 11px system-ui'
      c.fillText('N', 0, 14 - size)
      c.restore()
      c.translate(me.x * scale, northY(0, me.y, scale))
    }
    const radius = 24 * scale,
      k = 1
    for (let i = 1; i <= 3; i++) {
      c.beginPath()
      c.ellipse(0, 0, (radius * i) / 3, (radius * k * i) / 3, 0, 0, tau)
      c.stroke()
    }
    timingLine(c, lineState(s), me, scale, radius, k, false)
    for (const e of s.entities) {
      if (e.id === s.id || e.docked || e.action === 'cross' || s.self?.action === 'cross') continue
      const dx = e.x - me.x,
        dy = e.y - me.y,
        dz = altitude(e, me),
        x = dx * scale,
        y = northY(0, dy, scale)
      const link = s.self?.tether
      if (link?.source === e.id && (link.active || link.block === 'range')) {
        const cut = crossRadius(rim(e) + rim(s.me) + 10, dz)
        if (cut) {
          // T is a constant-height chart. Above the polar limit there is
          // no horizontal path back into coverage, hence no circle there.
          const color = link.gap >= 8000 ? '#ffba6b' : link.repair ? '#8cfdd4' : '#79daff'
          c.save()
          c.translate(x, y)
          c.strokeStyle = color
          c.lineWidth = 1.35
          c.setLineDash([6,5])
          c.beginPath()
          c.arc(0, 0, cut*scale, 0, tau)
          c.stroke()
          c.setLineDash([])
          if (link.active) {
            c.globalAlpha = .72
            c.beginPath()
            c.moveTo(0, 0)
            c.lineTo(-x, -y)
            c.stroke()
          }
          if (cut * scale > 75) {
            c.globalAlpha=1
            c.fillStyle = '#071522ec'
            c.fillRect(-34,-cut*scale-9,68,18)
            c.font = '11px system-ui'
            c.fillStyle=color
            c.textAlign='center'
            c.fillText('系留边界',0,4-cut*scale)
          }
          c.restore()
        }
      }
      const service = e.kind === 'gate' ? 2.5+(e.rimM||0)/1000 : e.kind === 'station' ? 1 : 0
      if (service) {
        const cut = crossRadius(service, dz)
        if (cut) {
          c.strokeStyle = '#a4ffdbb8'
          c.beginPath()
          c.arc(x, y, cut * scale, 0, tau)
          c.stroke()
        }
      }
      if (e.kind === 'gate') {
        // The gate itself briefly lights up. No line, contact or heading
        // is derived from an anonymous arrival.
        const pulse = s.gateWatch?.events().find(q => q.hidden && q.at <= t && t - q.at <= 1.6)
        if (pulse) {
          const phase = quietKeels.matches || s.saver ? .42 : (t - pulse.at) / 1.6
          c.save()
          c.lineWidth = 1.6
          c.strokeStyle = '#99fff6'
          c.globalAlpha = Math.min(1, (1-phase) * 1.55)
          const r = 15 + (e.rimM || 0) * scale / 1000 + 18 * phase
          for (let i = 0; i < 4; i++) {
            c.beginPath()
            c.arc(x, y, r, (i + .21) * tau/4, (i + .79) * tau/4)
            c.stroke()
          }
          c.restore()
        }
      }
      if (e.id === s.selected || e.id === s.self?.target) {
        c.strokeStyle = '#76e5ff97'
        c.setLineDash([5, 6])
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(x, y)
        c.stroke()
        c.setLineDash([])
      }
    }
    const masked = s.features?.gateVeil && s.scene?.reception?.[s.id]
    const gateWait = s.self?.gateWait
    if (masked || gateWait) {
      // Match the two server clocks in the cockpit. Even without colour
      // the hidden ship is hollow and each countdown has its own radius.
      const dial = (r, fraction, ink) => {
        c.lineWidth = 2
        for (const [amount, color] of [[1, '#b3d8ee42'], [fraction, ink]]) {
          c.beginPath()
          c.strokeStyle = color
          c.arc(0, 0, r, -tau/4, (amount-.25)*tau)
          c.stroke()
        }
      }
      if (masked) dial(20, masked/300, masked <= 25 ? '#ffd18f' : '#89f4fb')
      if (gateWait) dial(25, gateWait/50, '#f3bc76')
    }
    ownMark(c, s.me?.face, 1, masked)
    c.restore()
  }
  function transit({ origin, horizon, curve, flash, course }, t) {
    // The 3D passage already contains its own world-space star trails.
    if (course) return
    if (flash + curve < 0.012) return
    const focus =
      horizon.back || horizon.x < 0 || horizon.x > w || horizon.y < 0 || horizon.y > h ? origin : horizon
    const x = clamp(focus.x, w * 0.31, w * 0.68),
      y = clamp(focus.y, h * 0.26, h * 0.64)
    ctx.save()
    ctx.translate(x, y)
    ctx.globalCompositeOperation = 'lighter'
    const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.72)
    fog.addColorStop(0, 'rgba(191,240,255,' + (0.3 * curve + 0.61 * flash) + ')')
    fog.addColorStop(0.18, 'rgba(13,79,204,' + (0.06 * curve + 0.6 * flash) + ')')
    fog.addColorStop(1, 'rgba(40,156,255,' + 0.76 * curve + ')')
    ctx.fillStyle = fog
    ctx.fillRect(-w, -h, w * 2, h * 2)
    ctx.scale(1.4, 1)
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i % 3 === 0 ? '#ffda9d' : '#94e1ff'
      ctx.globalAlpha = (curve * 0.65 + flash * 0.8) * (0.26 + i * 0.13)
      ctx.lineWidth = i * 0.25 + 0.35
      ctx.beginPath()
      for (let j = i; j < dust.length; j += 6) {
        const [angle, speed, offset] = dust[j]
        const d = (offset + t * (speed * 0.84 + 0.48)) % 1
        const u = h * Math.sin(angle * tau),
          v = h * Math.cos(angle * tau)
        const start = 0.037 + d * d * 0.98
        const end = start * (1 + 0.82 * curve + 0.4 * flash)
        ctx.moveTo(u * start, v * start)
        ctx.lineTo(u * end, v * end)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  const drawRescue = rescuePlot()
  const tracks = flightPaths()
  function frame(ms) {
    requestAnimationFrame(frame)
    overlaps.check()
    if (helm && (s.descent?.active() || s.vista?.active())) gl.leaveSeat()
    if (boardingLift && (s.selected !== boardingLift || s.tactical || s.descent?.active() ||
        s.vista?.active() || s.self?.docked)) boardingLift = ''
    if (s.descent?.active()) return plotLocal.clear()
    if (ms - stamp < (s.scope?.active() ? 250 : s.saver ? 32 : 15)) return
    const dt = clamp((ms - stamp) / 1000, 0, 0.1)
    stamp = ms
    if (saver!==s.saver||crisp!==s.crisp||density!==(devicePixelRatio||1)) resize()
    tracks.receive(s.scene, ms, s.features?.inertia ? s.self : null, s.brief?.stats?.drive)
    if (gl && s.vista?.active()) {
      plotLocal.clear()
      ending.clear()
      dial.close(true)
      s.vista.render(gl, ms / 1000)
      return
    }
    const t = ms / 1000,
      me = s.me ? tracks.at(s.me, ms) : { x: 0, y: 0 },
      self = s.self || {}
    ctx.clearRect(0, 0, w, h)
    if (self.docked || !s.me || !s.self || s.tactical) {
      if (dial.active()) dial.close(true)
      ruler.cancel()
    }
    if (s.tactical) {
      fitGrid()
      const mid = h * (w < 780 ? 0.465 : 0.472)
      // Shift both the tactical projection and its inverse together. An
      // open helm must leave the ship visible on a portrait bridge.
      const shift = s.throttle?.shift(w, h, cx, mid) || 0
      cy = mid + shift + (shift ? me.y * chart() : 0)
    }
    const assay=s.assay?.active()&&!s.minimal
    const linked = !s.minimal && s.combatLinks?.current()
    const points = [],
      seen = new Set(),
      k = chart()
    for (const e of s.entities) {
      if (e.id === s.id || e.docked || e.action === 'cross' || s.self?.action === 'cross') continue
      const important = protectedMark(s, e)
      const plot = tracks.at(e, ms)
      const mineral=assay && e.kind === 'asteroid'
      const label = mineral || e.kind === 'station' || e.kind === 'landmark' || e.kind === 'gate' || e.id === 'p1'
      points.push({
        e,
        plot,
        x: cx + plot.x * k,
        y: northY(cy, plot.y, k),
        d: e.distance,
        important,
        label,
        traced: e.id === linked,
        mineral,
      })
      seen.add(e.id)
    }
    let relay, optical
    const topDown = (p) => gridPoint(p.x, p.y, cx, cy, k)
    let origin = topDown(me),
      nose = origin
    s.bodyMenu?.frame(t)
    let pairFocus = '',
      berthContacts
    const flying = self.action === 'cross'
    // The live star chart, HUD and exterior must share one optical
    // time. No sequence of paints may advance a server handover.
    if (!flying) s.flightSample = null
    if (self.action === 'spool' || self.action === 'standby') flight.prepare(s)
    if (flying || self.docked || !s.me) plotLocal.clear()
    if (!flying) flight.clear()
    if (s.quay?.prepare(w, h, me, points)) {
      plotLocal.clear()
      ending.clear()
      dial.close(true)
      meter.reset()
      if (!s.tactical) gl.draw(s, t, dt, points, me)
      s.quay.overlay(ctx)
      return
    }
    let longExposure = false
    if (s.tactical) {
      // A browser without WebGL still sees its own confirmed kill.
      // Share the same pulse when switching between the plot and chase.
      portLight.battle(null, null, s, t, flying || self.docked || !(s.portFlash ?? !quietKeels.matches))
      const course = flying && flight.show(s, t, null, ctx, w, h)
      if (course) {
        s.flightSample = course
        strip.render(s, t, { course })
        for (const node of nodes.values()) if (!node.hidden) node.hidden = true
        readout.hide()
        ending.clear()
        return
      }
      strip.render(s, t, null)
      const trial = s.lightDesk?.sight()
      if (trial) {
        plotLocal.clear()
        for (const node of nodes.values()) if (!node.hidden) node.hidden = true
        readout.hide()
        ending.clear()
        lightSection(s, trial, me, ctx, w, h, t)
        return
      }
      grid(ctx, cx, cy, k, me, t)
      if (assay && !quietKeels.matches) drawSurvey(ctx,s.assay.sweep(t),cx,cy,k)
      if (s.scene?.rift) bandRings(ctx, s, me, cx, cy, k, halfGrid)
      drawRescue(ctx, s, ms, cx, cy, k)
      if (!quietKeels.matches) keelOnGrid(ctx, s, t, cx, cy, k)
      // An annotated leader, not a changed coordinate, separates
      // symbols that occupy the same screen pixel at different heights.
      for (const p of points) {
        const z = altitude(p.plot, me)
        if (Math.abs(z) < 0.01 || Math.hypot(p.x - origin.x, p.y - origin.y) > 24) continue
        const tip = p.y - Math.sign(z) * 40
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x, tip)
        ctx.strokeStyle = '#a8d7ed9d'
        ctx.stroke()
        p.y = tip
      }
    } else {
      if (helm) helm.room = bridgeRoom(helm, t, w, h)
      const camera = gl.draw(s, t, dt, points, me)
      // A training flight can open the surface desk before the first
      // orbital frame. Only the renderer knows the fitted seat socket.
      if (boardingLift) {
        boardingLift = ''
        if (!helm) gl.helmSeat(s)
      }
      longExposure = camera.longExposure
      meter.frame(camera.probe, w, h, t)
      if (flying) s.flightSample = flight.show(s, t, camera)
      strip.render(s, t, camera)
      relay = camera.relay
      pairFocus = camera.pairFocus
      s.wayGlass?.draw(camera, w, h, points)
      if (!s.soundings?.current()) s.watch?.frame(camera, w, h)
      if (s.finder?.active()) s.finder.frame(camera, w, h)
      if (camera.inside) {
        readout.hide()
        ending.clear()
        for (const node of nodes.values()) if (!node.hidden) node.hidden = true
        return
      }
      origin = camera.origin
      optical = camera.optical
      if (camera.seat && !document.body.classList.contains('cinema') &&
          !maskedPoint(optical.x, optical.y, camera.seat.screens, 19)) {
        ctx.save()
        ctx.translate(optical.x, optical.y)
        ctx.strokeStyle = '#b2f7ff'
        ctx.shadowColor = '#000'
        ctx.shadowBlur = 3
        ctx.lineWidth = 1.3
        ctx.beginPath()
        ctx.arc(0, 0, 1.5, 0, tau)
        for (const side of [-1, 1]) {
          ctx.moveTo(side * 5, 0)
          ctx.lineTo(side * 12, 0)
          ctx.lineTo(side * 15, 3)
        }
        ctx.stroke()
        ctx.restore()
      }
      if (canvas.dataset.watchLane === 'berths' && s.gateWatch?.open())
        berthContacts = s.gateWatch.berths.overlay(ctx, points, s.id, origin, camera.gateScale)
      s.soundings?.draw(ctx, points)
      if (camera.judging && !document.body.classList.contains('cinema'))
        drawTiming(ctx, camera.judging, origin, w, h)
      nose = camera.nose
      if (!s.saver) transit(camera, t)
    }
    if (s.lightDesk?.active() && !s.tactical) {
      readout.hide()
      ending.clear()
      return
    }
    // A repair ship or an ally can cross a node while we watch it. Give the
    // HUD subject a place in the label solver without upgrading its lock or
    // bypassing the pilot's overview filter.
    const field = !s.tactical && !s.minimal && s.scene?.rift?.objective
    if (field) {
      const subject = s.engagement?.subject()
      const survey = canvas.dataset.encounter === 'field'
      if (subject || survey || linked) for (const p of points) {
        if (p.traced || subject === p.e.id || s.sensorTrack?.(p.e.id) ||
            (survey && field.marks?.some(m => m.id === p.e.id))) {
          p.engaged = p.label = true
        }
      }
    }
    // Keep a port or gate address stable when passing traffic crosses
    // its bearing. Explicit selections and live targets still win.
    points.sort(
      (a, b) =>
        Number(b.important) - Number(a.important) ||
        (!s.tactical && Number(b.label) - Number(a.label)) ||
        a.d - b.d,
    )
    const panel = $('#overview').getBoundingClientRect()
    const right = w >= 900 && panel.left > w * 0.64 ? panel.left - 17 : w - 22
    if (!s.tactical) {
      dial.draw(ctx, w, h, right)
      ruler.draw(ctx,me,w,h,right)
    }
    if (!dial.active() && !s.soundings?.current() && !pairFocus && !s.wayGlass?.active() && !s.finder?.active()) {
      if (!s.tactical) s.throttle?.draw(ctx, gl.pointAlong, w, h, right)
      const local = s.tactical ? topDown : gl.projectLocal
      s.throttle?.coast(ctx, local, origin, w, h, right)
      const preview = s.commandRose?.preview()
      if (preview) courseHalo(ctx, s, preview, me, points, local, w, h)
    }
    let spanLabel
    if (s.passing?.active() && !s.soundings?.current() && !s.wayGlass?.active() && !s.finder?.active()) {
      const project = s.tactical ? topDown : gl.projectLocal
      spanLabel = s.passing.draw(
        ctx,
        project,
        w,
        h,
        right,
        pairFocus,
        s.tactical ? null : gl.reserveTracks(s.selected),
        points,
      )
    }
    const taken = []
    const coverage = !s.tactical ? arrange.panels(t, w, h) : null
    const displays = !s.tactical && helm?.screens.length ? helm.screens : null
    const panels = displays ? coverage.concat(displays) : coverage
    const windows = field && optical && !field.outcome && !document.body.classList.contains('cinema')
      ? panels : null
    const indicators = windows
      ? points.filter(p => !p.back && (p.important || p.engaged) && !maskedPoint(p.x,p.y,windows))
      : []
    captions.length = 0
    let card = false
    const crewInFrame = s.aidWatch?.optic.members(pairFocus)
    const overviewPlan = s.watchlist?.current()
    const lens = s.overviewDesk?.lens()
    for (const p of points) {
      const { e, x, y } = p
      if (
        !(lens ? p.important || lens(e) : watchMark(overviewPlan, s, e, p.important)) &&
        !s.soundings?.current() &&
        !relay &&
        !berthContacts &&
        !s.gateWatch?.open()
      ) {
        const node = nodes.get(e.id)
        if (node && !node.hidden) node.hidden = true
        continue
      }
      p.show =
        s.tactical ||
        (!p.back &&
          x > 25 &&
          x < right &&
          y > 20 &&
          y < h - 34 &&
          (p.important || !s.minimal || e.kind === 'pirate'))
      // Never put a clickable world bracket over a cockpit button. A
      // selected ship can still be found using its bearing or the radar.
      if (displays && p.show && maskedPoint(x, y, displays, e.id === s.selected ? 41 : 30)) p.show = false
      p.inFrame = p.show && !p.back && !e.remote && x > 0 && x < w && y > 0 && y < h &&
        e.id !== pairFocus && !crewInFrame?.has(e.id)
      if (!s.tactical && !p.important && p.show) {
        // A projection underneath an instrument cannot stand in for a
        // nearby ship whose actual position is still in clear space.
        p.behind = taken.find(
          (q) => Math.abs(x - q.x) < (q.label || q.important ? 86 : 30) && Math.abs(y - q.y) < 38 &&
            (q.clearOfHUD ??= !maskedPoint(q.x, q.y, coverage, 0)),
        )
      }
      if (p.behind) {
        // Let the foreground lock own the symbol, while the station or
        // gate retains a displaced, clickable address where there is room.
        if (p.engaged || e.kind === 'station' || e.kind === 'gate' || e.kind === 'landmark')
          p.covered = taken.some((q) => Math.abs(x - q.x) < 29 && Math.abs(y - q.y) < 29)
        else p.show = false
      }
      if (berthContacts?.has(e.id) && (e.id === s.selected || e.kind !== 'gate')) {
        p.projection = p.berth = true
        marker(p)
        continue
      }
      if (
        (!p.show || (windows && maskedPoint(x,y,windows))) &&
        !s.tactical &&
        !longExposure &&
        e.id !== pairFocus && !crewInFrame?.has(e.id) &&
        (e.id === s.selected || e.id === s.route?.selected() ||
          (!s.minimal && field && (s.sensorTrack?.(e.id) || p.traced))) &&
        !self.docked
      ) {
        if (windows) {
          const place = fieldBearing(p, optical, w, h, right, windows, indicators, displays ? 31 : 26)
          if (place) {
            const edge = { ...p, ...place, covered: false, show: true }
            indicators.push(edge)
            marker(edge)
            continue
          }
        }
        const dx = (x - w * 0.46) * (p.back ? -1 : 1),
          dy = (y - h * 0.5) * (p.back ? -1 : 1)
        const edgeX = dx < 0 ? w * 0.46 - (w >= 900 ? 114 : 55) : right - w * 0.46 - 39
        const factor = Math.min(edgeX / Math.max(1, Math.abs(dx)), (h * 0.238) / Math.max(1, Math.abs(dy)))
        if (Number.isFinite(dx) && Number.isFinite(dy)) {
          // Keep real points for beams and impacts. Only a duplicate used
          // by the edge indicator may move into an adjacent free lane.
          const edge = {
            ...p,
            x: w * 0.46 + dx * factor,
            y: h * 0.5 + dy * factor,
            direction: Math.atan2(dy, dx),
            show: true,
          }
          const vertical = Math.abs(dx * factor) >= edgeX - 1
          const axis = vertical ? 'y' : 'x'
          const base = edge[axis]
          for (const shift of [0, 46, -46, 92, -92, 138, -138]) {
            const next = base + shift
            if (vertical ? next < h * .23 || next > h * .77 : next < 90 || next > right - 20) continue
            edge[axis] = next
            if (!indicators.some(t => Math.hypot(t.x-edge.x,t.y-edge.y) < 44)) break
          }
          if (displays && maskedPoint(edge.x, edge.y, displays, 30)) {
            const place = fieldBearing(p, optical, w, h, right, panels, indicators, 31)
            if (place) Object.assign(edge, place)
            else edge.show = false
          }
          if (edge.show) indicators.push(edge)
          marker(edge)
          continue
        }
      }
      if (
        s.soundings?.current() &&
        (s.soundings.placing() ||
          e.id === s.soundings.vessel() ||
          e.kind === 'station' ||
          e.kind === 'landmark' ||
          e.kind === 'gate')
      )
        p.show = false
      if (e.id === pairFocus || crewInFrame?.has(e.id)) p.show = false
      if (p.show) taken.push(p)
      if (relay?.gate === e.id && !(w < 830 && s.gateWatch?.open())) {
        p.projection = readout.draw(ctx, t, p, relay, w, h, right, origin)
        card = p.projection
      }
      if (e.kind === 'gate' && !s.tactical && canvas.dataset.watchLane === 'mouth' && s.gateWatch.open())
        p.projection = true
      if (p.projection) p.inFrame = false
      marker(p)
    }
    if (!card) readout.hide()
    let occupiedLabels
    if (!s.tactical || halfGrid > 48) {
      const marks = dial.reserve(origin) || []
      if (helm) {
        const { x, y } = optical
        marks.push(...helm.screens)
        marks.push({ left: x - 20, top: y - 10, right: x + 20, bottom: y + 10 })
      }
      const expanded = overlaps.reserve()
      if (expanded) marks.push(expanded)
      if (!s.tactical && ruler.labels.length) marks.push(...ruler.labels)
      if (!s.tactical && captions.length && me.rimM) {
        const hull = gl.reserveShip()
        if (hull && hull.right - hull.left < w * .78 && hull.bottom - hull.top < h * .78)
          marks.push(hull)
      }
      occupiedLabels = arrange(captions, t, w, h, s.tactical ? points : null, spanLabel, marks)
    }
    if (s.ruptures?.length) {
      const project = s.tactical ? topDown : gl.projectLocal
      ending.draw(t, w, h, project, () => occupiedLabels || arrange.panels(t, w, h), points,
        quietKeels.matches || s.saver)
    } else ending.clear()
    for (const [id, n] of nodes)
      if (!seen.has(id)) {
        n.remove()
        nodes.delete(id)
      }
    overlaps.frame(points, t, w, h, longExposure || berthContacts || pairFocus, occupiedLabels)
    selection.update()
    function beam(a, b, col, pulse) {
      if (a.back || b.back) return
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = pulse
      ctx.strokeStyle = col
      ctx.shadowColor = col
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 0.86
      ctx.stroke()
      ctx.fillStyle = col
      ctx.beginPath()
      ctx.arc(b.x, b.y, 5, 0, tau)
      ctx.fill()
      ctx.restore()
    }
    const targets = new Map(points.map((p) => [p.e.id, p]))
    targets.set(s.id, origin)
    if(s.tactical)for(const signal of s.scene?.signals||[]){
      const end=targets.get(signal.mark)
      if(!end)continue
      if(signal.unit){
        const {head,tail}=rocketTrace(signal,t-s.received,s.scene.frame)
        const loc = (p) => gridPoint(p[0], p[1], cx, cy, k)
        beam(loc(tail),loc(head),'#ffb242',.94)
        continue
      }
      const phase=flightPhase(s,t,signal)
      const { x, y } = gridPoint(signal.from[0], signal.from[1], cx, cy, k)
      const at=a=>({x:x+(end.x-x)*a,y:y+(end.y-y)*a})
      beam(at(Math.max(0,phase-1.16/(signal.end-signal.start))),at(phase),'#ffb242',.94)
    }
    if (s.tactical) {
      const f = s.scene?.rift
      if (f?.pulse) {
        const section = crossRadius(f.radius, altitude(s.me, f))
        const outer = f.radius * k
        ctx.save()
        ctx.translate(cx + f.x * k, northY(cy, f.y, k))
        ctx.setLineDash([3, 3])
        ctx.beginPath()
        ctx.arc(0, 0, outer, 0, tau)
        ctx.strokeStyle = '#ffa96fa3'
        ctx.stroke()
        ctx.setLineDash([])
        if (section > 0) {
          ctx.beginPath()
          ctx.arc(0, 0, section * k, 0, tau)
          ctx.fillStyle = '#fb501f39'
          ctx.fill()
          ctx.strokeStyle = '#ff884a'
          ctx.stroke()
        }
        ctx.beginPath()
        ctx.arc(0, 0, outer + 3, -0.25 * tau, (f.pulse / 21 - 0.25) * tau)
        ctx.lineWidth = 2
        ctx.strokeStyle = '#ffcc86'
        ctx.stroke()
        ctx.restore()
      }
      for (const p of points) {
        if (p.e.id === self.target && self.action === 'mine' && self.sensors?.extracting && p.d <= 2.02)
          beam(nose, p, '#6ceaff', 0.65 + 0.25 * Math.sin(38 * t))
      }
    }
    if (!self.docked && !document.body.classList.contains('cinema')) {
      ctx.save()
      ctx.textAlign = 'center'
      ctx.font = '600 15px ui-monospace, Menlo, monospace'
      ctx.shadowColor = '#000'
      ctx.shadowBlur = 4
      const recent=new Map()
      // Reserve a lane per impact, newest first. Simultaneous batteries
      // should not write different amounts over the same glyphs.
      for (let n=(s.impacts?.length||0)-1;n>=0;n--) {
        const fx=s.impacts[n]
        const age = t - fx.start
        if (age < 0 || age > 1.33) continue
        if (s.tactical && fx.effect === 'nova' && fx.radius && age < 0.9) {
          const projected = crossRadius(
            fx.radius * novaRadius(age, quietKeels.matches || s.saver),
            altitude(s.me, fx),
          )
          if (projected > 0) {
            ctx.save()
            ctx.globalAlpha = 0.82 * (1 - age / 0.9)
            ctx.strokeStyle = '#ffa553'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(cx + fx.x * k, northY(cy, fx.y, k), projected * k, 0, tau)
            ctx.stroke()
            ctx.restore()
          }
        }
        const mine = fx.source === s.id || targets.get(fx.source)?.e?.principal===s.id,
          inc = fx.victim === s.id
        const from = targets.get(fx.source),
          to = targets.get(fx.victim)
        const col = fx.effect === 'link' ? '#7dffce' : fx.effect === 'supply' ? '#ffde68' : inc ? '#ff7861' : pigments[fx.effect] ? '#'+pigments[fx.effect].toString(16).padStart(6,'0') : '#ffc881'
        const denied = fx.effect==='miss'||fx.effect==='immune'||fx.effect==='limit'
        if (s.tactical && fx.effect!=='tide' && fx.effect!=='miss' && age < 0.35 && from && to) beam(from, to, col, 0.84 - age * 1.95)
        if (!to || to.back || fx.detached || (!mine && !inc) || s.minimal || (!fx.amount && !denied) ||
            s.combatStrip?.shown(fx) || (inc && fx.effect !== 'link' && s.incoming?.shown(fx.source)) ||
            (pigments[fx.effect]==null && !(fx.effect==='nova' && fx.parts)))
          continue
        const delay=fx.bloom??0
        if(age<delay)continue
        const last=recent.get(fx.victim)
        const y=Math.min(to.y-44-(quietKeels.matches?0:(age-delay)*45),last ? last.y-27 : Infinity)
        if(last?.count>=4)continue
        recent.set(fx.victim,{y,count:(last?.count||0)+1})
        const band=fx.parts?.[2]?2:fx.parts?.[1]?1:0
        const x=to.x+(inc?89:-49)
        ctx.fillStyle=denied?'#cedded':col
        ctx.globalAlpha=clamp((age-delay)*14,0,1)*clamp((1.33-age)*2.7,0,1)
        ctx.font=denied?'500 13px system-ui,sans-serif':'600 15px ui-monospace, Menlo, monospace'
        const quantity=denied?firingLabels[fx.effect]:(fx.effect==='link'||fx.effect==='supply'?'+':'−')+fx.amount
        ctx.fillText(quantity,x,y)
        if(fx.parts && !denied) {
          const w=ctx.measureText(quantity).width*.5
          ctx.font='500 11px system-ui,sans-serif'
          ctx.fillStyle=['#96e2ff','#e3eaf3','#ffa07a'][band]
          ctx.fillText(layerNames[band],x+w+17,y-1)
          let right=x-w
          for(let i=0;i<3;i++){
            if(!fx.parts[i])continue
            ctx.fillStyle=['#86ddff','#d7e2ef','#ff885b'][i]
            const width=(2*w+30)*fx.parts[i]/fx.amount
            ctx.fillRect(right,y+4,Math.max(1,width-1),2)
            right+=width
          }
        }
      }
      ctx.restore()
    }
    if (!flying) plotLocal.draw(s, me, points, ms, lineState(s), timingLine)
  }
  requestAnimationFrame(frame)
  return {
    reset,
    mode,
    focus,
    watchingBay: () => !!gl?.watchingBay(),
    pair,
    leaveWorld: () => gl?.leaveWorld(),
    wingFocus: () => gl?.wingFocus(),
    isFollowing: () => gl?.isFollowing(),
    followSight: (on) => gl?.followSight(on),
    helmSeat: (guest) => {
      boardingLift = ''
      return gl?.helmSeat(s,guest)
    },
    boardLift: (id) => { boardingLift = id },
    centerSeat: () => helm?.home(),
    trajectory: () => gl?.trajectory(s),
    oreView: (id) => gl?.oreView(id),
    castoffCamera: (cycle) => gl?.castoffCamera(cycle) || 0,
    berthCamera: (id) => gl?.berthCamera(id),
    lookAxis: () => gl?.bearingAt(helm?.x ?? w * 0.5, helm?.y ?? h * 0.5),
    rosePick: (x, y) => (helm && gl.bridgeHit(x, y) ? undefined : gl?.pick(x, y)),
    roseTake() {
      drag = null
      press = null
    },
    celestial: (x, y) => (helm && gl.bridgeHit(x, y) ? undefined : gl?.celestial(x, y)),
    sight: (q) => {
      dial.close(true)
      gl?.sight(q)
    },
    reel: gl?.reel,
    available: !!gl,
  }
}
