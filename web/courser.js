import { diverted } from './interdiction.js'
import { thresholdTime } from './propulsion.js'
import { hostWay } from './orbitaddress.js'
// Approach camera at the virtual position along one measured leg. Live
// mode follows the authoritative phase. Scrubbing only moves the observer.
import { sideName } from './approachplan.js'
import { wayAt, stars, gateDest, bodyName, starKinds } from './galaxy.js'
import { leg, KM_AU, separation, bearingName, arrivalPlan, arrivalRange } from './astrometry.js'
import { icon, escapeHTML as esc } from './icons.js'
import { passageWindow, courseFrame, flightSegment, timeAt, coursePhase, courseSpeed } from './course.js'
import { chartLayer, needle } from './transect.js'
import { lens, fieldAt, angle, standardCone, minCone, maxCone, stellarRadius } from './parallax.js'
import { transferVisibility } from './sightline.js'
import { optics } from './telescope.js'
import { formatLength } from './lightyear.js'
import { lightTime } from './lightclock.js'
import { globe, sun } from './orrery.js'
import { plate } from './skycontrol.js'
import { guideBearing, nearBearing } from './courseline.js'
import { sectionView } from './umbra.js'
import { chartPasses, passLength, passName } from './bodypass.js'

const clamp = (n, l, h) => Math.max(l, Math.min(n, h))
const side = hostWay
const km = (n) => (Math.abs(n) < 0.0005 ? '0 km' : separation(Math.abs(n) / KM_AU))
const seconds = (t) => t.toFixed(2) + ' s'
const metric = (k, n) => `<div><dt>${n}</dt><dd data-scale-read="${k}"></dd></div>`
const action = (k, t, label = '') =>
  `<button type="button" data-ahead="${k}" title="${t}" aria-label="${t}">${label || t}</button>`

