// A local optical instrument. Resolve every contact from the current
// public grid, and leave course, selected target and autopilot alone.
import { releaseScan } from './profilescan.js'
import { longGlass, lensLimit } from './longglass.js'
import { icon } from './icons.js'
import { vesselInfo, vesselID } from './vessels.js'
import { structure } from './dimensions.js'
import { counterpart } from './flightstrip.js'
import { placeName } from './lightyear.js'
import { separation } from './astrometry.js'
import { objectScale } from './proportions.js'
import { range3 } from './spatial.js'
import {
  quayHull,
  localXYZ,
  craft,
  visibleCraft,
  closest,
  quaySubjects,
  openingAngle,
  frameQuay,
} from './quayframe.js'
import { drawQuay, rangeText } from './quayart.js'

const buttons = [
  ['all', '全景', '设施和全部所选舰船同框'],
  ['ships', '舰群', '只框选舰群，不改动舰船大小'],
  ['gap', '舰距', '默认比较最近一艘，可另选参照舰'],
  ['range', '门距', '所选舰船到航标的距离与通行边界'],
  ['glass', '舷窗', '从所选舰船的位置观测设施或其他舰船'],
]
const action = (key, symbol, title, extra = '') =>
  `<button type="button" data-rd="${key}" aria-label="${title}" title="${title}" ${extra}>${icon(symbol, 16)}</button>`
const markup = () => `
<div class="rd-head">
 <div class="rd-port"><i>${icon('orbit', 23)}</i><span><small data-rd-text="address"></small><strong data-rd-text="site"></strong></span></div>
 <button class="rd-far" type="button" data-rd="chart" title="打开轨道图，测量两处设施之间的航程">
  <span><small data-rd-text="remote"></small><b data-rd-text="leg"></b></span>${icon('right', 14)}
 </button>
 ${action('close', 'close', '返回驾驶舱 [Esc]')}
</div>
<div class="rd-rail" role="group" aria-label="取景范围">
 ${buttons.map(([mode, name, desc], i) => `<button type="button" data-mode="${mode}" title="${desc} [${i + 1}]">${name}</button>`).join('')}
</div>
<div class="rd-controls">
 <div class="rd-meta">
  <button type="button" data-rd="filter" aria-pressed="false" title="切换在场玩家与全部舰船"><span data-rd-text="scope"></span><b data-rd-text="count"></b>${icon('down', 12)}</button>
  <span data-rd-text="hint"></span>
  <div class="rd-tools"><button type="button" data-rd="unity" aria-label="切换原视角和自动取景 [B]" title="切换原视角和自动取景 [B]" aria-pressed="false" hidden>1×</button>${action('ink', 'ruler', '显示标线 [H]', 'aria-pressed="true"')}${action('reset', 'reset', '自动取景 [R]')}</div>
 </div>
 <div class="rd-panel">
  <div class="rd-pilot">
   ${action('prev', 'left', '上一艘 [←]')}
   <label><small data-rd-text="index"></small><b data-rd-text="pilot"></b><select aria-label="选择在场舰船"></select></label>
   ${action('next', 'right', '下一艘 [→]')}
  </div>
  <div class="rd-reading"><small data-rd-text="metric"></small><strong data-rd-text="distance"></strong></div>
  <button type="button" class="rd-related" data-rd="related"><small data-rd-text="near"></small><b data-rd-text="peer"></b></button>
  <label class="rd-match rd-related" hidden>
  <small data-rd-text="pair-type"></small><b data-rd-text="pair-name"></b>
  <select aria-label="选择参照舰"></select></label>
  <button type="button" class="rd-home" data-rd="self" title="以本舰为测距起点">${icon('focus', 16)}本舰</button>
 </div>
</div>`

