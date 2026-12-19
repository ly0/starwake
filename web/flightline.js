import { match, formation, picker } from './flightline.choice.js'
import { flightGroup } from './flightgroups.js'
const get = (id) => document.getElementById(id)
const buttons = Array.from(document.querySelectorAll('[data-angle]'))
const mobile = matchMedia('(max-width:930px),(max-height:585px)')
const publicSite = document.documentElement.dataset.mesh === 'gzip'
const fromGame = publicSite ? 'http://127.0.0.1:8791/' : './'
function warning(text, retry) {
  get('warning').hidden = !text
  get('notice').textContent = text || ''
  get('again').onclick = retry || null
}
const shots = {
  orbit: [-0.625, 0.335],
  side: [0, 0],
  top: [0, Math.PI / 2],
  bow: [-Math.PI / 2, 0],
  wake: [1.21, 0.26],
  astern: [Math.PI / 2, 0],
}
const pair = (v) => String(v).padStart(2, '0')
const cap = (v, min, max) => Math.max(min, Math.min(max, v))
const compact = (v) => String(+v.toFixed(1))
const state = {
  yaw: 0,
  pitch: 0,
  angle: 'orbit',
  time: 0,
  zoom: 1,
  spin: false,
  same: true,
  ink: false,
  power: false,
}
let hint
function say(value) {
  clearTimeout(hint)
  get('message').hidden = false
  get('message').textContent = value
  hint = setTimeout(() => (get('message').hidden = true), 3100)
}
function drawer(open) {
  const on = Boolean(open && mobile.matches)
  document.body.classList.toggle('open', on)
  get('listButton').setAttribute('aria-expanded', String(on))
  if (on) get('tree').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' })
}
get('listButton').onclick = () => drawer(true)
get('close').onclick = get('shade').onclick = () => drawer(false)
mobile.addEventListener('change', () => drawer(false))

