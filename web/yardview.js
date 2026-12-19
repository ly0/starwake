import { vehicleSpec } from './capspec.js'
import { shipModel } from './shipkeys.js'
import { formatAxis } from './gateaxis.js'
import { groups, regions, portList } from './galaxy.js'
import { icon } from './icons.js'
import { shipLength } from './vessels.js'
import { separation, solarRange } from './astrometry.js'
import { structure, neighbouringSites } from './dimensions.js'
import { metres, orientation, lens } from './yardlens.js'

const control = (key, label, glyph = '', title = label, hidden = false) =>
  `<button type="button" data-read="${key}" title="${title}" aria-label="${label}">${glyph ? icon(glyph, 17) : ''}${hidden ? '' : '<span>' + label + '</span>'}</button>`
function shell() {
  return `<header>
 ${control('back', '返回', 'left', '上一个检视对象', true)}
 <strong>${icon('ruler', 20)}设施检视</strong>
 <div class="yard-bread"></div>
 ${control('along', '同尺并排', 'ruler', '并排比较本星系内两座设施，共用旋转和标尺 [B]')}
 ${control('map', '定位', 'orbit', '在轨道图上选中此处')}
 ${control('close', '关闭', 'close', '关闭检视 [Esc]', true)}
 </header>
 <div class="yard-paper">
 <canvas tabindex="0" aria-label="设施等比正投影。拖动或按方向键转动，滚轮或加减键缩放。按住 Shift 拖动平移，双击复位"></canvas>
 <div class="yard-identity"><small></small><h2></h2></div>
 <div class="yard-captions" hidden></div>
 <small class="yard-angle"></small>
 </div>
 <div class="yard-tools">
 ${control('reset', '复位', 'reset', '恢复初始角度及缩放 [0]')}
 ${control('front', '正视')}${control('end', '侧视')}${control('plan', '俯视')}
 <i></i>
 ${control('spin', '旋转', 'repeat', '连续旋转 [空格]')}
 ${control('guides', '标尺', 'ruler', '显示标尺与本舰对照 [G]')}
 <small>拖动旋转　按住 Shift 平移</small>
 ${control('minus', '缩小', 'minus', '缩小 [-]', true)}
 <output>1.0×</output>
 ${control('plus', '放大', 'plus', '放大 [+]', true)}
 </div>
 <div class="yard-side"><div class="yard-choice" hidden></div><div class="yard-record"></div><div class="yard-neighbours"></div></div>`
}
function localList(m, hull) {
  const n = portList(m.id).length,
    r = m.a.gates.length
  const ranked = neighbouringSites(m, hull)
  const link = m.gate ? ranked.find((o) => o.id === m.id && o.way === 0) : ranked.find((o) => o.gate)
  const lines = ranked.map((o) => {
    const value = o.ly ? o.ly.toFixed(5) + ' 光年' : separation(o.au)
    return `<button type="button" class="${o.ly ? 'yard-pair' : o === link ? 'yard-local' : o.gate ? 'yard-gate' : 'yard-dock'}" data-system="${o.id}" data-way="${o.way}" title="检视 ${o.name} · ${value}">
     ${icon(o.gate ? 'gate' : 'station', 18)}
     <span><b>${o.name}</b><small>${o === link ? (m.gate ? '距中心港' : '最近星门') + ' · ' : ''}${o.note}</small></span>
     <span><b>${value}</b><small>${o.ly ? '对侧星系' : o.time.toFixed(1) + ' 秒'}</small></span>
     ${icon('right', 12)}</button>`
  })
  const pair = m.gate ? lines.shift() : ''
  const closest = link ? lines.splice(ranked.indexOf(link) - (m.gate ? 1 : 0), 1)[0] : ''
  return (
    pair +
    closest +
    `<h4>其余航点直距 <span>全系　${n} 站　${r} 门</span></h4>` +
    lines.join('') +
    `<p>同星系按航点直距排序。时间含折航准备，未计入出站或靠近目标的时间。</p>`
  )
}
function properties(m, hull, catalog) {
  const length = shipLength(shipModel(hull), catalog),
    name = vehicleSpec(catalog, hull).name
  return `<h3>${icon(m.gate ? 'gate' : 'station', 22)}${m.design}<small>${m.gate ? (m.a.ways[m.way][2] ? '行星高轨' : '深空') : m.way === 0 ? '中心港' : '空间站'}</small></h3>
 <p>${m.text}</p>
 <dl><dt>正投影　宽 × 高</dt><dd class="yard-size"></dd>
 <dt title="不计光晕及引导灯的外壳三维最远两点">最长跨度</dt><dd>${metres(m.span)}</dd>
 <dt>本舰 · ${name}</dt><dd>${length} m</dd>
 <dt>相当于</dt><dd>${((m.span * 1000) / length).toFixed(1)} 个舰长</dd>
 </dl><dl><dt>距主星</dt><dd>${separation(solarRange(m.a, m.way))}</dd>
 <dt>${m.hostLabel}</dt><dd>${m.host}　${m.note}</dd>
 ${m.axis ? `<dt title="北为 0°，向东递增。仰角以星图水平面为零，朝上为正。">门轴 · 方位 / 仰角</dt><dd class="yard-vector">${formatAxis(m.axis)}</dd>` : ''}</dl>`
}
const bound = (n, a, b) => Math.max(a, Math.min(b, n))

