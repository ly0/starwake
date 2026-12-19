import { icon, escapeHTML as escape } from './icons.js'
import { stars, groups, regions, gradeTint, starKinds, starTints, orbitalCode } from './galaxy.js'
import { bearingName, separation, KM_AU, KM_LY } from './astrometry.js'
import { heading, fieldAt, angles, radians, offset, angle } from './parallax.js'
import { optics } from './telescope.js'
import { skyTable, skySelection } from './skytable.js'
import { skyEllipse, skyAnchor } from './hammer.js'
import { skyInk, skyHit, localDoor, localPort } from './skyink.js'

const clamp = (x, min, max) => Math.max(min, Math.min(x, max))
const shortName = (n) => stars[n].name
const grade = (n) => stars[n].security.toFixed(1)
const coords = (q) =>
  heading(q.yaw) + '　' + (q.pitch < 0 ? '−' : '+') + (Math.abs(q.pitch) / radians).toFixed(2) + '°'
const caption = (key, symbol, label, text = '') =>
  `<button type="button" data-ht="${key}" title="${label}" aria-label="${label}">${symbol ? icon(symbol, 15) : ''}${text}</button>`

function controls(s, home, way) {
  const a = stars[home]
  return `<header>
    <strong>${icon('orbit', 17)}全天星图</strong>
    <div class="ht-tabs">
      ${caption('home', '', '本星座的全部成员与座内航道', groups[a.group].name)}
      ${caption('links', '', '只看有直达星门的主星', '直达 ' + a.links.length)}
      ${caption('away', '', '查看选中主星所在的星座', '目标星座')}
    </div>
    <div class="ht-select">
      ${caption('prev', 'left', '上一颗主星 [←]')}
      <select aria-label="选择主星"></select>
      ${caption('next', 'right', '下一颗主星 [→]')}
    </div>
    <div class="ht-side">
      ${caption('marks', 'target', '显示或隐藏航道和标记 [H]')}
      ${caption('close', 'close', '回到寻星镜 [Esc]')}
    </div>
  </header>
  <div class="ht-stage">
    <div class="ht-images">
      <canvas aria-hidden="true"></canvas>
      <canvas aria-label="点选一颗主星，拖动旋转天球，滚轮缩放" tabindex="0"></canvas>
    </div>
    <div class="ht-origin"><span>${shortName(home)}　/　${escape(bearingName(s, way, home))}</span><small data-field="observer"></small><button data-ht="port" title="从这里观测最近的空间站 [P]" hidden>${icon('station', 13)}<span data-field="port"></span>${icon('right', 13)}</button></div>
    <div class="ht-mode"><span data-field="mode"></span><small data-field="lanes"></small></div>
    <div class="ht-keys">${caption('minus', 'minus', '缩小 [−]')}${caption('reset', '', '恢复全天 [0]', '1×')}${caption('plus', 'plus', '放大选中主星 [+]')}${caption('aim', 'focus', '居中选中主星 [F]')}</div>
    <div class="ht-lat"><span data-field="cursor"></span><small data-field="bearing"></small></div>
  </div>
  <footer>
    <div class="ht-target"><small data-field="region"></small><strong><i></i><span data-field="name"></span><em data-field="grade"></em></strong><small data-field="type"></small></div>
    <div class="ht-range"><small>主星视距</small><strong data-field="distance"></strong><small data-field="light"></small></div>
    <button type="button" data-ht="door" title="在寻星镜中对准出发星门，沿最少跳数航线取第一跳，未计避让和经停">
      <small data-field="gate"></small><strong data-field="length"></strong><small data-field="host"></small></button>
    <div class="ht-actions">
    ${caption('plan', 'map', '在航线规划器中查看，不启动飞行', '规划')}
    ${caption('aimStar', 'optical', '回到寻星镜并对准这颗主星 [Enter]', '对准主星')}
    </div>
  </footer>`
}

