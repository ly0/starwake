import {sectionPanel,bayStudy} from './docksection.js'
import {baySize} from './stationfit.js'
import { shipModel } from './shipkeys.js'
// Full-screen comparison inside the shipyard. This view never issues
// navigation or fitting commands. All models are from the live catalogue.
import { escapeHTML as esc, icon } from './icons.js'
import { separation, leg, KM_AU } from './astrometry.js'
import { manifest, poses, frame, description, detailFrame } from './loftframe.js'
import { slipView } from './loftview.js'
import { modelBerth } from './yardmeasure.js'
import { harborLabel } from './berthspec.js'
import { wayAt, stars } from './galaxy.js'
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const metres = (km) => Math.round(km * 1000).toLocaleString('en-US') + ' m'
const key = (op, label, shape = '', hint = label, compact = false) =>
  `<button type="button" data-bench="${op}" title="${hint}" aria-label="${label}">${shape ? icon(shape, 16) : ''}${compact ? '' : '<span>' + label + '</span>'}</button>`
const choices = (title, items) =>
  `<optgroup label="${esc(title)}">${items.map(([id, title]) => `<option value="${id}">${esc(title)}</option>`).join('')}</optgroup>`
function template(options) {
  const yardChoices = (prefix, label) => {
    const entries = [...options.yards].filter(([code]) => code.startsWith(prefix))
      .map(([code, row]) => [code, row.name + ' · ' + harborLabel(row)])
    return entries.length ? choices(label, entries) : ''
  }
  const models =
    options.shipGroups.map(([label, ships]) => choices(label, ships)).join('') +
    choices('其他舰型', options.traffic) +
    yardChoices('c', options.star + ' · 已部署设施') +
    yardChoices('y', '城塞、工程坞与精炼厂 · 标准模型') +
    choices(options.star + ' · 空间站', options.ports) +
    choices(options.star + ' · 星门', options.gates)
  const slot = (row) => `<div class="lf-slot" data-row="${row}">
   <span>${row ? 'B' : 'A'}</span>
   <select aria-label="${row ? '对照模型' : '首个模型'}">${models}</select>
   <small></small>
   <div class="lf-extent"><span></span><b></b></div>
   ${key('solo' + row, '单看' + (row ? '下方' : '上方') + '模型', 'expand', '单独查看，保留对照选择', true)}
 </div>`
  return `<header>
   <strong>${icon('ruler', 20)}同尺对照</strong>
   <div class="lf-tabs">
     ${key('one', '单体', '', '只看首个模型')}
     ${key('pair', '双舰', '', '恢复起始两艘舰船')}
     ${key('port', '站门', '', '对照附近的空间站与星门')}
     ${key('yard', '泊位', '', '对照舰船与军团设施')}
   </div>
   <span class="lf-sector">${esc(options.star)}　/　模型对照</span>
   ${key('close', '关闭对照', 'close', '关闭对照 [Esc]', true)}
 </header>
 <div class="lf-info"><b></b><span></span>${key('chart', '轨道图', 'orbit', '在星系内查看所选航标与实际间距')}</div>
 <div class="lf-permit" hidden role="status"><strong></strong><span></span><small></small><button type="button" data-bench="section" hidden aria-pressed="false" title="查看坞口剖面及舰体回转空间">坞口剖面</button></div>
 <section class="lf-glass" aria-label="等比例模型">
   <canvas class="lf-grid" aria-hidden="true"></canvas>
   <canvas class="lf-marks" aria-hidden="true"></canvas>
   ${slot(0)}${slot(1)}
   ${sectionPanel()}
   <output class="lf-loading" aria-live="polite">载入模型…</output>
 </section>
 <div class="lf-foot">
   <span class="lf-scale"><i></i><b></b></span>
   <span class="lf-pose"></span>
   <span class="lf-power"></span>
   <span class="lf-hint">拖动旋转　滚轮缩放　Shift 拖动平移</span>
 </div>
 <footer>
   <div class="lf-poses">
     ${key('side', '舷侧', '', '横向观察 [1]')}
     ${key('bow', '舰艏', '', '朝向艏部 [2]')}
     ${key('stern', '舰尾', '', '朝向尾部 [3]')}
     ${key('plan', '俯视', '', '从上方观察 [4]')}
     ${key('angled', '斜视', '', '斜上方观察 [5]')}
   </div>
   <div class="lf-options">
     ${key('spin', '旋转', 'repeat', '开启或停止旋转 [空格]')}
     ${key('power', '试车', 'energy', '试转推进器，模型预览限定')}
     ${key('marks', '标尺', 'ruler', '显示投影尺度 [G]')}
   </div>
   <div class="lf-zoom">
     ${key('out', '缩小', 'minus', '缩小 [-]', true)}
     ${key('fit', '1.0×', '', '复位 [0]')}
     ${key('in', '放大', 'plus', '放大 [+]', true)}
   </div>
 </footer>`
}
function detailLabel(under, c, lens) {
  const { i, x, y, width, height, ratio, line } = lens
  const color = i ? '#edc681' : '#98e1fc'
  under.fillStyle = '#06111cdb'
  under.fillRect(x, y, width, height)
  c.save()
  c.lineWidth = 1
  c.strokeStyle = color + '68'
  c.fillStyle = color
  c.strokeRect(x + .5, y + .5, width - 1, height - 1)
  c.fillRect(x, y, 2, 16)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.font = width < 170 ? '10px system-ui' : '11px system-ui'
  const text = width < 170 ? '特写 ' : '舰体特写　'
  c.fillText(text + ratio.toLocaleString('en-US') + '×', x + 8, y + 12)
  const cy = Math.floor(y + height * .5) + .5
  c.setLineDash([6, 5])
  c.beginPath()
  c.moveTo(x + width, cy)
  c.lineTo(line, cy)
  c.stroke()
  c.restore()
}
function drawing(ctx, w, h, v) {
  const c = ctx
  c.clearRect(0, 0, w, h)
  c.font = '12px Arial, sans-serif'
  c.lineWidth = 1
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const [i, q] of v.lanes.entries()) {
    const colour = i ? '#edc681' : '#98e1fc'
    const span = q.w * v.k
    const x = Math.round(q.cx - span / 2) + 0.5,
      r = Math.round(q.cx + span / 2) + 0.5
    const base = Math.floor(q.base + v.foot * 0.46) + 0.5
    const label = metres(q.w)
    const padding = c.measureText(label).width * 0.5 + 10
    const l = clamp(x, 8, w - 8),
      end = clamp(r, 8, w - 8)
    const mid = clamp(q.cx, padding, w - padding)
    const offset = span < 2 * padding + 22 && mid + span * 0.5 + 2 * padding + 6 < w - 4
    c.beginPath()
    c.moveTo(l, base)
    if (offset) c.lineTo(end + 10, base)
    else {
      c.lineTo(Math.max(l, mid - padding), base)
      c.moveTo(Math.min(end, mid + padding), base)
      c.lineTo(end, base)
    }
    c.strokeStyle = colour + '88'
    c.stroke()
    c.strokeStyle = colour
    c.beginPath()
    if (x >= 7) {
      c.moveTo(x, base - 4)
      c.lineTo(x, base + 4)
    }
    if (r <= w - 7) {
      c.moveTo(r, base - 4)
      c.lineTo(r, base + 4)
    }
    c.stroke()
    c.fillStyle = colour
    c.fillText(label, offset ? end + 10 + padding : mid, base)
    // Leave very small ships at true scale. Draw brackets around the
    // position instead of replacing the ship with a larger silhouette.
    if (span < 30 && q.h * v.k < 24 && q.cy >= q.high && q.cy <= q.base) {
      const dx = Math.min(24, 10 + span * 0.5)
      const dy = Math.min(15, q.room / 2 - 2)
      c.beginPath()
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const x = q.cx + dx * sx, y = q.cy + dy * sy
        c.moveTo(x - 5 * sx, y)
        c.lineTo(x, y)
        c.lineTo(x, y - 4 * sy)
      }
      c.strokeStyle = colour + 'af'
      c.stroke()
    }
    if (!v.tight) {
      c.strokeStyle = colour + '48'
      c.setLineDash([2, 4])
      c.beginPath()
      for (const j of [x, r]) {
        c.moveTo(j, base - 7)
        c.lineTo(j, q.high + 3)
      }
      c.stroke()
      c.setLineDash([])
    }
  }
}
function grid(c, w, h, v) {
  c.clearRect(0, 0, w, h)
  const step = v.tick * v.k * 0.5
  c.beginPath()
  for (let j = 0; j < v.lanes.length; j++) {
    const a = v.lanes[j]
    for (let x = (w * 0.5) % step; x < w; x += step) {
      const k = Math.round(x) + 0.5
      c.moveTo(k, a.top)
      c.lineTo(k, a.base + v.foot)
    }
    for (let y = a.high + ((a.room * 0.5) % step); y < a.base; y += step) {
      c.moveTo(0, Math.floor(y) + 0.5)
      c.lineTo(w, Math.floor(y) + 0.5)
    }
  }
  c.strokeStyle = '#a1cfeb0c'
  c.stroke()
  c.beginPath()
  for (const lane of v.lanes) {
    const y = Math.round(lane.centerY) + 0.5
    c.moveTo(0, y)
    c.lineTo(w, y)
    c.moveTo(Math.floor(w / 2) + 0.5, lane.top)
    c.lineTo(Math.floor(w / 2) + 0.5, lane.base)
  }
  c.strokeStyle = '#abdaee30'
  c.setLineDash([12, 4, 2, 4])
  c.stroke()
  c.setLineDash([])
}

