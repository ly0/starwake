// Along the equator of the selected pair. This is a sighting tool: the
// buttons return a camera target only. They do not issue flight commands.
import { icon, escapeHTML as esc } from './icons.js'
import { stars, gateWay, orbitalCode } from './galaxy.js'
import { KM_AU, bearingName, separation } from './astrometry.js'
import { angle, angles, heading, fieldAt, radians, offset } from './parallax.js'
import { neighbourField, lightYears } from './neighbours.js'
import { equator } from './panoramic.js'
import { optics } from './telescope.js'
const tau = 2 * Math.PI,
  gold = '#ffce83',
  mint = '#7af5d4'
const number = (v) => (Math.abs(v) < 1e-9 ? '0°' : (v < 0 ? '−' : '') + angle(v))
const bearing = (n) => {
  const { yaw, pitch } = angles(n)
  return heading(yaw) + '　' + number(pitch)
}
const set = (element, text) => {
  if (element.textContent !== text) element.textContent = text
}

function drawScale(ctx, l, sun, door, label, hover, fallback) {
  const { width: w, height: h, focal: k } = l
  const a = l.project(sun.n),
    b = l.project(door.n)
  const y = h * 0.5,
    span = b.x - a.x
  const narrow = w < 610,
    deep = h > 234
  const line = (x0, y0, x1, y1, color, width = 1) => {
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.lineWidth = width
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }
  const text = (str, x, y, color = '#ddeef5', px = 11, align = 'center', bold = 500) => {
    ctx.font = `${bold} ${px}px system-ui, sans-serif`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 4
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#020812cc'
    if (l.vertical) {
      ctx.save()
      const half = ctx.measureText(str).width / 2 + 4
      ctx.translate(x, Math.max(half, Math.min(h - half, y)))
      ctx.rotate(-Math.PI * 0.5)
      ctx.strokeText(str, 0, 4)
      ctx.fillText(str, 0, 4)
      ctx.restore()
    } else {
      ctx.strokeText(str, x, y)
      ctx.fillText(str, x, y)
    }
    ctx.shadowBlur = 0
  }
  ctx.clearRect(0, 0, w, h)
  if (fallback) {
    ctx.fillStyle = '#050e1a'
    ctx.fillRect(0, 0, w, h)
    // Intersect every sample with the visible disc. Large limbs are
    // conics on a tangent sensor and non-circular on this projection.
    for (const q of [...fallback.discs].sort((a, b) => b.distance - a.distance)) {
      if (q.half * k < 0.58 || q.shadow?.full) continue
      const [cx, cy, cz] = l.local(q.n)
      const lon = Math.atan2(cx, cz)
      const sin = Math.hypot(cx, cz)
      ctx.fillStyle = q.type === 'star' ? '#dbb673' : '#173449'
      for (let j = 0; j < h; j++) {
        const phi = (y - j - 0.5) / k
        const t = (Math.cos(q.half) - cy * Math.sin(phi)) / Math.max(1e-14, sin * Math.cos(phi))
        if (t > 1) continue
        const half = Math.acos(Math.max(-1, t))
        for (const d of [lon, lon - tau, lon + tau])
          ctx.fillRect(w * 0.5 + (d - half) * k, j, 2 * half * k, 1)
      }
    }
  }
  if (!label) return
  const tint = ctx.createLinearGradient(0, 0, 0, h)
  tint.addColorStop(0, '#050d18b8')
  tint.addColorStop(0.27, '#020a1400')
  tint.addColorStop(0.72, '#020a1400')
  tint.addColorStop(1, '#010610c9')
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, w, h)
  const ruler = l.vertical ? h - 45 : deep ? h - 34 : h - 23
  const angleStep = 78 / (k * radians)
  const step =
    [
      0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 20, 30, 45, 60,
      90,
    ].find((i) => i >= angleStep) || 120
  const gap = step * k * radians
  for (let i = Math.ceil((-5 * a.x) / gap); i <= (5 * (w - a.x)) / gap; i++) {
    const x = a.x + (i * gap) / 5,
      major = i % 5 === 0
    if (major) line(x, 0, x, ruler, '#beeff817')
    line(x, ruler, x, ruler - (major ? 9 : 4), major ? '#cfe2ed' : '#c3d6e779')
    if (major && x > 24 && x < w - 24) {
      const d = +((step * i) / 5).toFixed(5)
      text(
        (d > 0 ? '+' : '') + d + '°',
        x,
        ruler + (l.vertical ? 22 : 14),
        i === 0 ? gold : '#d2e5f4',
        10.5,
      )
    }
  }
  line(0, ruler, w, ruler, '#b3d9ec61')
  for (const sign of [-1, 1])
    for (let t = gap; t < h * 0.5 - 26; t += gap)
      line(0, y + t * sign, w, y + t * sign, '#c2e5ff1b')
  const border = Math.min(19, span * 0.22)
  const gradient = ctx.createLinearGradient(a.x, y, b.x, y)
  gradient.addColorStop(0, gold)
  gradient.addColorStop(1, mint)
  ctx.setLineDash([3, 5])
  line(0, y, a.x - border, y, '#cff3ff69')
  line(b.x + border, y, w, y, '#cff3ff69')
  line(a.x + border, y, b.x - border, y, gradient, 1.25)
  ctx.setLineDash([])
  const slim = span < 96
  const labels = () => {
    for (const [u, x, blocked] of [
      [true, a.x, !!sun.shadow?.center],
      [false, b.x, !!door.shadow?.center],
    ]) {
      const c = u ? gold : mint
      const r = slim ? Math.min(9, span * 0.21) : 12
      const marker = u ? -1 : 1
      const h0 = y + marker * Math.min(deep ? 49 : 29, y - 14)
      const xx = Math.max(49, Math.min(w - 49, slim ? x + marker * 44 : x))
      if (r > 1.45) {
        ctx.beginPath()
        ctx.strokeStyle = c
        ctx.lineWidth = 1.35
        ctx.shadowBlur = 3
        ctx.shadowColor = '#000'
        if (blocked) ctx.setLineDash([2, 3])
        if (u) {
          ctx.moveTo(x, y - r)
          ctx.lineTo(x + r, y)
          ctx.lineTo(x, y + r)
          ctx.lineTo(x - r, y)
          ctx.closePath()
        } else ctx.arc(x, y, r, 0, tau)
        ctx.strokeStyle = '#020812de'
        ctx.lineWidth = 3.6
        ctx.stroke()
        ctx.strokeStyle = c
        ctx.lineWidth = 1.6
        ctx.stroke()
        ctx.setLineDash([])
        ctx.shadowBlur = 0
      }
      line(x, y + marker * (r + 2), xx, h0 - marker * 8, c + 'b8')
      const text0 = (u ? '主星' : '门址') + (blocked ? ' · 遮挡' : '')
      text(text0, xx, h0 + 4, c, narrow ? 11.5 : 13, 'center', 600)
      if (!slim) {
        line(x, y - marker * (r + 4), x, y - marker * (r + 12), c)
        line(x, ruler - 12, x, ruler + 1, c, 1.35)
      }
    }
  }
  labels()
  if (deep && span > 146)
    text(
      '夹角   ' + angle(l.angle),
      w / 2,
      y - (l.vertical ? Math.min(w * 0.12, 56) : 12),
      '#edfbff',
      narrow ? 11 : 13,
    )
  if (hover && hover.x >= 0 && hover.x <= w && hover.y >= 0 && hover.y <= h) {
    const { x, y: py } = hover
    line(x, 0, x, ruler, '#cbf5ffbf')
    line(x - 7, py, x + 7, py, '#cbf5ff')
    ctx.beginPath()
    ctx.arc(x, py, 4, 0, tau)
    ctx.strokeStyle = '#fff'
    ctx.stroke()
  }
}

