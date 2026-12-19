// Inspection is a preview inside fitting. It cannot send commands, spend
// credits or change the live installation. Only the explicit return button
// can pass a choice back into the local fitting editor.
import { icon, num, escapeHTML as esc } from './icons.js'
import { device, pads, items } from './ui.js'
import { hardware, purpose, contrast, sweep } from './partguide.js'
import { mobileParts } from './drivecard.js'
import { rangeLabel } from './propulsion.js'
import { componentStage } from './driveglass.js'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const button = (id, text, image = '', hint = text) =>
  `<button type="button" data-dv="${id}" title="${esc(hint)}" aria-label="${esc(hint)}">${image ? icon(image, 16) : ''}${text ? ' <span>' + text + '</span>' : ''}</button>`
function markup(s, source) {
  const hull = s.catalog.hulls[source.hull]
  return `<header class="dv-head">
  <div>${icon('tune', 21)}<b>设备剖视</b></div>
  <span>${icon('ship', 17)} ${esc(hull.name)} <i>·</i> ${hull.family}</span>
  <em>模拟装配</em>
  <div class="dv-nav">${button('model', '结构')}${button('stats', '性能')}</div>
  ${button('quit', '返回', 'close', '返回装配　Esc')}
 </header>
 <aside class="dv-list" aria-label="选择设备">
  <h3>动力与惯性 <span>06</span></h3>
  ${mobileParts
    .map((id) => {
      const part = s.catalog.modules[id]
      return `<button type="button" title="${part.name}" data-unit="${id}" aria-label="${part.name}">${device(id, part.name)}
     <div><b data-compact="${{ 3: '推进环', 5: '装甲', 17: '调节鳍', 18: '骨架', 19: '增压器', 20: '整流翼' }[id]}">${part.name}</b><div>${part.family} <i>·</i> ${part.power} MW</div></div>
     ${source.slots.includes(id) ? '<em>在槽</em>' : ''}</button>`
    })
    .join('')}
 </aside>
 <section class="dv-model" aria-label="设备模型">
   <div class="dv-top"><div><small class="dv-index"></small><h2></h2></div>
   <div class="dv-nav dv-modes">${button('gather', '整件')}${button('apart', '分解')}</div></div>
   <div class="dv-room">
    <div class="dv-shade"></div><div class="dv-guide"></div>
    <div class="dv-pane"><img hidden alt="" draggable="false"><canvas class="dv-ink" aria-hidden="true"></canvas></div>
    <div class="dv-tags"></div><small class="dv-busy" role="status">正在读取三维图样</small>
   </div>
   <div class="dv-tools">
    <div class="dv-nav">${button('rotate', '环视', 'repeat', '自动环视')}${button('motion', '', 'pause', '暂停机构　P')}${button('reset', '', 'reset', '还原视角')}
    ${button('out', '', 'minus', '缩小')}${button('in', '', 'plus', '放大')}</div>
    <label>分解<input type="range" aria-label="分解程度" class="dv-split" min="0" max="100" step="1"><output></output></label>
    <small class="dv-flat">静态视图</small>
    ${button('solo', '单独查看', 'focus')}
   </div>
   <div class="dv-cuts" aria-label="分件目录"></div>
   <div class="dv-note"><span>${icon('info', 16)}</span><p></p></div>
 </section>
 <section class="dv-read" aria-label="试算装入效果">
   <div class="dv-flow">
     <h3>六秒推力试验 <span>5 Hz</span></h3>
     <div class="dv-nav">${button('cold', '常规起步')}${button('hot', '六秒增压')}</div>
     <div class="dv-watch"><div><small>试装航速</small><b></b></div><div><small>航行距离</small><b></b></div></div>
     <div class="dv-plot"><canvas aria-label="空槽与试装的速度曲线"></canvas></div>
     <div class="dv-ctrl">${button('play', '', 'resumeDisc', '播放试验')}
       <input class="dv-time" type="range" min="0" step="1" aria-label="试验时间"><output></output>
     </div>
     <p class="dv-time-note"></p>
     <div class="dv-values"></div>
     <div class="dv-rating"></div>
   </div>
 </section>
 <footer class="dv-foot">
   <div>${icon('study', 18)}<span></span></div>
   ${button('use', '带回试装', 'left', '带回试装，不购买或安装')}
 </footer>`
}