function content(s, record, c, shadows) {
  const { id, from, to } = record
  const a = c.star
  const bodies = [4, ...a.bodies.map((_b, i) => i + 5)]
  const option = (i) => (i === 4 ? a.name + '主星 · ' + starKinds[a.star] : bodyName(id, i))
  const choose = bodies.map((i) => `<option value="${i}">${option(i)}</option>`).join('')
  const arc = (i) => esc(i === to && record.fix?.name ? record.fix.name : bearingName(s, i, id))
  return `<div class="cs-head">
 <b>${icon('orbit', 18)}航程观测</b>
 <span class="cs-mode"></span><span class="cs-system">${a.name}</span>
 <span class="cs-aux">${record.inbound?.screened ? '已获反拦截保护　·　' : ''}${record.inbound?.intercept ? '牵滞场 · ' + diverted(record.inbound.intercept) + ' · 原定落点已更改' : record.group ? '编队同行 · ' + record.group + ' 艘 · 落距 7.8 km' : arrivalPlan(record) ? arrivalPlan(record) + (record.fix ? ' · ' + esc(record.fix.name) : '') + ' · 落点距外缘 ' + arrivalRange(record) : record.fix ? '个人航标 · ' + esc(record.fix.name) + ' · 高度 ' + (record.fix.z || 0).toFixed(2) + ' km' : record.rangeKm ? '航标间距　·　' + (record.lane ? sideName(record.lane, gateDest(a, to) != null) : '') + '落点 ' + record.rangeKm + ' km' : '固定星历　·　不改变航向'}</span>
 ${action('chart', '在轨道图中测量这段距离', icon('map', 15) + '<span>轨道图</span>')}
 ${action('close', '退出观测 [Esc]', icon('close', 17))}
 </div>
 <div class="cs-title">
  <b title="${arc(from)}">${arc(from)}</b>${icon('arrow', 19)}<b title="${arc(to)}">${arc(to)}</b>
  <span>${km(c.km)}</span>
 </div>
 <section class="cs-field">
   <div class="cs-glass">
     <canvas class="cs-sky"></canvas><canvas class="cs-flat" hidden></canvas>
     <canvas class="cs-pin" aria-label="航标相对天体中心的角距"></canvas>
     <div class="cs-haze" hidden><canvas aria-label="折航与天体截面"></canvas></div>
     <div class="cs-contact" role="group" aria-label="天体截面位置">
       ${action('firstCut', '定位航线与球面的第一个交点', '入界')}
       ${action('middleCut', '定位截面内的航线中点', '弦中')}
       ${action('lastCut', '定位航线与球面的第二个交点', '出界')}
       <span class="cs-span"></span>
     </div>
     <div class="cs-sight">${action('depart', '跟随起点母体', '回望起点')}${action('arrive', '跟随终点母体', '面向终点')}
       <select aria-label="观测天体">${choose}</select>
     </div>
     <div class="cs-optics">
       ${action('fit', '跟随视直径自动取景', '取景')}
       ${action('wide', '短边视场 60°', '1×')}
       ${action('fix', '固定当前视场角', '锁倍率')}
       ${action('guides', '显示航标位置与角距 [H]', icon('focus', 14))}
     </div>
     <div class="cs-pole"><span data-scale-read="mode"></span><small data-scale-read="fo"></small></div>
     <div class="cs-angle"><span data-scale-read="distance"></span><small data-scale-read="apparent"></small></div>
   </div>
   <div class="cs-numbers">
     <h3>折航位置</h3>
     <dl>
      ${metric('at', '已飞')}${metric('left', '剩余')}${metric('speed', '速度')}
      ${metric('light', '剩余光行时')}
     </dl>
     <h3>观测目标</h3>
     <dl>
       ${metric('target', '天体')}${metric('alt', '距表面')}${metric('pass', '全程最小中心距')}
     </dl>
     ${action('closeby', '跳转到距离这颗天体最近的位置', icon('focus', 16) + '最近点')}
   </div>
 </section>
 <div class="cs-chart" title="水平为实际里程。点选或拖动定位。小于分辨率的天体用图标表示。">
   <canvas></canvas>
   <div role="group" class="cs-legs" aria-label="里程尺范围">
   ${action('leave', '放大离场阶段', '离场')}
   ${action('entire', '显示完整航程', '全程')}
   ${action('enter', '放大进场阶段', '进场')}
   ${shadows.length ? action('pass', '放大航线通过天体的区间 [B]', '截面' + (shadows.length > 1 ? ' ×' + shadows.length : '')) : ''}
   </div>
   <input type="range" aria-label="沿航程移动观测点" min="0" max="100000" value="0" />
 </div>
 <footer class="cs-pad">
   ${action('start', '出发 [Home]', icon('left', 16) + '<span>起点</span>')}
   ${action('play', '暂停或播放 [空格]', '播放')}
   ${action('end', '抵达 [End]', '<span>终点</span>' + icon('right', 16))}
   <select aria-label="回放速度">${[0.1, 0.25, 0.5, 1, 2, 4].map((x) => `<option value="${x}" ${x === 1 ? 'selected' : ''}>${x}×</option>`).join('')}</select>
   <div class="cs-clock" title="折航阶段用时，不含校准、接近与过门"><span data-scale-read="elapsed"></span><small data-scale-read="time"></small><em data-scale-read="slow"></em></div>
   <div class="cs-drift"><small>航程</small><b data-scale-read="progress"></b></div>
   ${action('closeby', '跳到最近点', icon('focus', 16))}
   ${action('live', '跟随当前折航', '跟随本舰')}
 </footer>
 <div class="cs-note"></div>`
}
function skyRenderer(root, invalidate) {
  const sky = root.querySelector('.cs-sky')
  const flat = root.querySelector('.cs-flat')
  const sheet = root.querySelector('.cs-glass')
  let renderer,
    failed = false
  function draw(field, object, cone, dpr) {
    const w = sheet.clientWidth,
      h = sheet.clientHeight
    if (!w || !h) return
    const zoom = lens(object.yaw, object.pitch, cone, w, h)
    if (!renderer && !failed) {
      try {
        renderer = optics(sky, invalidate)
      } catch {
        failed = true
        sky.hidden = true
        flat.hidden = false
      }
    }
    if (renderer) {
      renderer.draw(field, zoom, dpr)
      return 'model'
    }
    // Low power view. The CPU shadow outline deliberately stops short
    // of implying that the synthetic disc is a measured photograph.
    flat.width = Math.round(w * dpr)
    flat.height = Math.round(h * dpr)
    const c = flat.getContext('2d')
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const atlas = plate('planetchart')
    for (const body of [...field.discs].sort((a, b) => b.distance - a.distance)) {
      const p = zoom.project(body.n)
      if (!p || body.shadow?.full) continue
      const r = Math.min(3 * w, Math.tan(body.half) * zoom.focal)
      if (r < 0.55 || p.x + r < 0 || p.x - r > w || p.y + r < 0 || p.y - r > h) continue
      if (body.type === 'star') sun(c, p.x, p.y, r, body.spectral)
      else globe(c, p.x, p.y, r, body.terrain, atlas, -2.23)
    }
    return 'symbol'
  }
  return { draw, close: () => renderer?.close() }
}