function space(id, grid, home, s) {
  const linked = stars[home].links.filter((n) => gateWay(home, n) !== grid)
  return `<header>
    <strong>${icon('optical', 16)} 主星与门址</strong>
    <span data-place>${esc(bearingName(s, grid, home))}</span>
    <div class="rb-select">
      <button data-rb="prev" aria-label="上一座星门" title="上一座星门 [←]">${icon('left', 15)}</button>
      <select aria-label="出发门">${linked.map((n) => `<option value="${n}" ${id === n ? 'selected' : ''}>${stars[n].name}</option>`).join('')}</select>
      <button data-rb="next" aria-label="下一座星门" title="下一座星门 [→]">${icon('right', 15)}</button>
    </div>
    <div class="rb-mode"><button data-rb="fit" title="让两条视线占据约三分之二的画幅">同框</button><button data-rb="wide" title="铺开三百度的视野">广角</button></div>
    <button data-rb="tags" title="显示目标标记 [H]" aria-label="显示目标标记">${icon('focus', 15)}</button>
    <button data-rb="close" aria-label="关闭全景" title="关闭 [Esc]">${icon('close', 16)}</button>
  </header>
  <div class="rb-stage">
    <div class="rb-images">
      <canvas aria-label="天球投影"></canvas>
      <canvas aria-label="角距刻度"></canvas>
    </div>
  </div>
  <div class="rb-cursor">
    <span data-guide>沿大圆展开　·　主星为 0°</span>
    <b data-reading></b><span data-field></span>
  </div>
  <footer>
    <button class="rb-sun" data-rb="sun" title="回到寻星镜，对准远方主星 [↑]">
      <i>${icon('siphon', 16)}<span data-sun></span></i>
      <strong data-star-range></strong><small data-star-angle></small>
      <span class="rb-tag" data-star-sight></span>
      <span class="rb-return">对准主星 ${icon('right', 13)}</span>
    </button>
    <div class="rb-gap">
      <small>视线夹角</small>
      <strong data-gap></strong>
      <span data-source></span>
    </div>
    <button class="rb-door" data-rb="door" title="回到寻星镜，对准本地星门 [↓]">
      <i>${icon('gate', 16)}<span data-door></span></i>
      <strong data-site-range></strong><small data-site-angle></small>
      <span class="rb-tag" data-site-sight></span>
      <span class="rb-return">对准门址 ${icon('right', 13)}</span>
    </button>
  </footer>`
}

