import { field, qty, tab, go, stars, esc, note } from './chartkit.js'
import { starKinds, starTints } from './galaxy.js'
import { stellarPosition, stellarWay, reachName, outerDigits } from './reach.js'
import { stellarRadius } from './parallax.js'

const rad = Math.PI / 180
const key = 'solarLongitude'
export function longitude(v) {
  const raw = String(field(v, key, 60))
  if (!/^\d{1,3}$/.test(raw)) return -1
  const n = Number(raw)
  return n > 0 && n < 360 ? n : -1
}
const degrees = (n) => String(n).padStart(3, '0') + '°'
const distance = (metres) =>
  (metres / 1000).toLocaleString('en-US', { maximumFractionDigits: 3, minimumFractionDigits: 3 })
const bearing = ([x, y]) => Math.atan2(y, x) / rad
const radius = 87
const ticks = Array.from({ length: 72 }, (_, i) => {
  const size = i % 6 === 0 ? 10 : i % 3 === 0 ? 6 : 3
  return `<path transform="rotate(${5 * i})" d="M0 -92v-${size}" opacity="${size === 10 ? 1 : 0.55}"/>`
}).join('')

function disc(s, scale) {
  const r = Math.max(10, scale)
  const tint = starTints[s.star]
  const luminous = `<circle r="${r * 2.25}" fill="url(#sc-halo)"/><circle r="${r}" fill="url(#sc-sun)" stroke="${tint}" stroke-width="0.6"/>`
  const black = s.star === 5
  return `<defs>
 <radialGradient id="sc-sun" cx="42%" cy="36%" r="68%"><stop stop-color="white"/><stop offset=".53" stop-color="${tint}"/><stop offset=".9" stop-color="${tint}" stop-opacity=".65"/><stop offset="1" stop-color="white"/></radialGradient>
 <radialGradient id="sc-halo"><stop stop-color="${tint}"/><stop offset=".4" stop-opacity=".5" stop-color="${tint}"/><stop offset=".61" stop-opacity=".11" stop-color="${tint}"/><stop offset="1" stop-opacity="0" stop-color="${tint}"/></radialGradient>
 </defs>
 ${black ? `<g transform="rotate(-16)"><ellipse rx="34" ry="5" fill="url(#sc-halo)"/><circle r="11" stroke="#fba56a65" stroke-width="3" fill="#01040b"/><circle r="10" stroke="${tint}" fill="#01040b"/><path d="M-32 0 Q0 6 32 0" fill="none" stroke="#fff5d8"/><ellipse rx="28" ry="4.8" fill="none" stroke="#ffa565" stroke-width=".5"/></g>` : luminous}
 ${s.star === 6 ? '<path transform="rotate(17)" fill="#a7f3ff7a" d="M0 -7L-2 -50L2 -50ZM0 7L-2 50L2 50Z"/>' : ''}`
}

function dial(s, selected) {
  const w = s.ways[4]
  const origin = bearing(w)
  const opposite = selected > 180 ? 1 : 0
  const angle = selected * rad
  const ax = radius * Math.cos(angle),
    ay = radius * Math.sin(angle)
  const scale = (stellarRadius[s.star] * radius) / Math.hypot(w[0], w[1])
  return `<button type="button" class="sc-circle" data-do="ct" data-cmd="solarPick" data-meta="{}" title="点击选择锚地方位，键盘回车顺时针推进 1°" aria-label="主星方位盘">
 <svg xmlns="http://www.w3.org/2000/svg" viewBox="-120 -120 240 240" aria-hidden="true">
 <g stroke="#94bbd04a" stroke-width=".65" fill="none"><circle r="45"/><circle r="69"/><path d="M-105 0H105M0 -105V105" stroke-dasharray="1.5 4"/><circle r="104"/></g>
 <g fill="#86a9bd" font-size="11" text-anchor="middle"><text y="-108">北</text><text x="113" y="4">东</text><text y="116">南</text><text x="-113" y="4">西</text></g>
 <g transform="rotate(${origin})">
 <g stroke="#76b8d2">${ticks}</g>
 <circle fill="none" stroke="#436c78" stroke-width="1.3" r="87"/>
 <path d="M0 0H87" stroke="#78cff9" opacity=".6" stroke-dasharray="2 3"/>
 <path d="M87 0A87 87 0 ${opposite} 1 ${ax} ${ay} L0 0Z" fill="#78e5ff0e"/>
 <path d="M87 0A87 87 0 ${opposite} 1 ${ax} ${ay}" fill="none" stroke="#78cff9" stroke-width="2"/>
 <path d="M87 0 L${ax} ${ay}" stroke="#92c9ef" stroke-dasharray="4 2" opacity=".7"/>
 <path d="M0 0 L${ax} ${ay}" stroke="#ffcf87" opacity=".78"/>
 <circle cx="87" r="4" stroke="#ccf6ff" stroke-width="1.5" fill="#2b8ec7"/>
 </g>
 ${disc(s, scale)}
 <g transform="rotate(${origin + selected}) translate(87 0) rotate(${-origin - selected})">
 <path d="M-8 -3v-5h5M3 -8h5v5M8 3v5h-5M-3 8h-5v-5" fill="none" stroke="#ffce80" stroke-width="1.5"/>
 <path d="M0 -5L5 0 0 5 -5 0Z" fill="#ffce80" stroke="#150d0b"/></g>
 </svg></button>`
}

