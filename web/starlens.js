// The chart has a single owner for gestures. Measuring a course temporarily
// suspends the live-ship lens, restoring the selected ship on return.
// No flight action or route change is emitted here.
import {
  makeCourse,
  crewCourse,
  starPlot,
  crossingFrame,
  courseSide,
  projection,
} from './starcourse.js'
import { drawCrossing, constellationField } from './starvector.js'
import { overlay, guide, pulsePanel, projectedReadout, starTip } from './starpanel.js'
import { observer } from './orbitalframe.js'
import { safeFrame, scaleRule } from './atlasfocus.js'
import { shipCamera } from './watchframe.js'
import { tooltip } from './skycontrol.js'

export function measuredRoutes(host, options, api, ships) {
  if (!ships) return null
  const lens = api.lens,
    root = host.closest('.route-planner'),
    canvas = host.querySelector('canvas'),
    tip = host.querySelector('.sky-tip')
  const nav = document.createElement('section'),
    pane = document.createElement('aside'),
    meter = document.createElement('div')
  nav.className = 'span-nav'
  nav.setAttribute('aria-label', '主星与星门航程')
  pane.className = 'span-panel'
  meter.className = 'galactic-scale watch-scale'
  nav.innerHTML = overlay()
  const camera = shipCamera()
  let original = null,
    saved = null,
    spec = null,
    course = null,
    plot = null,
    field = null
  let mode = 'stars',
    n = 0,
    frame = observer(),
    peer = null,
    hits = [],
    revision = ''
  const active = () => !!course
  const redraw = () => lens().redraw()
  const focus = () => canvas.focus({ preventScroll: true })
  function hide() {
    tip.hidden = true
    canvas.classList.remove('hotspot')
  }
  function orient(yaw, tilt) {
    frame = observer(yaw, tilt)
    lens().setView(yaw, tilt)
    camera.cancel()
    hide()
    redraw()
  }
  function update(newMode = mode, step = n, restore = null) {
    const different = mode !== newMode || n !== step
    const reframe =
      !plot ||
      mode !== newMode ||
      plot.course.from !== course.from ||
      plot.course.to !== course.to ||
      (newMode !== 'stars' && n !== step)
    if (different) peer = null
    mode = newMode
    n = Math.min(course.count, Math.max(0, step))
    plot = starPlot(course, n, mode, peer)
    field = constellationField(plot)
    pulsePanel(nav, pane, plot)
    if (restore) {
      orient(restore.angle ?? 0, restore.tilt ?? 0)
      camera.reset(restore.camera, true)
    } else {
      if (reframe) {
        const view = courseSide(
          plot,
          safeFrame(host.clientWidth, host.clientHeight),
          mode === 'fold',
        )
        orient(view.yaw, view.tilt)
      }
      camera.reset(null, true)
    }
    hide()
    hits = []
    redraw()
  }
  function build(input, setting) {
    const next = makeCourse(input)
    if (!next) return false
    const top = course ? pane.scrollTop : 0
    course = next
    spec = input
    pane.innerHTML = guide(course, spec)
    const choice = setting?.mode ?? mode
    peer = setting?.peer ?? null
    update(
      ['fold', 'stars', 'group'].includes(choice) ? choice : 'stars',
      setting?.index ?? n,
      setting,
    )
    pane.scrollTop = setting?.scroll ?? top
    return true
  }
  function survey(input, setting) {
    const request = input.member ? crewCourse(options.telemetry(), input.member) : input
    if (!request || !makeCourse(request)) return false
    if (!active()) {
      saved = setting?.parent ?? ships.snapshot()
      if (ships.open()) ships.stop()
      const state = lens().state()
      original = {
        angle: state.angle,
        tilt: state.tilt,
        depth: host.classList.contains('atlas-depth'),
        scroll: root.querySelector('.route-scroll').scrollTop,
        outside: root.closest('#content')?.scrollTop ?? 0,
      }
      mode = 'stars'
      n = 0
      peer = null
      orient(0, 0)
      root.classList.add('ship-live', 'span-live')
      host.classList.add('atlas-depth')
      host.append(nav, meter)
      root.querySelector('.route-aside').append(pane)
    }
    build(request, setting)
    const outside = root.closest('#content')
    if (outside) outside.scrollTop = 0
    focus()
    return true
  }
  function stop(back = false) {
    if (!active()) return
    const previous = saved
    course = plot = field = spec = saved = null
    revision = ''
    hits = []
    root.classList.remove('span-live', 'ship-live')
    host.classList.toggle('atlas-depth', original.depth)
    hide()
    nav.remove()
    pane.remove()
    meter.remove()
    for (const key of Object.keys(host.dataset))
      if (key.startsWith('span')) delete host.dataset[key]
    root.querySelector('.route-scroll').scrollTop = original.scroll
    const outside = root.closest('#content')
    if (outside) outside.scrollTop = original.outside
    lens().setView(original.angle, original.tilt)
    original = null
    camera.reset(null, true)
    api.invalidate()
    if (back && previous) ships.start(previous)
    else redraw()
  }
  function pulse() {
    if (!spec?.member) return
    const s = options.telemetry()
    const stamp = [
      s.scene?.frame,
      s.fleetFrame,
      s.scene?.sector?.id,
      s.scene?.sector?.orbit,
      s.self?.action,
      s.fleet?.code,
      s.fleet?.members?.length,
    ].join(':')
    if (revision === stamp) return
    revision = stamp
    const input = crewCourse(s, spec.member)
    if (!input) return stop(true)
    if (['from', 'to', 'origin', 'arrival', 'name', 'inFlight'].some((k) => spec[k] !== input[k])) {
      const last = n === course.count
      if (!build(input)) return stop(true)
      if (last) update(mode, course.count)
    }
  }
  function snapshot() {
    return {
      survey: spec.member ? { member: spec.member } : spec,
      parent: saved,
      mode,
      peer,
      index: n,
      angle: frame.yaw,
      tilt: frame.tilt,
      camera: camera.remember(),
      scroll: pane.scrollTop,
    }
  }
  function paint(view, labels) {
    const box = safeFrame(view.width, view.height)
    const shot = crossingFrame(plot, frame, box, options.catalog)
    const tag = [
      mode,
      n,
      spec.from,
      spec.to,
      plot.base,
      plot.goal,
      plot.row.entry,
      plot.row.exit,
    ].join('/')
    const { screen } = camera.picture(
      view,
      frame,
      null,
      plot.row,
      mode,
      options.catalog,
      performance.now(),
      false,
      { tag, shot },
    )
    const info = drawCrossing(view.ctx, screen, plot, field, options.catalog, labels, redraw)
    hits = info.hits
    const m = projection(plot, frame)
    projectedReadout(nav, plot, m)
    const rule = scaleRule(screen.k, screen.box.w)
    const code = `<i style="width:${rule.length.toFixed(2)}px"></i>${rule.text}<span>等比投影</span>`
    if (meter.dataset.scale !== code) {
      meter.innerHTML = code
      meter.dataset.scale = code
    }
    Object.assign(host.dataset, {
      spanKind: mode,
      spanIndex: n,
      spanStar: plot.row.id,
      spanOrigin: course.rows[0].entry,
      spanEnd: course.rows.at(-1).exit,
      spanFrom: course.from,
      spanTo: course.to,
      spanKm: plot.kv,
      spanStops: course.count,
      spanLength: course.alongStars,
      spanGates: course.alongGates,
      spanAU: course.au,
      spanPeer: plot.extent?.hops ? plot.goal : '',
      spanFlat: m.flat,
      spanDepth: m.depth,
      spanScale: rule.text,
      spanK: screen.k,
      spanPoints: info.dots.map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' '),
      spanLabels: info.labels.join(','),
    })
  }
  function reset() {
    hide()
    camera.reset(null, true)
    redraw()
  }
  function command(op) {
    if (op === 'back') stop(true)
    else if (op === 'next' || op === 'prev') update(mode, n + (op === 'next' ? 1 : -1))
    else if (op === 'side') {
      const side = courseSide(plot, safeFrame(host.clientWidth, host.clientHeight))
      orient(side.yaw, side.tilt)
      reset()
    } else if (op === 'top') {
      orient(0, 0)
      reset()
    } else if (op === 'frame') reset()
    focus()
  }
  function handle(e) {
    if (!course) return
    const btn = e.target.closest('button')
    if (!btn) return
    const { spanMode, spanStar, spanOp } = btn.dataset
    if (spanMode) {
      peer = null
      update(spanMode, n)
    } else if (spanStar != null) update('fold', Number(spanStar))
    else if (spanOp) return command(spanOp)
    focus()
  }
  nav.addEventListener('click', handle)
  pane.addEventListener('click', handle)
  pane.addEventListener('change', (e) => {
    const kind = e.target.dataset.spanLocation
    if (!active() || spec.member || !['origin', 'arrival'].includes(kind)) return
    const value = Number(e.target.value)
    if (build({ ...spec, [kind]: value })) {
      if (mode === 'fold') update(mode, kind === 'origin' ? 0 : course.count)
      const select = pane.querySelector('[data-span-location=' + kind + ']')
      select?.focus({ preventScroll: true })
    }
  })
  function keyboard(e) {
    if (!course) return
    const ops = { Escape: 'back', ArrowRight: 'next', ArrowLeft: 'prev', Home: 'frame' }
    if (Object.hasOwn(ops, e.key)) command(ops[e.key])
    else if (e.key === 'Backspace' || e.key === 'Enter')
      update(mode === 'fold' || e.key === 'Backspace' ? 'stars' : 'fold', n)
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  for (const el of [nav, pane])
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') keyboard(e)
    })
  const hit = (x, y) => {
    const candidates = hits.map((h) => ({
      h,
      d:
        h.rect && x >= h.rect.l && x <= h.rect.r && y >= h.rect.t && y <= h.rect.b
          ? 0
          : Math.hypot(h.p.x - x, h.p.y - y),
    }))
    return candidates.filter(({ d }) => d < 15).sort((a, b) => a.d - b.d)[0]?.h
  }
  const local = {
    snapshot,
    pulse,
    paint,
    orient,
    keyboard,
    attitude: () => ({ angle: original.angle, tilt: original.tilt }),
    hover(x, y) {
      const at = hit(x, y)
      canvas.classList.toggle('hotspot', !!at)
      tooltip(tip, x, y, at ? starTip(at.id) : '')
    },
    click(x, y, dbl) {
      const at = hit(x, y)
      if (!at) return hide()
      if (mode === 'group') {
        peer = peer === at.id || at.id === plot.row.id ? null : at.id
        update()
      } else if (at.index >= 0) update(dbl ? 'fold' : 'stars', at.index)
      focus()
    },
    pan: (u, v) => camera.pan(u, v),
    zoom(f, u, v) {
      camera.zoom(f, u, v)
      hide()
      redraw()
      return true
    },
    turn() {
      if (frame.yaw || frame.tilt) orient(0, 0)
      else orient(0.28, 0.75)
    },
  }
  // Route chart retains its own filters, camera and waypoint selection.
  const pass = Object.fromEntries(
    Object.keys(local).map((k) => [k, (...args) => (active() ? local : ships)[k](...args)]),
  )
  return {
    ...pass,
    survey,
    open: () => active() || ships.open(),
    stop: () => (active() ? stop() : ships.stop()),
    start(setting = {}) {
      if (setting.survey) {
        if (!survey(setting.survey, setting) && setting.parent) ships.start(setting.parent)
      } else {
        if (active()) stop()
        ships.start(setting)
      }
    },
    toggle() {
      if (active()) stop()
      ships.toggle()
    },
  }
}