export function courser(s, panel, record, live, onClose, backToDrive) {
  const { id, from, to, hull } = record
  const a = stars[id],
    course = courseFrame(a, from, to)
  const { time, rate, inbound } = leg(id, from, to, record.pace ?? hull, record.inbound, record.pace != null ? null : s.brief?.stats?.drive)
  if (!course || !(time > 2.6)) return null
  if (record.fix?.name) course.destinationName = record.fix.name
  const duration = time - 2.6
  const au = inbound?.metres > 0 ? inbound.metres / (KM_AU * 1000) : course.km / KM_AU
  const root = document.createElement('dialog')
  root.className = 'courser'
  root.setAttribute('aria-label', '航程观测')
  const transits = chartPasses(course, { au, time, rate, inbound })
  root.innerHTML = content(s, record, course, transits)
  document.body.append(root)
  const get = (q) => root.querySelector(q)
  const btn = (k) => get('[data-ahead="' + k + '"]')
  const scrim = get('.cs-haze')
  const pin = get('.cs-pin')
  let guides = true
  const dimmer = get('.cs-haze canvas')
  const crossButton = btn('pass')
  const contact = get('.cs-contact')
  let activeCut = -1
  const canvas = get('.cs-chart canvas')
  const scale = get('.cs-chart input')
  const subject = get('.cs-sight select')
  const speed = get('.cs-pad select')
  const label = get('.cs-mode')
  const note = get('.cs-note')
  const ctx = canvas.getContext('2d')
  const fields = Object.fromEntries(
    Array.from(root.querySelectorAll('[data-scale-read]'), (n) => [n.dataset.scaleRead, n]),
  )
  function show(key, text) {
    const el = fields[key]
    if (el.textContent !== text) el.textContent = text
  }
  let windowed = flightSegment(course)
  let start = 0,
    finishTime = duration,
    slow = 1
  let previewCenter = false
  const historical = record.recorded
  let pending = !!live,
    following = !!live,
    done = !!historical,
    alive = true
  let elapsed = live && !live.aligning ? live.phase * duration : 0,
    playing = false,
    lastMs
  let gaze = side(a, to),
    bias = 'arrive',
    zoom = 'fit',
    fixed = standardCone,
    cone = standardCone
  let next, layer, full
  const sky = skyRenderer(root, invalidate)
  subject.value = String(gaze)
  show('time', ' / ' + seconds(duration))
  Object.assign(root.dataset, { from: String(from), to: String(to), system: String(id) })
  function mode() {
    label.textContent = following
      ? live?.aligning
        ? '校准中'
        : '本舰折航'
      : done
        ? '航程回看'
        : pending
          ? '自由观测'
          : '航程预览'
    root.dataset.source = following ? 'live' : done ? 'log' : pending ? 'free' : 'preview'
    btn('live').hidden = !pending
    btn('guides').setAttribute('aria-pressed', String(guides))
    btn('live').setAttribute('aria-pressed', String(following))
    btn('play').textContent = playing ? '暂停' : elapsed >= finishTime ? '重播' : '播放'
    for (const q of ['fit', 'wide', 'fix', 'depart', 'arrive']) {
      btn(q).setAttribute('aria-pressed', String(zoom === q || bias === q))
    }
    const short = windowed.part !== 'all'
    for (const [k, name] of [
      ['entire', 'all'],
      ['leave', 'depart'],
      ['enter', 'approach'],
    ])
      btn(k).setAttribute('aria-pressed', String(name === windowed.part))
    show('slow', short ? '慢放 ×' + Math.round(1 / slow) : '')
    if (crossButton) {
      const active = windowed.part === 'pass'
      const n = active ? activeCut + 1 : 0
      const upcoming = transits[n % transits.length]
      crossButton.setAttribute('aria-pressed', String(active))
      crossButton.textContent =
        '截面' +
        (transits.length === 1 ? '' : active ? ' ' + n + '/' + transits.length : ' ×' + transits.length)
      const hint = passName(a, upcoming.way) + ' · ' + passLength(upcoming.span)
      crossButton.title = (active && transits.length > 1 ? '下一处 ' : '放大 ') + hint + ' [B]'
      crossButton.setAttribute('aria-label', '截面 · ' + crossButton.title)
      if (active) {
        const cut = transits[activeCut]
        contact.querySelector('.cs-span').textContent = passLength(cut.span)
        root.dataset.cut = String(cut.way)
        contact.title =
          passName(a, cut.way) +
          ' · 入界 ' +
          cut.enter.toFixed(6) +
          ' s · 出界 ' +
          cut.leave.toFixed(6) +
          ' s'
      } else delete root.dataset.cut
    }
    const baseline = short
      ? '曲线推算 ' +
        (finishTime - start).toFixed(4) +
        ' 秒，1× 播放用时 ' +
        ((finishTime - start) / slow).toFixed(1) +
        ' 秒。'
      : '折航段 ' +
        duration.toFixed(1) +
        ' 秒。' +
        (done || following
          ? '不含校准时间。'
          : '本舰从静止校准约 ' + thresholdTime(s.brief?.stats?.drive).toFixed(1) + ' 秒。')
    note.textContent =
      (following
        ? '位置按服务端进度推算。'
        : done
          ? '按到达记录、当时舰型和固定星历重建。'
          : '按本舰速度和固定星历推演。') +
      baseline +
      (windowed.part === 'pass'
        ? ' 当前按航标直线推算，未计入泊位偏移。'
        : ' 横轴为实际里程，图标大小仅供定位。')
    invalidate()
  }
  function invalidate() {
    if (!next && alive) next = requestAnimationFrame(draw)
  }
  function redraw() {
    layer = null
    invalidate()
  }
  function getTarget() {
    const point = gaze === 4 ? [0, 0, 0] : a.bodies[gaze - 5]
    return {
      point,
      radius: gaze === 4 ? stellarRadius[a.star] : point[3],
      name: gaze === 4 ? '主星' : bodyName(id, gaze),
    }
  }
  function paintSky(xyz, dpr, fraction) {
    const { point, radius, name } = getTarget()
    const observer = [xyz[0], xyz[2], xyz[1]]
    const density = transferVisibility(id, observer)
    const closest = course.range(point).fraction
    const minimum = course.at(closest)
    const norm = (v) => Math.hypot(v[0] - point[0], v[1] - point[1], v[2] - point[2])
    const range = norm(xyz)
    show('target', name)
    show('pass', formatLength(norm(minimum)))
    show(
      'alt',
      Math.abs(range - radius) < 0.0005 ? '0 km' : range >= radius ? km(range - radius) : '折航截面内',
    )
    show('distance', '中心距　' + km(range))
    if (windowed.part === 'pass') {
      const cut = transits[activeCut]
      const phase = (fraction - cut.first) / (cut.last - cut.first)
      const state = phase < -1e-6 ? 'before' : phase > 1 + 1e-6 ? 'after' : 'inside'
      if (root.dataset.contact !== state) root.dataset.contact = state
      const marker = [0, 0.5, 1].findIndex((t) => Math.abs(phase - t) < 1e-5)
      for (const [i, button] of Array.from(contact.querySelectorAll('button')).entries()) {
        const selected = String(i === marker)
        if (button.getAttribute('aria-pressed') !== selected)
          button.setAttribute('aria-pressed', selected)
      }
      pin.hidden = true
      root.dataset.sky = 'section'
      scrim.hidden = dimmer.hidden = false
      sectionView(dimmer, cut, course, fraction, dpr, true)
      show('mode', name)
      const label =
        state === 'before'
          ? '入界前'
          : state === 'after'
            ? '出界后'
            : marker >= 0
              ? ['入界', '弦中', '出界'][marker]
              : '通过 ' + (phase * 100).toFixed(1) + '%'
      show('fo', label + ' · 星历推算')
      show('apparent', '弦长 ' + formatLength(cut.chord * 2))
      return
    }
    if (root.dataset.contact) delete root.dataset.contact
    pin.hidden = !density || !guides
    if (!density) {
      root.dataset.sky = 'bridged'
      scrim.hidden = false
      const cut = transits.find((b) => fraction >= b.first && fraction <= b.last)
      if (cut) {
        dimmer.hidden = false
        sectionView(dimmer, cut, course, fraction, dpr)
      } else dimmer.hidden = true
      show('apparent', cut ? '截面弦长　' + formatLength(cut.chord * 2) : '')
      show('mode', cut ? '折航截面' : '近表面')
      show('fo', '外部视场暂停')
      return
    }
    scrim.hidden = true
    const skyIndex = elapsed === duration ? to : from
    const field = fieldAt(id, skyIndex, observer)
    const body = gaze === 4 ? field.light : field.bodies[gaze - 5]
    const h = body.half
    cone =
      zoom === 'fit'
        ? clamp(2 * Math.atan(Math.tan(h) / 0.77), minCone, maxCone)
        : zoom === 'wide'
          ? standardCone
          : fixed
    const mode = sky.draw(field, body, cone, dpr)
    if (guides) {
      const view = lens(body.yaw, body.pitch, cone, pin.clientWidth, pin.clientHeight)
      guideBearing(pin, field, view, nearBearing(course, fraction, bias === 'depart'), dpr)
    }
    root.dataset.sky = mode
    const ghost = body.shadow
    const quality =
      mode === 'symbol'
        ? '天体示意'
        : ghost?.full
          ? '被' + ghost.disc.name + '遮挡'
          : ghost
            ? '天体重叠'
            : '星表视场'
    show('mode', quality)
    show('apparent', '视直径　' + angle(2 * h))
    show(
      'fo',
      '视场 ' + angle(cone) + '　' + (zoom === 'wide' ? '1×' : zoom === 'fix' ? '已锁定' : '自动'),
    )
  }

  function draw(ms) {
    next = 0
    if (!alive || !root.open) return
    if (playing) {
      elapsed = Math.min(
        finishTime,
        elapsed + Math.max(0, ms - lastMs) * 0.001 * Number(speed.value) * slow,
      )
      lastMs = ms
      if (elapsed >= finishTime) {
        playing = false
        mode()
      } else invalidate()
    }
    const t = elapsed / duration
    const { fraction, speed: v, xyz } = coursePhase(course, duration, rate, t, inbound)
    const dpr = s.saver ? 1 : Math.min(2, devicePixelRatio)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (!layer || layer.plot.w !== w || layer.plot.h !== h) {
      full = w >= 510
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      layer = chartLayer(windowed.section, w, h, dpr, full, redraw)
      canvas.dataset.chartWidth = String(w)
      canvas.dataset.chartHeight = String(h)
    }
    const relative = clamp(windowed.position(fraction), 0, 1)
    needle(ctx, layer, relative)
    const at = course.km * fraction
    show('at', km(at))
    show('left', km(course.km - at))
    show('speed', courseSpeed(v))
    show('light', lightTime(course.km - at))
    const close = windowed.part !== 'all'
    const fine = windowed.part === 'pass' && finishTime - start < 0.05
    const precision = (t) => (fine ? passLength(Math.max(0, t)) : t.toFixed(4) + ' s')
    show('elapsed', close ? precision(elapsed - start) : seconds(elapsed))
    show('time', close ? ' / ' + precision(finishTime - start) : ' / ' + seconds(duration))
    show(
      'progress',
      close
        ? formatLength(windowed.part === 'approach' ? course.km - at : at)
        : +(fraction * 100).toFixed(1) + '%',
    )
    get('.cs-drift small').textContent = close ? (windowed.part === 'approach' ? '剩余' : '已飞') : '航程'
    scale.value = String(Math.round(100000 * relative))
    scale.setAttribute('aria-valuetext', km(at) + ' / ' + km(course.km))
    root.dataset.fraction = String(fraction)
    paintSky(xyz, dpr, fraction)
  }
  function selectWindow(part) {
    windowed = part === 'pass' ? passageWindow(course, transits[activeCut]) : flightSegment(course, part)
    start = timeAt(au, duration, rate, windowed.first, inbound)
    finishTime = timeAt(au, duration, rate, windowed.last, inbound)
    slow = part === 'all' ? 1 : Math.min(1, (finishTime - start) / 7.5)
    previewCenter = false
    root.dataset.part = windowed.part
    layer = null
  }
  function dial(part) {
    following = playing = false
    const old = elapsed
    selectWindow(part)
    elapsed = part === 'all' ? old : start
    if (part === 'pass') {
      const cut = transits[activeCut]
      elapsed = timeAt(au, duration, rate, cut.x / course.km, inbound)
      previewCenter = true
      return choose(cut.way, 'cut')
    }
    if (part === 'depart') choose(side(a, from), 'depart')
    else if (part === 'approach') choose(side(a, to), 'arrive')
    else mode()
  }
  function seek(t) {
    previewCenter = false
    following = playing = false
    elapsed = timeAt(au, duration, rate, windowed.station(clamp(t, 0, 1)), inbound)
    mode()
  }
  function choose(i, key) {
    bias = key
    gaze = i
    subject.value = String(gaze)
    mode()
  }
  function play() {
    following = false
    playing = !playing
    if (playing && (previewCenter || elapsed >= finishTime)) elapsed = start
    previewCenter = false
    lastMs = performance.now()
    mode()
  }

  function observe(info) {
    if (!pending) return
    if (!info || info.a.id !== id || info.to !== to || info.from !== from) return stop()
    live = info
    if (!following) return
    const updated = info.aligning ? '校准中' : '本舰折航'
    elapsed = duration * (info.aligning ? 0 : info.phase)
    if (label.textContent !== updated) mode()
    else invalidate()
  }
  function stop() {
    if (!pending) return
    pending = following = false
    mode()
  }
  function finish(r) {
    if (!pending || r.id !== id || r.from !== from || r.to !== to) return
    if (following) elapsed = duration
    done = true
    stop()
  }
  const resize = new ResizeObserver(invalidate)
  function close() {
    if (!alive) return
    alive = false
    resize.disconnect()
    cancelAnimationFrame(next)
    sky.close()
    if (root.open) root.close()
    root.remove()
    onClose()
  }
  function act(k) {
    switch (k) {
      case 'close':
        close()
        return backToDrive?.()
      case 'guides':
        guides = !guides
        return mode()
      case 'pass':
        if (!transits.length) return
        activeCut = windowed.part === 'pass' ? (activeCut + 1) % transits.length : 0
        return dial('pass')
      case 'firstCut':
      case 'middleCut':
      case 'lastCut': {
        const cut = transits[activeCut]
        if (windowed.part !== 'pass' || !cut) return
        const u = k === 'firstCut' ? cut.first : k === 'lastCut' ? cut.last : cut.x / course.km
        return seek(windowed.position(u))
      }
      case 'entire':
        return dial('all')
      case 'enter':
        return dial('approach')
      case 'leave':
        return dial('depart')
      case 'start':
        return seek(0)
      case 'end':
        return seek(1)
      case 'play':
        return play()
      case 'live':
        if (!pending) return
        selectWindow('all')
        playing = false
        following = true
        observe(live)
        return mode()
      case 'depart':
        return choose(side(a, from), k)
      case 'arrive':
        return choose(side(a, to), k)
      case 'closeby': {
        if (windowed.part === 'pass') return act('middleCut')
        const t = course.range(getTarget().point).fraction
        const near = flightSegment(course, t < 0.5 ? 'depart' : 'approach')
        if (t > 0 && t < 1 && t > near.first && t < near.last) selectWindow(near.part)
        else if (t < windowed.first || t > windowed.last) selectWindow('all')
        return seek(windowed.position(t))
      }
      case 'wide':
      case 'fit':
      case 'fix':
        if (k === 'fix') fixed = cone
        zoom = k
        return mode()
      case 'chart': {
        const exit = gateDest(a, to)
        close()
        return panel.open('map', {
          system: id,
          tab: 'orbits',
          way: to,
          anchor: from,
          sheet: exit != null ? 'gates' : wayAt(a, to)[5] ? 'ports' : to < 5 ? 'survey' : 'sights',
          exit,
        })
      }
    }
  }
  scale.addEventListener('input', () => seek(+scale.value / 100000))
  subject.addEventListener('change', () => choose(+subject.value, 'custom'))
  speed.addEventListener('change', () => {
    lastMs = performance.now()
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ahead]')
    if (b) act(b.dataset.ahead)
  })
  root.addEventListener('close', close)
  root.addEventListener('keydown', (ev) => {
    ev.stopPropagation()
    if (ev.key === 'Escape') {
      ev.preventDefault()
      return act('close')
    }
    if (ev.target.matches('select') || ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault()
      return seek(+scale.value / 100000 + (ev.key === 'ArrowRight' ? 1 : -1) * (ev.shiftKey ? 0.1 : 0.01))
    }
    const k = {
      ' ': 'play',
      b: 'pass',
      B: 'pass',
      h: 'guides',
      H: 'guides',
      Home: 'start',
      End: 'end',
    }[ev.key]
    if (k && !ev.repeat) {
      ev.preventDefault()
      act(k)
    }
  })
  selectWindow('all')
  root.showModal()
  if (backToDrive && transits.length) {
    const label = '返回折航电容 [Esc]'
    btn('close').title = label
    btn('close').setAttribute('aria-label', label)
    act('pass')
    btn('middleCut').focus()
  }
  resize.observe(canvas)
  resize.observe(get('.cs-glass'))
  mode()
  return { close, observe, finish, stop }
}