export function quayDesk(s, { panel, toast }) {
  const root = document.querySelector('#quay')
  root.innerHTML = markup()
  const get = (q) => root.querySelector(q)
  const by = (key) => get('[data-rd="' + key + '"]')
  const write = (key, label) => {
    const node = get('[data-rd-text="' + key + '"]')
    if (node.textContent !== String(label)) node.textContent = label
  }
  const set = (el, key, value) => {
    if (el.getAttribute(key) !== String(value)) el.setAttribute(key, value)
  }
  const select = get('.rd-pilot select'),
    reference = get('.rd-match select')
  let fixed = '',
    matchKey = ''
  const modes = Array.from(root.querySelectorAll('[data-mode]'))
  let station,
    hub,
    remote,
    mode = 'all',
    filter = false,
    current,
    angle,
    zoom = 1,
    power = null,
    sight = '',
    ink = true,
    frame,
    box,
    signature,
    prior,
    drag,
    pins = []
  const pointers = new Map()
  const scaleBy = (k) => {
    if (mode === 'glass' && frame?.v?.zoom) {
      power = Math.min(lensLimit, Math.max(frame.v.min, (power ?? frame.v.zoom) * k))
      return
    }
    zoom = Math.min(3.6, Math.max(0.46, zoom * k))
  }
  const fingers = () => {
    const [a, b] = pointers.values()
    return Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))
  }
  const touch = window.matchMedia('(pointer: coarse)')
  const active = () => !root.hidden
  const reset = () => {
    angle = null
    zoom = 1
    power = null
    drag = null
    pointers.clear()
  }
  const modeName = () => (station.gate ? '门距' : '站距')
  const pick = (id) => {
    if (sight === id) sight = current || ''
    if (fixed === id) fixed = current || ''
    current = id
    reset()
  }
  function change(next) {
    if (!modes.some((b) => b.dataset.mode === next && !b.disabled)) return
    if (next === 'glass' && mode !== 'glass') sight = mode === 'gap' ? frame?.peer?.id || '' : ''
    mode = next
    reset()
  }
  function close() {
    if (!active()) return
    releaseScan()
    root.hidden = true
    document.body.classList.remove('quay-open')
    frame = box = angle = drag = station = hub = remote = signature = null
    pins = []
    pointers.clear()
    if (prior?.isConnected && prior !== document.body) prior.focus({ preventScroll: true })
    prior = null
  }
  function valid() {
    return (
      s.me &&
      s.self &&
      !s.self.docked &&
      !['slip', 'spool', 'cross', 'jump', 'align', 'dock'].includes(s.self.action)
    )
  }
  function open(selected) {
    if (active()) return close()
    if (!valid())
      return toast(s.self?.docked ? '离港后可查看航区全景' : '抵达后可查看航区全景', false)
    const { id, orbit = 0 } = s.scene.sector
    const target = s.entities.find((e) => e.kind === 'gate' || e.kind === 'station')
    station = target && structure(id, orbit, s.catalog)
    if (!station) return toast('在空间站外或星门前可查看航区全景', false)
    const list = s.entities.filter(visibleCraft)
    const pilot = list.find((e) => e.id === selected) || s.me
    filter = pilot.kind === 'player' && list.filter((e) => e.kind === 'player').length > 1
    hub = quayHull(target, station)
    remote = counterpart(id, orbit)
    mode = 'all'
    fixed = matchKey = sight = ''
    ink = true
    pick(pilot.id)
    write('address', station.a.name + '　/　' + (s.tactical ? '航区投影' : '航区全景'))
    write('site', station.title)
    get('[data-mode=range]').textContent = modeName()
    by('chart').hidden = !remote
    if (remote) {
      write(
        'remote',
        (remote.gate ? '最近星门' : '最近空间站') + ' · ' + placeName(id, remote.other),
      )
      write('leg', separation(remote.au))
    }
    prior = document.activeElement
    root.hidden = false
    document.body.classList.add('quay-open')
    // A keyboard action may follow before the next animation frame.
    // Initialise both toggles and measurements from the new grid now.
    // The next paint interpolates the hulls normally.
    const points = s.entities
      .filter((e) => e.id !== s.id && !e.docked && e.action !== 'cross')
      .map((e) => ({ e, plot: e }))
    prepare(innerWidth, innerHeight, s.me, points)
    root.focus({ preventScroll: true })
  }
  function layout(w, h) {
    if (box?.w === w && box?.h === h) return box
    const a = get('.rd-rail').getBoundingClientRect()
    const b = get('.rd-controls').getBoundingClientRect()
    const pad = Math.max(13, Math.min(44, w * 0.053, h * 0.046))
    const free = b.top - a.bottom
    const dy = Math.max(3, Math.min(pad, free * 0.09))
    box = {
      w,
      h,
      left: pad,
      right: w - pad,
      top: a.bottom + dy,
      bottom: Math.max(a.bottom + dy + 25, b.top - dy),
    }
    return box
  }
  function listItems(ships) {
    const key = ships.map((a) => a.id + '/' + a.e.name).join('|')
    if (signature !== key) {
      signature = key
      select.replaceChildren(
        ...ships.map((q) => {
          const o = document.createElement('option')
          o.value = q.id
          o.textContent = q.id === s.id ? '本舰 · ' + q.e.name : q.e.name
          return o
        }),
      )
    }
    if (select.value !== current) select.value = current
    if (mode === 'gap' || mode === 'glass') {
      const key = mode + ':' + current + ':' + signature
      if (key !== matchKey) {
        matchKey = key
        reference.replaceChildren(
          new Option(mode === 'glass' ? station.title : '自动 · 最近舰船', ''),
          ...[...select.options]
            .filter((q) => q.value !== current)
            .map((o) => new Option(o.textContent, o.value)),
        )
      }
      const wanted = mode === 'glass' ? sight : fixed
      if (reference.value !== wanted) reference.value = wanted
    }
  }
  function controls(f, all) {
    const { ships, chosen, peer, distance } = f
    const i = ships.indexOf(chosen)
    listItems(ships)
    set(by('filter'), 'aria-pressed', filter)
    set(by('ink'), 'aria-pressed', ink)
    for (const b of modes) {
      const k = b.dataset.mode
      set(b, 'aria-pressed', k === mode)
      const unavailable = !peer && (k === 'gap' || k === 'ships')
      if (b.disabled !== unavailable) b.disabled = unavailable
    }
    write('scope', filter ? '玩家与领航艇' : '本地舰船')
    write('count', filter ? ships.length + ' / ' + all.length : all.length + ' 艘')
    write(
      'index',
      String(i + 1).padStart(2, '0') +
        ' / ' +
        String(ships.length).padStart(2, '0') +
        '　' +
        f.caption,
    )
    write('pilot', chosen.id === s.id ? '本舰 · ' + chosen.e.name : chosen.e.name)
    const glass = mode === 'glass'
    const pair = mode === 'gap' || mode === 'ships' || (glass && sight)
    const choose = mode === 'gap' || glass
    if (by('unity').hidden === glass) {
      by('unity').hidden = !glass
      box = null
    }
    set(by('unity'), 'aria-pressed', power === 1)
    set(reference, 'aria-label', glass ? '选择舷窗观测目标' : '选择参照舰')
    set(select, 'aria-label', glass ? '选择观测起点' : '选择在场舰船')
    const port = hub.gate ? (hub.e.rimM?'星门外缘':'门心') : '停靠信标'
    write(
      'metric',
      (glass && sight) || (mode === 'gap' && fixed) ? '两舰直距' : pair ? '最近舰距' : '距' + port,
    )
    if (by('related').hidden !== choose) {
      by('related').hidden = choose
      get('.rd-match').hidden = !choose
      box = null
    }
    if (glass) {
      write('pair-type', '观测目标　⌄')
      write(
        'pair-name',
        !sight ? hub.e.name : f.other.id === s.id ? '本舰 · ' + f.other.e.name : f.other.e.name,
      )
    } else if (mode === 'gap') {
      write('pair-type', fixed ? '参照舰　⌄' : '最近舰船　⌄')
      write('pair-name', peer.id === s.id ? '本舰 · ' + peer.e.name : peer.e.name)
    }
    write('distance', rangeText(distance))
    const toPeer = mode !== 'gap' && peer
    const key = toPeer
      ? '最近 · ' + rangeText(range3(chosen.e, peer.e))
      : '距' + port + ' · ' + rangeText(range3(chosen.e, hub.e))
    write('near', key)
    write('peer', toPeer ? peer.e.name : hub.e.name)
    set(by('related'), 'title', toPeer ? '测量与最近舰船的距离' : '测量与' + port + '的距离')
    if (by('prev').disabled !== !peer) by('prev').disabled = by('next').disabled = !peer
    const hint = glass
      ? touch.matches
        ? '拖动瞄准 · 双指变焦'
        : '拖动瞄准 · 滚轮变焦 · B 原视角 · R 复位'
      : mode === 'range'
        ? hub.gate
          ? '过门 · 距门缘 ≤ 2.5 km'
          : '停靠半径 1 km'
        : mode === 'gap'
          ? '舰心直距 · 按当前筛选'
          : touch.matches
            ? '拖动环视 · 双指缩放'
            : '拖动环视 · 滚轮缩放'
    write('hint', hint)
    if (!glass) {
      set(root, 'data-zoom', zoom.toFixed(3))
      if (root.hasAttribute('data-tracking')) {
        root.removeAttribute('data-tracking')
        root.removeAttribute('data-fov')
      }
    }
    set(root, 'data-view', mode)
  }
  function prepare(w, h, me, points) {
    if (!active()) return false
    if (
      !valid() ||
      s.scene.sector.id !== station.id ||
      (s.scene.sector.orbit || 0) !== station.way ||
      !s.entities.some((q) => q.id === hub.id)
    ) {
      close()
      return false
    }
    const all = [craft(s.me, me, s.catalog)]
    for (const { e, plot } of points) if (visibleCraft(e)) all.push(craft(e, plot, s.catalog))
    all.sort((a, b) =>
      a.id === s.id
        ? -1
        : b.id === s.id
          ? 1
          : +b.wing - +a.wing || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    const ships = filter ? all.filter((q) => q.wing) : all
    const chosen = ships.find((q) => q.id === current) || ships[0]
    if (chosen.id !== current) pick(chosen.id)
    const exact = fixed && ships.find((q) => q.id === fixed && q.id !== chosen.id)
    if (fixed && !exact) fixed = ''
    const peer = mode === 'gap' && exact ? exact : closest(ships, chosen)
    if (!peer && (mode === 'gap' || mode === 'ships')) change('all')
    const subject = sight && ships.find((q) => q.id === sight && q.id !== chosen.id)
    if (sight && !subject) {
      sight = ''
      if (mode === 'glass') reset()
    }
    const other =
      mode === 'glass' ? subject || hub : mode === 'gap' || mode === 'ships' ? peer : hub
    const distance = range3(chosen.e, other.e)
    const caption =
      (vesselInfo(vesselID(chosen.e), s.catalog)?.name || '舰船') +
      ' · ' +
      Math.round(chosen.length * 1000) +
      ' m'
    const group =
      mode === 'glass'
        ? { contacts: all.filter((q) => q.id !== chosen.id), facility: true }
        : quaySubjects(mode, hub, ships, chosen, peer)
    frame = { mode, ships, chosen, hub, other, peer, distance, caption, group, ink, self: s.id }
    controls(frame, all)
    frame.box = layout(w, h)
    if (mode === 'glass') {
      angle ??= { yaw: 0, pitch: 0 }
      const v = longGlass(chosen.p, other, box, angle, power)
      angle.east = v.east
      frame.v = v
      frame.auto = power === null
      frame.panned = !!(angle.yaw || angle.pitch)
      set(root, 'data-zoom', v.zoom.toFixed(3))
      set(root, 'data-fov', v.fov.toFixed(4))
      set(root, 'data-tracking', String(frame.auto))
      return true
    }
    if (!angle) {
      const objects = all.slice()
      for (const { e, plot } of points) {
        if (e.kind !== 'asteroid' && e.kind !== 'ferry') continue
        const p = localXYZ(plot)
        p[1] += e.kind === 'asteroid' ? -0.39 : 0.34
        objects.push({ p, r: objectScale(e), id: e.id })
      }
      angle = openingAngle(group, box, hub, chosen, peer, mode, objects)
    }
    frame.v = frameQuay(group.bounds, box, angle.yaw, angle.pitch, zoom)
    return true
  }
  function apply(cam, ship, actors) {
    if (!active() || !frame) return
    for (const q of frame.group.contacts) {
      const obj = q.id === s.id ? ship : actors.get(q.id)?.obj
      if (obj) q.attitude = obj.quaternion
    }
    const a = frame.v
    cam.position.fromArray(a.eye)
    cam.up.fromArray(a.Y)
    if (frame.mode === 'glass') {
      const id = frame.chosen.id
      const source = id === s.id ? ship : actors.get(id)?.obj
      if (source) source.visible = false
    }
    cam.lookAt(...a.aim)
    cam.fov = a.fov
    cam.far = Math.max(1200, Math.hypot(...a.eye) + 360)
    cam.near = a.near || 0.003
    cam.setViewOffset(a.w, a.h, a.w / 2 - a.ox, a.h / 2 - a.oy, a.w, a.h)
  }
  function overlay(ctx) {
    pins = drawQuay(ctx, frame, s.tactical)
  }
  function cycle(d) {
    if (!frame) return
    const list = frame.ships
    pick(list[(list.indexOf(frame.chosen) + d + list.length) % list.length].id)
  }
  function run(key) {
    if (key === 'close') return close()
    if (key === 'reset') return reset()
    if (key === 'unity' && mode === 'glass') {
      const was = power === 1
      reset()
      if (!was) power = 1
      return
    }
    if (key === 'ink') {
      ink = !ink
      return
    }
    if (key === 'self') return pick(s.id)
    if (key === 'filter') {
      filter = !filter
      reset()
      return
    }
    if (key === 'chart' && remote) {
      const { id, way, other, gate } = remote
      close()
      return panel.open('map', {
        tab: 'orbits',
        system: id,
        anchor: way,
        way: other,
        sheet: gate ? 'gates' : 'ports',
      })
    }
    if (key === 'related') {
      fixed = ''
      return change(frame?.peer ? 'gap' : 'range')
    }
    if (key === 'prev' || key === 'next') return cycle(key === 'prev' ? -1 : 1)
  }
  function key(ev) {
    if (!active()) return false
    if ((ev.altKey && ev.code === 'KeyV') || ev.key === 'Escape') {
      ev.preventDefault()
      if (ev.repeat) return true
      close()
      return true
    }
    if (
      ev.target === select ||
      ev.target === reference ||
      ev.key === 'Tab' ||
      ev.key === 'Enter' ||
      (ev.key === ' ' && ev.target?.matches('button'))
    )
      return true
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return true
    const name = ev.code
    if (name === 'Space') {
      close()
      return false
    }
    if (name === 'ArrowLeft') cycle(-1)
    else if (name === 'ArrowRight') cycle(1)
    else if (name === 'Home') pick(s.id)
    else if (name === 'KeyH' && !ev.repeat) run('ink')
    else if (name === 'KeyR') reset()
    else if (name === 'KeyB' && mode === 'glass' && !ev.repeat) run('unity')
    else if (mode === 'glass' && (name === 'Equal' || name === 'NumpadAdd')) scaleBy(1.25)
    else if (mode === 'glass' && (name === 'Minus' || name === 'NumpadSubtract')) scaleBy(0.8)
    else if (/^Digit[12345]$/.test(name)) change(modes[Number(name.at(-1)) - 1].dataset.mode)
    else return true
    ev.preventDefault()
    return true
  }
  root.addEventListener('click', (ev) => {
    const button = ev.target.closest('button')
    if (!button) return
    if (button.dataset.mode) change(button.dataset.mode)
    else run(button.dataset.rd)
  })
  select.addEventListener('change', () => {
    pick(select.value)
    root.focus({ preventScroll: true })
  })
  reference.addEventListener('change', () => {
    if (mode === 'glass') sight = reference.value
    else fixed = reference.value
    reset()
    root.focus({ preventScroll: true })
  })
  root.addEventListener('pointerdown', (ev) => {
    if (
      !frame ||
      !angle ||
      ev.button !== 0 ||
      ev.target.closest('button,label,select') ||
      pointers.size >= 2
    )
      return
    root.setPointerCapture(ev.pointerId)
    const point = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }
    pointers.set(ev.pointerId, point)
    drag = pointers.size === 1 ? { ...point, a: angle.yaw, b: angle.pitch, tap: true } : null
  })
  root.addEventListener('pointermove', (ev) => {
    if (!pointers.has(ev.pointerId) || !angle || !box) return
    const pinch = pointers.size === 2 && fingers()
    const point = pointers.get(ev.pointerId)
    point.x = ev.clientX
    point.y = ev.clientY
    if (pinch) return scaleBy(fingers() / pinch)
    if (!drag || drag.id !== ev.pointerId) return
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6) drag.tap = false
    const glass = frame?.mode === 'glass'
    const k = glass ? 1 / frame.v.focal : 3 / Math.min(box.w, box.h)
    if (glass) {
      if (drag.tap) return
      if (power === null) power = frame.v.zoom
      angle.yaw = drag.a + ((ev.clientX - drag.x) * k) / Math.max(0.12, Math.cos(drag.b))
      angle.pitch = Math.max(-1.52, Math.min(1.52, drag.b - (ev.clientY - drag.y) * k))
      return
    }
    angle.yaw = drag.a - (ev.clientX - drag.x) * k
    angle.pitch = Math.max(-1.47, Math.min(1.47, drag.b + (ev.clientY - drag.y) * k))
  })
  function release(ev) {
    if (!pointers.delete(ev.pointerId)) return
    if (
      ev.type === 'pointerup' &&
      drag?.tap &&
      drag.id === ev.pointerId &&
      Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6
    ) {
      let closest = null,
        d = 23
      for (const q of pins) {
        const r = Math.hypot(q.x - ev.clientX, q.y - ev.clientY)
        if (r < d) {
          d = r
          closest = q
        }
      }
      if (closest && mode === 'glass') {
        sight = closest.id === hub.id ? '' : closest.id
        reset()
      } else if (closest) pick(closest.id)
    }
    drag =
      pointers.size === 1 && angle
        ? { ...pointers.values().next().value, a: angle.yaw, b: angle.pitch, tap: false }
        : null
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(event, release)
  root.addEventListener(
    'wheel',
    (ev) => {
      if (ev.target === select || ev.target === reference) return
      ev.preventDefault()
      scaleBy(
        Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.032 : ev.deltaMode === 2 ? 0.24 : 0.0012)),
      )
    },
    { passive: false },
  )
  return { active, open, close, key, prepare, apply, overlay }
}
