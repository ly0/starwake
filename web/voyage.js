import { icon } from './icons.js'
import { stars, regions, groups, passages } from './galaxy.js'
import { separation, KM_AU } from './astrometry.js'
import { observer, distance, scale, sideView } from './orbitalframe.js'
import {
  location,
  move,
  relativeTo,
  KM_LY,
  formatLength,
  displayName,
  constellation,
} from './lightyear.js'
import {
  viewingBox,
  getFrame,
  motion,
  pivotFor,
  screenSpace,
  zoomAt,
  clamp,
} from './voyageframe.js'
import { voyageArt } from './voyageart.js'

const labels = {
  cluster: '星座',
  orbit: '参考轨道',
  link: '星门连接',
  site: '设施',
  deep: '深空门址',
  warp: '折航',
}
const dot = { orbit: 'planet', link: 'link', site: 'station', deep: 'orbit', warp: 'slip' }
const action = (key, title, glyph, txt = '') =>
  `<button type="button" data-tour="${key}" title="${title}" aria-label="${title}">${glyph ? icon(glyph, 17) : ''}${txt}</button>`
const tag = (shot) =>
  shot.type === 'site'
    ? shot.gate
      ? shot.stop
        ? '终点门'
        : shot.role === 'in'
          ? '接收门'
          : '出发门'
      : shot.port
        ? '空间站'
        : '航标'
    : labels[shot.type]
const square = (name, action, label) =>
  `<button type="button" data-tour="${action}" title="${label}" aria-label="${label}">${icon(name, 18)}</button>`
