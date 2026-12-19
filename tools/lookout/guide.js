// No requests leave this document. Playback never creates a game session.
const $ = (s) => document.querySelector(s)
const all = (s) => Array.from(document.querySelectorAll(s))
const show = (s, v) => {
  if ($(s).textContent !== v) $(s).textContent = v
}
const put = (e, k, t) => {
  const n = document.createElement(k)
  n.textContent = t
  e.append(n)
  return n
}
const active = (el, on) => {
  if (el.getAttribute('aria-pressed') !== String(on)) el.setAttribute('aria-pressed', String(on))
}
const report = (msg) => {
  $('#status').hidden = false
  show('#status', msg)
}
const clamp = (n, a, b) => Math.min(b, Math.max(a, n))
const ink = (el) => el.style.setProperty('--data', ((el.value - el.min) / (el.max - el.min)) * 100 + '%')
const raw = JSON.parse($('#payload').textContent)
$('#payload').remove()
const { portraits, illustrations, catalog } = raw
function gallery() {
  const d = $('#gallery')
  for (const button of all('[data-image]')) {
    const figure = document.createElement('img')
    figure.alt = ''
    figure.src = illustrations[button.dataset.image]
    button.querySelector('picture').append(figure)
    button.onclick = () => {
      const title = button.querySelector('b').textContent
      $('#full').src = figure.src
      $('#full').alt = title + ' · 游戏实景'
      show('#caption', title)
      d.showModal()
    }
  }
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close()
  })
}
gallery()