export function heavens(s, home, way, start, done) {
  const box = document.createElement('dialog')
  box.id = 'heavens'
  box.setAttribute('aria-label', '全天星图')
  box.innerHTML = controls(s, home, way)
  document.body.append(box)
  const el = (q) => box.querySelector(q)
  const fields = Object.fromEntries(
    [...box.querySelectorAll('[data-field]')].map((n) => [n.dataset.field, n]),
  )
  const buttons = Object.fromEntries(
    [...box.querySelectorAll('[data-ht]')].map((n) => [n.dataset.ht, n]),
  )
  const write = (q, t) => {
    if (fields[q].textContent !== t) fields[q].textContent = t
  }
  const select = el('select'),
    stage = el('.ht-stage'),
    sheet = el('.ht-images')
  const [surface, canvas] = box.querySelectorAll('canvas')
  const c = canvas.getContext('2d')
  let eye = s.skySensor.visual(home, way) || fieldAt(home, way),
    table = skyTable(eye)
  let id = start,
    mode =
      stars[id].group === stars[home].group
        ? 'home'
        : stars[home].links.includes(id)
          ? 'links'
          : 'home'
  let state = skySelection(eye, id, mode)
  let yaw = table[id].yaw,
    pitch = 0,
    zoom = 1,
    tags = true
  let engine,
    lens,
    points,
    hits,
    hover,
    drag,
    near = null,
    alive = true,
    pending = 0,
    dirty = true
  const cursor = (x, y) => ({ x, y })
  function request() {
    if (alive && !pending) pending = requestAnimationFrame(paint)
  }
  function invalidate() {
    dirty = true
    request()
  }
  function updateOptions() {
    for (const key of ['home', 'links', 'away'])
      buttons[key].setAttribute('aria-pressed', String(key === mode))
    buttons.away.hidden = stars[id].group === stars[home].group
    const options = [...state.peers]
    if (!options.includes(id)) options.unshift(id)
    select.innerHTML = options
      .map(
        (n) =>
          `<option value="${n}">${shortName(n)}　${(table[n].distance / KM_LY).toFixed(2)} ly</option>`,
      )
      .join('')
    select.value = String(id)
    box.dataset.mode = mode
    box.dataset.system = home
    box.dataset.target = id
    box.dataset.way = way
    box.dataset.first = state.first
    box.dataset.exit = state.way
    box.dataset.hops = state.path.length
    const a = stars[id]
    write('name', a.name)
    write('grade', grade(id))
    write('region', regions[a.region].name + '　/　' + groups[a.group].name)
    write('type', starKinds[a.star] + '　·　#' + String(id).padStart(4, '0'))
    fields.grade.style.color = gradeTint(a.security)
    box.style.setProperty('--ht-tint', starTints[a.star])
    write(
      'mode',
      mode === 'links'
        ? '直达星系　' + state.peers.length
        : state.group.name + '　' + state.members.size + ' 颗主星',
    )
    write('lanes', state.links.length + ' 对星门　·　虚线表示连接')
    write(
      'gate',
      (state.path.length === 1 ? '直达门' : '最少 ' + state.path.length + ' 跳 · 首门') +
        '　' +
        shortName(state.first),
    )
    write('host', orbitalCode(stars[home], state.way) + (state.way === way ? '' : '　› 对准门址'))
    buttons.door.disabled = state.way === way
  }
  function updateRanges() {
    write(
      'observer',
      (engine ? '' : '轮廓 · ') +
        (s.trueSky && s.anchorView ? '航标视点' : '本舰视点') +
        '　·　' +
        (stars.length - 1).toLocaleString('en-US') +
        ' 颗远星',
    )
    const q = table[id]
    write('distance', (q.distance / KM_LY).toFixed(6) + ' ly')
    write('light', q.cover ? '遮挡 · ' + q.cover.name : coords(q))
    fields.light.classList.toggle('ht-shadow', !!q.cover)
    write('length', state.folded)
    const berth = state.port
    buttons.port.hidden = !berth
    if (berth) {
      write('port', '最近港 · ' + state.portLabel + '　' + state.portRange)
      box.dataset.port = berth.way
    }
  }

  function read() {
    const q = hover ? lens.ray(hover.x, hover.y) : null
    near = hover ? skyHit(hits, points, hover, false) : null
    canvas.style.cursor = drag ? 'grabbing' : near != null ? 'pointer' : 'grab'
    if (near === localPort) {
      const q = points.station
      write('cursor', state.portLabel + '　' + state.portRange)
      write('bearing', q.cover ? '遮挡 · ' + q.cover.name : '观测站址　' + coords(q))
    } else if (near === localDoor) {
      const d = points.exit
      write('cursor', stars[state.first].name + '门　' + state.folded)
      write('bearing', d.cover ? '遮挡 · ' + d.cover.name : '对准门址　' + coords(d))
    } else if (near != null) {
      const t = table[near]
      write(
        'cursor',
        shortName(near) +
          '　' +
          (near === home
            ? separation(t.distance / KM_AU)
            : (t.distance / KM_LY).toFixed(5) + ' ly'),
      )
      write('bearing', t.cover ? '遮挡 · ' + t.cover.name : coords(t))
    } else if (q) {
      write('cursor', coords(angles(q)))
      write('bearing', '距选中主星 ' + angle(offset(q, table[id].n)))
    } else {
      write('cursor', '中央经线 ' + heading(yaw))
      write('bearing', zoom === 1 ? '等面积投影　·　拖动旋转' : '拖动环视　·　点选主星')
    }
  }
  function paint() {
    pending = 0
    if (!alive) return
    const layout = dirty
    if (dirty) {
      const w = stage.clientWidth,
        h = stage.clientHeight
      if (w < 2 || h < 2) return
      const vertical = h > w * 1.12
      const size = Math.max(
        2,
        Math.floor(Math.min(vertical ? h - 8 : w - 8, (vertical ? w - 8 : h - 8) * 2) / 2) * 2,
      )
      lens = skyEllipse(yaw, size, zoom, pitch)
      lens.vertical = vertical
      box.dataset.axis = vertical ? 'column' : 'row'
      box.dataset.zoom = zoom
      box.dataset.tags = tags ? 'show' : 'hide'
      box.dataset.lens = engine ? 'optical' : 'outline'
      buttons.marks.setAttribute('aria-pressed', String(tags))
      buttons.reset.textContent = Number(zoom.toFixed(zoom < 10 ? 1 : 0)) + '×'
      buttons.plus.disabled = zoom >= 64
      buttons.minus.disabled = zoom <= 1
      sheet.style.width = lens.width + 'px'
      sheet.style.height = lens.height + 'px'
      // Clip only the camera plane. Labels can straddle the limb.
      surface.style.clipPath =
        zoom < Math.SQRT2 ? `ellipse(${50 * zoom}% ${50 * zoom}% at 50% 50%)` : 'none'
      const ratio = Math.min(s.saver ? 1 : 2, devicePixelRatio || 1)
      const W = Math.round(lens.width * ratio),
        H = Math.round(lens.height * ratio)
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      c.setTransform(W / lens.width, 0, 0, H / lens.height, 0, 0)
      points = table.map((t) => ({ ...t, ...lens.project(t.n) }))
      if (state.door && state.way !== way) {
        const d = state.door
        points.exit = {
          id: localDoor,
          ...lens.project(d.n),
          ...angles(d.n),
          cover: d.shadow?.center ? d.shadow.disc : null,
        }
      }
      if (state.port) {
        const d = state.port
        points.station = {
          id: localPort,
          ...lens.project(d.n),
          ...angles(d.n),
          cover: d.shadow?.center ? d.shadow.disc : null,
        }
      }
      if (engine) engine.draw(state.field, lens, ratio, 1, null, true)
      updateRanges()
      dirty = false
      hits = { marks: [], labels: [] }
    }
    read()
    if (layout) {
      const sensor = canvas.getBoundingClientRect()
      lens.reserved = [...stage.children]
        .filter((q) => q !== sheet)
        .map((q) => {
          const r = q.getBoundingClientRect()
          return { x: r.x - sensor.x, y: r.y - sensor.y, w: r.width, h: r.height }
        })
    }
    hits = skyInk(c, lens, points, state, id, near, tags, !engine)
    if (hover) read()
    box.dataset.labels = hits.labels.length
  }
  function frame(q) {
    yaw = q.yaw
    pitch = zoom === 1 ? 0 : q.pitch
    hover = null
    invalidate()
  }
  function choose(next, center) {
    if (next === home) {
      frame(table[home])
      return
    }
    if (!stars[next]) return
    id = next
    if (mode === 'away' && stars[id].group === stars[home].group) mode = 'home'
    state = skySelection(eye, id, mode)
    updateOptions()
    if (center) frame(table[id])
    else invalidate()
  }
  function step(d) {
    const a = state.peers,
      k = a.indexOf(id)
    choose(a[k < 0 ? (d > 0 ? 0 : a.length - 1) : (k + d + a.length) % a.length], true)
  }
  function magnify(k, q = table[id]) {
    zoom = clamp(zoom * k, 1, 64)
    frame(q)
  }
  function close(action) {
    if (!alive) return
    alive = false
    cancelAnimationFrame(pending)
    size.disconnect()
    window.removeEventListener('keydown', key, true)
    engine?.close()
    box.close()
    box.remove()
    done(action, action === 'port' ? state.port.way : action === 'door' ? state.first : id)
  }
  function activate(op) {
    if (!op || buttons[op]?.disabled) return
    if (op === 'close') return close()
    if (op === 'port' && state.port) return close('port')
    if (op === 'aimStar' || op === 'door' || op === 'plan') return close(op)
    if (op === 'prev' || op === 'next') return step(op === 'prev' ? -1 : 1)
    if (op === 'aim') return frame(table[id])
    if (op === 'minus' || op === 'plus') return magnify(op === 'minus' ? 0.5 : 2)
    if (op === 'reset') {
      zoom = 1
      return frame(table[id])
    }
    if (op === 'marks') {
      tags = !tags
      hover = null
      return invalidate()
    }
    if (['home', 'away', 'links'].includes(op)) {
      mode = op
      if (mode !== 'away') {
        zoom = 1
        const members = mode === 'home' ? groups[stars[home].group].members : stars[home].links
        return choose(members.includes(id) ? id : members.find((n) => n !== home), true)
      }
      const peers = groups[stars[id].group].members
      const radius = Math.max(...peers.map((n) => offset(table[n].n, table[id].n)))
      zoom = 2 ** clamp(Math.floor(Math.log2(1 / Math.max(0.01, radius))), 0, 6)
      choose(id, true)
    }
  }
  function key(e) {
    e.stopPropagation()
    if (e.target.matches('select') && e.key !== 'Escape') return
    const act = {
      escape: 'close',
      arrowleft: 'prev',
      arrowright: 'next',
      h: 'marks',
      p: 'port',
      enter: 'aimStar',
      f: 'aim',
      '+': 'plus',
      '=': 'plus',
      '-': 'minus',
      0: 'reset',
    }[e.key.toLowerCase()]
    if (!act) return
    if (e.key === 'Enter' && e.target.matches('button')) return
    e.preventDefault()
    activate(act)
  }
  box.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  box.onclick = (e) => activate(e.target.closest('button')?.dataset.ht)
  select.onchange = () => choose(+select.value, true)
  function at(e) {
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left,
      y = e.clientY - rect.top
    return lens.vertical ? cursor(y, rect.width - x) : cursor(x, y)
  }
  const held = new Map()
  const gesture = () => {
    const [a, b] = held.values()
    if (!b) return { ...a, span: 0 }
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      span: Math.max(2, Math.hypot(b.x - a.x, b.y - a.y)),
    }
  }
  const capture = (moved) => {
    const p = gesture()
    const source = skyEllipse(yaw, lens.width, zoom, pitch)
    drag = { ...p, yaw, pitch, zoom, moved, n: source.ray(p.x, p.y) }
  }
  function steer(anchor, p, next) {
    zoom = clamp(next, 1, 64)
    const q = skyAnchor(anchor, p.x, p.y, lens.width, zoom, { yaw, pitch })
    if (q) {
      yaw = q.yaw
      pitch = q.pitch
    } else if (zoom === 1) pitch = 0
    hover = null
    invalidate()
    return !!q
  }
  canvas.onpointerdown = (e) => {
    if (!lens || e.button !== 0 || held.size >= 2) return
    held.set(e.pointerId, at(e))
    canvas.setPointerCapture(e.pointerId)
    canvas.focus({ preventScroll: true })
    capture(held.size > 1)
  }
  canvas.onpointermove = (e) => {
    if (!lens) return
    if (!drag) {
      if (e.pointerType === 'mouse') {
        hover = at(e)
        request()
      }
      return
    }
    if (!held.has(e.pointerId)) return
    held.set(e.pointerId, at(e))
    const p = gesture(),
      dx = p.x - drag.x,
      dy = p.y - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 4) return
    drag.moved = true
    if (!steer(drag.n, p, drag.span ? (drag.zoom * p.span) / drag.span : zoom)) {
      yaw = drag.yaw - dx / (lens.focal * Math.max(0.15, Math.cos(drag.pitch)))
      pitch = zoom === 1 ? 0 : clamp(drag.pitch + dy / lens.focal, -Math.PI / 2, Math.PI / 2)
    }
  }
  function release(e) {
    if (!held.delete(e.pointerId)) return
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (held.size) return capture(true)
    const tap = drag && !drag.moved && e.type === 'pointerup'
    drag = null
    const p = at(e)
    hover = e.pointerType === 'mouse' ? p : null
    if (tap) {
      const n = skyHit(hits, points, p, e.pointerType !== 'mouse')
      if (n === localDoor) return close('door')
      if (n === localPort) return close('port')
      if (n != null) choose(n, false)
    }
    request()
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
  canvas.onpointerleave = () => {
    hover = null
    request()
  }
  canvas.onwheel = (e) => {
    if (!lens || drag || !e.deltaY) return
    e.preventDefault()
    const p = at(e)
    const anchor = skyEllipse(yaw, lens.width, zoom, pitch).ray(p.x, p.y)
    steer(anchor, p, zoom * (e.deltaY > 0 ? 0.5 : 2))
  }
  const size = new ResizeObserver(invalidate)
  window.addEventListener('keydown', key, true)
  updateOptions()
  box.showModal()
  canvas.focus({ preventScroll: true })
  size.observe(stage)
  try {
    engine = optics(surface, invalidate, 'hammer')
  } catch {
    surface.hidden = true
  }
  surface.addEventListener(
    'webglcontextlost',
    () => {
      if (!alive) return
      surface.hidden = true
      engine?.close()
      engine = null
      invalidate()
    },
    { once: true },
  )
  invalidate()
  return {
    close,
    track(next) {
      if (!next || next === eye || !alive) return
      eye = next
      table = skyTable(eye)
      state = skySelection(eye, id, mode)
      invalidate()
    },
  }
}
