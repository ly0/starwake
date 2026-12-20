import { icon, escapeHTML as esc } from './icons.js'
import { projection } from './planisphere.js'
import { interpolatePoint, saturate, headingDelta, offsetPoint, rangeBearing } from './crust.js'
import {
  available,
  label,
  kindOf,
  badge,
  logged,
  position,
  range,
  fieldLocation,
  action,
  boardList,
} from './flightcards.js'

export function pageMap(plan, state) {
  const btn = (id, name) => `<button data-air="proj-${id}">${name}</button>`
  const local = available(plan, 0)
  return `<main class="da-sheet da-atlas">
 <div class="da-sheet-head"><h2>${icon('planet', 22)}　${esc(plan.chart.name)}</h2>${action('hide', '收起', 'close', 'L')}</div>
 <div class="da-split">
  <section class="da-plates">
   <div class="da-tape"><div>${btn('globe', '星球')}${btn('flat', '全域')}${local ? btn('local', '近地') : ''}</div>
   <section>${action('locate', '本舰', 'locate')}${action('aim', '目标', 'focus')}${action('less', '缩小', 'minus')}${action('plus', '放大', 'plus')}</section></div>
   <div class="da-map"><canvas aria-label="可旋转的星球地图"></canvas><span></span></div>
   <div class="da-caption">${local ? '拖动旋转或平移　·　滚轮缩放　·　点选地表设航点' : '点选信号切换导航目标'}</div>
  </section>
  <aside><div class="da-fixhead">导航目标 <small>大圆距离</small></div>
  <div class="da-waylist">${boardList(plan, state)}</div>
  <div class="da-auto">${action('next', '下一目标', 'right', 'N')}${action('plot', '引导飞行', 'send', 'R', 'da-accent')}</div></aside>
 </div></main>`
}

const { sin, cos, PI, hypot, min, max } = Math
const bound = (n, l, h) => max(l, min(h, n))
function paintGrid(ctx, place, proj, w, h, mode, chart) {
  const { axis, radiusPX, metres } = proj
  ctx.lineWidth = 0.78
  ctx.strokeStyle = 'rgba(179,225,244,.22)'
  if (mode === 'local') {
    const step =
      [25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 25000].find((v) => v >= metres * 49) || 50000
    const d = step / metres
    ctx.beginPath()
    for (let x = (w / 2) % d; x < w; x += d) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (let y = (h / 2) % d; y < h; y += d) {
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
    }
    ctx.stroke()
    ctx.fillStyle = '#d8f1ff'
    ctx.fillRect(16, h - 17, d, 1)
    ctx.fillRect(16, h - 22, 1, 6)
    ctx.fillRect(16 + d, h - 22, 1, 6)
    ctx.font = '11px system-ui'
    ctx.fillText(range(step), 16, h - 28)
    return
  }
  if (mode === 'globe') {
    const halo = ctx.createRadialGradient(w / 2, h / 2, radiusPX, w / 2, h / 2, radiusPX + 21)
    halo.addColorStop(0, 'rgba(124,204,255,.34)')
    halo.addColorStop(0.21, 'rgba(66,153,213,.143)')
    halo.addColorStop(1, 'rgba(56,129,213,0)')
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, radiusPX + 21, 0, PI * 2)
    ctx.arc(w / 2, h / 2, radiusPX, 0, PI * 2, true)
    ctx.fillStyle = halo
    ctx.fill()
    ctx.strokeStyle = 'rgba(168,224,255,.42)'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, radiusPX, 0, PI * 2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(201,225,227,.17)'
  } else ctx.strokeRect(w / 2 - axis, h / 2 - axis / 2, 2 * axis, axis)
  const times = (n, unit) => {
    for (let i = -n; i <= n; i++) unit(i)
  }
  ctx.beginPath()
  for (let i = -5; i <= 5; i++) {
    let last = false
    times(90, (k) => {
      const p = place([(i * PI) / 12, (k * PI) / 90])
      if (p) last && Math.abs(last[0] - p[0]) < axis ? ctx.lineTo(...p) : ctx.moveTo(...p)
      last = p
    })
  }
  for (let i = -12; i < 12; i++) {
    let last
    times(45, (k) => {
      const p = place([(k * PI) / 90, (i * PI) / 12])
      if (p) last ? ctx.lineTo(...p) : ctx.moveTo(...p)
      last = p
    })
  }
  ctx.stroke()
  const day = place(chart.sun)
  if (day) {
    ctx.beginPath()
    ctx.arc(...day, 4.5, 0, PI * 2)
    ctx.strokeStyle = '#ffd195'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(...day, 1.6, 0, PI * 2)
    ctx.fillStyle = '#ffc974'
    ctx.fill()
  }
}

