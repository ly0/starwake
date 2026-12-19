import { act, modify, esc, item, qty, field, remaining, cubic, dots, note } from './chartkit.js'
import { graceTicks } from './arrivals.js'
import { underway } from './astrometry.js'

// Elapsed time is only a display aid. Position fixes and all phase changes
// still have to be acknowledged by the survey service.
const receipt = new WeakMap()
export function atMeter(q) {
  if (!q?.feed?.timeMs) return (q?.time || 0) * 1000
  const ms = performance.now()
  if (!receipt.has(q)) receipt.set(q, ms)
  return q.feed.timeMs + ms - receipt.get(q)
}
const seconds = (t, ms) => remaining(Math.max(0, Math.ceil((t - ms) / 1000)))
export function usingArray(q, a, total) {
  if (!q.feed || !a) return Math.min(total, 8)
  if (q.expires && q.probe === a.id) return Math.min(q.array, total)
  if (q.feed.item === a.id && q.feed.count >= 4) return Math.min(q.feed.count, 8, total)
  return Math.min(total, 8)
}
// The countdown is local. Only an acknowledged survey can move an
// array out of the launcher or enable the deployed-probe controls.
export function awaitingLaunch(q, ms = atMeter(q)) {
  return !!q?.feed?.queued && ms >= q.feed.launchMs
}
export function signalTitle(q, ms, radius, disabled) {
  if (awaitingLaunch(q, ms)) return '确认发射中'
  if (!q.ready) return disabled || '开始分析　' + radius + ' AU'
  const f = q.feed
  if (f?.queued) return '待发　' + seconds(f.launchMs, ms)
  if (f?.moveMs > ms) return '发射中　' + seconds(f.moveMs, ms)
  if (f?.arriveMs > ms) return '探针转场　' + seconds(f.arriveMs, ms)
  if (q.ready * 1000 > ms) return '分析中　' + seconds(q.ready * 1000, ms)
  return '正在接收回波'
}
function bank(out, loaded, busy) {
  return `<div class="probe-bank" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<i class="${i < out ? 'afield' : ''} ${i < loaded ? (busy ? 'loading' : 'charged') : ''}"></i>`).join('')}</div>`
}
export function feedDesk(s, v, q, a, work, why) {
  const f = q.feed
  if (!f) return ''
  const rack = item(s, f.unit)
  if (!rack) return ''
  const ms = atMeter(q)
  const left = Object.values(f.free || {}).reduce((a, n) => a + n, 0)
  const free = f.free?.[a?.id] || 0
  const loose = free + (f.item === a?.id ? f.count : 0)
  const fit = a && (rack.role === 'deep' || a.role === 'probe')
  const max = fit ? Math.floor(rack.stats.probeBay / a.volume) : 0
  const actual = Math.min(loose, max)
  const key = 'salvo' + (a?.id || 0)
  const n = Number(field(v, key, Math.min(8, actual) || 1))
  const service = graceTicks(s)
    ? '请先解除抵达保护'
    : underway(s)
      ? '正在航行'
      : f.queued
        ? '请先取消待发阵列'
        : !s.self.docked && Math.max(f.readyMs || 0, f.nextMs || 0) > ms
          ? '发射器正在复位或装填'
          : ''
  const loadBlock =
    service ||
    (!fit
      ? '请检查发射器型号'
      : !Number.isInteger(n) || n < 1 || n > actual
        ? '可装填 ' + actual + ' 枚'
        : f.count === n && f.item === a.id
          ? '已装入所选数量'
          : '')
  const title = awaitingLaunch(q, ms) ? '等待回执' : f.queued ? '等待发射' : f.out ? (f.arriveMs > ms ? '转场' : '在外') : '在外'
  const busy = f.readyMs > ms
  const mark = q.expires && f.out ? ' · 余 ' + seconds(q.expires * 1000, ms) : ''
  const lifted = f.out ? esc(item(s, q.probe)?.name || '探针') + ' × ' + f.out : '无'
  const charge = f.item ? esc(item(s, f.item)?.name || '探针') + ' × ' + f.count : '空'
  const strip = `<div class="probe-rail" data-probe-out="${f.out}" data-probe-loaded="${f.count}" data-probe-free="${left}">
    ${bank(f.out, f.count, busy)}
    <span title="${lifted}">${title} <b>${f.queued || f.out}</b>${mark}</span>
    <span title="${charge}">${busy ? '装填 ' + seconds(f.readyMs, ms) : '待发'} <b>${f.count}</b></span>
    <span>备用 <b>${left}</b></span>
    ${modify(v.tubes ? '收起装填' : '探针装填', { tubes: !v.tubes }, v.tubes ? 'small selected' : 'small')}
  </div>`
  if (!v.tubes) return strip
  const active = f.out || f.queued
  const reload = seconds(rack.stats.reloadMs, 0)
  const pace = '发射间隔 ' + dots(rack.stats.launchMs / 1000, 1) + ' s　·　装填 ' + reload
  const envelope = a
    ? '寿命 ' + remaining(a.stats.flightMs / 1000) + '　·　' + dots(a.stats.warpRate, 1) + ' AU/s'
    : ''
  return (
    strip +
    `<div class="tube-drawer">
   <div class="tube-ident"><b>${esc(rack.name)}</b><span>${cubic(rack.stats.probeBay)}　·　${pace}</span></div>
   <div class="tube-bins">
     <div><small>装填舱</small><strong>${charge}</strong></div>
     <div><small>在外阵列</small><strong>${lifted}</strong></div>
   </div>
   ${a ? `<div class="tube-ident"><span>${esc(a.name)}　·　可装 ${actual} / ${max}</span><span>${envelope}</span></div>` : ''}
   <div class="ct-panelrow">
    ${qty(v, key, Math.min(8, actual) || 1, Math.max(1, actual), 1, '发射器装填数量')}
    ${act('装填', 'chargeProbes', { work: { node: a?.id || 0, count: n } }, 'small', loadBlock)}
    ${act('卸载', 'unloadProbes', {}, 'small', service || (!f.count ? '发射器为空' : ''))}
    ${act(f.manual ? '自动补装 关' : '自动补装 开', 'autoProbes', { value: f.manual ? 1 : 0 }, f.manual ? 'small' : 'small selected', graceTicks(s) ? '请先解除抵达保护' : '')}
    ${act('只发射', 'launchProbes', { work }, 'small', why || (active ? '请先收回当前阵列' : ''))}
   </div>
   <small>每次最多发射 8 枚。开始分析会自动完成必要的装填与发射。换型会收回原阵列，离港后换装需 ${reload}。在外探针已预留回舱空间。</small>
   ${f.cases ? note('随舰有 ' + f.cases + ' 枚旧包装探针，卸货后重新装船按新体积计算。', 'caution') : ''}
   </div>`
  )
}