function next(n, d) {
  return ((n - 1 + d + 359) % 359) + 1
}
export function solarAction(cmd, x, c, ev) {
  if (cmd !== 'solarPick' && cmd !== 'solarSet') return false
  const { v } = c
  const current = longitude(v)
  let n = x.n
  if (cmd === 'solarPick') {
    const s = stars[v.board?.pages?.stead?.system]
    const el = ev?.target?.closest('.sc-circle')
    if (!s) return true
    if (!el || !ev.detail) n = next(current > 0 ? current : 60, 1)
    else {
      const r = el.getBoundingClientRect()
      const dx = ev.clientX - (r.left + r.width / 2),
        dy = ev.clientY - (r.top + r.height / 2)
      if (Math.hypot(dx, dy) < r.width * 0.09) return true
      const delta = (bearing([dx, dy]) - bearing(s.ways[4]) + 360) % 360
      n = Math.max(1, Math.min(359, Math.round(delta)))
    }
  }
  if (!Number.isInteger(n) || n < 1 || n > 359 || current === n) return true
  v.fields ??= {}
  v.fields[key] = String(n)
  c.need()
  c.refresh()
  return true
}

export function stellarLabel(d) {
  return stellarWay(d.way) ? reachName(d.way) : '行星 ' + outerDigits[d.planet] + ' · 原址'
}
export function stellarLink(d) {
  return go(
    'map',
    '星系图定位',
    { tab: 'orbits', system: d.realm, way: d.way, sheet: 'sights', anchor: stellarWay(d.way) ? 4 : 0 },
    'small',
  )
}
export function solarCourt(v, y, permit) {
  const s = stars[y.system]
  if (!s || s.security !== 0) return note('主星锚地仅在可争夺主权的零安星系开放。', 'caution')
  const raw = longitude(v)
  const a = raw > 0 ? raw : 60
  const q = raw > 0 && permit?.solar?.longitude === raw ? permit.solar : null
  const p = stellarPosition(s, a)
  const w = s.ways[4]
  const shadow = Math.hypot((p[0] + w[0]) / 2, (p[1] + w[1]) / 2, w[6]) < stellarRadius[s.star]
  const label = starKinds[s.star]
  const mark = y.list?.find((d) => d.item === 5129 && d.realm === y.system)
  const step = (k, label) => tab('solarSet', label, { n: next(a, k) }, 'small')
  const preset = (k) => tab('solarSet', k + '°', { n: k }, k === a ? 'small selected' : 'small')
  const measure = (name, n) =>
    `<div>${name}<strong>${q ? distance(n) + ' <small>km</small>' : '—'}</strong></div>`
  const ready = q && !permit.site
  const status = raw < 0 ? '角度无效' : ready ? '净空通过' : permit ? '选址受限' : '核对中'
  return `<section class="sc-court" aria-label="主星锚地" data-status="${status}" data-point="${q?.way || 0}">
 <header><b>主星锚地</b><span>${esc(label)}　·　俯视</span><em>${status}</em></header>
 <div class="sc-wheel">
 ${dial(s, a)}
 <div class="sc-info" aria-live="polite">
 <strong>${raw > 0 ? degrees(raw) : '—'}</strong>
 ${measure('主星中心距', q?.radius)}
 ${measure('距观测点', q?.chord)}
 ${measure(s.star === 5 ? '距中心阴影外缘' : '主星外缘净空', q?.clearance)}
 </div>
 </div>
 <div class="sc-key"><span>观测点 0°</span><span>中枢</span><span>连线</span></div>
 <div class="sc-set">
 ${step(-15, '−15°')}${step(-1, '−1°')}
 <label>${qty(v, key, 60, 359, 1, '主星方位角')}°</label>
 ${step(1, '+1°')}${step(15, '+15°')}
 </div>
 <div class="sc-fast">${[60, 90, 180, 270, 300].map(preset).join('')}</div>
 ${raw < 0 ? note('请填写 1 至 359 的整数。0° 为公共观测点。', 'caution') : mark ? note('本星系已有中枢　' + esc(stellarLabel(mark)) + '　' + stellarLink(mark)) : note('点选圆盘或输入角度，从观测点顺时针计量。主星和中枢符号放大显示。')}
 ${raw > 0 && shadow ? note('主星遮挡观测点的直视线，折航仍可通行。', 'ct-gold') : ''}
 </section>`
}