async function inflate(base64) {
  const bytes = Uint8Array.from(atob(base64), (b) => b.charCodeAt(0))
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')))
}
async function load() {
  const sources = await (await inflate(raw.modules)).json()
  const modules = new Map()
  for (const [name, src] of sources) {
    const text = src.replace(/'@sw\/(.*?)'/g, (_, dep) => {
      if (!modules.has(dep)) throw Error('未包含依赖 ' + dep)
      return JSON.stringify(modules.get(dep))
    })
    modules.set(name, URL.createObjectURL(new Blob([text], { type: 'text/javascript' })))
  }
  const assets = new Map()
  const bundle = Promise.all(
    Object.entries(raw.embedded).map(async ([name, [mime, encoded]]) => {
      const bytes = await (await inflate(encoded)).arrayBuffer()
      assets.set(name, URL.createObjectURL(new Blob([bytes], { type: mime })))
    }),
  )
  globalThis.lookoutAsset = (path) => {
    const key = path.replace(/^\.\//, '')
    if (!assets.has(key)) throw Error('未包含模型或材质 ' + key)
    return assets.get(key)
  }
  const local = (name) => import(modules.get(name + '.js'))
  const [tapes, plan, rules, info] = await Promise.all(
    ['dutytape', 'dutyplot', 'mandate', 'vessels'].map(local),
  )
  await bundle
  raw.modules = raw.embedded = undefined
  return { tapes, plan, rules, info, local }
}

// Only the public standing thresholds apply to this comparison.
// Frozen examples below are used for the verdict on real frames.
function scales({ pursuitLimit, mineralRisk }) {
  const table = $('#table'),
    points = $('#standing')
  const signed = (n) => (n < 0 ? '−' : '') + (Math.abs(n) / 100).toFixed(2)
  const grades = [0.9, 0.8, 0.7, 0.6, 0.5]
  const rows = grades.map((sec, i) => {
    const tr = put(table, 'tr', '')
    put(tr, 'td', sec.toFixed(1))
    put(tr, 'td', '≤ ' + signed(pursuitLimit(sec)))
    const result = put(tr, 'td', '')
    const quiet = mineralRisk(sec).label === '静区'
    put(tr, 'td', quiet ? '无' : '可能')
    put(tr, 'td', '约 ' + [6, 7, 10, 14, 19][i] + ' s')
    return { tr, result, sec }
  })
  function demonstrate() {
    const n = Number(points.value)
    let count = 0
    for (const row of rows) {
      const chasing = n <= pursuitLimit(row.sec)
      row.tr.dataset.chase = String(chasing)
      row.result.textContent = chasing ? '追缉' : '无'
      if (chasing) count++
    }
    ink(points)
    points.setAttribute('aria-valuetext', signed(n))
    show('#score', signed(n))
    const verdict = $('#decision')
    verdict.replaceChildren()
    if (count) verdict.append('表中有 ' + count + ' 个辖区会派巡缉舰。')
    else verdict.append('表中的辖区都不会因这项安等派出巡缉舰。')
    if (n <= -495) put(verdict, 'b', '已达公开通缉线，其他飞行员可以交战。').className = 'open'
    else put(verdict, 'b', '尚未达到公开通缉线，仍受保护。')
    for (const button of all('[data-points]')) active(button, Number(button.dataset.points) === n)
  }
  points.oninput = demonstrate
  for (const button of all('[data-points]'))
    button.onclick = () => {
      points.value = button.dataset.points
      demonstrate()
    }
  demonstrate()
}

// The two spectators read the same record. Only the local address book differs.
function compare(story, tapes, rules, contacts) {
  const frame = tapes.sampleCase(story, story.firstEvent.at)
  const pupils = frame.rows.filter((r) => !tapes.isOfficer(r))
  let chosen = 0
  const scores = [-2, 2]
  const who = $('#pilots'),
    choices = $('#choices'),
    lines = $('#viewpoints')
  const render = () => {
    const c = pupils[chosen],
      score = scores[chosen]
    const target = { id: 'case' + c.key, kind: 'player', flag: c.flag, name: c.name }
    for (const b of all('[data-pupil]')) active(b, Number(b.dataset.pupil) === chosen)
    for (const b of all('[data-opinion]')) active(b, Number(b.dataset.opinion) === score)
    lines.replaceChildren()
    for (const [i, observer] of ['你的总览', '另一位旁观者'].entries()) {
      const viewer = {
        id: 'watch' + i,
        features: { justice: true, privateMarks: true, safety: true },
        social: { book: { marks: i ? {} : { [target.id]: score } } },
        scene: { sector: { security: story.security } },
        self: {},
        entities: [target],
      }
      const w = rules.warrant(viewer, target)
      if (w.risk !== c.permit) throw Error('回放中的许可与当前驾驶舱规则不一致')
      const row = put(lines, 'div', '')
      put(row, 'span', observer)
      const chip = put(row, 'strong', target.name)
      rules.paintIdentity(chip, w)
      if (!chip.dataset.seal) chip.dataset.seal = w.short
      const access = put(row, 'b', tapes.verdict(c))
      if (c.permit === '') access.className = 'open'
    }
    show(
      '#reason',
      c.flag === 'outlaw'
        ? '个人偏好不会盖住公开通缉。雪岫仍是两位旁观者都能合法交战的目标。'
        : '归澜受保护。虚线框里的「私」只表示个人判断，旁观者对他开火仍会违法。',
    )
  }
  pupils.forEach((p, i) => {
    const b = put(who, 'button', '')
    b.dataset.pupil = i
    const img = put(b, 'img', '')
    img.src = portraits[p.model]
    img.alt = ''
    b.append(p.name)
    b.onclick = () => {
      chosen = i
      render()
    }
  })
  for (const grade of contacts.opinions) {
    const b = put(choices, 'button', grade.label)
    b.dataset.opinion = grade.score
    b.style.setProperty('--ink', grade.tone)
    b.onclick = () => {
      scores[chosen] = grade.score
      render()
    }
  }
  render()
}

async function watch({ tapes, plan, rules, info, local }) {
  const { prepareCase, sampleCase, labelOf, isOfficer, verdict, clockLabel } = tapes
  scales(rules)
  const stories = raw.cases.map(prepareCase)
  compare(stories[0], tapes, rules, await local('relations'))
  const viewport = $('#viewer'),
    world = $('#world'),
    layer = $('#overlay')
  const timeline = $('#timeline'),
    list = $('#contacts'),
    pair = $('#relate')
  const model = (c) => info.vesselInfo(c.model, catalog)
  const caption = (c) => (isOfficer(c) ? model(c).name : c.name)
  const restore = () => ({ spin: 0.69, pitch: 0.244, zoom: 1 })
  const degrees = { marshal: '巡缉', police: '执法', sentry: '哨卫' }
  const pressure = { lock: '锁定本舰', active: '攻击本舰', inbound: '信号在途' }
  const names = { patrol: '旁观视角', crime: '雪岫视角', sentry: '雪岫视角', expire: '雪岫视角' }
  const speeds = [1, 2, 0.5]
  let renderer,
    tape,
    view = restore(),
    ms = 0,
    subject = 0,
    wide = false,
    go = false,
    then = 0,
    speed = 0,
    pending = 0
  let signature = '',
    picked = '',
    lastEvent,
    buttons = new Map(),
    pins = [],
    drag
  function invalidate() {
    if (!pending) pending = requestAnimationFrame(draw)
  }
  function clear3d() {
    if (!renderer) return
    renderer.release()
    renderer = null
    world.hidden = true
    $('#follow').disabled = true
    report('已切换到关系图。可以继续选择舰船、查看许可和播放记录。')
    invalidate()
  }
  try {
    const { dutyScene } = await local('dutyscene')
    if (world.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })) {
      renderer = dutyScene(world, catalog, invalidate)
      world.addEventListener('webglcontextlost', clear3d, { once: true })
    }
  } catch (error) {
    console.warn('无法显示立体模型', error)
  }
  if (!renderer) {
    world.hidden = true
    $('#follow').disabled = true
    report('当前设备使用俯视关系图。选择一艘船，查看追踪对象和当时的交战许可。')
  }
  function play(value) {
    go = value
    then = performance.now()
    if (go && ms >= tape.duration) ms = 0
    $('#shape').setAttribute('d', go ? 'M2 1H6V17H2Z M10 1H14V17H10Z' : 'M2 1 15 9 2 17Z')
    $('#start').title = go ? '暂停' : '播放'
    $('#start').setAttribute('aria-label', go ? '暂停' : '播放')
    invalidate()
  }
  function choose(n) {
    if (n !== subject) view = restore()
    subject = n
    invalidate()
  }
  function seek(time, key) {
    play(false)
    ms = clamp(time, 0, tape.duration)
    if (key !== undefined) choose(key)
    invalidate()
  }
  function jump(event) {
    view = restore()
    seek(event.at, event.focus)
  }
  function open(key) {
    tape = stories.find((q) => q.key === key)
    wide = false
    picked = signature = ''
    lastEvent = undefined
    active($('#wide'), !renderer)
    show('#place', tape.zone)
    show('#grade', tape.security.toFixed(1))
    $('#grade').style.color = tape.security < 0.5 ? 'var(--gold)' : 'var(--cyan)'
    show('#pov', names[key])
    for (const entry of all('[data-case]')) active(entry, key === entry.dataset.case)
    timeline.max = tape.duration
    show('#duration', clockLabel(tape.duration))
    const nav = $('#events')
    nav.style.setProperty('--count', tape.events.length)
    nav.style.setProperty('--hand', tape.events.length === 6 ? 3 : tape.events.length)
    nav.replaceChildren()
    for (const event of tape.events) {
      const button = put(nav, 'button', '')
      button.dataset.ms = event.at
      put(button, 'small', clockLabel(event.at))
      button.append(event.name)
      button.onclick = () => jump(event)
    }
    jump(tape.firstEvent)
  }
  function roster(rows, selected) {
    const sig = rows.map((c) => [c.key, c.permit, c.peer, c.flag, c.pressure].join('/')).join(' ')
    const chase = (c) => rows.find((o) => o.peer === c.key)
    const peer = (c) => rows.find((o) => o.key === c.peer)
    if (sig !== signature || !list.firstChild) {
      const focus = document.activeElement?.dataset?.pick
      signature = sig
      buttons.clear()
      list.replaceChildren()
      for (const c of rows) {
        const pick = put(list, 'button', '')
        pick.className = 'contact'
        pick.dataset.role = c.flag
        pick.dataset.pick = c.key
        pick.onclick = () => choose(c.key)
        const img = put(pick, 'img', '')
        img.src = portraits[c.model]
        img.alt = ''
        const text = put(pick, 'span', '')
        const ticket = peer(c)
        put(text, 'strong', caption(c) + (isOfficer(c) ? ' · ' + degrees[c.flag] : ''))
        let state = labelOf(c)
        if (ticket) state = '追踪 ' + ticket.name
        else if (c.pressure) state = (c.flag ? state + ' · ' : '') + (pressure[c.pressure] || '')
        else if (chase(c)) state += ' · 被' + degrees[chase(c).flag]
        put(text, 'small', state)
        const permit = put(pick, 'b', verdict(c))
        if (c.permit === '') permit.className = 'open'
        buttons.set(c.key, pick)
      }
      if (!rows.length) put(list, 'p', '相关舰船已全部离场。')
      if (focus != null) (buttons.get(Number(focus)) || $('#start')).focus({ preventScroll: true })
    }
    for (const [key, button] of buttons) active(button, selected?.key === key)
    const partner = selected && (peer(selected) || chase(selected))
    const trace = sig + '>' + selected?.key
    if (trace !== picked) {
      picked = trace
      const oldFocus = pair.contains(document.activeElement)
      pair.replaceChildren()
      if (partner) {
        const link = put(pair, 'button', '')
        const clause = selected.peer >= 0 ? '正在追踪 ' + partner.name : caption(partner) + ' 正在追踪本目标'
        put(link, 'span', clause)
        put(link, 'small', '')
        link.setAttribute('aria-label', '切换至' + caption(partner) + '，' + clause)
        link.onclick = () => choose(partner.key)
        if (oldFocus) link.focus({ preventScroll: true })
      } else if (oldFocus) $('#start').focus({ preventScroll: true })
      const role = selected?.flag
      const hint = !selected
        ? '回到上一时刻，可以检查离场前的两艘舰船。'
        : role === 'marshal'
          ? '巡缉舰按个人安等追踪目标。点上方追踪对象核对它的交战许可。'
          : role === 'police'
            ? '执法舰响应高安区的违法交战。到场、首次处置和标记到期分别计时。'
            : role === 'sentry'
              ? '港区哨卫只在本地响应。嫌疑标记可随涉事者离开港区。'
              : role === 'criminal'
                ? '刑事标记生效，所有飞行员都可以合法交战。'
                : role === 'outlaw'
                  ? '个人安等达到公开通缉线，其他飞行员可合法交战。'
                  : role === 'suspect'
                    ? '嫌疑标记仍生效。是否有执法舰在场不影响这项许可。'
                    : selected.permit === 'own'
                      ? '这一段从本舰视角记录。列表中的许可也按本舰当时所见展示。'
                      : partner
                        ? '巡缉仍在继续。目标受保护，旁观者擅自交战会违法。'
                        : '此时目标受保护。锁定目标和主动交战会产生不同的后果。'
      show('#explain', hint)
    }
    if (partner) {
      const distance = Math.hypot(partner.x - selected.x, partner.y - selected.y, partner.z - selected.z)
      show('#relate small', distance.toFixed(1) + ' km ›')
    }
  }

  function draw(now) {
    pending = 0
    if (!tape) return
    if (go) {
      ms = Math.min(tape.duration, ms + Math.max(0, now - then) * speeds[speed])
      then = now
      if (ms >= tape.duration) play(false)
    }
    const { rows, event, index } = sampleCase(tape, ms)
    const sel = rows.find((c) => c.key === subject) || rows.find((c) => c.key === event.focus) || rows[0]
    if (sel) subject = sel.key
    const w = viewport.clientWidth,
      h = viewport.clientHeight
    const flat = !renderer
    const showAll = wide || flat || !sel
    active($('#follow'), !showAll)
    active($('#wide'), showAll)
    viewport.dataset.wide = String(showAll)
    viewport.dataset.index = index
    let projection
    if (renderer) {
      try {
        projection = renderer.draw(tape, rows, sel, { ...view, wide: showAll }, w, h, ms)
      } catch (error) {
        console.warn(error)
        clear3d()
        return
      }
    } else {
      world.dataset.loaded = 'flat'
      projection = plan.planView(tape, rows, w, h)
    }
    pins = plan.dutyPlot(layer, projection, rows, sel, w, h, flat, showAll)
    if (world.dataset.loaded !== 'pending') $('.waiting').hidden = true
    if (sel) {
      show('#unit', caption(sel))
      const m = model(sel)
      show('#model', (isOfficer(sel) ? m.family : m.name) + '　/　' + m.length + ' m')
    }
    roster(rows, sel)
    show('#clock', clockLabel(ms))
    timeline.value = tape.time[index]
    timeline.setAttribute('aria-valuetext', clockLabel(ms))
    ink(timeline)
    if (event !== lastEvent) {
      lastEvent = event
      show('#headline', event.name)
      show('#detail', event.description)
      for (const button of all('#events button')) active(button, Number(button.dataset.ms) === event.at)
    }
    if (go) invalidate()
  }
  for (const entry of all('[data-case]')) entry.onclick = () => open(entry.dataset.case)
  $('#follow').onclick = () => {
    wide = false
    view = restore()
    invalidate()
  }
  $('#wide').onclick = () => {
    wide = true
    invalidate()
  }
  $('#reset').onclick = () => jump(tape.events[0])
  $('#start').onclick = () => play(!go)
  $('#speed').onclick = () => {
    speed = (speed + 1) % speeds.length
    show('#speed', speeds[speed] + '×')
    $('#speed').setAttribute('aria-label', '播放速度 ' + speeds[speed] + ' 倍，点击切换')
  }
  timeline.oninput = () => seek(Number(timeline.value))
  viewport.onkeydown = (e) => {
    if (e.target !== viewport || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key === ' ') play(!go)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const sign = e.key === 'ArrowLeft' ? -1 : 1
      const steps = e.shiftKey ? 1000 : tape.interval
      seek(Math.round(ms / tape.interval) * tape.interval + sign * steps)
    } else if (e.key === 'Home') jump(tape.events[0])
    else if (e.key === 'End') seek(tape.duration)
    else return
    e.preventDefault()
  }
  function hit(e) {
    if (!pins.length) return
    const box = viewport.getBoundingClientRect()
    const dist = (q) => Math.hypot(e.clientX - box.left - q.x, e.clientY - box.top - q.y)
    const first = [...pins].sort((a, b) => dist(a) - dist(b))[0]
    if (first && dist(first) < 30) choose(first.key)
  }
  layer.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    viewport.focus({ preventScroll: true })
    if (pins.length) return hit(e)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ...view }
    layer.setPointerCapture(e.pointerId)
  }
  layer.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    view.spin = drag.spin - (e.clientX - drag.x) * 0.007
    view.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.007, -1.38, 1.38)
    invalidate()
  }
  layer.onlostpointercapture = () => {
    drag = null
  }
  layer.ondblclick = () => {
    view = restore()
    invalidate()
  }
  layer.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey || wide || !renderer) return
      if (viewport !== document.activeElement) return
      view.zoom = clamp(view.zoom * Math.exp(e.deltaY * 0.001), 0.59, 1.85)
      e.preventDefault()
      invalidate()
    },
    { passive: false },
  )
  document.onvisibilitychange = () => {
    if (document.hidden) play(false)
  }
  const resize = new ResizeObserver(invalidate)
  resize.observe(viewport)
  open('patrol')
}
try {
  await watch(await load())
} catch (error) {
  console.error(error)
  $('.waiting').textContent = '请在支持本地解压和 ES 模块的现代浏览器中打开'
  report('未能载入完整的离线回放。下方仍可以查看实机画面和操作说明。')
}
