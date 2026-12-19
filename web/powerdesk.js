import {
  esc,
  num,
  go,
  tab,
  pads,
  pair,
  note,
  title,
  when,
  stamp,
  item,
  names,
  pct,
  loadOf,
} from './chartkit.js'
import { plate, badge, preflight, dataSheet } from './batchcard.js'

const outages = {
  dry: '试剂耗尽',
  priority: '让出资源',
  power: '等待供电',
  people: '等待人力',
  family: '同系列在用',
}
const category = (p) => (p.on ? 'live' : ['people', 'power', 'family'].includes(p.cut) ? 'hold' : 'cold')
const state = (p) => (p.on ? '运行中' : outages[p.cut] || '已离线')
const scale = (t, used, total, source, accent) => `<section class="dispatch-meter ${accent}">
 <header><b>${t}</b><span>${num(used)}<small> / ${num(total)}</small></span></header>
 <div class="dispatch-track" role="meter" aria-label="${t}" aria-valuemin="0" aria-valuemax="${Math.max(total, 1)}" aria-valuenow="${used}"><i style="width:${pct(used, total)}%"></i></div>
 <footer>${source.map(([label, n]) => `<span>${label} <em>${num(n)}</em></span>`).join('')}</footer>
 </section>`
function usage(y) {
  const {
    power,
    solar,
    planetary,
    local,
    lost,
    drain,
    jobs,
    labor,
    active,
    idle,
    installed,
    potential,
  } = y.budget
  const list = y.settings.parts || []
  const watts = [
    ['恒星', solar],
    ['吊港', planetary],
  ]
  if (power > solar + planetary) watts.push(['调配', power - solar - planetary])
  const people = [['吊港', local]]
  if (lost) people.push(['动乱损失', lost])
  const arrivals = y.budget.incoming || 0, departures = y.budget.outgoing || 0
  if (arrivals) people.push(['输入',arrivals])
  if (departures) people.push(['输出',departures])
  const tooling = labor - local - arrivals + departures
  if (tooling>0) people.push(['调配',tooling])
  return `<div class="dispatch-overview" data-power-summary>
 ${scale('供电', drain, power, watts, 'watt')}
 ${scale('人力', jobs, labor, people, 'hand')}
 <section class="dispatch-state">
 <header><b>辖区中枢</b><span>${list.length} 项升级</span></header>
 <div><strong>${active} 运行</strong><span>${idle} 待机</span><small>${list.length - active - idle} 离线</small></div>
 <footer>装机需电 ${num(installed)}　星系潜力 ${num(potential)}</footer>
 </section>
 </div>`
}
function reserve(s, y, selected) {
  const b = y.budget,
    x = y.settings
  const reagents = [7083, 7084].filter(
    (id) =>
      loadOf(y.locker, id) ||
      id === selected ||
      x.parts?.some((p) => item(s, p.item)?.stats?.reagent === id),
  )
  return `<div class="dispatch-bank">
 ${
   reagents
     .map((id) => {
       const available = loadOf(y.locker, id),
         burn = b.burn?.[id] || 0
       const due = burn ? x.turn + Math.floor(available / burn) * 3600 : 0
       const warning = !!due && due - s.now() <= 3600
       return `<div class="dispatch-store${warning ? ' low' : ''}">${plate(item(s, id), '', false)}
    <div><strong>${names(s, id)} · ${num(available)}</strong><small>${burn ? '每小时 ' + num(burn) + ' · ' + (warning ? '下轮不足' : '可维持至 ' + stamp(due)) : '暂无消耗'}</small></div>
   </div>`
     })
     .join('') || note('启动和运行试剂由公共储罐供给。')
 }
 <div class="dispatch-refill">${tab('postTab','人力运输',{k:'workforce'},'small')}${x.turn ? `<small>下次结算 ${when(s, x.turn, '结算中')}</small>` : ''}
 ${tab('postTab', '管理储罐', { k: 'custody', bucket: 'shared', product: selected || reagents[0] || 7084 }, 'small')}</div>
 </div>`
}
function impact(s, st = {}) {
  const lines = []
  if (st.powerUse) lines.push('电 ' + num(st.powerUse))
  if (st.powerYield) lines.push('供电 +' + num(st.powerYield))
  if (st.workerUse) lines.push('人力 ' + num(st.workerUse))
  if (st.workerYield) lines.push('人力 +' + num(st.workerYield))
  if (st.reagent) lines.push(names(s, st.reagent) + ' ' + num(st.upkeep) + '/h')
  return lines.join('　') || '无额定消耗'
}
// The storage icon stays in the detail panel. Use a circuit symbol in the
// queue so that different survey services are distinguishable at a glance.
const circuits = [
  '',
  'M4 10h13l-4-4m4 4-4 4m15 8H15l4 4m-4-4 4-4M22 7v9M10 16v9',
  'M5 7a14 14 0 0 0 0 18M27 7a14 14 0 0 1 0 18M10 10a8 8 0 0 0 0 12m12-12a8 8 0 0 1 0 12M5 27 27 5',
  'M5 10 16 4l11 6v12l-11 6-11-6zM5 10l11 6 11-6M16 16v12M10 7l11 6v6',
  'M4 7h24v4H4zM7 11v15h4V11m10 0v15h4V11M16 11v4l2 2a2 2 0 1 1-4 2M5 26h8m6 0h8',
  'M18 3 6 18h8l-1 11 13-16h-9z',
  'M3 15c2-9 7-10 13-4s11 4 13-4M3 21c2-9 7-10 13-4s11 4 13-4M3 27c2-9 7-10 13-4s11 4 13-4',
  'M24 9a11 11 0 1 1-12-3m7 8a4 4 0 1 1-3-2l9-8m-5 0h5v5M4 16h4m8 8v4',
  'M3 16q13-20 26 0-13 20-26 0ZM20 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4v4m0 16v4',
  'M6 8 16 4l10 4v9l-4 7-6 4-6-4-4-7ZM11 17l5-6 5 6m-10 4 5-6 5 6',
]
function diagram(a) {
  const family = a.stats?.exclusive
  const isMine = family >= 10 && family <= 16
  let path = isMine ? 'M4 10 11 4h10l7 6-3 14-9 5-9-5z' : circuits[family]
  if (a.stats?.workerYield)
    path =
      'M11 10a5 5 0 1 1 10 0 5 5 0 1 1-10 0M7 26v-3a9 6 0 0 1 18 0v3ZM5 9a4 4 0 0 0 2 7m20-7a4 4 0 0 1-2 7'
  if (!path) return plate(a)
  return `<svg class="dispatch-diagram" viewBox="0 0 32 32" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"/>${isMine ? '<text x="16" y="21" text-anchor="middle" fill="currentColor" font-size="14">' + '甲乙丙丁戊己庚'[family - 10] + '</text>' : ''}</svg>`
}
function row(s, p, node, selected) {
  const a = item(s, p.item)
  const meta = esc(JSON.stringify({ product: a.id, node }))
  return `<button data-key="dispatch-${a.id}-${node}" class="dispatch-row ${category(p)}" data-upgrade="${a.id}" aria-pressed="${selected}" data-do="ct" data-cmd="dispatchSelect" data-meta="${meta}">
 <span>${String(node + 1).padStart(2, '0')}</span>${diagram(a)}
 <span><b>${esc(a.name)}</b><small>${impact(s, a.stats)}</small></span>
 <em>${p.done > s.now() ? when(s, p.done) : state(p)}</em>
 </button>`
}
function settings(s, y, d, node, a, work, why) {
  const x = y.settings,
    list = x.parts,
    p = list[node],
    last = list.length - 1
  const on = category(p) !== 'cold'
  const move = (label, link, locked) =>
    work(label, 'yardPrioritize', d, { node, link }, a.id, 'small', why || (locked ? '已到边界' : ''))
  const block = why || (p.done > s.now() ? '请等待升级完成锚定' : '')
  const st = a.stats || {}
  const command = on ? 'yardDisable' : 'yardEnable'
  let info = ''
  if (p.cut === 'priority') info = '管理调序后已完全离线。恢复运行须重新支付启动消耗。'
  if (p.cut === 'dry') info = '补充试剂后请手动上线。'
  if (category(p) === 'hold')
    info = '供给恢复后自动运行，保留启动投入。' + (p.arrears ? '复供时收取本期用量。' : '')
  return `<div class="dispatch-selection ${category(p)}" data-service="${a.id}">
 <div class="dispatch-phase"><strong>${state(p)}</strong><span>优先级 ${node + 1} / ${last + 1}</span></div>
 ${pads(move('置顶', 0, !node), move('上移', node - 1, !node), move('下移', node + 1, node === last), move('置底', last, node === last))}
 ${note(info, 'caution')}
 ${pads(work(on ? '离线' : '上线', command, d, { node }, a.id, 'primary', block), work('自毁升级', 'yardRemove', d, { node, mode: 'destroy' }, a.id, 'danger', block))}
 ${!on && st.reagent && st.firstFill > loadOf(y.locker, st.reagent) ? note('启动还缺 ' + names(s, st.reagent) + ' × ' + num(st.firstFill - loadOf(y.locker, st.reagent)), 'caution') : ''}
 </div>`
}
function surveys(f) {
  if (!f.fields?.length) return ''
  return `<div class="ct-card">${title('勘探覆盖', f.fields.length + ' 处')}${f.fields.map((loc) => pair(esc(loc.group) + ' · ' + loc.pause / 60 + ' 分钟补充', loc.jumps ? go('map', loc.name + ' · ' + loc.jumps + ' 跳', { item: loc.realm }, 'small') : esc(loc.name) + ' · 本地')).join('')}
 ${note('坐标需自行探测，其他舰长也能进入。断供后停止补充，已有地点保留至自然消散。')}</div>`
}
export function powerDesk(s, v, b, y, d, why, { work, shopChoice, fits, fieldStock, localSale }) {
  const list = y.settings.parts || []
  const picked = item(s, v.product)
  const a = fits(picked)
    ? picked
    : item(s, list[0]?.item) ||
      s.products.articles.find((q) => fits(q) && fieldStock(b, y, q.id)) ||
      s.products.articles.find(fits)
  if (!a || !y.budget) return note('请重新选择由本军团管理的辖区中枢。')
  const node = list[v.upgradeRow]?.item === a.id ? v.upgradeRow : list.findIndex((p) => p.item === a.id)
  const st = a.stats || {}
  const conflict = st.exclusive && list.find((p) => item(s, p.item)?.stats?.exclusive === st.exclusive)
  const busy = conflict ? '已安装同系列升级 · ' + names(s, conflict.item) : ''
  const need = why || busy || (!fieldStock(b, y, a.id) ? '本地缺少升级件' : '')
  return `<div class="dispatch">
 ${usage(y)}
 ${reserve(s, y, st.reagent)}
 <div class="dispatch-grid">
 <div class="dispatch-order">
 <div class="ct-card">${title('供能顺序', '<span class="dispatch-hint">从上到下分配</span>' + tab('dispatchOpen', '选择升级', {}, 'small dispatch-open'))}
 ${list.map((p, i) => row(s, p, i, i === node)).join('') || note('还没有升级。选择物品安装后，手动上线并指定优先级。')}
 ${note('先分配高优先级升级。降序或启用新升级可能使其他设备完全离线，确认前请核对受影响的名单。')}
 </div>
 ${surveys(y.budget)}
 </div>
 <div class="ct-card dispatch-console">
 <div class="dispatch-back">${tab('dispatchBack', '返回供能顺序', {}, 'small')}</div>
 ${title(node < 0 ? '安装升级' : '升级调度', node < 0 ? '安装后为离线状态' : '#' + a.id)}
 ${shopChoice(s, v, b, y, 'part', fits, a.id, '升级')}
 ${badge(s, a)}
 ${pair('运行负载', impact(s, st))}
 ${st.reagent ? pair('启动消耗', names(s, st.reagent) + ' × ' + num(st.firstFill)) : ''}
 ${note(why, 'caution')}
 ${node >= 0 ? settings(s, y, d, node, a, work, why) : preflight(s, b, a) + pads(work('安装升级', 'yardFit', d, {}, a.id, 'primary', need)) + note(busy || '同系列只能保留一件，离线仍占用系列。安装后仅能自毁。', 'caution')}
 ${localSale(s, b, y, a)}
 ${y.budget.next ? pair('下一次供给变化', when(s, y.budget.next)) : ''}
 ${dataSheet(s, a)}
 </div>
 </div>
 </div>`
}