function primary(shot) {
  if (shot.type === 'warp') return separation(shot.au)
  if (['cluster', 'link'].includes(shot.type)) return shot.ly.toFixed(3) + ' 光年'
  if (shot.type === 'deep') return formatLength(shot.km)
  if (shot.type === 'orbit') return formatLength(shot.altitude)
  if (shot.drop) return formatLength(shot.drop)
  if (shot.use) return formatLength(shot.use)
  return shot.stop ? (shot.port ? '站外' : '航标') : shot.port ? '停靠点' : '作业点'
}
function textFor(shot, trace) {
  if (shot.type === 'cluster')
    return [
      shot.selected ? '主星间直距' : '星座跨度 · 最远两颗主星',
      stars[shot.a.id].name +
        '　↔　' +
        stars[shot.b.id].name +
        ' · ' +
        (shot.direct ? '有直达门' : '无直达门'),
      '点选成员星系，从' + stars[shot.p.id].name + '量距',
    ]
  if (shot.type === 'warp')
    return [
      shot.role === 'land' && trace.jumps
        ? trace.report.landing?.stop
          ? '接收门到终点'
          : '接收门到港口'
        : '航区间直距',
      shot.time.toFixed(1) + ' 秒 · 不含接近与过门',
    ]
  if (shot.type === 'link') {
    const au = shot.pairKm / KM_AU
    return [
      '主星间直距 · ' + passages[shot.kind],
      '两处门址间 ' + Math.round(au).toLocaleString('en-US') + ' AU',
      '通过门对，不消耗这段折航里程',
    ]
  }
  if (shot.type === 'deep') return ['距最近行星球心', '星门独立位于深空']
  if (shot.type === 'orbit')
    return [
      '距表面高度',
      '距球心 ' + formatLength(shot.km) + ' · 半径 ' + formatLength(shot.radius),
    ]
  if (shot.stop)
    return shot.gate
      ? ['折航落点距门', '到门前停船 · 不过门']
      : shot.port
        ? [shot.drop ? '落点距停靠信标' : '抵达站外', '到站外停船 · 不自动停靠']
        : ['终点航标', '折航至此处待机']
  if (shot.gate && shot.role === 'in')
    return ['接收球面距门缘', '方位随机 · 离门隐匿最多 60 秒']
  if (shot.gate && shot.observation) return ['观测带距门缘', '只到门前 · 过门请再按 D']
  if (shot.gate && shot.drop) return ['自动导航落点距门缘', '继续接近至 ' + shot.use + ' km 内可通过']
  if (shot.gate) return ['通行范围', '本航段从门区开始']
  if (shot.port)
    return [
      shot.role === 'land' ? '终点' : '起点',
      shot.compare ? '距接收门的参考港口' : '距离从港口引航标量起',
    ]
  return [trace.example ? '参考起点' : '折航起点', '本地航区坐标原点']
}
function template(trace) {
  const { from, destination: end, shots } = trace
  const single = from === end && !trace.jumps
  const route = stars[from].name + (single ? '' : '　→　' + stars[end].name)
  const steps = shots
    .map(
      (
        s,
      ) => `<button type="button" class="survey-stop" data-stage="${s.index}" data-kind="${s.type}" title="${displayName(s)} · ${s.caption}">
 <i>${icon(s.gate && s.type === 'site' ? 'gate' : dot[s.type], 15)}</i><span>${tag(s)}</span><b>${s.compare && s.type === 'warp' ? '到港参考' : primary(s)}</b></button>`,
    )
    .join('')
  return `<div class="voyage-layout">
 <header class="voyage-head">
   <div>${icon('orbit', 22)}<strong>航线巡览</strong><small>${trace.example ? '航程预览' : '已选航线'}</small></div>
   <span>${route}</span>
   <em>${trace.jumps} 跳 · ${separation(trace.report.au) || ''}</em>
   ${action('exit', '关闭巡览，返回星图', 'close', '<span>返回星图</span>')}
 </header>
 <div class="voyage-screen">
  <canvas tabindex="0" aria-label="立体航线。拖动旋转，滚轮缩放，左右方向键切换观测点，空格播放"></canvas>
  <section class="voyage-record" aria-live="polite"></section>
  <div class="voyage-legend">
     <div class="voyage-meter"><i></i><strong></strong><span></span></div>
     <small>拖动旋转　·　Shift 平移　·　滚轮缩放　·　双击聚焦</small>
  </div>
  <span class="voyage-note" hidden></span>
  <div class="voyage-tools">
    ${square('plus', 'plus', '放大')}${square('minus', 'minus', '缩小')}${square('target', 'reset', '恢复当前观测点')}
    ${square('orbit', 'side', '将两端转到正侧，展开三维间距')}${square('focus', 'top', '垂直俯视')}
  </div>
  <div class="voyage-zoom"><div class="zoom-line" title="拖动调节视野宽度" role="slider" tabindex="0" aria-label="视野宽度" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100"></div><i></i>${[
    ['1 光年', KM_LY],
    ['100 AU', KM_AU * 100],
    ['1 AU', KM_AU],
    ['1 万 km', 10000],
    ['10 km', 10],
  ]
    .map(
      ([name, n]) =>
        `<button type="button" data-span-km="${n}" title="将视野宽度调整至 ${name}"><b>${name}</b></button>`,
    )
    .join('')}<em></em></div>
  <div class="voyage-tip" hidden></div>
 </div>
 <footer class="voyage-controls">
  <div class="voyage-transport">
   <div class="voyage-paging">${action('previous', '上一处 · 方向键左', 'left')}
    <button type="button" data-tour="play" aria-label="播放巡览" title="播放或暂停 · 空格"></button>
    ${action('next', '下一处 · 方向键右', 'right')}<b></b></div>
   <div class="voyage-path"><span></span><small></small></div>
   <div class="voyage-setting">${action('cluster', '查看所属星座及其跨度 · C', 'map', '<span>星座</span>')}${action('inspect', '打开这一处的星系轨道', 'orbit', '<span>星系轨道</span>')}${action('plan', '返回航线规划，选择目的港', 'flag', '<span>设为目的港</span>')}</div>
  </div>
  <div class="voyage-rail" aria-label="巡览观测点">${steps}</div>
 </footer>
 </div>`
}
const logLimit = Math.log(KM_LY * 16)
const logSpan = (n) => clamp(1 - Math.log(n) / logLimit)
const widthFor = (t) => Math.exp(logLimit * (1 - clamp(t)))
const speed = () => (matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1)