const seconds = (x) => x.toFixed(1) + ' s'
function comparison(a, b, left, right, hot) {
  const caution = `<div class="dv-line dv-headings"><span>相同舰船与技能</span><span>空槽</span><span>试装</span></div>`
  const row = (key, title, x, y, scale, good = 1) => {
    const p = scale(x),
      q = scale(y)
    const cls = p !== q ? ((y - x) * good > 0 ? 'dv-plus' : 'dv-minus') : ''
    return `<div class="dv-line" data-prop="${key}"><span>${title}</span><span>${p}</span><span class="${cls}">${q}</span></div>`
  }
  const drive = a.drive,
    fit = b.drive
  const speed = (v) => num(Math.round(v))
  const fixed = (v) => v.toFixed(3)
  const tonnes = (v) => num(v / 1e3)
  return (
    caution +
    [
      row('speed', '第 6 秒 · m/s', left.edge, right.edge, speed),
      row('coast', '收油后滑行', left.coast.metres, right.coast.metres, rangeLabel, -1),
      row('time', '收油至停船', left.coast.time, right.coast.time, seconds, -1),
      row('launch', '常规至 75%', left.gain, right.gain, seconds, -1),
      row('cruise', '常规极速 · m/s', drive.cruise, fit.cruise, speed),
      row('response', '响应时间 · s', left.k, right.k, fixed, -1),
      row(
        'weight',
        (hot ? '增压' : '常规') + '质量 · t',
        hot ? drive.hotMass : drive.mass,
        hot ? fit.hotMass : fit.mass,
        tonnes,
        -1,
      ),
      row('agility', '惯性系数', drive.inertia, fit.inertia, fixed, -1),
      row('cell', '增压电耗', drive.cost, fit.cost, num, -1),
      row('hull', '舰体强度', a.armor, b.armor, num),
      row('bay', '货舱 · m³', a.hold, b.hold, num),
      row('power', '功率 · MW', a.draw, b.draw, num, -1),
    ].join('')
  )
}

