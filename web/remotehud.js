// The remote system is a layer of the same instrument. The observer,
// viewport and camera remain local; only the chart and framing change.
import { icon, escapeHTML as esc } from './icons.js'
import { leg, separation, KM_AU } from './astrometry.js'
import { lightTime } from './lightclock.js'
import { angle, heading, radians } from './parallax.js'
import { lightYears } from './neighbours.js'
import { baseline, focusPoints } from './remotelens.js'

const symbol = { gate: 'gate', port: 'station', planet: 'planet', moon: 'orbit', stellar: 'siphon' }
const modeNames = { pair: '主星与门', region: '全系', local: '到港', host: '近景', disc: '放大' }
const hints = {
  pair: '同时看对侧主星和接收门',
  region: '按真实夹角查看远端星系',
  local: '比较接收门和选定航点，默认最近港',
  host: '比较目标与它绕行的天体',
  disc: '按角直径观察选定的天体',
}
const option = (mode, desc) =>
  `<button type="button" data-far-mode="${mode}" title="${desc}">${modeNames[mode]}</button>`
export const distantControls = `<div class="ob-far-tools" hidden>${Object.entries(hints)
  .map(([m, h]) => option(m, h))
  .join(
    '',
  )}<button type="button" data-opt="far" title="返回主星观测 [G]" aria-label="返回主星观测">${icon('close', 14)}</button></div>`
const signed = (d) => (d >= 0 ? '+' : '') + (d / radians).toFixed(2) + '°'
const row = (key, label, value) =>
  `<div><dt>${label}</dt><dd data-far-read="${key}">${value}</dd></div>`
const title = (q) =>
  q.type === 'gate' && q.alias === '接收门'
    ? '接收门'
    : q.type === 'port'
      ? q.alias
      : q.type === 'planet' || q.type === 'moon'
        ? q.code + ' ' + q.kind
        : q.alias
const tell = (q) =>
  q.shadow?.full
    ? '被' + q.shadow.disc.name + '遮挡'
    : q.shadow
      ? '部分遮挡'
      : q.radius
        ? '视线通畅'
        : '星表坐标'
