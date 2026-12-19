import { icon, escapeHTML as esc } from './icons.js'
import { drawGateRange } from './gaterange.js'
import { gatePlacements } from './receiving.js'
import { vesselInfo, vesselID } from './vessels.js'
const fmt = (d) => (d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(2) + ' km')
const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + ' km'
export const berthScopeHTML = () => `
<div class="gw-berths" hidden>
 <div class="gb-title"><span>接收面　12 km</span><b data-gb="count"></b></div>
 <div class="gb-plot" role="group" aria-label="从来船外侧看向星门。点选舰位可比较高度和直距。">
   <svg viewBox="0 0 252 150" aria-hidden="true">
     <path d="M8 75H244M126 6V144" stroke="#8cbdd655" stroke-dasharray="2 3"/>
     <g fill="none" stroke="#8ed8ea27" data-gb="grid"></g>
     <g fill="#89adbf" font-size="10"><text x="8" y="15">上</text><text x="8" y="143">下</text></g>
     <g data-gb="chord"></g>
   </svg>
   <div data-gb="pins"></div>
   <span data-gb="empty">等候来船</span>
 </div>
 <div class="gb-contact">
   <button data-gw-step="-1" title="上一艘" aria-label="上一艘">${icon('left', 14)}</button>
   <span><b data-gb="label"></b><small data-gb="info"></small></span>
   <button data-gw-step="1" title="下一艘" aria-label="下一艘">${icon('right', 14)}</button>
 </div>
 <div class="gb-fact"><span>相对门区平面</span><b data-gb="rise"></b></div>
 <button class="gb-peer" data-gw-peer title="切到离所选舰最近的接收舰船"><span data-gb="near"></span><strong data-gb="gap"></strong></button>
 <div class="gb-actions">
  <button data-gw-lens title="跟拍所选舰" aria-pressed="false">${icon('focus', 14)}近看</button>
  <button data-gw-ruler title="侧看所选舰距门缘的距离和通行范围" aria-pressed="false">${icon('ruler', 14)}门距</button>
  <button data-gw-fit title="接收区内的来船全部入镜" aria-pressed="true">${icon('reset', 14)}全景</button>
 </div>
</div>`
function grid(scale) {
  const step = [1, 2, 4, 8, 12].find((n) => n * scale >= 26) || 12
  const r = step * scale
  let rings = ''
  for (let i = 1; i * r < 140; i++) rings += `<circle cx="126" cy="75" r="${i * r}"/>`
  return `${rings}<path stroke="#98d2deaa" d="M${239 - r} 138v4h${r}v-4"/><text x="239" y="135" text-anchor="end" stroke="none" fill="#a2cddd" font-size="10">${step} km</text>`
}
function replace(node, html) {
  if (node.drawn === html) return
  node.drawn = html
  node.innerHTML = html
}
export function berthScope(s, root, view) {
  let field,
    scene,
    boat,
    follow,
    measuring = false,
    active = false
  const el = (sel) => root.querySelector(sel)
  const find = (name) => el('[data-gb="' + name + '"]')
  const write = (name, text) => {
    const q = find(name)
    if (q.textContent !== text) q.textContent = text
  }
  function measure(gate) {
    if (scene !== s.scene || field?.gate !== gate) {
      field = gatePlacements(s, gate)
      scene = s.scene
    }
    return field
  }
  function close() {
    active = measuring = false
    field = scene = boat = follow = null
    root.classList.remove('gw-berth-mode')
    const layer = el('.gw-berths')
    if (layer) layer.hidden = true
    el('[data-gw-angle=berths]')?.setAttribute('aria-pressed', 'false')
  }
  function paint(gate) {
    const t = el('[data-gw-angle=berths] em')
    if (!t) return
    const { items, scale } = measure(gate)
    const summary = items.length ? String(items.length) : ''
    if (t.textContent !== summary) t.textContent = summary
    if (!active) return
    if (!items.some((p) => p.e.id === boat)) {
      boat = items.find((p) => p.e.id === s.id)?.e.id ?? items[0]?.e.id
      follow = null
      measuring = false
    }
    const picked = items.find((p) => p.e.id === boat)
    const near = items.find((p) => p.e.id === picked?.nearby)
    const x = (p) => (126 + p.side * scale).toFixed(1)
    const y = (p) => (75 - p.z * scale).toFixed(1)
    replace(find('grid'), grid(scale))
    replace(
      find('chord'),
      near
        ? `<path d="M${x(picked)} ${y(picked)}L${x(near)} ${y(near)}" fill="none" stroke="#fcd691" stroke-dasharray="3 2"/>`
        : '',
    )
    write('count', items.length ? items.length + ' 艘' : '本门无来船')
    find('empty').hidden = !!picked
    const layer = el('.gw-berths')
    layer.classList.toggle('gb-close', !!follow)
    layer.classList.toggle('gb-idle', !picked)
    layer.classList.toggle('gb-chart', !view.available || !!s.tactical)
    const pins = find('pins')
    const html = items
      .map((a) => {
        const { e } = a
        const cls =
          (a === picked ? 'gb-picked ' : a === near ? 'gb-next ' : '') +
          (e.id === s.id ? 'gb-own' : '')
        const side = a.z > 0.01 ? 'up' : a.z < -0.01 ? 'low' : 'level'
        const name = (s.id === e.id ? '本舰　' : '') + e.name + '　高度 ' + signed(a.z)
        return `<button class="gb-pin ${cls}" data-gw-pick="${esc(e.id)}" data-depth="${side}" style="left:${x(a) / 2.52}%;top:${y(a) / 1.5}%" title="${esc(name)}" aria-label="${esc(name)}" aria-pressed="${a === picked}"><i></i></button>`
      })
      .join('')
    if (pins.drawn !== html) {
      const id = pins.contains(document.activeElement)
        ? document.activeElement.dataset.gwPick
        : null
      replace(pins, html)
      if (id)
        Array.from(pins.children)
          .find((e) => e.dataset.gwPick === id)
          ?.focus({ preventScroll: true })
    }
    if (!picked) return
    const { e } = picked
    write('label', (e.id === s.id ? '本舰 · ' : '') + e.name)
    write(
      'info',
      (vesselInfo(vesselID(e), s.catalog)?.name ?? '来船') +
        (!measuring && picked.ticks
          ? '　离门保护 ' + Math.ceil(picked.ticks / 5) + ' s'
          : '　距门 ' + fmt(picked.radius)),
    )
    write('rise', signed(picked.z))
    write('near', near ? '距 ' + (near.e.id === s.id ? '本舰' : near.e.name) : '附近无其他来船')
    write('gap', near ? fmt(picked.nearest) : '—')
    el('[data-gw-peer]').disabled = !near
    for (const b of root.querySelectorAll('[data-gw-step]')) b.disabled = items.length < 2
    for (const [selector, pressed] of [
      ['lens', !!follow && !measuring],
      ['ruler', !!follow && measuring],
      ['fit', !follow],
    ]) {
      const q = el('[data-gw-' + selector + ']')
      if (q.getAttribute('aria-pressed') !== String(pressed))
        q.setAttribute('aria-pressed', String(pressed))
    }
  }
  function click(d, site, focus) {
    if (d.gwAngle === 'berths') {
      if (active && (s.tactical || !view.available)) {
        close()
        return true
      }
      active = true
      el('.gw-berths').hidden = false
      root.classList.add('gw-berth-mode')
      el('[data-gw-angle=berths]').setAttribute('aria-pressed', 'true')
      follow = null
      measuring = false
      paint(site.gate)
      if (view.available && !s.tactical) focus()
      root.scrollTop = 0
      return true
    }
    if (!active) return false
    const { items } = measure(site.gate)
    if (d.gwPick != null || d.gwStep != null || d.gwPeer != null) {
      const n = items.findIndex((p) => p.e.id === boat)
      if (!items.length || n < 0) return true
      const next =
        d.gwPick ??
        (d.gwPeer != null
          ? items[n].nearby
          : items[(n + items.length + Number(d.gwStep)) % items.length].e.id)
      if (next && items.some((q) => q.e.id === next)) {
        boat = next
        if (follow) {
          follow = boat
          if (measuring && view.available && !s.tactical) focus()
        }
      }
    } else if (d.gwFit != null || d.gwLens != null || d.gwRuler != null) {
      follow = d.gwFit != null ? null : boat
      measuring = !!follow && d.gwRuler != null
      if (view.available && !s.tactical) focus()
    } else {
      if (d.gwAngle || d.gwSubject || d.gwLook != null) close()
      return false
    }
    paint(site.gate)
    return true
  }
  function ruler() {
    return active && follow && measuring ? field?.items.find((q) => q.e.id === follow) : null
  }
  function overlay(ctx, points, id, origin, range) {
    if (!active || !field) return null
    const picked = field.items.find((a) => a.e.id === boat)
    const positions = new Map(points.map((p) => [p.e.id, p]))
    positions.set(id, origin)
    const hidden = new Set([field.gate.id])
    for (const q of field.items) hidden.add(q.e.id)
    if (!picked || document.body.classList.contains('cinema')) return hidden
    if (follow) {
      if (measuring && range) drawGateRange(ctx, range)
      return hidden
    }
    const a = positions.get(boat),
      b = positions.get(picked.nearby)
    if (!a || a.back) return hidden
    ctx.save()
    ctx.lineWidth = 1.25
    ctx.shadowColor = '#07101b'
    ctx.shadowBlur = 3
    const box = (q, color) => {
      const r = 12
      ctx.strokeStyle = color
      ctx.beginPath()
      for (const x of [-r, r])
        for (const y of [-r, r]) {
          ctx.moveTo(q.x + x, q.y + y * 0.53)
          ctx.lineTo(q.x + x, q.y + y)
          ctx.lineTo(q.x + x * 0.53, q.y + y)
        }
      ctx.stroke()
    }
    box(a, '#ffd391')
    if (b && !b.back) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy)
      if (d > 31) {
        const x = dx / d,
          y = dy / d
        ctx.beginPath()
        ctx.moveTo(a.x + 16 * x, a.y + 16 * y)
        ctx.lineTo(b.x - 13 * x, b.y - 13 * y)
        ctx.setLineDash([4, 4])
        ctx.strokeStyle = '#ffcf84c2'
        ctx.stroke()
        ctx.setLineDash([])
        ctx.strokeStyle = '#ffdda2bb'
        ctx.beginPath()
        ctx.arc(b.x, b.y, 10, 0, Math.PI * 2)
        ctx.stroke()
        if (d > 82) {
          const x0 = (a.x + b.x) * 0.5 + 13 * y,
            y0 = (a.y + b.y) * 0.5 - 13 * x
          ctx.font = '500 11px Menlo, monospace'
          ctx.textAlign = 'center'
          const txt = fmt(picked.nearest)
          const k = ctx.measureText(txt).width / 2
          ctx.fillStyle = '#07121bcc'
          ctx.fillRect(x0 - k - 5, y0 - 12, 2 * k + 10, 17)
          ctx.fillStyle = '#ffe0a5'
          ctx.fillText(txt, x0, y0)
        }
      }
    }
    ctx.restore()
    return hidden
  }
  return { close, click, paint, measure, overlay, ruler, focus: () => follow, active: () => active }
}