async function run() {
  const { ships, labels } = await fetch('flightline.json').then((r) => r.json())
  const list = Array.from(new Set(ships.map((s) => s.line)), (line) =>
    ships.filter((s) => s.line === line),
  )
  let chosen = list[0],
    solo,
    active,
    stage,
    selections = [],
    ctrl,
    raf = 0,
    previous = 0,
    drag,
    dirty = true,
    scaleKey = ''
  const dock = get('dock')
  get('count').textContent = ships.length + ' 艘'
  const ledger = () => chosen[0]
  const index = () => list.indexOf(chosen)
  const custom = () => index() === -1
  const portrait = (s) => 'media/hulls/' + s.model + '.webp'
  const link = (s) => fromGame + 'showroom.html#' + s.code
  function record() {
    const view =
      state.angle === 'custom' ? state.yaw.toFixed(4) + ',' + state.pitch.toFixed(4) : state.angle
    const hash = [
      custom() ? chosen.map((s) => s.code).join('+') : solo?.code || ledger().line,
      view,
      state.same ? 1 : 0,
      state.ink ? 1 : 0,
      +state.zoom.toFixed(3),
      ...(custom() && solo ? [solo.code] : []),
    ].join('/')
    if (location.hash === '#' + hash) return
    history.replaceState(null, '', '#' + hash)
  }
  function search() {
    const value = get('search').value.trim().toLowerCase()
    const tree = get('tree')
    const panel = document.createDocumentFragment()
    let last = '',
      count = 0
    for (const rows of list) {
      const s = rows[0]
      const found = rows.filter((h) => match(h, labels, value))
      if (!found.length) continue
      const group = flightGroup(s.line)
      if (last !== group) {
        const head = document.createElement('p')
        head.textContent = group
        panel.append(head)
        last = group
      }
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.dataset.line = s.line
      btn.title = rows.map((r) => r.name).join('　')
      btn.innerHTML = `<i>${s.line}</i><span>${s.family}<small>${value ? found.map((h) => h.name).join(' · ') : s.role}</small></span><span>${found.length}</span>`
      btn.setAttribute('aria-current', String(chosen === rows))
      btn.onclick = () => {
        pick(rows, found.length === 1 ? found[0] : null)
        drawer(false)
      }
      panel.append(btn)
      count += found.length
    }
    tree.replaceChildren(panel)
    if (!count) {
      const message = document.createElement('p')
      message.textContent = '没有符合条件的舰型'
      tree.append(message)
    }
    get('count').textContent = (value ? count + ' / ' : '') + ships.length + ' 艘'
  }
  get('search').oninput = search
  get('search').onkeydown = (e) => {
    if (e.key === 'Enter') get('tree').querySelector('button')?.click()
  }
  function resize() {
    dirty = true
    wake()
  }
  function wake() {
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
  }
  function frame(now) {
    raf = 0
    const dt = previous ? Math.min(59, now - previous) * 0.001 : 0
    previous = now
    if (!stage || document.body.dataset.ready !== 'yes') return
    if (dirty) {
      stage.resize(selections)
      dirty = false
    }
    if (state.spin) state.yaw = (state.yaw + 0.275 * dt) % (2 * Math.PI)
    state.time += dt
    const scale = stage.draw(state)
    const level = Math.round(state.zoom * 100) + '%'
    if (get('power').textContent !== level) get('power').textContent = level
    const key = state.same + ':' + scale.toFixed(5)
    if (key !== scaleKey) {
      scaleKey = key
      if (!scale) get('scale').textContent = state.same ? '正在校准比例' : '单舰适应画幅'
      else {
        const ruler =
          [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
            .filter((n) => n * scale <= 86)
            .at(-1) || 0.1
        get('scale').innerHTML = `<i style="width:${ruler * scale}px"></i>${ruler} m`
      }
    }
    if (state.spin || (state.power && !state.ink)) wake()
  }
  function controls() {
    for (const el of buttons) el.setAttribute('aria-pressed', String(state.angle === el.dataset.angle))
    for (const [id, key] of [
      ['trueSize', 'same'],
      ['outline', 'ink'],
      ['spin', 'spin'],
    ]) {
      get(id).setAttribute('aria-pressed', String(state[key]))
    }
    dock.classList.toggle('hide-paint', state.ink)
    wake()
  }
  function view(name, save = true) {
    state.spin = false
    state.angle = name
    state.power = name === 'wake' || name === 'astern'
    if (shots[name]) [state.yaw, state.pitch] = shots[name]
    state.zoom = 1
    controls()
    if (save) record()
  }
  function rotate() {
    state.spin = !state.spin
    state.angle = 'custom'
    state.power = false
    if (Math.abs(state.pitch) > 1.51) state.pitch = 0.27
    if (!state.spin) record()
    controls()
  }
  for (const b of buttons) b.onclick = () => view(b.dataset.angle)
  get('spin').onclick = rotate
  get('trueSize').onclick = () => {
    state.same = !state.same
    controls()
    record()
  }
  get('outline').onclick = () => {
    state.ink = !state.ink
    controls()
    record()
  }
  get('home').onclick = () => view('orbit')
  const details = (s) => {
    const tile = document.createElement('article')
    tile.className = 'tile'
    tile.dataset.yard = s.yard
    tile.dataset.model = s.model
    const label = labels[s.yard - 1]
    const caption = `${s.name}　${s.code}　${label}　全长 ${s.length} 米，宽 ${s.beam} 米，高 ${s.height} 米`
    tile.innerHTML = `<div><span class="yard">${label}</span><code>${s.code}</code>
    <div class="actions2"><button type="button" aria-label="${solo ? '返回对照' : '单独查看' + s.name}">${solo ? '对照' : '放大'}</button>
    <a href="${link(s)}" target="_blank" rel="noopener noreferrer" title="${publicSite ? '前往本机试玩服的' : '打开'}舰港展厅" aria-label="在舰港展厅查看${s.name}">展厅↗</a></div></div>
    <div class="spinfield" role="img" aria-label="${caption}"><img src="${portrait(s)}" alt=""></div>
    <div class="readout"><b>${s.name}</b><small><span>长<i>${s.length} m</i></span><span>宽<i>${compact(s.beam)}</i></span><span>高<i>${compact(s.height)}</i></span></small></div>`
    const node = tile.querySelector('.spinfield')
    const toggle = () => pick(chosen, solo ? null : s)
    tile.querySelector('button').onclick = toggle
    node.ondblclick = (e) => {
      if (!e.sourceCapabilities?.firesTouchEvents) toggle()
    }
    let moved,
      stamp = 0
    node.onpointerdown = (e) => {
      if (e.button !== 0 || document.body.dataset.ready !== 'yes' || drag) return
      e.preventDefault()
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      moved = 0
      node.setPointerCapture(e.pointerId)
    }
    node.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) return
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y
      drag.x = e.clientX
      drag.y = e.clientY
      moved += Math.abs(x) + Math.abs(y)
      if (moved < 2) return
      state.spin = false
      state.angle = 'custom'
      state.power = false
      state.yaw = (state.yaw + x * 0.009) % (2 * Math.PI)
      state.pitch = cap(state.pitch + y * 0.009, -Math.PI / 2, Math.PI / 2)
      controls()
    }
    node.onpointerup = (e) => {
      if (drag?.id !== e.pointerId) return
      drag = null
      if (moved > 2) record()
      else if (e.pointerType === 'touch') {
        if (e.timeStamp - stamp < 320 && stamp > 0) toggle()
        stamp = e.timeStamp
      }
    }
    node.onpointercancel = node.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) drag = null
    }
    node.addEventListener(
      'wheel',
      (e) => {
        if (document.body.dataset.ready !== 'yes' || e.ctrlKey) return
        e.preventDefault()
        zoomBy(Math.exp(-0.0017 * e.deltaY))
      },
      { passive: false },
    )
    return { node, tile, ship: s }
  }

  function zoomBy(factor) {
    state.zoom = cap(state.zoom * factor, 0.5, 3.5)
    wake()
    record()
  }
  get('larger').onclick = () => zoomBy(1.2)
  get('smaller').onclick = () => zoomBy(1 / 1.2)
  function tools(disabled) {
    for (const el of [
      ...buttons,
      get('spin'),
      get('trueSize'),
      get('home'),
      get('larger'),
      get('smaller'),
    ])
      el.disabled = disabled
  }
  function flat(message, retry) {
    document.body.dataset.ready = 'flat'
    tools(true)
    get('state').textContent = '舰型图模式'
    get('scale').textContent = '单舰适应画幅'
    for (const entry of selections) {
      entry.tile.classList.remove('loaded')
      delete entry.node.dataset.metres
    }
    get('layer').hidden = true
    warning(message, retry)
  }
  function unavailable() {
    ctrl?.abort()
    stage?.release()
    stage = null
    flat('三维视图不可用，正在显示舰型图', () => location.reload())
  }
  async function load() {
    if (!stage) return
    ctrl?.abort()
    ctrl = new AbortController()
    const signal = ctrl.signal
    const visible = selections
    warning()
    tools(false)
    scaleKey = ''
    stage.select(visible.map((r) => r.ship))
    get('state').textContent = '正在载入模型'
    get('scale').textContent = ''
    document.body.dataset.ready = 'busy'
    const done = await Promise.allSettled(visible.map(({ ship }) => stage.prepare(ship, signal)))
    if (signal.aborted || !stage) return
    if (done.some((row) => row.status === 'rejected')) {
      // A partial group cannot display a trustworthy common scale.
      stage.select([])
      flat('载入不完整，暂时显示舰型图', load)
      return
    }
    get('layer').hidden = false
    get('state').textContent = '三维模型　' + visible.length + ' / ' + visible.length
    for (const { tile } of visible) tile.classList.add('loaded')
    document.body.dataset.ready = 'yes'
    resize()
  }
  function pick(rows, ship, save = true) {
    drag = null
    chosen = rows
    solo = ship || null
    document.body.classList.toggle('single', Boolean(solo))
    get('back').hidden = !solo
    const heading = ledger()
    const mixed = custom() && !solo
    get('title').textContent = solo ? solo.name : mixed ? '自选对照' : heading.family
    get('prefix').textContent = solo ? solo.code : mixed ? pair(rows.length) : heading.line
    get('role').textContent = solo ? solo.family : mixed ? '跨舰型 · 同步视角' : heading.role
    get('edit').hidden = !mixed
    document.querySelector('.pair').hidden = mixed
    active = null
    document.title = get('title').textContent + ' · 舰型辨识 · 星潮'
    get('num').textContent = solo
      ? pair(chosen.indexOf(solo) + 1) + ' / ' + pair(chosen.length)
      : pair(index() + 1) + ' / ' + pair(list.length)
    for (const [id, label, key] of [
      ['previous', '上一', '←'],
      ['next', '下一', '→'],
    ]) {
      const button = get(id)
      const prefix = label + (solo ? '艘' : '组')
      button.setAttribute('aria-label', prefix)
      button.title = prefix + '（' + key + '）'
    }
    const items = solo ? [solo] : chosen
    selections = items.map((s) => details(s))
    const layer = get('layer')
    for (const tile of dock.querySelectorAll('article')) tile.remove()
    layer.after(...selections.map((s) => s.tile))
    dock.dataset.cards = items.length
    for (const el of get('tree').querySelectorAll('button')) {
      const on = !custom() && el.dataset.line === heading.line
      el.setAttribute('aria-current', String(on))
      if (on) active = el
    }
    if (active?.isConnected && !mobile.matches) active.scrollIntoView({ block: 'nearest' })
    if (save) record()
    load()
  }
  const showPicks = picker({
    ships,
    labels,
    list,
    portrait,
    apply(rows) {
      state.zoom = 1
      pick(rows)
    },
  })
  get('mix').onclick = get('edit').onclick = () => {
    drawer(false)
    if (state.spin) rotate()
    showPicks(custom() ? chosen : solo ? [solo] : [], solo || ledger())
  }
  async function copy() {
    if (state.spin) rotate()
    record()
    try {
      await navigator.clipboard.writeText(location.href)
      say('已复制当前视角的链接')
    } catch {
      say('可从地址栏复制当前视角')
    }
  }
  get('copy').onclick = copy
  get('back').onclick = () => pick(chosen)
  function step(n) {
    if (solo) {
      const i = chosen.indexOf(solo)
      pick(chosen, chosen[(i + n + chosen.length) % chosen.length])
    } else if (!custom()) pick(list[(index() + n + list.length) % list.length])
  }
  get('previous').onclick = () => step(-1)
  get('next').onclick = () => step(1)
  function route() {
    clearTimeout(hint)
    get('message').hidden = true
    get('picker').close()
    const [token, viewName, size, ink, zoom, focus] = location.hash.slice(1).split('/')
    const name = token.toUpperCase()
    const flight = formation(ships, name)
    const selected = flight
      ? flight.find((s) => s.code === focus?.toUpperCase())
      : ships.find((s) => s.code === name)
    const rows = flight || list.find((r) => r[0].line === (selected?.line || name)) || list[0]
    if (!flight && name.includes('+')) say('对照链接无效，已返回舰型目录')
    state.same = size !== '0'
    state.ink = ink === '1'
    if (Object.hasOwn(shots, viewName)) view(viewName, false)
    else {
      const values = viewName?.split(',').map(Number)
      if (values?.length === 2 && values.every(Number.isFinite)) {
        state.yaw = values[0] % (2 * Math.PI)
        state.pitch = cap(values[1], -Math.PI / 2, Math.PI / 2)
        view('custom', false)
      } else view('orbit', false)
    }
    if (Number.isFinite(+zoom)) state.zoom = cap(+zoom, 0.5, 3.5)
    pick(rows, selected, false)
  }
  search()
  route()
  window.addEventListener('hashchange', route)
  addEventListener('keydown', (e) => {
    if (get('picker').open || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if (e.code === 'Escape') {
      if (document.body.classList.contains('open')) drawer(false)
      else if (solo) pick(chosen)
      else view('orbit')
      return
    }
    if (e.target.tagName === 'INPUT') return
    const smallMenu = document.body.classList.contains('open')
    if (e.code === 'Slash') {
      drawer(true)
      get('search').focus()
    } else if (smallMenu) return
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') step(e.code === 'ArrowLeft' ? -1 : 1)
    else if (e.code === 'KeyS') get('outline').click()
    else if (e.code === 'KeyM') get('trueSize').click()
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') get('larger').click()
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') get('smaller').click()
    else if (e.code === 'KeyR') get('home').click()
    else if (e.code === 'Space' && !e.target.closest('button,a')) get('spin').click()
    else if (/^Digit[1-6]$/.test(e.code)) buttons[+e.code.slice(-1) - 1].click()
    else return
    e.preventDefault()
  })
  new ResizeObserver(resize).observe(dock)
  addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => {
    previous = 0
    if (!document.hidden) resize()
  })
  addEventListener('pagehide', (e) => {
    if (!e.persisted) {
      ctrl?.abort()
      stage?.release()
      stage = null
    }
  })
  try {
    const { studio } = await import('./flightline.studio.js')
    stage = studio(get('layer'))
    get('layer').addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      unavailable()
    })
    await load()
  } catch {
    unavailable()
  }
}
run().catch(() => {
  get('title').textContent = '未能读取舰籍'
  get('state').textContent = '请刷新页面重试'
  warning('舰型目录读取失败', () => location.reload())
})