function painter(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const d = Math.min(2, devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  const c = canvas.getContext('2d')
  c.setTransform(d, 0, 0, d, 0, 0)
  c.clearRect(0, 0, w, h)
  return { c, w, h }
}
function graph(canvas, a, b, at, total) {
  const state = painter(canvas)
  if (!state) return
  const { c, w, h } = state
  const band = Math.ceil(Math.max(a.edge, b.edge) / 500) * 500
  const x = (t) => 6 + ((w - 13) * t) / total
  const y = (v) => h - 23 - (v * (h - 47)) / band
  c.lineWidth = 1
  c.strokeStyle = 'rgba(164,208,244,.115)'
  c.beginPath()
  for (let i = 0; i <= 4; i++) {
    c.moveTo(x(0), y(band * i * 0.25))
    c.lineTo(x(total), y(band * i * 0.25))
  }
  for (let t = 0; t < total; t += 20) {
    c.moveTo(x(t), y(0))
    c.lineTo(x(t), y(band))
  }
  c.stroke()
  const bg = c.createLinearGradient(0, y(band), 0, y(0))
  bg.addColorStop(0, 'rgba(252,188,99,.207)')
  bg.addColorStop(1, 'rgba(252,188,99,.02)')
  c.fillStyle = bg
  c.beginPath()
  c.moveTo(x(0), y(0))
  for (let i = 0; i < b.ticks; i++) c.lineTo(x(i), y(b.samples[i].v))
  c.lineTo(x(b.ticks), y(0))
  c.fill()
  c.textAlign = 'left'
  c.font = '11px system-ui,sans-serif'
  c.fillStyle = '#acbdcc'
  c.fillText(num(band) + ' m/s', 6, 13)
  c.fillText('0', 5, h - 5)
  c.textAlign = 'right'
  c.fillText(seconds(total / 5), w - 5, h - 5)
  c.fillStyle = '#f4ca96'
  c.textAlign = 'center'
  c.fillText('收油', Math.max(x(30), 25), h - 5)
  c.setLineDash([3, 3])
  c.strokeStyle = '#ecc48499'
  c.beginPath()
  c.moveTo(x(30), y(band))
  c.lineTo(x(30), y(0))
  c.stroke()
  for (const [q, paint] of [
    [a, '#9ee0fa'],
    [b, '#ffc788'],
  ]) {
    c.beginPath()
    c.lineWidth = q === a ? 2.9 : 1.57
    c.strokeStyle = c.fillStyle = paint
    q.samples.forEach(({ v }, i) => c.lineTo(x(i), y(v)))
    c.lineTo(x(total), y(0))
    c.stroke()
    c.setLineDash([])
    c.beginPath()
    c.arc(x(at), y(q.samples[Math.min(at, q.ticks)].v), q === a ? 4 : 2.8, 0, 2 * Math.PI)
    c.fill()
  }
  c.strokeStyle = '#c9f1ff88'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x(at), y(band) - 4)
  c.lineTo(x(at), y(0) + 3)
  c.stroke()
}
function annotations(canvas, tags, ranges, index, id) {
  const state = painter(canvas)
  if (!state || !ranges.length) return
  const { w, h, c } = state
  const across = [3, 18, 19, 20].includes(id)
  const nodes = [...tags.children]
  c.strokeStyle = 'rgba(130,208,244,.59)'
  c.lineWidth = 1
  const ordered = ranges.map((q, i) => ({ ...q, i })).sort((a, b) => (across ? a.x - b.x : a.y - b.y))
  for (let rank = 0; rank < ordered.length; rank++) {
    const a = ordered[rank]
    const { i, x, y } = a
    const edge = across ? w : h
    const tight = edge < ordered.length * 78
    const spread = tight ? 0.84 : 0.4
    const at = clamp(
      (across ? x : y) * (1 - spread) + ((edge * (rank + 0.5)) / ordered.length) * spread,
      17,
      edge - 17,
    )
    const side = across || tight ? rank % 2 === 0 : x > w * 0.64
    const X = across ? at : side ? clamp(a.left - 52, 20, w * 0.22) : clamp(a.right + 52, w * 0.785, w - 20)
    const Y = across ? (side ? clamp(a.top - 45, 17, h * 0.23) : clamp(a.bottom + 45, h * 0.764, h - 17)) : at
    const ok = a.bottom > 0 && a.top < h && a.right > 0 && a.left < w
    nodes[i].hidden = !ok
    if (!ok) continue
    nodes[i].style.transform = `translate(${Math.round(X) - 14}px,${Math.round(Y) - 14}px)`
    const endX = across ? clamp(x, 0, w) : side ? a.left + (x - a.left) * 0.37 : a.right - (a.right - x) * 0.37
    const endY = across ? (side ? a.top + (y - a.top) * 0.35 : a.bottom - (a.bottom - y) * 0.35) : y
    c.strokeStyle = index === i ? '#f8c17b' : 'rgba(155,209,237,.72)'
    c.beginPath()
    c.moveTo(X, Y)
    if (across) c.lineTo(X, (endY + Y) * 0.5)
    else c.lineTo((X + endX) * 0.5, Y)
    c.lineTo(endX, endY)
    c.stroke()
    c.beginPath()
    c.fillStyle = c.strokeStyle
    c.arc(endX, endY, 2.15, 0, Math.PI * 2)
    c.fill()
  }
}

