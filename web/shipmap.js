import { crewCode } from './crewplot.js'
import { stars, groups, regions, gateWay } from './galaxy.js'
import { observer, delta, distance, sideView, orbitView } from './orbitalframe.js'
import { solarModel, scaleRule, solarPoint } from './atlasfocus.js'
import { renderSolar } from './atlasart.js'
import { shipList, crewProjection, interpolated, parcelFix, bridgeSample } from './chartships.js'
import { shipCamera, shipMarks, jumpFlash, viewKind } from './watchframe.js'
import { nav, shipControls, tooltipText } from './shipdetail.js'
import { tooltip } from './skycontrol.js'
import { serverTick } from './timetable.js'
const modes = new Set(['auto', 'site', 'leg', 'orbit', 'disc', 'ship'])
export function monitorTraffic(host, options, api) {
  const root = host.closest('.route-planner')
  const entry = root.querySelector('[data-nav=ships]')
  const canvas = host.querySelector('canvas')
  const tip = host.querySelector('.sky-tip')
  if (!options.telemetry || !options.catalog) {
    entry.hidden = true
    return null
  }
  const camera = shipCamera()
  const bar = document.createElement('div')
  bar.className = 'atlas-navigation watch-nav'
  bar.hidden = true
  bar.innerHTML = nav()
  const meter = document.createElement('div')
  meter.className = 'galactic-scale watch-scale'
  meter.hidden = true
  const pane = document.createElement('section')
  pane.className = 'ship-detail'
  pane.hidden = true
  pane.innerHTML = `<div class="ship-main"></div><div class="map-caption"><span class="ship-heading">本舰与公开班轮</span><span class="ship-total"></span></div><div class="ship-roster"></div>`
  const fields = shipControls(bar, pane, options.catalog)
  let on = false,
    key = 'me',
    note = null,
    mode = 'auto'
  let ships = [],
    prior = null,
    active = null,
    tick = -1,
    published = 0,
    period = 0,
    revision = '',
    tips = []
  let model = null,
    angle = 0,
    tilt = 0,
    original = null,
    place = '',
    marks = null
  const lens = () => api.lens()
  const repaint = () => lens().redraw()
  const reduce = () =>
    matchMedia('(prefers-reduced-motion:reduce)').matches || options.telemetry().saver
  const home = () => options.telemetry()?.scene?.sector?.id
  const hide = () => {
    fields.hide()
    tip.hidden = true
    canvas.classList.remove('hotspot')
  }
  const cockpit = () => canvas.focus({ preventScroll: true })
  const snapshot = () => (on ? { key, mode, angle, tilt, note, camera: camera.remember() } : null)
  function lookup(k) {
    return ships.find((s) => s.key === k)
  }
  function pulse(force = false) {
    if (!on) return
    const s = options.telemetry()
    if (!s?.scene || !s.me || !s.self) return
    const stamp = serverTick(s)
    const route = s.route
    const next = route?.active()
      ? route.remaining()
        ? gateWay(home(), route.next())
        : route.destinationWay()
      : null
    const part = [
      s.scene.sector.id,
      s.scene.sector.orbit || 0,
      s.self.action,
      s.self.target,
      s.self.phase,
      s.self.docked,
      next,
      s.fleet?.code || '',
      s.fleetFrame,
      s.fleet?.members?.length,
      note && !!s.brief?.career?.packets?.some((p) => p.id === note),
    ].join(':')
    if (!force && stamp === tick && part === revision) return
    if (stamp !== tick || force) {
      period = force ? 0 : Math.min(380, Math.max(0, (stamp - tick) * 200))
      prior = period && period < 380 ? active : null
      published = performance.now()
    }
    revision = part
    tick = stamp
    ships = shipList(s, next, stamp)
    const row = lookup(key)
    // Leaving the team or switching to a private waypoint invalidates
    // this reading immediately. Never interpolate to our own ship.
    if (!row && crewCode(key)) {
      camera.reset(null, true)
      mode = 'auto'
      prior = null
      hide()
    }
    const ticket = note && s.brief?.career?.packets?.find((p) => p.id === note)
    const parcel = note && parcelFix(row, ticket, stamp)
    if (!parcel) note = null
    active = parcel || row || ships[0]
    key = active.key
    if (
      active.crew &&
      !active.actual &&
      (mode === 'ship' || (active.flow && (mode === 'site' || mode === 'orbit')))
    )
      mode = 'auto'
    if (
      prior &&
      prior.id === active.id &&
      prior.key === key &&
      prior.way === active.way &&
      prior.source === active.source &&
      !prior.flow &&
      !active.flow &&
      !active.docked
    ) {
      const dv = delta(active.point.offset, prior.point.offset)
      if (distance(dv) > 0.001) active.direction = dv
      else if (prior.stage === active.stage) active.direction = prior.direction
    }
    if (model?.star.id !== active.id) {
      model = solarModel(stars[active.id])
      const a = model.star
      options.level?.('detail', regions[a.region], groups[a.group], a)
    }
    if (mode === 'orbit' && !model.orbits.sites[active.way]) mode = 'auto'
    const address = host.querySelector('.chart-address small')
    if (address) {
      const text =
        (active.id === home() ? '本星系' : active.crew ? '舰队位置' : '班轮预览') +
        '　/　' +
        groups[model.star.group].name
      if (address.textContent !== text) address.textContent = text
    }
    fields.paint(active, ships, mode)
    repaint()
  }
  function start(request = {}) {
    if (!on) {
      const cam = lens()
      const view = cam.state()
      original = {
        angle: view.angle,
        tilt: view.tilt,
        depth: host.classList.contains('atlas-depth'),
        scroll: root.querySelector('.route-scroll').scrollTop,
      }
      on = true
      angle = request.angle ?? 0
      tilt = request.tilt ?? 0
      cam.setView(angle, tilt)
      entry.setAttribute('aria-pressed', 'true')
      host.append(bar, meter)
      root.querySelector('.route-aside').appendChild(pane)
      root.classList.add('ship-live')
      host.classList.add('atlas-depth')
      bar.hidden = pane.hidden = meter.hidden = false
      fields.reset()
      model = null
      camera.reset(request.camera, true)
    }
    note = Number.isSafeInteger(request.note) && request.note > 0 ? request.note : null
    key = request.key || 'me'
    mode = modes.has(request.mode) ? request.mode : 'auto'
    hide()
    pulse(true)
    cockpit()
  }
  function stop() {
    if (!on) return
    on = false
    hide()
    lens().setView(original.angle, original.tilt)
    root.classList.remove('ship-live')
    entry.setAttribute('aria-pressed', 'false')
    host.classList.toggle('atlas-depth', original.depth)
    root.querySelector('.route-scroll').scrollTop = original.scroll
    bar.remove()
    pane.remove()
    meter.remove()
    for (const k of [
      'watchDrawing',
      'watchNote',
      'watchKey',
      'watchId',
      'watchWay',
      'watchKind',
      'watchTick',
      'watchRange',
      'watchX',
      'watchY',
      'watchStage',
      'watchProgress',
      'watchSource',
      'watchReport',
      'watchFlat',
      'watchDepth',
      'watchScale',
      'watchK',
      'watchSpan',
      'watchLanding',
      'watchTo',
      'watchFrame',
      'watchClock',
    ])
      delete host.dataset[k]
    ships = []
    tips = []
    model = prior = active = null
    tick = -1
    camera.reset()
    api.invalidate()
    repaint()
  }
  function orient(a, b) {
    angle = a
    tilt = b
    lens().setView(a, b)
    camera.cancel()
    repaint()
  }
  function choose(code) {
    const next = lookup(code)
    if (!next) return
    // A remote crew report is a navigation beacon. Carrying over the
    // ship-scale camera can hide both ends while zooming across AU.
    const switched =
      active.id !== next.id || (!!next.crew && !next.actual) || (!!active.crew && !active.actual)
    key = code
    note = null
    hide()
    // A new vessel has an independent course and zoom anchor.
    camera.reset(null, switched)
    pulse(true)
    cockpit()
  }
  const cycle = (d) =>
    choose(ships[(ships.indexOf(lookup(key)) + d + ships.length) % ships.length].key)
  function setMode(target) {
    if (!modes.has(target)) return
    if (
      active.crew &&
      !active.actual &&
      (target === 'ship' || (active.flow && (target === 'site' || target === 'orbit')))
    )
      return
    if (target === 'orbit') {
      const path = model.orbits.sites[active.way]
      if (!path) return
      const v = orbitView(path)
      orient(v.yaw, v.tilt)
    }
    mode = target
    // Looking straight down at a vertical approach places the exit on
    // top of the gate. Turn side-on only on explicit selection, and
    // leave subsequent manual camera movement in the pilot's hands.
    const gap = target === 'site' && active?.path?.b
    if (gap && (active.flow || active.aligning)) {
      const [x, y] = observer(angle, tilt).project(gap)
      if (Math.hypot(x, y) < distance(gap) * 0.32) {
        const side = sideView([0, 0, 0], gap)
        orient(side.yaw, side.tilt)
      }
    }
    camera.reset()
    hide()
    pulse(true)
    cockpit()
  }
  function handle(e) {
    if (!on) return
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.watchMode) return setMode(b.dataset.watchMode)
    if (b.dataset.shipCode) return choose(b.dataset.shipCode)
    const cmd = b.dataset.shipAction
    if (cmd === 'list' && fields.menu.hidden) {
      fields.show()
      fields.paint(active, ships, mode)
      const n = fields.menu.querySelector('[aria-pressed=true]')
      if (n)
        fields.menu.querySelector('section').scrollTop =
          n.offsetTop - fields.menu.offsetHeight * 0.4
      return
    }
    hide()
    if (cmd === 'prev' || cmd === 'next') return cycle(cmd === 'prev' ? -1 : 1)
    if (cmd === 'orders' && active.line && !active.crew) return options.service?.(active.key)
    if (cmd === 'compare' && active.crew && (active.duo || active.flow)) {
      const side = sideView(solarPoint(model, active.from), solarPoint(model, active.to))
      orient(side.yaw, side.tilt)
      return setMode('leg')
    }
    if (cmd === 'network' && active.away && active.crew) return api.survey({ member: active.key })
    if (cmd === 'orbit') return setMode('orbit')
    if (cmd === 'self') return choose('me')
    if (cmd === 'center') return setMode(mode)
    if (cmd === 'back') stop()
    cockpit()
  }
  pane.addEventListener('click', handle)
  bar.addEventListener('click', handle)
  function keyboard(e) {
    if (!on) return
    const keys = {
      ArrowRight: () => cycle(1),
      ArrowLeft: () => cycle(-1),
      Home: () => choose('me'),
      Enter: () => setMode(mode === 'ship' ? 'auto' : 'ship'),
      Backspace: () => setMode(mode === 'ship' ? 'site' : 'auto'),
      Escape: () => {
        if (fields.menu.hidden) stop()
        else hide()
        cockpit()
      },
    }
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    }
  }
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') keyboard(e)
  })
  function paint(view, showLabels) {
    const now = performance.now()
    const motion = !reduce()
    const fraction = motion && period ? Math.min(1, (now - published) / period) : 1
    const sample = active.own && active.flow ? options.telemetry().flightSample : null
    const row = bridgeSample(active, sample) ?? interpolated(active, prior, fraction)
    const measured = mode === 'site' && row.path && (row.flow || row.aligning) ? 'entry' : mode
    const focus = viewKind(row, measured)
    const frame = observer(angle, tilt)
    const pair = crewProjection(row, frame)
    // The marker glides between samples. Use the latest authoritative
    // range for gate eligibility and the pilot's numeric instruments.
    const reading = row.own && !row.flow ? active : row
    fields.reading(reading, focus === 'entry', pair, focus === 'leg' || focus === 'disc')
    const { screen, veil, changing, shot } = camera.picture(
      view,
      frame,
      model,
      row,
      measured,
      options.catalog,
      now,
      motion,
    )
    const viewing = focus === 'entry' ? row.to : row.way
    const local =
      focus === 'entry' ||
      focus === 'site' ||
      focus === 'ship' ||
      focus === 'orbit' ||
      shot.endpoint != null
    const ctx = view.ctx
    // In the local view only draw the installation that owns the grid.
    const data = renderSolar(ctx, screen, model, {
      way: local ? viewing : row.to,
      anchor: local ? viewing : row.from,
      paired: !local && focus === 'leg',
      catalog: options.catalog,
      showLabels,
      redraw: repaint,
    })
    marks = shipMarks(
      ctx,
      screen,
      row,
      ships,
      data,
      options.catalog,
      showLabels,
      repaint,
      focus === 'entry',
    )
    tips = marks.hits
    jumpFlash(
      ctx,
      screen.box,
      veil,
      (row.crew ? '队友已过门' : '已过门') + '　·　' + model.star.name,
    )
    const rule = scaleRule(screen.k, screen.box.w)
    const label = `<i style="width:${rule.length.toFixed(2)}px"></i>${rule.text}<span>等比投影</span>`
    if (label !== place) {
      meter.innerHTML = label
      place = label
    }
    Object.assign(host.dataset, {
      watchDrawing: marks.drawing,
      watchKey: row.key,
      watchNote: row.ticket?.id ?? '',
      watchId: row.id,
      watchWay: row.flow ? -1 : row.way,
      watchTick: tick,
      watchKind: focus,
      watchStage: row.stage,
      watchProgress: row.progress ?? '',
      watchSource: row.origin,
      watchReport: row.source || '',
      watchFlat: pair?.flat ?? '',
      watchDepth: pair?.depth ?? '',
      watchX: marks.p.x.toFixed(3),
      watchY: marks.p.y.toFixed(3),
      watchRange: reading.near,
      watchScale: rule.text,
      watchK: screen.k,
      watchSpan: screen.span,
      watchLanding: marks.landing ?? '',
      watchTo: row.to,
      watchFrame:
        shot.endpoint != null ? (shot.endpoint === row.from ? 'departure' : 'arrival') : focus,
      watchClock: row.clock ?? '',
    })
    if (
      changing ||
      (row.flow && row.own && motion && row.clock < 0.999999 && now - published < 400) ||
      (fraction < 1 && prior && (row.flow || row.near !== prior.near))
    )
      repaint()
  }
  const hit = (x, y) => tips.find((t) => Math.hypot(t.p.x - x, t.p.y - y) < 15)?.row
  function hover(x, y) {
    const q = hit(x, y)
    canvas.classList.toggle('hotspot', !!q)
    tooltip(tip, x, y, q ? tooltipText(q) : '')
  }
  return {
    start,
    stop,
    pulse,
    snapshot,
    attitude: () => ({ angle: original.angle, tilt: original.tilt }),
    paint,
    orient,
    keyboard,
    hover,
    open: () => on,
    click(x, y, dbl) {
      const t = hit(x, y)
      hide()
      if (t) {
        if (t.key !== key || (note && !t.ticket)) choose(t.key)
        if (dbl) setMode('ship')
      }
    },
    pan: (a, b) => camera.pan(a, b),
    zoom(n, u, v) {
      camera.zoom(n, u, v)
      hide()
      repaint()
      return true
    },
    toggle() {
      if (on) stop()
      else start()
    },
    turn() {
      if (angle || tilt) orient(0, 0)
      else orient(0.28, 0.75)
    },
  }
}
