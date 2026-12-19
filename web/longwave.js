import { beginPass, passTitle, takePass, transitEye, reviewFrame } from './passscan.js'
import {
  bearingName,
  KM_AU,
  orbitOf,
  travelTo,
  underway,
  manifest,
  separation,
} from './astrometry.js'
import { stars } from './galaxy.js'
import { currentSite } from './blindleg.js'
import { localFrame, starPosition } from './nearspace.js'
import {
  atRadius,
  bearingOf,
  levelRadius,
  fittedRadius,
  rangeFloor,
  rangeCeiling,
  limitName,
  pointing,
} from './beam.js'
import { firstTuning, prepareSignal, readSignal, encodedBeam } from './reception.js'
import { receiverBody, listing, selectedCard, stamped, counts } from './wavereadout.js'
import { beamView, diagram, pickProbe } from './radiogram.js'

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
export function longwave(s, { send, route, toast, panel, cue }) {
  const root = document.querySelector('#longwave')
  const $ = (selector) => root.querySelector(selector)
  const control = (n) => $('[data-wave="' + n + '"]')
  let m,
    last,
    frame,
    receipt = 0,
    ready = 0,
    interval,
    grip,
    canvas,
    hit = []
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const active = () => root.open
  function close(reset = false) {
    if (reset === true) last = null
    if (interval) clearInterval(interval)
    if (frame) cancelAnimationFrame(frame)
    resize.disconnect()
    if (grip && canvas?.hasPointerCapture(grip.id)) canvas.releasePointerCapture(grip.id)
    grip = null
    m = canvas = null
    frame = interval = 0
    hit = []
    if (active()) root.close()
    root.replaceChildren()
  }
  // Keep the measured arc for the arrival on this particular flight.
  // Do not transfer it across systems or into an unrelated local scan.
  function change(sector) {
    const same = last && last.id === sector.id && last.to === (sector.orbit || 0) && !last.done
    if (!same) return close(true)
    last.done = true
    if (!m || !m.flying || !last.rows.length) return close()
    m.arriving = true
    m.repeat = m.waiting = m.queued = false
  }
  function sync() {
    if (!m) return
    if (m.arriving) {
      if (!s.me || !s.self || s.self.action === 'cross' || orbitOf(s) !== last.to) return
      close()
      if (!s.self.docked && !underway(s) && s.self.action !== 'spool') show(undefined, true)
      return
    }
    if (m.flying && s.self?.action !== 'cross' && s.self?.action !== 'spool') return close(true)
    const crossing = s.self?.action === 'cross'
    if (m.flying && crossing && !m.moving) {
      m.moving = true
      // Once the shuttle has left its local overview the origin is
      // another receivable beacon. Allow selecting it for an aft scan.
      if (!stars[m.id].ways[m.way]) return
      const select = $('[data-fix]')
      if (!select.querySelector(`[value="${m.way}"]`))
        select.add(new Option(bearingName(s, m.way), m.way))
    }
    if (
      !s.me ||
      !s.self ||
      !s.scene ||
      s.scene.sector.id !== m.id ||
      orbitOf(s) !== m.way ||
      s.self.docked ||
      (underway(s) && !(crossing && m.flying))
    )
      close()
  }
  function eye() {
    if (m.moving) return transitEye(manifest(s))
    const f = localFrame(s, m.id)
    return f ? starPosition(f, f.pilot) : null
  }
  function invalidate() {
    if (frame || !m) return
    frame = requestAnimationFrame(draw)
  }
  function draw(now) {
    frame = 0
    if (!m) return
    const phase = reduce.matches ? 1 : Math.min(1, (now - m.started) / 720)
    const plot = replay()
    if (plot) plot.plot.hover = m.hover
    hit = diagram(
      canvas,
      plot?.plot || m,
      plot ? 1 : phase,
      invalidate,
      m.tab === 3 ? m.pass : null,
    )
    if (phase < 1) invalidate()
  }
  const resize = new ResizeObserver(invalidate)
  function face() {
    Object.assign(m.view, beamView(replay()?.plot.beam || m.beam))
    if (m.tab === 3 && m.pass) {
      const [a, b] = m.pass.ends.map((e) => e.point)
      m.view.turn = -Math.atan2(b[1] - a[1], b[0] - a[0]) - 0.21
      m.view.tilt = 0.72
    }
  }
  function replay() {
    if (!m || m.tab !== 3) return null
    return m.rewind || (m.pass?.done && m.latest) || null
  }
  function scrub(i) {
    const q = m.pass?.rows[i]
    if (!q) return
    m.rewind = reviewFrame(m, q.data.frame, s.scene.lines || [])
    readout()
  }
  function scrubber(row) {
    const pos = m.pass.rows.indexOf(row)
    const d = row.data
    const n = m.pass.rows.length
    const bar = $('[data-scrub]')
    bar.max = n - 1
    bar.value = n - 1 - pos
    const caption = stamped(d.sampled) + ' · ' + (n - pos) + ' / ' + n
    bar.setAttribute('aria-valuetext', caption)
    control('newer').disabled = pos === 0
    control('older').disabled = pos === n - 1
    control('backLive').textContent = m.pass.done ? '当前船位' : '跟随本舰'
    $('.ls-caption').textContent =
      '回看　' + limitName(d.rangeKm) + ' · ' + (d.angle === 3600 ? '全向' : d.angle / 10 + '°')
    $('.ls-scrub time').textContent = caption
    $('.ls-scrub span').textContent = '起 ' + separation(row.ends[0].km / KM_AU)
    $('.ls-scrub b').textContent = '终 ' + separation(row.ends[1].km / KM_AU)
  }
  function readout() {
    const viewing = replay()
    if (viewing) scrubber(viewing.row)
    if (m.pass) {
      root.dataset.measures = m.pass.rows.length
      root.dataset.flight = m.flying ? 'moving' : 'landed'
      root.dataset.playback = viewing?.row.data.frame || ''
      $('.lw-bar span').textContent =
        m.tab === 3
          ? passTitle(m)
          : stars[m.id].name + '　·　' + (m.moving ? '折航中' : bearingName(s))
      if (m.moving) {
        const sites = new Map(m.sites.map((q) => [q.i, q]))
        for (const opt of $('[data-fix]').options) {
          const q = sites.get(+opt.value)
          if (q) opt.textContent = q.title + '　' + separation(q.km / KM_AU)
        }
      }
    }
    const d = counts(m)
    for (const btn of root.querySelectorAll('[data-type]')) {
      const i = +btn.dataset.type
      btn.setAttribute('aria-pressed', String(m.tab === i))
      btn.querySelector('small').textContent = d[i]
    }
    const list = $('.lw-list')
    const top = list.scrollTop
    const body = listing(m, s.catalog)
    if (m.body !== body) list.innerHTML = m.body = body
    list.scrollTop = top
    const card = $('.lw-card')
    const selection = selectedCard(m)
    if (m.selection !== selection) card.innerHTML = m.selection = selection
    const sample = viewing?.row.data || (m.live && m.history[0])
    const known = m.sites.filter((q) => q.active).length
    const foot = $('.lw-foot span')
    foot.textContent = sample?.ride
      ? (viewing ? '回看 ' : '实测 ') +
        stamped(sample.sampled) +
        '　·　折航 ' +
        (sample.ride.fraction * 100).toFixed(1) +
        '%　·　' +
        limitName(sample.rangeKm)
      : sample
        ? '实测 ' + stamped(sample.sampled) + '　·　排除本地总览和停靠舰船'
        : '预览　·　预计 ' + known + ' 处远方航标'
    root.dataset.state = viewing ? 'archive' : m.live ? 'live' : 'preview'
    root.dataset.frame = sample ? sample.frame : ''
    root.dataset.range = viewing?.row.data.rangeKm ?? m.rangeKm
    root.dataset.angle = viewing?.row.data.angle ?? m.angle
    root.dataset.aim = viewing?.row.data.aim ?? m.aim
    root.dataset.tab = m.tab
    invalidate()
  }
  function update() {
    const input = $('[data-span]')
    if (document.activeElement !== input)
      input.value = m.unit === 'km' ? m.rangeKm : +(m.rangeKm / KM_AU).toFixed(8)
    input.title = m.rangeKm.toLocaleString('en-US') + ' km'
    input.max = m.unit === 'km' ? rangeCeiling : 24
    input.min = m.unit === 'km' ? rangeFloor : rangeFloor / KM_AU
    $('[data-radius]').value = Math.round(levelRadius(m.rangeKm) * 10000)
    $('[data-radius]').setAttribute('aria-valuetext', limitName(m.rangeKm))
    control('unit').textContent = m.unit
    $('[data-fix]').value = String(m.aim)
    $('.lw-axis').hidden = m.aim >= 0
    for (const key of ['volume', 'axial'])
      control(key).setAttribute('aria-pressed', String(m.view.mode === key))
    for (const b of root.querySelectorAll('[data-distance]'))
      b.setAttribute('aria-pressed', String(Math.round(+b.dataset.distance * KM_AU) === m.rangeKm))
    for (const b of root.querySelectorAll('[data-width]'))
      b.setAttribute('aria-pressed', String(+b.dataset.width === m.angle))
    control('cycle').setAttribute('aria-pressed', String(m.repeat))
    readout()
  }
  function fire() {
    sync()
    if (!m || m.arriving || m.waiting) return
    const now = performance.now()
    if (now < ready) {
      m.queued = true
      return
    }
    m.ref = ++receipt
    m.waiting = true
    m.queued = false
    m.problem = ''
    m.out = now
    m.request = m.rev
    if (!send('sweep', encodedBeam(m))) return close()
    if (!m.repeat || !m.live) cue('listen')
    root.setAttribute('aria-busy', 'true')
    control('fire').disabled = true
    $('.lw-stamp').textContent = '接收中'
  }
  function relayButton() {
    const b = $('[data-wave="relayRead"]')
    if (!b) return
    const r = currentSite(s)
    if (!r) {
      b.hidden = true
      return
    }
    const done = r.toPort && r.toGate
    const copy = done
      ? '返回委托　2/2'
      : r.toPort
        ? '测量门端　1/2'
        : r.toGate
          ? '测量站端　1/2'
          : '中继测向　0/2'
    if (b.textContent !== copy) b.textContent = copy
    b.disabled = !done && (m.waiting || !!m.queued)
  }
  function tick() {
    sync()
    if (!m || m.arriving) return
    relayButton()
    const now = performance.now()
    if (m.waiting && now - m.out > 5500) {
      m.waiting = false
      m.repeat = false
      m.problem = '超时，请重试'
      root.removeAttribute('aria-busy')
      update()
    }
    if (m.waiting) return
    const delay = Math.max(0, ready - now)
    if (!delay && (m.queued || m.repeat)) return fire()
    control('fire').disabled = !!delay
    $('.lw-stamp').textContent =
      m.problem ||
      (delay
        ? (m.queued ? '已排队 ' : '复位 ') + (delay / 1000).toFixed(1) + ' s'
        : m.live
          ? '就绪'
          : '待测')
    $('.lw-stamp').title = m.problem || '每隔 1.4 秒可发起一次测向'
  }
  function receive(msg) {
    if (!m || !m.waiting || msg.ref !== m.ref) return
    m.waiting = false
    root.removeAttribute('aria-busy')
    ready = performance.now() + msg.wait
    if (msg.problem) {
      m.problem = msg.problem
      if (!msg.wait) m.repeat = false
      update()
    } else if (m.request === m.rev && readSignal(m, msg, s.scene.lines || [])) {
      if (m.pass) takePass(m.pass, msg)
      if (m.code && !m.traffic.some((q) => m.code === q.line.code)) m.code = null
      const newlyPresent =
        msg.crews.some((q) => q.anchored + q.crossing > 0) && !m.history[1]?.crews.length
      if (newlyPresent) cue('returnSignal')
      m.started = performance.now()
      if (m.tab === 1 && m.openResults) m.tab = 0
      m.openResults = false
      update()
    }
    tick()
  }

  function tune(reframe = false) {
    sync()
    if (!m) return
    const origin = eye()
    if (!origin) return close()
    m.rev++
    m.rewind = null
    m.problem = ''
    m.code = null
    m.queued = false
    m.openResults = true
    m.started = -1000
    prepareSignal(m, origin)
    if (reframe) face()
    if (m.tab !== 2 && !(m.tab === 3 && m.flying)) m.tab = 1
    update()
    tick()
  }
  function steer(i) {
    m.aim = i
    m.focus = i
    m.code = null
    m.view.zoom = 1
    if (i < 0) {
      const { yaw, pitch } = bearingOf(m.beam.n)
      $('[data-yaw]').value = Math.round((yaw ?? 0) * 10) % 3600
      $('[data-pitch]').value = Math.round(pitch * 10)
      m.axis = m.beam.n
    }
    tune(true)
  }
  function range(km) {
    if (!Number.isFinite(km)) return update()
    m.rangeKm = clamp(Math.round(km), rangeFloor, rangeCeiling)
    tune()
  }
  function zoom(rate) {
    m.view.zoom = clamp(m.view.zoom * rate, 0.42, 8)
    invalidate()
  }
  function menu(e) {
    if (!m) return
    e.stopPropagation()
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    if (d.wave !== 'fire') cue('click')
    if (d.wave === 'relayRead') {
      const r = currentSite(s)
      if (!r) return
      if (r.toPort && r.toGate) {
        close()
        return panel.open('tasks', { tab: 'relaySurvey' })
      }
      m.repeat = false
      m.angle = 120
      m.rangeKm = rangeCeiling
      m.unit = 'AU'
      steer(r.toPort ? r.gate : r.port)
      return fire()
    }
    if ('ride' in d) {
      m.rewind =
        m.rewind?.row.data.frame === +d.ride ? null : reviewFrame(m, +d.ride, s.scene.lines || [])
      return readout()
    }
    if ('type' in d) {
      m.rewind = null
      m.tab = +d.type
      if (m.tab === 3) face()
      m.openResults = false
      $('.lw-list').scrollTop = 0
      return readout()
    }
    if ('width' in d) {
      m.angle = +d.width
      m.view.zoom = 1
      return tune()
    }
    if ('distance' in d) return range(+d.distance * KM_AU)
    if ('site' in d || 'lineCode' in d) {
      m.code = d.lineCode || null
      if (!m.code) m.focus = +d.site
      m.view.zoom = 1
      return readout()
    }
    switch (d.wave) {
      case 'older':
      case 'newer': {
        const row = replay()?.row
        if (row) scrub(m.pass.rows.indexOf(row) + (d.wave === 'older' ? 1 : -1))
        break
      }
      case 'backLive':
        m.rewind = null
        if (m.pass?.done) {
          m.tab = m.live ? 0 : 1
          face()
        }
        return readout()
      case 'latest':
        m.rewind = null
        return readout()
      case 'fire':
        if (m.pass?.done && m.tab === 3) m.tab = 0
        m.rewind = null
        readout()
        m.openResults = true
        return fire()
      case 'cycle':
        if (m.pass?.done && m.tab === 3) {
          m.tab = 0
          m.rewind = null
          face()
          readout()
        }
        m.repeat = !m.repeat
        control('cycle').setAttribute('aria-pressed', String(m.repeat))
        if (!m.repeat) m.queued = false
        tick()
        break
      case 'unit':
        m.unit = m.unit === 'km' ? 'AU' : 'km'
        update()
        break
      case 'fit': {
        const q = m.sites.find((v) => v.i === m.focus)
        if (q) {
          m.rangeKm = fittedRadius(q.km)
          m.unit = m.rangeKm < KM_AU * 0.04 ? 'km' : 'AU'
          steer(q.i)
        }
        break
      }
      case 'point':
        steer(m.focus)
        if (m) fire()
        break
      case 'plan':
      case 'travel': {
        if (m.flying) return
        const to = m.focus
        close()
        if (d.wave === 'plan') s.approachPlan.show(to)
        else travelTo(s, send, route, toast, to)
        break
      }
      case 'schedule': {
        const line = m.code
        close()
        panel.open('cargo', { tab: 'packets', line })
        break
      }
      case 'in':
        zoom(1.3)
        break
      case 'out':
        zoom(1 / 1.3)
        break
      case 'reset':
        face()
        invalidate()
        break
      case 'volume':
      case 'axial':
        m.view.mode = d.wave
        m.view.zoom = 1
        update()
        break
      case 'close':
        close()
        break
    }
  }
  function spot(e) {
    const box = canvas.getBoundingClientRect()
    return pickProbe(hit, e.clientX - box.left, e.clientY - box.top)
  }
  function hover(q) {
    const tip = $('.lw-help')
    if (!q) {
      tip.hidden = true
      if (m.hover != null) {
        m.hover = null
        invalidate()
      }
      return
    }
    m.hover = q.i >= 0 ? q.i : null
    tip.textContent = q.title + '　' + limitName(q.km) + '　·　偏轴 ' + q.bearing.toFixed(2) + '°'
    tip.hidden = false
    invalidate()
  }
  function bindings() {
    canvas.onwheel = (e) => {
      e.preventDefault()
      zoom(Math.exp(-clamp(e.deltaY, -350, 350) * 0.0014))
    }
    canvas.ondblclick = () => {
      face()
      invalidate()
    }
    canvas.onpointerdown = (e) => {
      if (e.button !== 0 || grip) return
      canvas.setPointerCapture(e.pointerId)
      grip = { id: e.pointerId, x: e.clientX, y: e.clientY, ...m.view }
      hover()
    }
    canvas.onpointermove = (e) => {
      if (!grip) {
        const q = spot(e)
        canvas.style.cursor = q ? 'pointer' : m.view.mode === 'volume' ? 'grab' : 'crosshair'
        return hover(q)
      }
      if (grip.id !== e.pointerId) return
      const x = e.clientX - grip.x,
        y = e.clientY - grip.y
      if (Math.hypot(x, y) < 5 && !grip.moved) return
      grip.moved = true
      if (m.view.mode !== 'volume') return
      m.view.turn = grip.turn + x * 0.009
      m.view.tilt = clamp(grip.tilt + y * 0.009, -1.46, 1.46)
      canvas.style.cursor = 'grabbing'
      invalidate()
    }
    canvas.onpointerleave = () => {
      if (m) hover()
    }
    canvas.onpointercancel = () => {
      grip = null
    }
    canvas.onpointerup = (e) => {
      if (!grip || grip.id !== e.pointerId) return
      const drag = grip.moved
      grip = null
      if (drag || replay()) return
      const target = spot(e)
      if (target?.i >= 0) steer(target.i)
      else if (target?.code) {
        m.code = target.code
        readout()
      }
    }
  }
  function show(target, arrived = false) {
    if (active()) return close()
    if (
      !s.me ||
      !s.self ||
      !s.scene ||
      s.scope.active() ||
      s.flightRecord.active() ||
      document.querySelector('dialog[open]:not(.folded)')
    )
      return
    if (s.self.docked) return toast('离港后可使用长波测向', false)
    const flight = s.features?.movingSweep ? manifest(s) : null
    if (underway(s) && !flight) return toast('飞行中，请在抵达后测向', false)
    const id = s.scene.sector.id,
      way = orbitOf(s)
    s.finder.close()
    s.soundings.close()
    s.vertical.close()
    const f = localFrame(s, id)
    const moving = !!flight && !flight.aligning
    const eye = moving ? transitEye(flight) : f && starPosition(f, f.pilot)
    if (!eye) return toast('正在同步航区位置', false)
    if (flight && (last?.done || last?.from !== way || last.to !== flight.to || last.id !== id))
      last = beginPass(flight)
    if (!flight && !last?.done) last = null
    const pass = last?.id === id ? last : null
    const order = currentSite(s)
    const queued = order && (!order.toPort || !order.toGate)
    const survey = queued && (target == null || target === order.port || target === order.gate)
    const initial = survey ? (target ?? (order.toPort ? order.gate : order.port)) : target
    const setting = firstTuning(id, moving ? -1 : way, eye, flight?.to ?? initial)
    if (survey) Object.assign(setting, { angle: 120, rangeKm: rangeCeiling })
    if (flight)
      Object.assign(setting, {
        angle: 3600,
        rangeKm:
          pass.km >= 24 * KM_AU
            ? Math.round(12 * KM_AU)
            : pass.km >= 9 * KM_AU
              ? Math.round(6 * KM_AU)
              : fittedRadius(pass.km * 0.4),
      })
    m = {
      id,
      way,
      ...setting,
      moving,
      flying: !!flight,
      pass,
      repeat: !!flight,
      history: arrived && pass ? pass.rows.slice(0, 16).map((r) => r.data) : [],
      rev: 0,
      unit: setting.rangeKm < KM_AU * 0.04 ? 'km' : 'AU',
      focus: setting.aim,
      view: { mode: 'volume' },
      tab: flight || arrived ? 3 : 1,
      openResults: !flight,
      started: -1000,
      problem: '',
    }
    if (pass?.done && pass.rows.length)
      m.latest = reviewFrame(m, pass.rows[0].data.frame, s.scene.lines || [])
    prepareSignal(m, eye)
    face()
    root.innerHTML = receiverBody(stars[id].name + '　·　' + bearingName(s), m.sites, pass)
    if (order) {
      const step = document.createElement('button')
      step.dataset.wave = 'relayRead'
      step.title = '中继选址 · 24 AU · 12°'
      $('.lw-bar small').before(step)
      relayButton()
    }
    if (!pass) for (const k of ['measures', 'flight', 'playback']) delete root.dataset[k]
    root.removeAttribute('aria-busy')
    root.showModal()
    root.scrollTop = 0
    canvas = $('canvas')
    bindings()
    resize.observe(canvas)
    update()
    interval = setInterval(tick, 125)
    if (!arrived) fire()
    else tick()
  }
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  root.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.shiftKey && e.code === 'KeyD' && !e.repeat) {
      e.preventDefault()
      close()
      return
    }
    if (e.target.matches('input,select')) return
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault()
      if (m.pass?.done && m.tab === 3) m.tab = 0
      m.rewind = null
      readout()
      m.openResults = true
      fire()
    }
  })
  root.addEventListener('input', (e) => {
    if (!m) return
    const t = e.target,
      d = t.dataset
    if ('scrub' in d) return scrub(m.pass.rows.length - 1 - +t.value)
    if ('radius' in d) range(atRadius(+t.value / 10000))
    else if ('yaw' in d || 'pitch' in d) {
      m.axis = pointing(+$('[data-yaw]').value / 10, +$('[data-pitch]').value / 10)
      tune()
    }
  })
  root.addEventListener('change', (e) => {
    if (!m) return
    const t = e.target
    if ('fix' in t.dataset) steer(+t.value)
    if ('span' in t.dataset) {
      if (t.value !== '') range(+t.value * (m.unit === 'km' ? 1 : KM_AU))
      if (!m) return
      t.value = m.unit === 'km' ? m.rangeKm : +(m.rangeKm / KM_AU).toFixed(8)
    }
  })
  root.addEventListener('click', menu)
  return { show, active, close, sync, change, receive }
}
