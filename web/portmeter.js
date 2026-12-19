import { icon } from './icons.js'
import { orbitOf } from './astrometry.js'

// Compare a neighbouring station, a local departure gate and the
// distant star it serves. Only the first row describes the tapped ray.
function label(a) {
  const rows = []
  function row(action, glyph, name, value, caption, title) {
    const tag = action ? 'button' : 'div'
    rows.push(`<${tag} class="pm-reading" ${action ? 'type="button" data-pm="' + action + '"' : ''} title="${title}">
     ${icon(glyph, 17)}<span><b>${name}</b><small>${caption}</small></span><strong>${value}</strong>${action ? icon('right', 12) : ''}
   </${tag}>`)
  }
  if (a.hit)
    row(
      'body',
      'planet',
      a.target,
      a.range,
      a.hit.ring
        ? '星环 · 单线透过 ' +
            (a.hit.through < 0.0005 ? '&lt;0.05' : (a.hit.through * 100).toFixed(1)) +
            '%'
        : '视线交点 · ' + a.tag,
      '在观测仪中查看' +
        a.target +
        ' · 从泊位沿准线量至首次相交处' +
        (a.hit.ring ? '，透光率仅对应准线方向' : ''),
    )
  else row(null, 'focus', '深空', '—', '视线未与天体相交', '可点选行星、卫星、星环或主星')
  for (const [action, glyph, tag] of [
    ['neighbour', 'station', '邻港'],
    ['gate', 'gate', '最近星门'],
    ['star', 'scan', a.group],
  ]) {
    const q = a[action]
    if (!q) continue
    row(
      action,
      glyph,
      q.name,
      q.range,
      tag + ' · 偏 ' + q.angle + (q.blocked ? ' · 遮挡' : ''),
      '从本站观测' +
        q.name +
        ' · 与准线夹角 ' +
        q.angle +
        (q.blocked ? ' · 受' + q.blocked + '遮挡' : ''),
    )
  }
  return `<div class="pm-top">${icon('focus', 14)}<span title="${a.station}为测距原点">本站测距</span><small>${a.heading}　${a.elevation}</small><button type="button" data-pm="close" aria-label="关闭舷窗测距" title="收起 [Esc]">${icon('close', 14)}</button></div>${rows.join('')}`
}

function beam(ctx, x, y, x2, y2) {
  const d = Math.hypot(x2 - x, y2 - y)
  ctx.save()
  ctx.translate(x, y)
  ctx.shadowBlur = 3
  ctx.shadowColor = '#00101e'
  ctx.strokeStyle = '#c8f2ff'
  ctx.lineWidth = 1.25
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    ctx.moveTo(8 * Math.cos(a + 0.18), 8 * Math.sin(a + 0.18))
    ctx.arc(0, 0, 8, a + 0.18, a + Math.PI / 2 - 0.18)
    ctx.moveTo(12 * Math.cos(a), 12 * Math.sin(a))
    ctx.lineTo(17 * Math.cos(a), 17 * Math.sin(a))
  }
  ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.fillRect(-1.5, -1.5, 3, 3)
  if (d > 20) {
    const v = Math.atan2(y2 - y, x2 - x)
    ctx.globalAlpha = 0.88
    ctx.beginPath()
    ctx.moveTo(17 * Math.cos(v), 17 * Math.sin(v))
    ctx.lineTo(x2 - x, y2 - y)
    ctx.stroke()
  }
  ctx.restore()
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
// Keep the three scales clear of the service list, chat and engine
// controls. In portrait mode the collapsed dock lives above the view.
function position(box, w, h, p) {
  const { x, y } = p
  const service = document.getElementById('services').getBoundingClientRect()
  const thin = service.width > w * 0.55
  const dx = box.offsetWidth,
    dy = box.offsetHeight
  const top = thin ? service.bottom + 8 : h >= 530 ? 88 : 45
  const tight = h <= 520 && w < 900
  const left = w > 1200 ? Math.min(233, w * 0.15) : w > 899 ? 102 : tight ? 7 : 12
  const right = thin ? w - 10 : Math.max(left + dx, service.left - 12)
  const dial = document.querySelector('.vitals .speed').getBoundingClientRect()
  const bottom = dial.width ? dial.top - 6 : h - (h > 720 ? 166 : h > 530 ? 129 : 90)
  const i = clamp(y - dy * 0.5, top, bottom - dy)
  const j = clamp(x - dx * 0.5, left, right - dx)
  const gap = tight ? 20 : thin ? 22 : 46
  const choices = [
    [x + gap, i],
    [x - gap - dx, i],
    [j, y + gap],
    [j, y - dy - gap],
  ]
  const fits = ([a, b]) => a >= left && a + dx <= right && b >= top && b + dy <= bottom
  let place = choices.find(fits)
  if (!place) place = [j, y < (top + bottom) / 2 ? Math.max(top, bottom - dy) : top]
  const [a, b] = place.map(Math.round)
  box.style.transform = `translate(${a}px,${b}px)`
  return [clamp(x, a, a + dx), clamp(y, b, b + dy)]
}