export function openStudy(s, id, way, onLocate, along = false) {
  if (document.querySelector('dialog.yardview[open]') || !s.catalog || !s.self) return
  const catalog = s.catalog,
    hull = s.self.class ?? 0
  let m = structure(id, way, catalog)
  if (!m) return
  const root = document.createElement('dialog')
  root.className = 'yardview'
  root.setAttribute('aria-label', '设施检视')
  root.innerHTML = shell()
  const get = (q) => root.querySelector(q),
    controlNode = (key) => get('[data-read="' + key + '"]')
  const panel = get('.yard-side'),
    canvas = get('canvas'),
    angle = get('.yard-angle')
  let playing = false,
    frame = 0,
    t = 0,
    closed = false,
    flat = false
  const state = { yaw: 0, tilt: 0, panX: 0, panY: 0, zoom: 1, guides: true }
  const stack = []
  function redraw() {
    if (!closed && canvas.isConnected && !frame) frame = requestAnimationFrame(paint)
  }
  const render = lens(canvas, catalog, shipModel(hull), redraw)
  function paint(now) {
    frame = 0
    if (closed || !root.open) return
    if (playing && !document.hidden) {
      if (t > 0) state.yaw += Math.min(90, now - t) * 0.00021
      t = now
      redraw()
    }
    const view = render(m, state, now)
    if (!view) return
    state.panX = view.panX
    state.panY = view.panY
    state.dx = view.dx
    state.dy = view.dy
    root.classList.toggle('stacked', !!view.stacked)
    if (view.peerBox) {
      const box = view.peerBox
      get('.yard-other-size').textContent = metres(box.width) + ' × ' + metres(box.height)
      canvas.dataset.peerWidth = box.width
      canvas.dataset.peerHeight = box.height
    } else {
      delete canvas.dataset.peerWidth
      delete canvas.dataset.peerHeight
    }
    if (view.flat && !flat) {
      flat = true
      play(false)
      for (const key of ['end', 'front', 'plan', 'spin']) controlNode(key).disabled = true
      canvas.setAttribute('aria-label', '静态俯视图。滚轮或加减键缩放，拖动平移，双击复位')
      get('.yard-tools small').textContent = '拖动平移'
    }
    const rotation = ((Math.round(((state.yaw - m.yaw) * 180) / Math.PI) % 360) + 360) % 360
    angle.textContent = flat
      ? '俯视图　·　平面'
      : `${m.gate ? '相对门轴转角' : '方位'} ${String(rotation).padStart(3, '0')}°　俯角 ${Math.round(90 - (state.tilt * 180) / Math.PI)}°`
    get('.yard-size').textContent = metres(view.box.width) + ' × ' + metres(view.box.height)
    get('output').textContent = state.zoom.toFixed(1) + '×'
    controlNode('minus').disabled = state.zoom <= 0.5
    controlNode('plus').disabled = state.zoom >= 6
    Object.assign(canvas.dataset, {
      mode: flat ? 'plate' : 'model',
      scale: view.k,
      meters: view.length * 1000,
      span: m.span,
      yaw: state.yaw,
      tilt: state.tilt,
    })
  }
  function play(active) {
    playing = active && !flat
    t = 0
    controlNode('spin').setAttribute('aria-pressed', String(playing))
    controlNode('spin').querySelector('span').textContent = playing ? '暂停' : '旋转'
    redraw()
  }
  function reset(mode) {
    play(false)
    const [yaw, tilt] = orientation(m, mode)
    Object.assign(state, { yaw, tilt, panX: 0, panY: 0, zoom: 1 })
    redraw()
  }
  // A second facility is a local visual reference only. Keep it outside
  // the navigation stack, camera history and all flight command routes.
  function companion(way) {
    const candidates = [...portList(m.id), ...m.a.gates]
      .filter(n => n !== m.way)
      .map(n => structure(m.id, n, catalog))
      .filter(Boolean)
    if (!candidates.length) return
    const peer = candidates.find(n => n.way === way)
      || candidates.find(n => n.way === 0)
      || candidates.filter(n => !n.gate).sort((a, b) => a.span - b.span)[0]
      || candidates[0]
    state.peer = peer
    const choice = get('.yard-choice')
    const captions = get('.yard-captions')
    choice.hidden = captions.hidden = false
    root.classList.add('along')
    controlNode('along').setAttribute('aria-pressed', 'true')
    const delta = Math.abs(Math.round(m.span * 1000) - Math.round(peer.span * 1000)) / 1000
    const ratio = Math.max(m.span, peer.span) / Math.min(m.span, peer.span)
    const label = delta < .0005 ? '跨度相同' : (m.span > peer.span ? 'A 的跨度是 B 的 ' : 'B 的跨度是 A 的 ') + ratio.toFixed(2) + ' 倍'
    choice.innerHTML = `<label><span>参照设施</span>
      <select aria-label="选择参照设施">${candidates.map(n =>
        `<option value="${n.way}" ${peer === n ? 'selected' : ''}>${n.title} · ${metres(n.span)}</option>`).join('')}</select>
      </label>
      <div class="yard-arithmetic"><b>${label}</b><span>相差 ${metres(delta)}</span></div>
      <div class="yard-side-measure"><span>B 投影宽 × 高</span><span class="yard-other-size"></span></div>`
    captions.innerHTML = [m, peer].map((n, i) =>
      `<div><small>${i ? 'B' : 'A'}　/　${n.design}</small><b title="${n.title}">${n.title}</b>
        <span>最大跨度　${metres(n.span)}</span></div>`).join('')
    Object.assign(root.dataset, { peer: peer.key, reference: peer.way })
    redraw()
  }
  function single() {
    state.peer = null
    delete root.dataset.peer
    delete root.dataset.reference
    root.classList.remove('along', 'stacked')
    get('.yard-captions').hidden = get('.yard-choice').hidden = true
    controlNode('along').setAttribute('aria-pressed', 'false')
    redraw()
  }
  root.addEventListener('change', e => {
    if (!e.target.matches('.yard-choice select')) return
    companion(Number(e.target.value))
    get('.yard-choice select').focus({ preventScroll: true })
  })
  function setSite(next) {
    m = next
    const { a } = m
    const breadcrumb = [regions[a.region].name, groups[a.group].name, a.name]
    get('.yard-bread').innerHTML = breadcrumb.map((x) => '<span>' + x + '</span>').join(icon('right', 12))
    get('.yard-identity h2').textContent = m.title
    get('.yard-identity small').textContent = a.name + '　/　' + m.design + '　·　等比投影'
    get('.yard-record').innerHTML = properties(m, hull, catalog)
    get('.yard-neighbours').innerHTML = localList(m, hull)
    panel.scrollTop = 0
    controlNode('back').disabled = !stack.length
    Object.assign(root.dataset, { site: m.key, system: m.id, way: m.way })
    if (state.peer) {
      const sameSystem = state.peer.id === m.id
      companion(sameSystem && state.peer.way === m.way ? stack.at(-1)?.way : sameSystem ? state.peer.way : null)
    }
    reset()
  }
  function close() {
    if (closed) return
    closed = true
    cancelAnimationFrame(frame)
    if (root.open) root.close()
    observer.disconnect()
    parent?.removeEventListener('close', close)
    root.remove()
  }
  const parent = document.querySelector('#dialog[open]:not(.folded)')
  const observer = new ResizeObserver(redraw)
  function zoom(amount, x = 0, y = 0) {
    const n = bound(state.zoom * amount, 0.5, 6),
      factor = n / state.zoom
    state.panX = x + (state.panX - x) * factor
    state.panY = y + (state.panY - y) * factor
    state.zoom = n
    redraw()
  }
  function move(dx, dy, pan = false) {
    if (flat || pan) {
      state.panX += dx
      state.panY += dy
    } else {
      play(false)
      state.yaw -= dx * 0.006
      state.tilt = bound(state.tilt - dy * 0.006, 0, Math.PI)
    }
    redraw()
  }
  function act(op) {
    if (controlNode(op)?.disabled) return
    switch (op) {
      case 'reset':
      case 'front':
      case 'end':
      case 'plan':
        return reset(op)
      case 'along':
        if (state.peer) single()
        else companion()
        panel.scrollTop = 0
        return reset()
      case 'guides':
        state.guides = !state.guides
        controlNode(op).setAttribute('aria-pressed', String(state.guides))
        return redraw()
      case 'spin':
        return play(!playing)
      case 'plus':
      case 'minus':
        return zoom(op === 'plus' ? 1.32 : 1 / 1.32)
      case 'back':
        if (stack.length) setSite(stack.pop())
        return
      case 'map':
        close()
        onLocate?.({
          system: m.id,
          way: m.way,
          anchor: null,
          line: null,
          exit: m.dest,
          sheet: m.gate ? 'gates' : 'ports',
        })
        return
      case 'close':
        return close()
    }
  }
  root.addEventListener('click', (e) => {
    e.stopPropagation()
    const button = e.target.closest('button')
    if (!button || button.disabled) return
    const d = button.dataset
    if (d.read) return act(d.read)
    if (d.way != null) {
      const next = structure(+d.system, +d.way, catalog)
      if (!next) return
      stack.push(m)
      if (stack.length > 64) stack.shift()
      setSite(next)
      canvas.focus({ preventScroll: true })
    }
  })
  root.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.target.tagName === 'SELECT') return
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    if (e.code === 'Space' && e.target.tagName === 'BUTTON') return
    const arrow = {
      ArrowLeft: [16, 0],
      ArrowRight: [-16, 0],
      ArrowDown: [0, -16],
      ArrowUp: [0, 16],
    }[e.key]
    const action = {
      Backspace: 'back',
      Escape: 'close',
      0: 'reset',
      '+': 'plus',
      '=': 'plus',
      '-': 'minus',
      ' ': 'spin',
      b: 'along',
      g: 'guides',
    }[e.key.toLowerCase()]
    if (!action && !arrow) return
    e.preventDefault()
    if (arrow) move(...arrow, e.shiftKey)
    else if (!e.repeat || action === 'plus' || action === 'minus') act(action)
  })
  const pointers = new Map()
  function pinch() {
    const [p, q] = pointers.values()
    return q ? Math.max(6, Math.hypot(p.x - q.x, p.y - q.y)) : 0
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (pointers.size > 1) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
    play(false)
  })
  canvas.addEventListener('pointermove', (e) => {
    const before = pointers.get(e.pointerId)
    if (!before) return
    const old = pinch()
    pointers.set(e.pointerId, e)
    if (old) return zoom(pinch() / old)
    move(e.x - before.x, e.y - before.y, e.shiftKey || e.buttons === 2)
  })
  for (const event of ['lostpointercapture', 'pointercancel', 'pointerup'])
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId))
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('dblclick', () => reset())
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const box = canvas.getBoundingClientRect()
      const split = !!state.peer
      const rows = split && root.classList.contains('stacked')
      const w = box.width / (split && !rows ? 2 : 1), h = box.height / (rows ? 2 : 1)
      zoom(
        Math.exp(bound(-0.0016 * e.deltaY * (e.deltaMode ? 24 : 1), -0.42, 0.42)),
        ((e.clientX - box.left) % w) - w / 2 - (state.dx || 0),
        ((e.clientY - box.top) % h) - h / 2 - (state.dy || 0),
      )
    },
    { passive: false },
  )
  root.addEventListener('close', close)
  parent?.addEventListener('close', close)
  controlNode('along').setAttribute('aria-pressed', 'false')
  controlNode('guides').setAttribute('aria-pressed', 'true')
  document.body.appendChild(root)
  setSite(m)
  if (along) companion()
  root.showModal()
  observer.observe(canvas)
  canvas.focus({ preventScroll: true })
  redraw()
}