export function mountVoyage(node, trace, { pilot = '', catalog, inspect, plan }) {
  const root = document.createElement('dialog')
  root.className = 'voyage'
  root.setAttribute('aria-label', '航线巡览')
  root.innerHTML = template(trace)
  node.appendChild(root)
  const $ = (s) => root.querySelector(s)
  const cvs = $('canvas'),
    rail = $('.voyage-rail'),
    panel = $('.voyage-record'),
    tip = $('.voyage-tip')
  const controls = (name) => $('[data-tour="' + name + '"]')
  const play = controls('play')
  const canvas = cvs.getContext('2d', { alpha: false })
  const meter = $('.voyage-meter'),
    note = $('.voyage-note'),
    zoom = $('.voyage-zoom')
  for (const b of zoom.querySelectorAll('button'))
    b.style.top = logSpan(+b.dataset.spanKm) * 100 + '%'
  const ruler = zoom.querySelector('.zoom-line')
  const { shots } = trace
  let inspection = null
  const active = () => inspection ?? shots[index]
  let box,
    screen,
    index = 0,
    view,
    turn = null,
    drawing = 0,
    painted = null,
    over = null
  let playing = false,
    until = 0,
    open = true,
    wake = 0,
    epoch = performance.now()
  let resumeAfter = false
  const pointers = new Map()
  function redraw() {
    if (!drawing && open && root.isConnected) drawing = requestAnimationFrame(render)
  }
  const draw = voyageArt(trace, catalog, pilot, redraw)
  const parent = node.closest('#dialog')
  const close = () => {
    if (!open) return
    open = false
    document.removeEventListener('visibilitychange', visibility)
    parent?.removeEventListener('close', close)
    cancelAnimationFrame(drawing)
    clearTimeout(wake)
    resizer.disconnect()
    if (root.open) root.close()
    root.remove()
  }
  const setText = (el, value) => {
    if (el.textContent !== value) el.textContent = value
  }
  function message(t) {
    note.hidden = !t
    if (t) setText(note, t)
  }
  function render(t) {
    drawing = 0
    if (!open || !root.isConnected) return close()
    if (!box || document.hidden) return
    const stamp = performance.now()
    let prior = null
    if (turn) {
      const q = clamp((stamp - turn.birth) / turn.duration)
      view = turn.at(q)
      if (q === 1) {
        turn = null
        delete root.dataset.moving
        until = stamp + 2350
      } else prior = turn.previous
    }
    screen = screenSpace(view, box)
    canvas.setTransform(cvs.width / box.w, 0, 0, cvs.height / box.h, 0, 0)
    const shot = active()
    painted = draw(canvas, screen, shot, (t - epoch) / 1000, over, prior)
    const { scale, model, blocked } = painted
    if (root.dataset.visible !== String(painted.visible)) root.dataset.visible = painted.visible
    const label = scale.text
    setText(meter.querySelector('strong'), label)
    meter.querySelector('i').style.width = scale.px + 'px'
    setText(meter.querySelector('span'), '视野宽 ' + formatLength(box.w / screen.k))
    const altitude = logSpan(box.w / screen.k)
    zoom.querySelector('em').style.top = altitude * 100 + '%'
    const now = String(Math.round(altitude * 100))
    if (ruler.getAttribute('aria-valuenow') !== now) ruler.setAttribute('aria-valuenow', now)
    const labelText = formatLength(box.w / screen.k)
    if (ruler.getAttribute('aria-valuetext') !== labelText)
      ruler.setAttribute('aria-valuetext', labelText)
    message(blocked ? '母天体遮挡 · 保留航点标记' : model && !model.real ? '设施俯视图' : null)
    const art = model?.real ? 'mesh' : model ? 'plan' : painted.discs ? 'disc' : 'map'
    if (root.dataset.render !== art) root.dataset.render = art
    if (playing && !turn && stamp >= until) {
      if (index + 1 >= shots.length) setPlay(false)
      else show(index + 1)
    }
    if (turn || playing) redraw()
    else if (model && speed()) {
      clearTimeout(wake)
      wake = setTimeout(redraw, 60)
    }
  }
  function stopTurn() {
    turn = null
    delete root.dataset.moving
  }
  function clearHover() {
    over = null
    tip.hidden = true
    cvs.classList.remove('on-pin')
  }
  function go(next, previous, animated = true) {
    clearHover()
    stopTurn()
    if (view && animated && speed()) {
      turn = {
        ...motion(view, next, pivotFor(previous, active()), box),
        previous,
        birth: performance.now(),
      }
      root.dataset.moving = 'true'
    } else view = next
    until = performance.now() + 2350
    redraw()
  }
  function setPlay(value) {
    playing = value
    play.setAttribute('aria-label', playing ? '暂停巡览' : '播放巡览')
    play.setAttribute('aria-pressed', String(playing))
    play.innerHTML = playing
      ? '<span class="voyage-pause"></span>暂停'
      : '<span class="voyage-start"></span>播放'
    until = performance.now() + 1900
    redraw()
  }
  function centerRail() {
    const cell = rail.children[index]
    if (!cell) return
    const x = cell.offsetLeft
    if (x < rail.scrollLeft + 16 || x + cell.offsetWidth > rail.scrollLeft + rail.clientWidth - 16)
      rail.scrollLeft = Math.max(0, x + cell.offsetWidth * 0.5 - rail.clientWidth * 0.5)
  }
  function show(i, animated = true, peek = null, lens = null) {
    const before = active()
    if (!shots[i]) return
    inspection = peek
    const item = peek ?? shots[i]
    rail.children[index]?.removeAttribute('aria-current')
    index = i
    rail.children[i].setAttribute('aria-current', 'step')
    centerRail()
    const star = stars[item.p.id]
    root.dataset.step = i
    root.dataset.section = item.section
    root.dataset.group = star.group
    if (inspection) {
      root.dataset.extent = inspection.a.id + '-' + inspection.b.id
    } else delete root.dataset.extent
    root.dataset.type = item.type
    root.dataset.system = star.id
    root.dataset.site = item.p.way
    const [head, lead, body] = textFor(item, trace)
    panel.innerHTML = `<div class="voyage-chapter">${item.compare ? '到港参考　·　' : ''}${tag(item)}　·　${displayName(item)}</div>
    <h2>${item.caption
      .split(' → ')
      .map((v, i) => '<span>' + (i ? '→ ' : '') + v + '</span>')
      .join(' ')}</h2><div class="voyage-value"><b>${primary(item)}</b><span>${head}</span></div>
    <p>${lead}${body ? '<br>' + body : ''}</p>`
    const stage = trace.sectors[item.section]
    setText(
      $('.voyage-path span'),
      (item.compare ? '到港参考' : stage.label) +
        '　·　' +
        regions[star.region].name +
        '　/　' +
        groups[star.group].name,
    )
    if (inspection) setText($('.voyage-path small'), '虚线量距，实线表示星门连接')
    else if (item.compare) setText($('.voyage-path small'), '当前导航止于接收门，本段仅供比较')
    else if (trace.example) setText($('.voyage-path small'), '巡览不会让飞船离港')
    else setText($('.voyage-path small'), '仅查看航线，实际导航从当前位置出发')
    setText($('.voyage-paging b'), i + 1 + ' / ' + shots.length)
    controls('previous').disabled = !i
    controls('next').disabled = i === shots.length - 1
    controls('side').disabled = !item.b
    const toggle = controls('cluster')
    toggle.setAttribute('aria-pressed', String(!!inspection))
    toggle.title = inspection ? '返回当前航段 · C' : '查看所属星座及其跨度 · C'
    toggle.setAttribute('aria-label', toggle.title)
    setText(toggle.querySelector('span'), inspection ? '返回航段' : '星座')
    controls('inspect').hidden = !inspect
    controls('plan').hidden = !plan || !trace.comparison || !!inspection
    go(lens ?? getFrame(item, box, catalog, pilot), before, animated)
  }

  function size() {
    const w = cvs.clientWidth,
      h = cvs.clientHeight
    if (w < 1 || h < 1) return
    const density = Math.min(2, devicePixelRatio || 1)
    if (box && w === box.w && h === box.h && Math.round(w * density) === cvs.width) return
    cvs.width = Math.round(w * density)
    cvs.height = Math.round(h * density)
    box = viewingBox(w, h)
    show(index, false, inspection)
  }
  const resizer = new ResizeObserver(() => {
    if (!root.isConnected) return close()
    size()
  })
  const lookup = (x, y) => {
    if (!painted) return null
    let score = Infinity,
      hit = null
    for (const h of painted.hits) {
      if (h.tag && x >= h.tag.l && x <= h.tag.r && y >= h.tag.t && y <= h.tag.d) return h
      const r = Math.hypot(x - h.x, y - h.y)
      if (r > h.r + 6) continue
      const price = r + (h.role === 'body' ? 3 : 0)
      if (price < score) {
        score = price
        hit = h
      }
    }
    return hit
  }
  const zoomHere = (at, factor, x, y) => {
    if (!view || !box) return
    setPlay(false)
    stopTurn()
    view = zoomAt(view, box, factor, x, y, at)
    clearHover()
    redraw()
  }
  const pivot = () => active().p
  const altitude = (km, animated = true) => {
    const point = pivot()
    go(
      { point, span: clamp((km * box.min) / box.w, 0.35, KM_LY * 210), frame: view.frame },
      active(),
      animated,
    )
  }
  const seek = (ev) => {
    const b = ruler.getBoundingClientRect()
    altitude(widthFor((ev.clientY - b.top) / b.height), false)
  }
  ruler.addEventListener('pointerdown', (ev) => {
    ev.preventDefault()
    ruler.setPointerCapture(ev.pointerId)
    setPlay(false)
    seek(ev)
  })
  ruler.addEventListener('pointermove', (ev) => {
    if (ruler.hasPointerCapture(ev.pointerId)) seek(ev)
  })
  ruler.addEventListener('keydown', (ev) => {
    const k = ev.key
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(k)) return
    ev.preventDefault()
    ev.stopPropagation()
    const step = k.startsWith('Page') ? 0.1 : 0.014
    const value = logSpan(box.w / screen.k)
    setPlay(false)
    altitude(
      widthFor(k === 'Home' ? 0 : k === 'End' ? 1 : value + (k.endsWith('Up') ? -step : step)),
      false,
    )
  })
  const canvasPoint = (ev) => {
    const b = cvs.getBoundingClientRect()
    return [ev.clientX - b.left, ev.clientY - b.top]
  }
  function rotate(dx, dy) {
    stopTurn()
    view = {
      ...view,
      frame: observer(
        view.frame.yaw + dx,
        clamp(view.frame.tilt + dy, -Math.PI * 0.5, Math.PI * 0.5),
      ),
    }
    clearHover()
    redraw()
  }
  function control(key) {
    if (key === 'exit') return close()
    if (key === 'play') {
      if (!playing && index === shots.length - 1) show(0)
      else if (inspection) show(index)
      setPlay(!playing)
      return
    }
    setPlay(false)
    const shot = active()
    if (key === 'cluster') return show(index, true, inspection ? null : constellation(shot))
    if (key === 'inspect' && inspect) {
      close()
      const { id, way } = shot.p
      if (shot.type === 'cluster' && shot.selected) return inspect(shot.b.id, 0)
      if (shot.type === 'warp') return inspect(id, shot.b.way, way)
      return inspect(id, way)
    }
    if (key === 'plan' && plan) {
      close()
      return plan(trace.destination, trace.end)
    }
    if (key === 'next') return show(index + 1)
    if (key === 'previous') return show(index - 1)
    if (key === 'reset') return show(index, true, inspection ? constellation(shots[index]) : null)
    if (key === 'plus' || key === 'minus')
      return zoomHere(null, key === 'plus' ? 1.6 : 0.625, box.cx, box.cy)
    if (key === 'top') return go(getFrame(shot, box, catalog, pilot, observer()), shot)
    if (key === 'side' && shot.b) {
      let a = shot.a ?? shot.p,
        b = shot.b
      if (shot.type === 'link') {
        a = location(a.id)
        b = location(b.id)
      }
      return go(getFrame(shot, box, catalog, pilot, sideView([0, 0, 0], relativeTo(a, b))), shot)
    }
  }
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b) return
    const d = b.dataset
    if (d.stage !== undefined) {
      setPlay(false)
      show(+d.stage)
    }
    if (d.spanKm) {
      setPlay(false)
      altitude(+d.spanKm)
    }
    if (d.tour) control(d.tour)
  })
  root.addEventListener('keydown', (ev) => {
    ev.stopPropagation()
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return
    if (ev.shiftKey && ev.key.startsWith('Arrow')) {
      ev.preventDefault()
      setPlay(false)
      const d = Math.PI / 12
      return rotate(
        ev.key === 'ArrowRight' ? d : ev.key === 'ArrowLeft' ? -d : 0,
        ev.key === 'ArrowUp' ? -d : ev.key === 'ArrowDown' ? d : 0,
      )
    }
    const action = {
      c: 'cluster',
      C: 'cluster',
      ArrowRight: 'next',
      ArrowLeft: 'previous',
      ' ': 'play',
      Escape: 'exit',
      r: 'reset',
      R: 'reset',
      '+': 'plus',
      '=': 'plus',
      '-': 'minus',
    }[ev.key]
    if (!action) return
    ev.preventDefault()
    if (!ev.repeat || ev.key.startsWith('Arrow')) control(action)
  })
  root.addEventListener('keyup', (ev) => ev.stopPropagation())
  cvs.addEventListener(
    'wheel',
    (ev) => {
      ev.preventDefault()
      if (pointers.size) return
      const [x, y] = canvasPoint(ev)
      zoomHere(
        lookup(x, y)?.spot,
        Math.exp(clamp(-ev.deltaY * (ev.deltaMode === 1 ? 0.044 : 0.003), -0.65, 0.65)),
        x,
        y,
      )
    },
    { passive: false },
  )
  cvs.addEventListener('dblclick', (ev) => {
    const [x, y] = canvasPoint(ev)
    const p = lookup(x, y)
    setPlay(false)
    if (!p) return control('reset')
    if (inspection && inspection.members.includes(p.id) && p.role === 'star') return
    const which = shots
      .filter((s) => s.p.id === p.spot.id && s.p.way === p.spot.way && s.type === 'site')
      .sort((a, b) => Math.abs(a.index - index) - Math.abs(b.index - index))[0]
    if (which && which.index !== index && p.role === 'way') return show(which.index)
    const target =
      p.role === 'star'
        ? KM_AU * 110
        : p.role === 'body'
          ? stars[p.id].bodies[p.way - 5][3] * 4.5
          : view.span / 2
    go(
      {
        point: p.spot,
        span: Math.max(0.35, Math.min(view.span * 0.82, target)),
        frame: view.frame,
      },
      active(),
    )
  })
  const spread = () => {
    const [[u, v], [x, y]] = [...pointers.values()]
    return [(u + x) * 0.5, (v + y) * 0.5, Math.max(1, Math.hypot(x - u, y - v))]
  }
  let tap
  cvs.addEventListener('pointerdown', (ev) => {
    if (![0, 2].includes(ev.button)) return
    cvs.setPointerCapture(ev.pointerId)
    pointers.set(ev.pointerId, canvasPoint(ev))
    tap = inspection && pointers.size === 1 ? canvasPoint(ev) : null
    setPlay(false)
    stopTurn()
    clearHover()
  })
  cvs.addEventListener('pointermove', (ev) => {
    const [x, y] = canvasPoint(ev)
    const last = pointers.get(ev.pointerId)
    if (!last) {
      if (ev.pointerType === 'touch' || turn || playing) return
      const pin = lookup(x, y)
      if (over?.name !== pin?.name) {
        over = pin
        cvs.classList.toggle('on-pin', !!pin)
        redraw()
      }
      tip.hidden = !pin
      if (pin) {
        const mark = active()
        const star = mark.type === 'cluster' || (mark.type === 'link' && pin.role === 'star')
        const d = distance(relativeTo(star ? location(mark.p.id) : mark.p, pin.spot))
        const local = mark.type === 'site' && mark.gate && (pin.role === 'entry' || mark.role === 'in')
        tip.textContent =
          pin.name +
          (local ? '　·　距门缘 ' + formatLength(mark.drop) + (mark.role === 'in' ? '　·　方位随机' : '') :
            d > 0.00001
              ? '　·　距' + (star ? stars[mark.p.id].name : '本段起点') + ' ' + formatLength(d)
              : '')
        tip.style.left = clamp(x + 17, 4, Math.max(5, box.w - tip.offsetWidth - 5)) + 'px'
        tip.style.top = clamp(y + 14, 4, Math.max(5, box.h - tip.offsetHeight - 7)) + 'px'
      }
      return
    }
    const old = pointers.size > 1 ? spread() : null
    pointers.set(ev.pointerId, [x, y])
    const dx = x - last[0],
      dy = y - last[1]
    if (tap && Math.hypot(tap[0] - x, tap[1] - y) > 5) tap = null
    if (tap) return
    if (old || ev.shiftKey || ev.buttons & 2) {
      const cur = old ? spread() : null
      if (old) zoomHere(null, cur[2] / old[2], old[0], old[1])
      const local = view.frame.world([old ? old[0] - cur[0] : -dx, old ? old[1] - cur[1] : -dy, 0])
      view = { ...view, point: move(view.point, scale(local, view.span / box.min)) }
      redraw()
    } else rotate(dx * 0.005, dy * 0.005)
  })
  cvs.addEventListener('pointerleave', () => {
    clearHover()
    redraw()
  })
  cvs.addEventListener('pointerup', (ev) => {
    if (!tap || !inspection) return
    const [x, y] = canvasPoint(ev)
    const pin = lookup(x, y)
    if (
      Math.hypot(tap[0] - x, tap[1] - y) <= 5 &&
      pin?.role === 'star' &&
      inspection.members.includes(pin.id)
    ) {
      const group = constellation(shots[index], pin.id)
      show(index, false, group, view)
    }
    tap = null
  })
  for (const e of ['pointerup', 'lostpointercapture', 'pointercancel'])
    cvs.addEventListener(e, (v) => pointers.delete(v.pointerId))
  cvs.addEventListener('contextmenu', (e) => e.preventDefault())
  function visibility() {
    if (document.hidden) {
      resumeAfter = playing
      setPlay(false)
    } else {
      if (resumeAfter) setPlay(true)
      redraw()
    }
  }
  document.addEventListener('visibilitychange', visibility)
  root.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  root.addEventListener('close', close)
  parent?.addEventListener('close', close)
  root.showModal()
  resizer.observe(cvs)
  setPlay(false)
  size()
  cvs.focus({ preventScroll: true })
}