export function skyRibbon(s, home, grid, id, done) {
  const box = document.createElement('dialog')
  box.id = 'starArc'
  box.setAttribute('aria-label', '主星与门址全景对照')
  box.innerHTML = space(id, grid, home, s)
  document.body.append(box)
  const find = (q) => box.querySelector(q)
  const [view, overlay] = box.querySelectorAll('canvas')
  const sheet = find('.rb-images'),
    stage = find('.rb-stage')
  const c = overlay.getContext('2d')
  const links = stars[home].links.filter((n) => gateWay(home, n) !== grid)
  let eye = s.skySensor.visual(home, grid) || fieldAt(home, grid)
  let field = neighbourField(eye)
  let engine,
    l,
    hover,
    pending = 0,
    alive = true,
    wide = false,
    tags = true,
    dirt = true
  function schedule() {
    if (!pending && alive) pending = requestAnimationFrame(paint)
  }
  function invalidate() {
    dirt = true
    schedule()
  }
  const write = (name, value) => set(find('[data-' + name + ']'), value)
  function paint() {
    pending = 0
    if (!alive) return
    const sun = field.suns.get(id),
      door = sun.gate
    if (!door) return
    if (dirt) {
      dirt = false
      const w = stage.clientWidth,
        h = stage.clientHeight
      if (!w || !h) return
      const vertical = h > w * 1.1
      if (l && (l.vertical !== vertical || l.width !== (vertical ? h : w))) hover = null
      l = equator(sun.n, door.n, vertical ? h : w, vertical ? w : h, wide)
      l.vertical = vertical
      box.dataset.axis = vertical ? 'column' : 'row'
      sheet.style.width = l.width + 'px'
      sheet.style.height = l.height + 'px'
      const pixel = Math.min(s.saver ? 1 : 2, devicePixelRatio || 1)
      const W = Math.round(l.width * pixel),
        H = Math.round(l.height * pixel)
      if (overlay.width !== W || overlay.height !== H) {
        overlay.width = W
        overlay.height = H
      }
      c.setTransform(W / l.width, 0, 0, H / l.height, 0, 0)
      if (engine) engine.draw(field, l, pixel, 1, null, true)
      const sight = (q) => (q.shadow?.center ? '遮挡 · ' + q.shadow.disc.name : '视线通畅')
      write('sun', sun.name)
      write('star-angle', bearing(sun.n))
      write('star-range', lightYears(sun.distance, 6))
      write('star-sight', sight(sun))
      write('door', stars[id].name + '门 · ' + orbitalCode(stars[home], door.way))
      write('site-angle', bearing(door.n))
      write('site-range', separation(door.distance / KM_AU))
      write('site-sight', sight(door))
      write('source', s.trueSky && s.anchorView ? '航标视点' : '本舰视点')
      find('[data-star-sight]').classList.toggle('hidden-ray', !!sun.shadow?.center)
      find('[data-site-sight]').classList.toggle('hidden-ray', !!door.shadow?.center)
      write('gap', angle(l.angle))
      write('field', '视宽 ' + angle(l.cone))
      box.dataset.angle = String(l.angle)
      box.dataset.width = String(l.cone)
      box.dataset.system = String(id)
      box.dataset.live = engine ? 'sky' : 'outline'
      box.dataset.block = door.shadow?.center ? door.shadow.disc.key : ''
      find('select').value = String(id)
      find('[data-rb=wide]').setAttribute('aria-pressed', String(wide))
      find('[data-rb=fit]').setAttribute('aria-pressed', String(!wide))
    }
    if (!l) return
    find('[data-rb=tags]').setAttribute('aria-pressed', String(tags))
    const read = hover && tags
    const sight = read ? l.ray(hover.x, hover.y) : null
    write('guide', read ? '距主星 ' + angle(offset(sight, sun.n)) : '沿大圆展开　·　主星为 0°')
    write('reading', read ? '方位与仰角　' + bearing(sight) : '')
    overlay.style.cursor = read && markerAt(hover) ? 'pointer' : 'crosshair'
    drawScale(c, l, sun, door, tags, hover, engine ? null : field)
  }
  view.addEventListener(
    'webglcontextlost',
    () => {
      if (!alive || !engine) return
      const previous = engine
      engine = null
      previous.close()
      invalidate()
    },
    { once: true },
  )
  const size = new ResizeObserver(invalidate)
  function select(n) {
    if (!links.includes(n)) return
    id = n
    hover = null
    invalidate()
  }
  function tick(delta) {
    select(links[(links.indexOf(id) + links.length + delta) % links.length])
  }
  function close(exit = null) {
    if (!alive) return
    alive = false
    cancelAnimationFrame(pending)
    size.disconnect()
    engine?.close()
    box.close()
    box.remove()
    window.removeEventListener('keydown', key, true)
    done(exit == null ? null : id, exit)
  }
  function activate(op) {
    if (op === 'close') return close()
    if (op === 'sun' || op === 'door') return close(op === 'door')
    if (op === 'prev' || op === 'next') return tick(op === 'next' ? 1 : -1)
    if (op === 'tags') {
      tags = !tags
      schedule()
    }
    if (op === 'fit' || op === 'wide') {
      wide = op === 'wide'
      hover = null
      invalidate()
    }
  }
  function key(e) {
    if (!alive) return
    e.stopPropagation()
    if (e.target.matches('select') && e.key !== 'Escape') return
    const action = {
      escape: 'close',
      arrowup: 'sun',
      arrowdown: 'door',
      arrowleft: 'prev',
      arrowright: 'next',
      h: 'tags',
    }[e.key.toLowerCase()]
    if (!action) return
    e.preventDefault()
    activate(action)
  }
  box.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  box.onclick = (e) => activate(e.target.closest('button')?.dataset.rb)
  find('select').onchange = (e) => select(Number(e.target.value))
  function pointerAt(e) {
    const r = overlay.getBoundingClientRect()
    return l?.vertical
      ? { x: e.clientY - r.top, y: r.right - e.clientX }
      : { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function markerAt(p) {
    if (!l || !tags || !p) return null
    const z = field.suns.get(id)
    const a = l.project(z.n)
    const b = l.project(z.gate.n)
    if (Math.abs(p.y - l.height * 0.5) > 22) return null
    const first = Math.abs(p.x - a.x),
      second = Math.abs(p.x - b.x)
    if (Math.min(first, second) > 24) return null
    if (wide && b.x - a.x < 40) return 'fit'
    return first < second ? 'sun' : 'door'
  }
  overlay.onclick = (e) => {
    const choice = markerAt(pointerAt(e))
    if (choice) activate(choice)
  }
  overlay.onpointermove = (e) => {
    hover = pointerAt(e)
    schedule()
  }
  overlay.onpointerleave = () => {
    hover = null
    schedule()
  }
  window.addEventListener('keydown', key, true)
  box.showModal()
  find('[data-rb=fit]').focus({ preventScroll: true })
  size.observe(stage)
  try {
    engine = optics(view, invalidate, true)
  } catch {
    engine = null
  }
  invalidate()
  return {
    close,
    track(latest) {
      if (!alive || !latest || latest === eye) return
      eye = latest
      field = neighbourField(eye)
      invalidate()
    },
  }
}