export function openCutaway(renderer, s, source, restore) {
  let manualPulse
  const pilot = s.id
  const modal = document.createElement('dialog')
  modal.className = 'cutaway'
  modal.setAttribute('aria-label', '设备剖视与加速试验')
  modal.dataset.tab = 'model'
  modal.innerHTML = markup(s, source)
  const get = (q) => modal.querySelector(q)
  const all = (q) => [...modal.querySelectorAll(q)]
  const key = (name) => get(`[data-dv="${name}"]`)
  const pressed = (el, yes) => el.setAttribute('aria-pressed', String(!!yes))
  const pane = get('.dv-pane'),
    ink = get('.dv-ink'),
    tags = get('.dv-tags'),
    poster = get('.dv-pane img')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const chart = get('.dv-plot canvas'),
    tick = get('.dv-time'),
    slider = get('.dv-split')
  const metal = renderer?.domElement
  const model = renderer && componentStage(renderer)
  const ctl = new AbortController()
  let network,
    frame,
    last = 0,
    alive = true,
    working = true,
    moving = true,
    dirty = true
  let id = source.id,
    side,
    base,
    fitted,
    hot = id === 19,
    stop = 0,
    at = 30,
    run = false,
    lastTick = -1
  let mode = 0,
    apart = 0,
    yaw = 0,
    pitch = 0,
    zoom = 1,
    turn = !reduce.matches,
    paused = reduce.matches,
    t = 0
  let index = -1,
    solo = false,
    packet,
    cache,
    held = 0
  const on = (obj, name, fn, options = {}) => obj.addEventListener(name, fn, { ...options, signal: ctl.signal })
  function read() {
    const n = Math.min(fitted.ticks, at)
    const { v, metres } = fitted.samples[n]
    const [speed, range] = all('.dv-watch b')
    speed.textContent = num(Math.round(v)) + ' m/s'
    range.textContent = rangeLabel(metres)
    tick.value = at
    get('.dv-ctrl output').textContent = seconds(at / 5)
    const note = get('.dv-time-note')
    note.textContent =
      (at < 30
        ? hot
          ? '增压起步'
          : '全推力起步'
        : at === 30
          ? '收油'
          : at >= fitted.ticks
            ? '已停船'
            : '无推力滑行') +
      '　·　' +
      (hot
        ? '单次耗电 ' + side.after.drive.cost
        : at < 30
          ? '第 6 秒收油'
          : '余程 ' + rangeLabel(Math.max(0, fitted.atCut + fitted.coast.metres - metres)))
    tick.setAttribute('aria-valuetext', seconds(at / 5) + '，' + speed.textContent)
    graph(chart, base, fitted, at, stop)
    dirty = true
  }
  function play(enabled) {
    run = enabled
    lastTick = -1
    key('play').innerHTML = icon(enabled ? 'pause' : 'resumeDisc', 16)
    key('play').title = enabled ? '暂停试验' : '播放试验'
    key('play').setAttribute('aria-label', key('play').title)
    if (run && at >= stop) {
      at = 0
      read()
    }
  }
  function recalc() {
    const { before, after, at: slot, old } = side
    base = sweep(before.drive, hot)
    fitted = sweep(after.drive, hot)
    stop = Math.max(base.ticks, fitted.ticks)
    at = 30
    tick.max = stop
    play(false)
    pressed(key('hot'), hot)
    pressed(key('cold'), !hot)
    get('.dv-values').innerHTML = comparison(before, after, base, fitted, hot)
    const m = s.catalog.modules[id]
    const message =
      after.draw > after.power
        ? '超过供电上限 ' + num(after.draw - after.power) + ' MW'
        : items(s.self) > after.hold
          ? '货舱不足 ' + (items(s.self) - after.hold) + ' m³'
          : '剩余功率 ' + num(after.power - after.draw) + ' MW'
    const allow = after.draw <= after.power && items(s.self) <= after.hold
    get('.dv-rating').innerHTML =
      `<b class="${allow ? '' : 'dv-minus'}">${icon('energy', 14)} ${message}</b><p>从静止出发，第 6 秒完全收油，速度低于 0.5 m/s 后停船。仅改变插槽 ${pads(slot + 1)}。</p>`
    const location = `插槽 ${pads(slot + 1)}　${old && old !== id ? s.catalog.modules[old].name + ' → ' : ''}${m.name}`
    get('.dv-foot > div span').textContent = location
    key('use').querySelector('span').textContent = '带回试装'
    modal.dataset.module = id
    get('.dv-index').textContent = `单元 ${pads(id)}　/　${m.family}　·　${m.power} MW`
    get('.dv-top h2').textContent = m.name
    get('.dv-note p').textContent = purpose[id]
    read()
  }
  function prepare() {
    const pieces = hardware[id]
    const role = (name, i, pad) =>
      `<button type="button" data-part-no="${i}" aria-label="${name}" title="${name}"><i>${pads(i + 1)}</i>${pad ? '' : '<span>' + name + '</span>'}</button>`
    get('.dv-cuts').innerHTML = pieces.map((m, i) => role(m, i, false)).join('')
    tags.innerHTML = pieces.map((m, i) => role(m, i, true)).join('')
    tags.hidden = true
    get('.dv-cuts').scrollLeft = 0
    cache = null
  }
  function controls() {
    pressed(key('gather'), mode < 0.01)
    pressed(key('apart'), mode >= 0.99)
    pressed(key('rotate'), turn)
    key('motion').disabled = id === 5
    const freeze = paused || id === 5
    key('motion').innerHTML = icon(freeze ? 'resumeDisc' : 'pause', 16)
    key('motion').title = id === 5 ? '装甲无运动件' : freeze ? '启动机构　P' : '暂停机构　P'
    key('motion').setAttribute('aria-label', key('motion').title)
    modal.dataset.paused = String(freeze)
    pressed(key('solo'), solo)
    key('solo').disabled = index < 0
    for (const node of all('[data-part-no]')) pressed(node, index === +node.dataset.partNo)
    slider.value = Math.round(mode * 100)
    get('.dv-tools output').textContent = slider.value + '%'
    modal.dataset.piece = index < 0 ? '' : hardware[id][index]
    modal.dataset.solo = String(solo)
    modal.dataset.apart = Math.round(mode * 100)
    if (!moving) {
      poster.src = `media/drive/${id}-${mode >= 0.5 ? 'open' : 'whole'}.webp`
      poster.alt = s.catalog.modules[id].name + (mode >= 0.5 ? ' · 分解图' : ' · 整件')
    }
    dirty = true
  }
  function camera() {
    zoom = 1
    yaw = 0
    pitch = 0
    turn = !reduce.matches && mode === 0
    dirty = true
  }
  function flatten() {
    working = false
    moving = false
    modal.dataset.render = 'still'
    modal.dataset.ready = id
    poster.hidden = false
    get('.dv-busy').hidden = true
    if (metal) metal.hidden = true
    tags.hidden = true
    ink.hidden = true
    controls()
  }
  async function select(next) {
    network?.abort()
    network = new AbortController()
    id = next
    const signal = network.signal
    index = -1
    solo = false
    t = 0
    packet = null
    working = true
    moving = !!model
    camera()
    for (const el of all('[data-unit]')) {
      const current = +el.dataset.unit === id
      pressed(el, current)
      if (current) el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    side = contrast(s, source, id)
    hot = manualPulse ?? id === 19
    prepare()
    recalc()
    delete modal.dataset.ready
    if (!model) return flatten()
    poster.hidden = true
    ink.hidden = true
    metal.hidden = true
    get('.dv-busy').hidden = false
    controls()
    try {
      const result = await model.load(next, signal)
      if (!result || !alive || signal.aborted) return
      if (result.parts.length !== hardware[id].length) throw Error('图样版本不符')
      packet = result
      working = false
      get('.dv-busy').hidden = true
      metal.hidden = false
      ink.hidden = false
      modal.dataset.render = '3d'
      // A portrait screen can finish loading while the trial tab is
      // covering the viewport. Its first draw follows the next resize.
      if (!pane.clientWidth || !pane.clientHeight) modal.dataset.ready = id
      size()
      dirty = true
    } catch {
      if (!signal.aborted && alive) flatten()
    }
  }

  function size() {
    if (!alive) return
    if (pane.clientWidth && pane.clientHeight) {
      model?.resize(pane.clientWidth, pane.clientHeight)
      dirty = true
    }
    if (base) read()
  }
  function draw(now) {
    if (!alive) return
    if (s.id !== pilot || !s.self || !modal.open) return close()
    frame = requestAnimationFrame(draw)
    if (!last) last = now
    if (document.hidden || now - last < 15) return
    const dt = Math.min(0.083, (now - last) / 1000)
    last = now
    if (run) {
      if (lastTick < 0) lastTick = now
      const passed = Math.floor((now - lastTick) / 200)
      if (passed) {
        lastTick += passed * 200
        at = Math.min(stop, at + passed)
        read()
        if (at >= stop) play(false)
      }
    }
    if (!moving || working || !packet || !pane.clientWidth || !pane.clientHeight) return
    if (apart !== mode) {
      const d = mode - apart
      apart = reduce.matches || Math.abs(d) < 0.002 ? mode : apart + d * (1 - Math.exp(-dt * 7))
      dirty = true
    }
    const power = fitted.samples[Math.min(fitted.ticks, at)].v / fitted.limit
    if (!paused && id !== 5) {
      t += dt * (0.33 + power * 0.81)
      dirty = true
    }
    if (turn && !held) {
      yaw += 0.105 * dt
      dirty = true
    }
    if (!dirty) return
    dirty = false
    try {
      cache = model.draw({ t, yaw, pitch, apart, zoom, chosen: packet.parts[index]?.role || '', solo, power })
      const label = !solo && apart > 0.58 && zoom < 1.42
      tags.hidden = !label
      ink.hidden = !label
      if (label) annotations(ink, tags, cache, index, id)
      modal.dataset.ready = id
    } catch {
      flatten()
    }
  }
  function part(i) {
    index = index === i ? -1 : i
    if (index < 0) solo = false
    zoom = 1
    turn = false
    controls()
  }
  function split(n, immediate = false) {
    mode = clamp(n, 0, 1)
    if (immediate || reduce.matches || !moving) apart = mode
    solo = false
    yaw = pitch = 0
    zoom = 1
    turn = false
    controls()
  }
  function scale(amount) {
    zoom = clamp(zoom * amount, 0.55, 3.9)
    turn = false
    controls()
  }
  function command(cmd) {
    switch (cmd) {
      case 'quit':
        return close()
      case 'model':
      case 'stats':
        modal.dataset.tab = cmd
        pressed(key('stats'), cmd === 'stats')
        pressed(key('model'), cmd === 'model')
        size()
        return
      case 'use': {
        const n = id,
          slot = side.at
        close()
        if (s.id === pilot) source.use(n, slot)
        return
      }
      case 'out':
        return scale(0.8)
      case 'in':
        return scale(1.25)
      case 'gather':
        return split(0)
      case 'apart':
        return split(1)
      case 'motion':
        if (id === 5) return
        paused = !paused
        if (paused) turn = false
        break
      case 'rotate':
        turn = !turn
        break
      case 'solo':
        if (index < 0) return
        solo = !solo
        zoom = 1
        turn = false
        break
      case 'reset':
        index = -1
        solo = false
        camera()
        t = 0
        break
      case 'cold':
      case 'hot':
        hot = manualPulse = cmd === 'hot'
        return recalc()
      case 'play':
        if (!run && at === 30) {
          at = 0
          read()
        }
        return play(!run)
      default:
        return
    }
    controls()
  }
  const pointers = new Map()
  const span = () => {
    const [a, b] = pointers.values()
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
  on(pane, 'pointerdown', (ev) => {
    if (!moving || working || ev.button > 0) return
    pane.setPointerCapture(ev.pointerId)
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, drag: false })
    held = pointers.size
    if (held > 1) for (const v of pointers.values()) v.drag = true
  })
  on(pane, 'pointermove', (ev) => {
    const point = pointers.get(ev.pointerId)
    if (!point) return
    const dx = ev.clientX - point.x,
      dy = ev.clientY - point.y
    if (!point.drag && Math.hypot(dx, dy) < 3.2) return
    const initial = held === 2 ? span() : 0
    Object.assign(point, { x: ev.clientX, y: ev.clientY, drag: true })
    if (held === 2) return scale(span() / initial)
    yaw -= dx * 0.0095
    pitch = clamp(pitch + dy * 0.0095, -2.46, 1.41)
    turn = false
    dirty = true
    pressed(key('rotate'), false)
  })
  function end(ev) {
    const point = pointers.get(ev.pointerId)
    if (!point) return
    pointers.delete(ev.pointerId)
    held = pointers.size
    if (!point.drag && ev.type === 'pointerup' && cache && packet) {
      const box = pane.getBoundingClientRect()
      const name = model.pick(ev.clientX - box.left, ev.clientY - box.top)
      part(packet.parts.findIndex((p) => p.role === name))
    }
  }
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) on(pane, evt, end)
  on(
    pane,
    'wheel',
    (ev) => {
      if (!moving) return
      ev.preventDefault()
      scale(Math.exp(clamp(-ev.deltaY * 0.0016, -0.55, 0.55)))
    },
    { passive: false },
  )
  on(pane, 'dblclick', () => command('reset'))
  on(slider, 'input', () => split(slider.valueAsNumber / 100, true))
  on(tick, 'input', () => {
    play(false)
    at = tick.valueAsNumber
    read()
  })
  on(chart, 'pointerdown', (e) => {
    if (e.button > 0) return
    chart.setPointerCapture(e.pointerId)
    scrub(e)
  })
  on(chart, 'pointermove', (e) => {
    if (chart.hasPointerCapture(e.pointerId)) scrub(e)
  })
  function scrub(e) {
    play(false)
    const box = chart.getBoundingClientRect()
    at = clamp(Math.round(((e.clientX - box.left - 6) / (box.width - 13)) * stop), 0, stop)
    read()
  }
  on(modal, 'click', (e) => {
    const btn = e.target.closest('button')
    if (!btn) return
    const { unit, partNo, dv } = btn.dataset
    if (unit && +unit !== id) return select(+unit)
    if (partNo != null) return part(+partNo)
    if (dv) command(dv)
  })
  on(modal, 'keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    if (e.target.matches('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === ' ' && !e.target.closest('button')) {
      e.preventDefault()
      if (!e.repeat) command('play')
      return
    }
    if (e.key === '-' || e.key === '+') command(e.key === '-' ? 'out' : 'in')
    if (e.key.toLowerCase() === 'p' && !e.repeat) command('motion')
    if (e.key.toLowerCase() === 'r' && !e.repeat) command('reset')
    if (e.key.toLowerCase() === 'x' && !e.repeat) split(+(mode < 0.5))
  })
  on(modal, 'keyup', (e) => e.stopPropagation())
  on(modal, 'cancel', (e) => {
    e.preventDefault()
    close()
  })
  on(modal, 'close', close)
  on(modal, 'contextmenu', (e) => e.preventDefault())
  const observer = new ResizeObserver(size)
  function close() {
    if (!alive) return
    alive = false
    ctl.abort()
    network?.abort()
    cancelAnimationFrame(frame)
    observer.disconnect()
    model?.dispose()
    if (metal) {
      metal.classList.remove('dv-surface')
      metal.hidden = false
    }
    if (modal.open) modal.close()
    modal.remove()
    restore()
  }
  if (metal) {
    metal.classList.add('dv-surface')
    pane.prepend(metal)
    on(metal, 'webglcontextlost', flatten)
  }
  document.body.append(modal)
  modal.showModal()
  observer.observe(pane)
  observer.observe(get('.dv-plot'))
  pressed(key('model'), true)
  pressed(key('stats'), false)
  select(id)
  frame = requestAnimationFrame(draw)
  return close
}
