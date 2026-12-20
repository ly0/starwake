import { icon, escapeHTML as esc } from './icons.js'
import { button } from './controls.js'
import { coolingBerth, crewWarning } from './berthwatch.js'

const number = (n) => String(n).padStart(2, '0')
export const seatLabel = (s, e) =>
  s.features?.fleetSeat && e.seat ? `<small class="crew-number">${number(e.seat)}</small>` : ''
const ring = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6
  return { n: i + 1, x: Math.cos(a), y: Math.sin(a), z: i % 2 ? -0.28 : 0.28 }
})

// Positions are fractions of the actual invitation's radius. The offered
// radius depends on both ships. Never turn this preview into a coordinate.
function reservation(s, v) {
  const { members, code, meet } = s.fleet
  const own = members.find((m) => m.id === s.id)?.seat
  const next = v.seatTeam === code && v.seatFrom === own ? v.seatTo : own
  const invite = meet?.find((q) => !q.sent && q.wing)
  const busy = members.find((m) => m.seat === next)
  const held = crewWarning(s)
  const warning = invite
    ? '先在会合页处理待接收的编队邀请'
    : held ||
      (busy ? (next === own ? '点选图中空位预览落点方向' : esc(busy.name) + ' 已占用该席位') : '')
  return { own, next, invite, busy, held, warning }
}
export function seatAction(op, d, ctx) {
  const { s, v, update, send, toast } = ctx
  const { own, next, warning } = reservation(s, v)
  if (!own || s.fleet.code !== d.team || own !== Number(d.from) || !s.features?.fleetSeat)
    return toast('席位已变更，请刷新位置')
  const slot = Number(d.seat)
  if (!ring[slot - 1]) return
  if (op === 'previewSeat') return update({ seatTeam: s.fleet.code, seatFrom: own, seatTo: slot })
  if (slot !== next || warning) return toast('请重新核对空位和剩余交接时间')
  if (send('fleetSeat', { note: s.fleet.code, slot, value: own })) update({ seatTo: own })
}
const spokes = ring
  .map(({ x, y }) => `<path d="M${100 + 29 * x} ${100 - 29 * y} L${100 + 65 * x} ${100 - 65 * y}"/>`)
  .join('')
const offset = (n) => (n < -0.0001 ? '−' : n > 0.0001 ? '+' : '') + Math.round(Math.abs(n) * 100) + '%'
export function seatChart(s, v) {
  if (!s.features?.fleetSeat) return ''
  const { own, next, warning, busy, invite } = reservation(s, v)
  if (!own || !ring[next - 1]) return ''
  const { x, y, z } = ring[next - 1]
  const change = next !== own
  const attrs = (n) => `data-seat="${n}" data-team="${esc(s.fleet.code)}" data-from="${own}"`
  const unit = ring
    .map((p) => {
      const member = s.fleet.members.find((m) => m.seat === p.n)
      const state = p.n === own ? '我' : member?.name || '空位'
      const tip = esc(number(p.n) + ' 号 · ' + state + ' · ' + (p.z > 0 ? '上层' : '下层'))
      return `<button type="button" class="seat-node ${member ? 'occupied' : ''} ${own === p.n ? 'mine' : ''}"
     aria-label="${tip}" aria-pressed="${next === p.n}" title="${tip}" data-key="seat-${p.n}"
     data-do="previewSeat" ${attrs(p.n)} style="left:${(50 + p.x * 39).toFixed(3)}%;top:${(50 - p.y * 39).toFixed(3)}%">
     ${number(p.n)}<sup>${p.z > 0 ? '↑' : '↓'}</sup></button>`
    })
    .join('')
  return `<section class="seat-map" data-key="formation-seats" aria-label="会合席位">
  <div class="seat-scope">
   <svg viewBox="0 0 200 200" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width=".75">
     <circle cx="100" cy="100" r="97" stroke-dasharray="1.6 3.48"/><circle cx="100" cy="100" r="78"/>
     <circle cx="100" cy="100" r="52" stroke-dasharray="2 4"/>${spokes}
     <circle cx="100" cy="100" r="22"/>
    </g>
    <path class="seat-beam" d="M100 100 L${100 + x * 78} ${100 - y * 78}" stroke-width="1.4" stroke-dasharray="3 2"/>
    <path fill="#0a1b27" stroke="#a6d7dc" stroke-width="1.2" d="M100 90 L110 100 100 110 90 100Z"/>
    <circle cx="100" cy="100" r="2" fill="#dffefe"/>
   </svg>
   ${unit}
  </div>
  <div class="seat-orders">
   <header><strong>${icon('fleet', 17)} 会合席位</strong><span>当前 <b>${number(own)}</b></span></header>
   <div class="seat-bearing"><b>${number(next)}</b><span>${(next - 1) * 30}°</span><span>${z > 0 ? '上层 ↑' : '下层 ↓'}</span><em>${change ? esc(busy?.name || '空位') : '本舰'}</em></div>
   <div class="seat-xyz">${[x * 0.96, y * 0.96, z].map((a, i) => `<span>${'XYZ'[i]} <b>${offset(a)}</b></span>`).join('')}</div>
   <p>图心为会合航标，向右为 +X，向上为 +Y。偏移按邀请半径计算，最小 2 km。换位只影响随后收到的编队邀请。</p>
   <div class="seat-limit" role="status">${warning || '确认后交接 10 秒，已保存的航标保持原位。'}</div>
   <footer>${button('changeSeat', change ? '换到 ' + number(next) + ' 号位' : '确认换位', { from: own, seat: next, team: s.fleet.code }, 'primary', warning)}
   ${change ? button('previewSeat', '取消选择', { from: own, seat: own, team: s.fleet.code }, 'small') : ''}
   ${invite ? button('tab', '处理邀请', { tab: 'meeting' }, 'small') : ''}</footer>
   <i class="seat-meter" style="--remaining:${coolingBerth(s) * 2}%"></i>
  </div>
 </section>`
}