export function openLoft(preview, game, source, restore) {
  const { id, orbit } = game.scene.sector
  const catalog = game.catalog
  const options = manifest(catalog, id, wayAt(stars[id], orbit) ? orbit : 0, game.brief?.citadels)
  const own = shipModel(game.self.class || 0)
  const pair = ['s' + source.id, 's' + (source.id !== own ? own : source.id === 7 ? 0 : 7)]
  let saved = pair
  const dialog = document.createElement('dialog')
  dialog.className = 'loft'
  dialog.setAttribute('aria-label', '舰船与设施同尺对照')
  dialog.innerHTML = template(options)
  const get = (q) => dialog.querySelector(q)
  const bench = (name) => get('[data-bench="' + name + '"]')
  const view = slipView(preview.renderer, game, source)
  const paper = get('.lf-glass'),
    rows = [...dialog.querySelectorAll('.lf-slot')]
  const metal = preview.renderer.domElement
  const caption = get('.lf-loading')
  const ink = get('.lf-marks').getContext('2d'),
    lines = get('.lf-grid').getContext('2d')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const study=bayStudy(dialog,game,view,ink,lines,reduced)
  let w = 1,
    h = 1,
    animation,
    wip,
    dead = false,
    waiting = true
  let pose = 'side',
    yaw = 0,
    pitch = 0,
    zoom = 1,
    spin = false,
    marks = true,
    drive = false
  let xShift = 0,
    yShift = [0, 0],
    placements,
    power = 0,
    last = 0,
    serial = 0
  let planes = [],
    codes = [],
    dirty = true,
    pendingView = false
  const touches = new Map()
  const press = (k, active) => bench(k).setAttribute('aria-pressed', String(active))
  const maxZoom = () => planes.some(q => q.site?.yard) ? 96 : 6
  function facility(ship) {
    if (options.yards.has(source.compare)) return source.compare
    const reference = description(ship, id, catalog)
    const live = [...options.yards.keys()].filter(code => code[0] === 'c')
    const moored = 'c' + game.self.citadel
    if (live.includes(moored)) live.unshift(live.splice(live.indexOf(moored), 1)[0])
    for (const code of live) {
      const quay = description(code, id, catalog, options.yards)
      if (modelBerth(reference, quay.site, game)?.[0] === 'yes') return code
    }
    return 'y5334'
  }
  function controls() {
    for (const [id] of Object.entries(poses)) press(id, id === pose && !spin)
    press('one', codes.length === 1)
    press('pair', codes.length === 2 && planes.every((q) => !q.site))
    const yard = planes.some(q => q.site?.yard)
    press('port', codes.length === 2 && !yard && planes.every((q) => q.site))
    press('yard', codes.length === 2 && yard)
    press('power', drive)
    press('spin', spin)
    press('marks', marks)
    bench('power').disabled = planes.every((q) => q.site)
    bench('out').disabled = zoom <= 1
    bench('in').disabled = zoom >= maxZoom()
    bench('fit').textContent = zoom.toFixed(1) + '×'
    paper.classList.toggle('magnified', zoom > 1)
    dialog.dataset.pose = spin ? 'spin' : pose
    const hasSite = planes.some((q) => q.site)
    for (const [id, name] of [
      ['side', hasSite ? '正向' : '舷侧'],
      ['bow', hasSite ? '左向' : '舰艏'],
      ['stern', hasSite ? '右向' : '舰尾'],
    ]) {
      const b = bench(id)
      b.querySelector('span').textContent = name
      b.title = name
      b.setAttribute('aria-label', name)
    }
    dirty = true
  }
  function headings() {
    const solo = codes.length === 1
    const first = bench('solo0')
    first.innerHTML = icon(solo ? 'reset' : 'expand', 16)
    first.title = solo ? '返回上次的双栏对照' : '单独查看，保留对照选择'
    first.setAttribute('aria-label', solo ? '返回对照' : '单看上方模型')
    const a = planes[0],
      b = planes[1]
    const lead = get('.lf-info b'),
      extra = get('.lf-info span')
    const hasYard = planes.some((q) => q.site?.yard)
    const permit = get('.lf-permit')
    permit.hidden = true
    delete dialog.dataset.berth
    bench('chart').hidden = !planes.some((q) => q.site && !q.site.yard) || !source.chart
    lead.removeAttribute('title')
    if (!b) {
      lead.textContent = a.name + '　·　' + (a.site ? '最大跨度 ' : '全长 ') + metres(a.span)
      extra.textContent = a.site
        ? a.site.hostLabel + ' ' + a.site.note
        : '正交投影　·　下方标线为当前视角投影宽度'
    } else if (a.site && b.site && hasYard) {
      lead.textContent = '最大跨度　B / A　' + (b.span / a.span).toFixed(2) + ' 倍'
      extra.textContent = '模型同尺对照　·　非实际间距'
    } else if (a.site && b.site) {
      const au = leg(id, a.index, b.index).au
      const km = Math.round(au * KM_AU)
      lead.textContent =
        '航标间距　' +
        (au < 0.01 ? separation(au) : separation(au) + '　·　' + km.toLocaleString('en-US') + ' km')
      extra.textContent = '模型分栏等比显示　·　非实际位置'
      lead.title = '星系内三维直距'
    } else if (a.site || b.site) {
      const [base, ship] = a.site ? [a, b] : [b, a]
      lead.textContent = '最大跨度　≈　' + (base.span / ship.span).toLocaleString('en-US', {maximumFractionDigits:2,minimumFractionDigits:2}) + ' 倍舰长'
      extra.textContent = base.site.yard ? base.label + '　·　外缘半径 ' + metres(base.site.e.rimM / 1000) :
        '模型分栏等比显示　·　非实际位置'
      const ruling = modelBerth(ship, base.site, game)
      if (ruling) {
        const [state, title, note] = ruling
        permit.hidden = false
        dialog.dataset.berth = state
        permit.querySelector('strong').textContent = title
        permit.querySelector('span').textContent = note
        permit.querySelector('small').textContent = '正交投影　/　共用标尺'
      }
    } else {
      const ratio = b.span / a.span
      lead.textContent =
        '舰长比　' + (ratio >= 1 ? '1　∶　' + ratio.toFixed(2) : (1 / ratio).toFixed(2) + '　∶　1')
      extra.textContent = '全长相差 ' + metres(Math.abs(a.span - b.span)) + '　·　等比例正交投影'
    }
    study.select(planes)
    if(!bench('section').hidden)extra.textContent=baySize
    dialog.dataset.mode = b ? (a.site && b.site ? 'sites' : a.site || b.site ? 'mixed' : 'ships') : 'one'
    for (let i = 0; i < rows.length; i++) {
      const item = planes[i],
        row = rows[i]
      row.hidden = !item
      if (!item) continue
      row.querySelector('select').value = item.code
      row.querySelector('select').title = item.name + ' · ' + item.label
      row.querySelector('small').textContent = item.part + '　/　' + item.label
      row.querySelector('.lf-extent span').textContent = item.site ? '最大跨度' : '全长'
      row.querySelector('.lf-extent span').dataset.short = item.site ? '跨度' : '全长'
      row.querySelector('.lf-extent b').textContent = metres(item.span)
    }
  }
  function center() {
    zoom = 1
    xShift = 0
    yShift = [0, 0]
  }
  function change(list) {
    if (dead) return
    study.close()
    const token = ++serial
    if (list.length === 2) saved = list
    codes = list
    planes = list.map((q) => description(q, id, catalog, options.yards))
    waiting = true
    drive = spin = false
    wip = null
    touches.clear()
    delete dialog.dataset.transition
    power = 0
    dialog.removeAttribute('data-ready')
    caption.hidden = false
    caption.textContent = '载入模型…'
    metal.style.opacity = '0'
    center()
    controls()
    headings()
    if (pose === 'free') {
      pose = 'side'
      yaw = pitch = 0
      controls()
    } else [yaw, pitch] = poses[pose]
    lines.clearRect(0, 0, w, h)
    ink.clearRect(0, 0, w, h)
    for (let i = 0; i < planes.length; i++) rows[i].style.top = (i * h) / planes.length + 'px'
    Promise.resolve()
      .then(() => !dead && serial === token && view.select(planes))
      .then((ok) => {
        if (dead || serial !== token) return
        if (!ok) throw Error('网格未就绪')
        caption.hidden = true
        waiting = false
        dirty = true
        pendingView = true
      })
      .catch(() => {
        if (dead || serial !== token) return
        caption.textContent = '三维模型尚未就绪，请重新选择'
      })
  }
  function measure() {
    placements = frame(w, h, planes, yaw, pitch, zoom, xShift, yShift)
    const s = placements
    for (let i = 0; i < planes.length; i++) {
      const row = rows[i]
      const lane = s.lanes[i]
      row.style.top = Math.round(lane.top) + 'px'
      row.style.height = s.header + 'px'
      row.dataset.width = lane.w.toFixed(8)
    }
    if (marks) {
      drawing(ink, w, h, s)
      grid(lines, w, h, s)
      s.detail = detailFrame(w, s, planes)
      if (s.detail) detailLabel(lines, ink, s.detail)
    } else {
      lines.clearRect(0, 0, w, h)
      ink.clearRect(0, 0, w, h)
    }
    if (s.detail) dialog.dataset.detailGain = s.detail.ratio
    else delete dialog.dataset.detailGain
    const tick = get('.lf-scale')
    tick.querySelector('i').style.width = s.tick * s.k + 'px'
    tick.querySelector('b').textContent = metres(s.tick)
    get('.lf-pose').textContent = marks ? '标线为投影宽度' : '正交投影'
    dialog.dataset.pxKm = s.k.toFixed(4)
    dialog.dataset.bounds = w + 'x' + h
  }
  function render(ms) {
    if (dead) return
    animation = requestAnimationFrame(render)
    if (waiting || !paper.isConnected) return
    const busy = study.playing || spin || wip || drive || power > 0.004
    if (!dirty && ms - last < (busy ? 30 : 90)) return
    const dt = Math.min(0.09, (ms - last) * 0.001)
    last = ms
    if(study.active) {
      study.draw(w,h,ms,dt)
      dirty=false
      return
    }
    if (spin) {
      yaw = (yaw + dt * 0.39) % (Math.PI * 2)
      dirty = true
    }
    if (wip) {
      const f = 1 - Math.pow(1 - clamp((ms - wip.stamp) / 388, 0, 1), 3)
      yaw = wip.a + wip.dy * f
      pitch = wip.b + wip.dp * f
      if (f >= 1) {
        ;[yaw, pitch] = poses[pose]
        wip = null
        delete dialog.dataset.transition
      }
      dirty = true
    }
    if (dirty) {
      measure()
      dirty = false
    }
    power += ((drive ? 0.82 : 0) - power) * (1 - Math.exp(-dt * 4.1))
    if (power < 0.003 && !drive) power = 0
    get('.lf-power').textContent = power > 0.004 ? '模拟推力 ' + Math.round(power * 100) + '%' : ''
    view.draw(planes, placements, yaw, pitch, power, ms / 1000)
    if (pendingView) {
      metal.style.opacity = '1'
      dialog.dataset.ready = codes.join(' ')
      pendingView = false
      if (source.section && serial === 1 && !bench('section').hidden) {
        command('section')
        if (source.section === 'axis') study.op('axis')
      }
    }
  }
  function resize() {
    w = Math.max(1, paper.clientWidth)
    h = Math.max(1, paper.clientHeight)
    view.resize(w, h)
    const d = Math.min(2, devicePixelRatio || 1)
    for (const c of [ink, lines]) {
      c.canvas.width = w * d
      c.canvas.height = h * d
      c.setTransform(d, 0, 0, d, 0, 0)
    }
    xShift = 0
    yShift = [0, 0]
    if (!waiting&&!study.active) measure()
    else for (let i = 0; i < planes.length; i++) rows[i].style.top = (i * h) / planes.length + 'px'
    dirty = true
  }
  function cancelTurn() {
    wip = null
    spin = false
    delete dialog.dataset.transition
  }
  function magnify(next, x = w / 2, y = h / 2) {
    const before = zoom
    zoom = clamp(next, 1, maxZoom())
    const q = zoom / before
    if (zoom === 1) center()
    else {
      xShift = clamp(xShift * q + (x - w * 0.5) * (1 - q), -w * (zoom - 1) * 0.5, w * (zoom - 1) * 0.5)
      yShift = placements.lanes.map((row, i) => {
        const delta = y > row.top && y < row.base ? (y - row.centerY) * (1 - q) : 0
        return clamp(yShift[i] * q + delta, -row.room * (zoom - 1) * 0.5, row.room * (zoom - 1) * 0.5)
      })
    }
    controls()
  }
  function command(op) {
    if (op === 'close') return close()
    if (op === 'section' && !waiting) {
      touches.clear()
      cancelTurn()
      drive=false
      power=0
      if(study.active)study.close()
      else study.open()
      controls()
      dirty=true
      return
    }
    if(study.active)study.close()
    if (op === 'chart') {
      const list = planes.map((p) => p.site).filter(site => site && !site.yard)
      const site = list.at(-1)
      if (!site || !source.chart) return
      const anchor = list.length === 2 && list[0].way !== site.way ? list[0].way : null
      close()
      return source.chart({
        tab: 'orbits',
        system: id,
        way: site.way,
        sheet: site.gate ? 'gates' : 'ports',
        exit: site.dest,
        anchor,
        line: null,
      })
    }
    if (op === 'port') return change(options.sample)
    if (op === 'yard') {
      const ship = planes.find(q => !q.site)?.code || pair[0]
      return change([ship, facility(ship)])
    }
    if (op === 'solo0' || op === 'solo1')
      return change(codes.length === 1 ? saved : [codes[Number(op.at(-1))]])
    if (op === 'one') return change([codes[0]])
    if (op === 'pair') return change(pair)
    if (waiting) return
    if (op === 'out' || op === 'in') return magnify(zoom * (op === 'out' ? 0.8 : 1.25))
    if (op === 'spin') {
      const start = !spin
      cancelTurn()
      spin = start
      pose = 'free'
    }
    if (op === 'marks') marks = !marks
    if (op === 'power' && !bench('power').disabled) drive = !drive
    if (op === 'fit') {
      op = 'side'
      center()
    }
    if (poses[op]) {
      cancelTurn()
      pose = op
      const [a, b] = poses[op]
      if (reduced.matches) {
        yaw = a
        pitch = b
      } else {
        wip = {
          a: yaw,
          b: pitch,
          dy: Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)),
          dp: b - pitch,
          stamp: performance.now(),
        }
        dialog.dataset.transition = op
      }
    }
    controls()
  }

  const listen = new AbortController()
  const observe = new ResizeObserver(resize)
  const on = (el, event, handler, extra = {}) =>
    el.addEventListener(event, handler, { ...extra, signal: listen.signal })
  function pointer(e) {
    const p = paper.getBoundingClientRect()
    return { x: e.clientX - p.left, y: e.clientY - p.top }
  }
  function shift(dx, dy, y) {
    xShift = clamp(xShift + dx, -w * (zoom - 1) * 0.5, w * (zoom - 1) * 0.5)
    for (let i = 0; i < placements.lanes.length; i++) {
      const row = placements.lanes[i]
      if (y >= row.top && y < row.base)
        yShift[i] = clamp(yShift[i] + dy, -row.room * (zoom - 1) * 0.5, row.room * (zoom - 1) * 0.5)
    }
    dirty = true
  }
  function turn(dx, dy) {
    cancelTurn()
    pose = 'free'
    yaw += dx * 0.008
    pitch = clamp(pitch + dy * 0.008, -Math.PI * 0.5, Math.PI * 0.5)
    controls()
  }
  function spread() {
    const [a, b] = touches.values()
    return {
      x: 0.5 * (a.x + b.x),
      y: 0.5 * (a.y + b.y),
      r: Math.max(6, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  on(paper, 'pointerdown', (e) => {
    if (study.active || waiting || !placements || e.target.closest('.lf-slot') || e.button > 0) return
    e.preventDefault()
    paper.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, pointer(e))
  })
  on(paper, 'pointermove', (e) => {
    const a = touches.get(e.pointerId)
    if (!a || waiting) return
    const b = pointer(e)
    const previous = touches.size > 1 ? spread() : null
    touches.set(e.pointerId, b)
    if (previous) {
      const next = spread()
      magnify((zoom * next.r) / previous.r, next.x, next.y)
      shift(next.x - previous.x, next.y - previous.y, next.y)
    } else if (e.shiftKey) shift(b.x - a.x, b.y - a.y, a.y)
    else turn(b.x - a.x, b.y - a.y)
  })
  for (const ev of ['lostpointercapture', 'pointercancel', 'pointerup'])
    on(paper, ev, (e) => touches.delete(e.pointerId))
  on(paper, 'dblclick', (e) => {
    if (!e.target.closest('.lf-slot')) command('fit')
  })
  on(
    paper,
    'wheel',
    (e) => {
      if (study.active || waiting || !placements || e.target.closest('.lf-slot')) return
      e.preventDefault()
      const a = pointer(e)
      magnify(zoom * Math.exp(-e.deltaY * 0.0013), a.x, a.y)
    },
    { passive: false },
  )
  on(dialog, 'click', (e) => {
    const k = e.target.closest('[data-bench]')
    if (k && !k.disabled) command(k.dataset.bench)
  })
  on(dialog, 'change', (e) => {
    if (!e.target.matches('select')) return
    const list = [...codes]
    list[+e.target.closest('.lf-slot').dataset.row] = e.target.value
    change(list)
  })
  on(dialog, 'keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      if(study.active)return command('section')
      return close()
    }
    if(study.active){
      if(e.code==='Space'&&!e.target.matches('button,input')){e.preventDefault();study.op('play')}
      if(e.code==='Digit1'||e.code==='Digit2'){e.preventDefault();study.op(e.code==='Digit1'?'long':'axis')}
      return
    }
    if (e.target.matches('select') || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.code === 'Space' && e.target.matches('button')) return
    const op = {
      Digit1: 'side',
      Digit2: 'bow',
      Digit3: 'stern',
      Digit4: 'plan',
      Digit5: 'angled',
      KeyG: 'marks',
      Digit0: 'fit',
      Space: 'spin',
      Equal: 'in',
      Minus: 'out',
    }[e.code]
    const delta = { ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0] }[e.key]
    if (!op && !delta) return
    e.preventDefault()
    if (delta) return turn(...delta)
    command(op)
  })
  function close() {
    if (dead) return
    dead = true
    observe.disconnect()
    listen.abort()
    cancelAnimationFrame(animation)
    metal.style.removeProperty('opacity')
    metal.classList.remove('lf-surface')
    view.dispose()
    if (dialog.open) dialog.close()
    dialog.remove()
    restore()
  }
  on(dialog, 'cancel', (e) => {
    e.preventDefault()
    close()
  })
  on(dialog, 'close', close)
  on(dialog, 'contextmenu', (e) => e.preventDefault())
  document.body.append(dialog)
  metal.classList.add('lf-surface')
  paper.insertBefore(metal, ink.canvas)
  dialog.showModal()
  observe.observe(paper)
  resize()
  change(source.compare ? [pair[0], source.compare] : pair)
  bench('close').focus({ preventScroll: true })
  animation = requestAnimationFrame(render)
  return close
}