export function portMeter(s, viewport, ctx) {
  const box = document.createElement('section')
  box.id = 'port-meter'
  box.setAttribute('aria-label', '舷窗测距')
  box.setAttribute('aria-live', 'polite')
  box.hidden = true
  viewport.append(box)
  let probe,
    pin,
    sequence,
    requested = false,
    review = 0,
    blocked = false
  const active = () => s.self?.docked && !s.tactical && !s.exterior && s.pierView === 'porthole'
  const photo = () => document.body.classList.contains('cinema')
  function reset() {
    if (!pin && !requested) return false
    pin = null
    requested = false
    box.hidden = true
    box.replaceChildren()
    return true
  }
  function valid() {
    return active() && probe?.site.id === s.scene.sector.id && probe.site.way === orbitOf(s)
  }
  function point(x, y) {
    if (!valid() || photo()) return false
    const next = probe.read(x, y)
    if (!next && requested && x == null) return false
    reset()
    if (!next) return false
    pin = next
    sequence = s.pierSeq
    blocked = false
    review = 0
    const a = pin.reading
    box.dataset.point = a.hit?.q.key || 'sky'
    box.dataset.surface = a.tag
    box.removeAttribute('data-occulted')
    box.innerHTML = label(a)
    return true
  }
  function center() {
    if (!active()) return
    reset()
    sequence = s.pierSeq = (s.pierSeq || 0) + 1
    requested = true
  }
  function frame(instrument, w, h, t) {
    probe = instrument
    if (!pin && !requested) return
    if (!active() || sequence !== s.pierSeq) return reset()
    if (requested && valid() && !photo()) point()
    if (!pin) return
    if (!valid() || photo() || s.finder?.active()) {
      box.hidden = true
      return
    }
    const a = pin.reading
    if (a.id !== probe.site.id || a.way !== probe.site.way) return reset()
    const p = probe.at(pin, w, h)
    if (p && t >= review) {
      blocked = !probe.clear(pin.local)
      review = t + 0.2
    }
    if (!p) {
      box.hidden = true
      return
    }
    box.hidden = false
    if (blocked !== box.hasAttribute('data-occulted')) {
      box.toggleAttribute('data-occulted', blocked)
      box.querySelector('.pm-top span').textContent = blocked ? '近景遮挡' : '本站测距'
    }
    const target = position(box, w, h, p)
    if (!blocked) beam(ctx, p.x, p.y, ...target)
  }
  box.addEventListener('click', (e) => {
    e.stopPropagation()
    const op = e.target.closest('[data-pm]')?.dataset.pm
    if (op === 'close') return reset()
    if (!op || !pin || !valid()) return
    const a = pin.reading
    if (op === 'neighbour' && a.neighbour) s.scope.beacon(a.id, a.way, a.neighbour.way, false)
    if (op === 'gate') s.scope.beacon(a.id, a.way, a.gate.way, false)
    if (op === 'star') s.scope.star(a.id, a.way, a.exit, false)
    if (op === 'body') s.scope.windowTarget(a)
  })
  for (const type of ['pointerdown', 'dblclick', 'contextmenu', 'wheel'])
    box.addEventListener(type, (e) => {
      e.stopPropagation()
      if (type === 'contextmenu') e.preventDefault()
    })
  return { point, center, frame, reset }
}