function nearRow(r, site, hull) {
  const { chart: c } = r
  const action = site.type === 'port' ? 'local' : 'host'
  const { time, au } = leg(c.id, c.back, site.way, hull)
  const status = site === c.ports[0] ? '最近港' : site.way === 0 ? '中心港' : site.code
  return `<button type="button" data-far-pick="${site.key}" data-fit="${action}" aria-pressed="${site.key === r.key}" title="以接收门为起点 · ${esc(site.name)}">
  ${icon(symbol[site.type], 15)}<span><b>${esc(title(site))}</b><small>${status}${site.code && status !== site.code ? ' · ' + site.code : ''}</small></span>
  <span><b>${separation(au)}</b><small>${time.toFixed(1)} 秒</small></span></button>`
}
// A true-scale section through observer, host centre and beacon. The
// observer is far off the left edge. X goes away, Y is the transverse
// displacement in that plane. The ray crosses the host only if the front
// surface lies between the observer and the marker.
function section(a, b, m) {
  if (
    !a?.radius ||
    b?.radius ||
    !m ||
    (b.parent !== a.key && b.shadow?.disc !== a) ||
    a.type === 'stellar'
  )
    return ''
  const r = a.radius
  const l = Math.min(-r, m.depth),
    right = Math.max(r, m.depth),
    high = Math.max(r, m.transverse)
  const scale = Math.min(200 / (right - l), 80 / (high + r))
  const u = 119 - (l + right) * scale * 0.5,
    v = 56 + (high - r) * scale * 0.5
  const x = u + m.depth * scale,
    y = v - m.transverse * scale
  const slope = -Math.tan(m.gap)
  const impact = a.distance * Math.sin(m.gap)
  const entry =
    -impact * Math.sin(m.gap) - Math.sqrt(Math.max(0, r * r - impact * impact)) * Math.cos(m.gap)
  const covered = impact < r && m.depth > entry
  const startY = y - slope * x
  const status = covered ? '行星背面' : impact < r ? '位于前方' : '轮廓以外'
  const tone = covered ? '#ffbd8a' : '#81ede6'
  const first = covered ? u + entry * scale : x
  const ink = a.tint
  const note =
    '观测点在左侧，视线距球心 ' +
    separation(impact / KM_AU) +
    '，天体半径 ' +
    r.toLocaleString('en-US') +
    ' km'
  return `<div class="ob-section" data-far-occlusion="${covered}" title="${note}">
 <span>视线剖面　·　等比 <b style="color:${tone}">${covered && a.type === 'moon' ? '卫星背面' : status}</b></span>
 <svg viewBox="0 0 238 108" role="img" aria-label="${note}">
  <defs><radialGradient id="ob-host-glass" cx="18%" cy="34%" r="79%"><stop stop-color="${ink}" stop-opacity=".65"/><stop offset=".64" stop-color="${ink}" stop-opacity=".24"/><stop offset="1" stop-color="${ink}" stop-opacity=".07"/></radialGradient></defs>
  <path d="M3 ${v}H235M${u} 6V102" stroke="#86bad15e" stroke-dasharray="2 4"/>
  <circle cx="${u}" cy="${v}" r="${r * scale}" stroke="${ink}" fill="url(#ob-host-glass)"/>
  <circle cx="${u}" cy="${v}" r="1.7" fill="#deeff7"/>
  <path d="M${u} ${v}L${x} ${y}" stroke="#f6d39977" stroke-dasharray="2 4"/>
  <path d="M4 ${startY + slope * 4}L${first} ${startY + slope * first}" stroke="#9ecde8" stroke-width="1.35"/>
  <path d="M5 ${startY - 3}l5 3-5 3" fill="none" stroke="#d7eeff"/>
  ${covered ? `<path d="M${first} ${startY + slope * first}L${x} ${y}" stroke="${tone}" stroke-dasharray="4 4"/>` : ''}
  <rect x="-3" y="-3" width="6" height="6" transform="translate(${x} ${y}) rotate(45)" fill="#031720" stroke="${tone}" stroke-width="1.4"/>
 </svg>
 <dl>${row('miss', '视线距球心', separation(impact / KM_AU))}${row('host-radius', '天体半径', r.toLocaleString('en-US') + ' km')}</dl>
 </div>`
}
export function remoteInfo(r, hull) {
  const c = r.chart,
    q = c.byKey.get(r.key)
  const [a, b] = focusPoints(c, r.key, r.mode)
  const m = b && a !== b ? baseline(c, a, b) : null
  const surface = b?.radius ? b : a
  const planet = c.byKey.get(q.parent)
  const compare = m
    ? `<p class="ob-far-line">${esc(a.alias)}　·　${esc(b.alias)}</p>
  <dl>${row('gap', '视线夹角', angle(m.gap))}${row('chord', '三维直距', separation(m.au))}${row('depth', '前后距离差', (m.depth < 0 ? '−' : '+') + separation(Math.abs(m.depth) / KM_AU))}</dl>`
    : `<dl>${row('diameter', '视直径', angle(surface.half * 2))}${row('radius', '天体半径', surface.radius.toLocaleString('en-US') + ' km')}</dl>`
  const ports = c.ports
    .slice()
    .sort(
      (a, b) =>
        (a === c.ports[0] ? 0 : a.way === 0 ? 1 : 2) - (b === c.ports[0] ? 0 : b.way === 0 ? 1 : 2),
    )
  const list = [
    c.gate,
    c.sun,
    ...c.planets,
    ...c.bodies.filter((q) => q.type === 'moon'),
    ...c.gates.slice(1),
    ...ports,
  ]
  const target = `<select aria-label="选择远端目标" class="ob-far-select">${list.map((p) => `<option value="${p.key}" ${q === p ? 'selected' : ''}>${esc(p === c.gate ? '接收门 · ' + c.site : p.name)}${p.shadow?.full ? ' · 遮挡' : ''}</option>`).join('')}</select>`
  return `<div class="ob-id ob-far-id" style="--lit:${q.tint}">
   <span>${icon(symbol[q.type], 15)}对侧 · ${esc(c.star.name)}　/　${c.site}接收门</span>
   ${target}<p>${tell(q)}${planet ? '　·　绕 ' + esc(planet.alias) : ''}</p>
   <h3 data-far-read="distance">${lightYears(q.distance, 6)}</h3>
   <p>从当前视点量起　·　光行时 ${lightTime(q.distance)}</p>
 </div>
 <div class="ob-far-row">${compare}${section(a, b, m)}</div>
 <section class="ob-far-harbours">
   <h4>从接收门折航 <span>${c.ports.length} 座空间站</span></h4>
   ${ports.map((p) => nearRow(r, p, hull)).join('')}
 </section>
 <dl>${row('bearing', '方位 / 仰角', heading(q.yaw) + ' / ' + signed(q.pitch))}${row('range', '距对侧主星', q.fromStar ? separation(q.fromStar / KM_AU) : '0 km')}
 ${row('receiver', '距接收门', q.fromGate ? separation(q.fromGate / KM_AU) : '0 km')}</dl>
 <p class="ob-extra">按固定星历投影。标记显示坐标，大小便于辨认。轨道为经过天体的参考圆。折航时间含准备，未计接近和停靠。前后距离差沿第一条视线量取，负值表示第二个目标在近侧。</p>`
}
export const remoteActions = `<div class="ob-actions ob-far-actions">
 <button type="button" data-opt="receive">${icon('orbit', 16)}接收端轨道</button>
 <button type="button" data-opt="far">${icon('left', 16)}返回观测</button>
</div>`
export function remoteStatus(dialog, r, labels) {
  const controls = dialog.querySelector('.ob-far-tools')
  controls.hidden = !labels
  const c = r.chart,
    q = c.byKey.get(r.key)
  for (const el of controls.querySelectorAll('[data-far-mode]')) {
    el.setAttribute('aria-pressed', String(el.dataset.farMode === r.mode))
    el.disabled = el.dataset.farMode === 'disc' && !q.radius && !q.parent
  }
  const [a, b] = focusPoints(c, r.key, r.mode)
  const m = b && a !== b ? baseline(c, a, b) : null
  const prompt = dialog.querySelector('.ob-prompt')
  prompt.innerHTML = m
    ? `<strong>${esc(a.alias)}　·　${esc(b.alias)}</strong><span>${angle(m.gap)}　${separation(m.au)}</span>`
    : `<strong>${esc(a.alias)}</strong><span>${angle(2 * a.half)}　${tell(a)}</span>`
  dialog.dataset.farView = r.mode
  dialog.dataset.farTarget = r.key
}