export function planetMap(root, plan, crust, initial, select, pointAt) {
  const q = (sel) => root.querySelector(sel)
  const canvas = q('.da-map canvas'),
    ctx = canvas.getContext('2d')
  const cursor = q('.da-map span')
  const raster = document.createElement('canvas')
  const worker = new Worker(new URL('./chartworker.js', import.meta.url), { type: 'module' })
  worker.postMessage({ chart: plan.chart })
  let state = initial,
    grab,
    scale = 1,
    mode = initial.height < 9000 && crust.solid ? 'local' : 'globe'
  let center = state.at.slice(),
    proj,
    width = 0,
    height = 0,
    power,
    dirty = true,
    live = 0,
    last,
    abandoned = false,
    preparing = false,
    prior = '',
    cursorPos
  const hits = []
  const observer = new ResizeObserver(() => {
    if (canvas.clientWidth && canvas.clientHeight) redraw()
  })
  observer.observe(canvas)
  const rerender = () => {
    if (!live && !abandoned) live = requestAnimationFrame(draw)
  }
  function redraw() {
    dirty = true
    rerender()
  }
  function source(pixels, xs, ys) {
    worker.postMessage({ source: { pixels, xs, ys } })
    redraw()
  }
  worker.onmessage = ({ data: { dim, pixels } }) => {
    preparing = false
    if (abandoned) return
    if (pixels) {
      raster.width = dim.width
      raster.height = dim.height
      raster.getContext('2d').putImageData(new ImageData(pixels, dim.width, dim.height), 0, 0)
      last = dim
    }
    rerender()
  }
  function zoom(k) {
    scale = bound(
      scale * k,
      mode === 'globe' ? 0.7 : mode === 'flat' ? 1 : 0.18,
      mode === 'globe' ? 3.7 : mode === 'flat' ? 2.25 : 11,
    )
    redraw()
  }
  function setMode(kind) {
    mode = kind
    center = (kind === 'local' && state.focus && state.target !== 3 ? state.focus.at : state.at).slice()
    scale = 1
    prior = ''
    redraw()
  }
  function command(key) {
    if (key.startsWith('proj-')) setMode(key.slice(5))
    if (key === 'aim' || key === 'locate') {
      center = (key === 'aim' ? state.focus.at : state.at).slice()
      redraw()
    }
    if (key === 'plus' || key === 'less') zoom(key === 'plus' ? 1.34 : 0.75)
  }
  function update(s) {
    state = s
    const current = [s.target, s.log?.seen, s.log?.visits, s.log?.ports, mode, !!s.auto].join(':')
    if (current !== prior) {
      const list = q('.da-waylist')
      const oldTop = list.scrollTop
      list.innerHTML = boardList(plan, s)
      list.scrollTop = oldTop
      if (prior.split(':')[0] !== String(s.target)) {
        const chosen = list.querySelector('[aria-current=true]')
        chosen?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        if (prior !== '') center = s.focus.at.slice()
        dirty = true
      }
      for (const x of root.querySelectorAll('[data-air^=proj-]'))
        x.setAttribute('aria-current', String(x.dataset.air === 'proj-' + mode))
      prior = current
    } else {
      for (const b of root.querySelectorAll('[data-fix]')) {
        const k = Number(b.dataset.fix),
          at = fieldLocation(plan, s, k)
        const d = at ? range(rangeBearing(s.at, at, crust.R).range) : '待追踪'
        const info = badge(k) + '　' + d
        const tag = b.querySelector('small')
        if (tag.textContent !== info) tag.textContent = info
      }
    }
    q('[data-air=plot]').disabled = !!s.legs
    q('[data-air=plot] span').textContent = s.auto ? '解除引导' : '引导飞行'
    rerender()
  }
  function draw() {
    live = 0
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || abandoned) return
    const d = min(devicePixelRatio, 2)
    if (w !== width || h !== height || d !== power) {
      width = w
      height = h
      power = d
      canvas.width = w * d
      canvas.height = h * d
      dirty = true
    }
    proj = projection(mode, w, h, center, crust.R, scale)
    const place = proj.place
    if (dirty && !preparing) {
      const factor = min(d, Math.sqrt((grab ? 48000 : mode === 'local' ? 210000 : 830000) / (w * h)))
      worker.postMessage({
        dim: {
          mode,
          point: center,
          width: Math.round(w * factor),
          height: Math.round(h * factor),
          zoom: scale,
        },
      })
      dirty = false
      preparing = true
    }
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (last?.mode === mode) ctx.drawImage(raster, 0, 0, w, h)
    paintGrid(ctx, place, proj, w, h, mode, plan.chart)
    hits.length = 0
    const s = state
    const track = s.recall ? plan.chart.home : s.focus.at
    ctx.strokeStyle = '#fece78'
    ctx.lineWidth = 1.7
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    let prev
    for (let i = 0; i <= 96; i++) {
      const p = place(interpolatePoint(s.at, track, i / 96))
      if (p) {
        if (prev && Math.abs(p[0] - prev[0]) < w * 0.48) ctx.lineTo(...p)
        else ctx.moveTo(...p)
      }
      prev = p
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textBaseline = 'middle'
    const busy = []
    const mark = (p, k, title, tint, active, rotation) => {
      if (!p || p[0] < -9 || p[0] > w + 9 || p[1] < -9 || p[1] > h + 9) return
      const [x, y] = p
      if (k >= 0) hits.push({ x, y, k })
      ctx.save()
      ctx.translate(x, y)
      ctx.lineWidth = active ? 2 : 1.4
      ctx.strokeStyle = tint
      ctx.fillStyle = '#051018'
      ctx.shadowBlur = 4
      ctx.shadowColor = '#080e12'
      if (active) {
        ctx.beginPath()
        ctx.arc(0, 0, 11.5, 0, 2 * PI)
        ctx.stroke()
      }
      ctx.beginPath()
      if (rotation != null) {
        ctx.save()
        ctx.rotate(rotation)
        ctx.moveTo(0, -10)
        ctx.lineTo(6, 6)
        ctx.lineTo(0, 3)
        ctx.lineTo(-6, 6)
        ctx.closePath()
        ctx.restore()
        ctx.fillStyle = tint
      } else if (k >= 0 && k < 3) {
        ctx.rect(-5, -5, 10, 10)
        ctx.rect(-2, -2, 4, 4)
      } else if (k >= 3 && k < 8) {
        ctx.arc(0, 0, 4.5, 0, PI * 2)
      } else if (k >= 13 && k < 19) {
        ctx.moveTo(0, -5)
        ctx.lineTo(5, 5)
        ctx.lineTo(-5, 5)
        ctx.closePath()
      } else {
        ctx.moveTo(0, -6)
        ctx.lineTo(6, 0)
        ctx.lineTo(0, 6)
        ctx.lineTo(-6, 0)
        ctx.closePath()
      }
      ctx.fill('evenodd')
      ctx.stroke()
      ctx.restore()
      if (!title) return
      ctx.font = (active ? 'bold 13' : '11') + 'px system-ui'
      const len = ctx.measureText(title).width + 12
      const y0 = y - 10
      let spot
      for (const [a, b] of [
        [x + 14, y0],
        [x - 14 - len, y0],
        [x - len / 2, y0 - 25],
        [x - len / 2, y0 + 24],
      ]) {
        if (a < 0 || a + len > w || b < 0 || b + 20 > h) continue
        if (busy.some(([i, j, width]) => Math.abs(j - b) < 22 && i < a + len && i + width > a)) continue
        spot = [a, b, len]
        break
      }
      if (!spot) return
      busy.push(spot)
      ctx.fillStyle = 'rgba(7,20,32,.83)'
      ctx.fillRect(...spot, 20)
      ctx.fillStyle = tint
      ctx.fillText(title, spot[0] + 6, spot[1] + 10)
    }
    const pins = []
    const pin = (k) => {
      const loc = fieldLocation(plan, s, k),
        active = k === s.target
      const p = place(loc)
      if (!p || (!active && pins.some(([x, y]) => hypot(p[0] - x, p[1] - y) < (mode === 'local' ? 13 : 21))))
        return
      pins.push(p)
      const title = active || k < 3 || mode === 'local' ? label(plan, k) : badge(k)
      mark(
        p,
        k,
        title,
        active
          ? '#ffd887'
          : logged(s.log, k)
            ? '#90d4ba'
            : k < 3
              ? '#ace9ff'
              : k < 8
                ? '#c2b3ff'
                : k < 13
                  ? '#ffd79f'
                  : '#97efb8',
        active,
      )
    }
    pin(s.target)
    for (let k = 0; k < 20; k++) {
      // Samples closest to the pad share a single pixel at globe
      // scale. Prefer the pad and its local chart to a stack of labels.
      if (mode !== 'local' && k >= 8 && k < 19) continue
      if (mode === 'local' && k >= 3 && k < 8 && k !== s.target) continue
      if (k !== s.target && ((k === 19 && s.log?.fieldSet) || available(plan, k))) pin(k)
    }
    const contact = place(s.at)
    if (contact) {
      const front = place(offsetPoint(s.at, 17 * sin(s.yaw), 17 * cos(s.yaw), crust.R))
      const ang =
        front && Math.abs(front[0] - contact[0]) < w * 0.45
          ? Math.atan2(front[0] - contact[0], contact[1] - front[1])
          : s.yaw
      mark(contact, -1, '本舰', '#66f0ff', false, ang)
    }
    for (const t of s.traffic || []) mark(place(t.at), -1, t.name, '#95c8ff', false, t.yaw)
    if (mode === 'local')
      for (const t of s.life || []) {
        const p = place(t.at)
        if (!p || pins.some(([x, y]) => hypot(x - p[0], y - p[1]) < 9)) continue
        pins.push(p)
        mark(p, t.kind + 13, '', '#81e8ae')
      }
    const read = cursorPos && proj.pick(...cursorPos)
    const point = read || center
    let note = ''
    if (crust.solid && point) {
      const h = crust.at(point)
      note = '　·　' + (crust.liquid && h < 0 ? (crust.terrain === 2 ? '熔岩' : '水面') : range(h))
    }
    cursor.textContent = (read ? '' : '中心　') + position(point, mode === 'local' ? 5 : 3) + note
  }
  const xy = (e) => {
    const r = canvas.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * 0.0014))
    },
    { passive: false },
  )
  canvas.addEventListener('pointerdown', (e) => {
    if (grab || !proj || e.button) return
    const [x, y] = xy(e)
    grab = { x, y, id: e.pointerId, initial: center, dist: 0 }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = (cursorPos = xy(e))
    if (grab?.id !== e.pointerId) {
      rerender()
      return
    }
    const dx = x - grab.x,
      dy = y - grab.y
    grab.dist = max(hypot(dx, dy), grab.dist)
    if (grab.dist < 4) return
    const a = grab.initial
    if (mode === 'globe')
      center = [bound(a[0] + dy / proj.radiusPX, -PI / 2, PI / 2), headingDelta(a[1], dx / proj.radiusPX)]
    if (mode === 'flat') center = [0, headingDelta(a[1], (dx * PI) / proj.axis)]
    if (mode === 'local') center = offsetPoint(a, -dx * proj.metres, dy * proj.metres, crust.R)
    redraw()
  })
  canvas.addEventListener('pointerleave', () => {
    cursorPos = null
    rerender()
  })
  canvas.addEventListener('lostpointercapture', () => {
    grab = null
    redraw()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (grab?.id !== e.pointerId) return
    const [x, y] = xy(e)
    const tap = grab.dist < 4 && hypot(x - grab.x, y - grab.y) < 5
    grab = null
    redraw()
    if (!tap) return
    let dist = e.pointerType === 'touch' ? 21 : 13,
      nearest
    for (const dot of hits) {
      const d = hypot(dot.x - x, dot.y - y)
      if (d < dist) {
        dist = d
        nearest = dot
      }
    }
    if (nearest) return select(nearest.k)
    const hit = proj.pick(x, y)
    if (hit && crust.solid) pointAt(hit)
  })
  update(initial)
  return {
    update,
    command,
    source,
    dispose() {
      abandoned = true
      observer.disconnect()
      worker.terminate()
      cancelAnimationFrame(live)
    },
  }
}
