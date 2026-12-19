import {
  title,
  esc,
  quote,
  jump,
  names,
  num,
  pair,
  pads,
  tab,
  item,
  form,
  note,
  stamp,
  remaining,
  number,
  qty,
  pct,
  meter,
  empty,
  learn,
  stat,
  modify,
  credit,
} from './chartkit.js'
import { outerDigits } from './reach.js'
import { plate } from './batchcard.js'
import { assayRows } from './moonlabs.js'
import { moonType } from './moonore.js'

function clockText(s, t) {
  const left = Math.ceil(t - s.now())
  return left > 0 ? remaining(left) : '就绪'
}
function order(s, v, b, y, d, m, why) {
  const g = m.rig
  const days = number(v, 'moonDays', 6, 6, 56),
    hours = number(v, 'moonHours', 0, 0, 23),
    minutes = number(v, 'moonMinutes', 0, 0, 59)
  const span = days * 86400 + hours * 3600 + minutes * 60
  const units = Math.floor((span * 3000 * (10000 + g.boost)) / 36000000)
  const readyAt = s.now() + span
  const reason =
    why ||
    (span > 56 * 86400
      ? '最长牵引时间为 56 天'
      : !d.ready
        ? '请完成锚定和核心安装'
        : !y.available?.includes('drill')
          ? '需要上线月岩开采服务'
          : '')
  return `<div class="ct-card">${title('牵引计划', '6 – 56 天')}
   <input class="ct-moon-days" aria-label="牵引天数滑块" type="range" min="6" max="56" step="1" data-ct="moonDays" data-key="lunar-range" value="${days}">
   <div class="ct-pads">
   ${form('天', qty(v, 'moonDays', 6, 56, 6, '牵引天数'))}
   ${form('小时', qty(v, 'moonHours', 0, 23, 0, '牵引小时'))}
   ${form('分', qty(v, 'moonMinutes', 0, 59, 0, '牵引分钟'))}
   </div>
   ${pair('预计成岩', stamp(readyAt))}
   ${pair('自动碎裂', stamp(readyAt + g.delay))}
   ${pair('最迟消散', stamp(readyAt + g.delay + g.life))}
   ${pair('牵引体积', num(units * 10) + ' m³', 'ct-good')}
   ${pair('执行费用', credit(Math.ceil(span / 144)))}
   ${pads(quote('启动牵引', 'yardMine', { ticket: d.id, days, slot: hours, node: minutes }, 0, 'primary', reason), tab('postTab', '装配服务', { k: 'rack', product: 5404 }), learn(5404, '采购'))}
   ${note(reason || '开始后锁定当期改装参数。停电或强化暂停牵引，成岩后可手动碎裂。', reason ? 'caution' : '')}
 </div>`
}
function ongoing(s, y, d, m, reason) {
  const a = m.cycle,
    x = y.settings
  const now = a.paused || s.now(),
    ready = now >= x.cultivation
  const complete = ready ? x.cultivation + a.gear.delay : x.cultivation
  return `<div class="ct-card">${title('月岩牵引', a.paused ? '暂停' : ready ? '等待碎裂' : '作业中')}
 <div class="ct-lunar-stage"><div>${plate(item(s, 5404), '', false)}</div><div><span>${ready ? '自动碎裂倒计时' : '成岩倒计时'}</span><strong>${remaining(Math.ceil(complete - now))}</strong></div></div>
 ${meter(pct(now - x.picked, x.cultivation - x.picked), ready ? 'ct-gold' : '')}
 ${d.here && s.self?.selene?.ray ? pads(tab('pilot', '牵引全景', { id: d.ref, kind: 'lunarFrame' }, 'small')) : ''}
 ${pair('本批体积', num(a.units * 10) + ' m³')}
 ${pair('成岩', stamp(x.cultivation))}
 ${pair('自动碎裂', stamp(x.cultivation + a.gear.delay))}
 ${d.admin ? pads(quote('碎裂月岩', 'yardCut', { ticket: d.id }, 0, 'primary', reason || (a.paused ? '牵引暂停' : !ready ? '等待成岩' : '')), quote('取消牵引', 'yardAbandon', { ticket: d.id }, 0, '', reason)) : ''}
 ${note(a.paused ? '服务中断，计时已冻结。请检查燃料、开采服务及强化状态。' : ready ? '碎裂后所有到场舰船都能采集矿石。' : '月岩正在从卫星表面向精炼环厂移动。', a.paused ? 'caution' : '')}
 </div>`
}
function exposed(s, y, d, m) {
  const mass = m.belt
  if (!mass) return ''
  const beds = mass.beds
  const total = beds.reduce((n, z) => n + z.total, 0),
    left = beds.reduce((n, z) => n + z.left, 0)
  return `<div class="ct-card">${title(mass.blue ? '蓝闪矿带' : '卫星矿带', clockText(s, mass.close) + ' 后消散')}
 ${pair('剩余矿量', num(left * 10) + ' / ' + num(total * 10) + ' m³')}
 ${meter(pct(left, total))}
 ${beds
   .map((f) => {
     const e = d.here && s.entities?.find((e) => moonType(e) === f.ore && e.hp > 0)
     return `<div class="ct-luna-stratum">${plate(item(s, f.ore))}<div>${learn(f.ore, names(s, f.ore), 'text small')}<small>${num(f.left)} / ${num(f.total)} 份</small></div>
   ${f.left ? (e ? tab('lunaTouch', '测矿仪', { id: e.id, ore: f.ore }, 'small') : tab('postTab', '加工', { k: 'mill', product: f.ore }, 'small')) : '已采尽'}</div>`
   })
   .join('')}
 ${pads(jump('cargo', '矿物货舱', { product: beds[0].ore }), tab('postTab', '压缩与提炼', { k: 'mill', product: beds[0].ore }), jump('wing', '无人机'))}
 ${note(mass.blue ? '本次形成的每一处矿脉都达到最高品质。' : '采尽不再生。无人机须返回母舰才能交货。')}
 </div>`
}
function logBook(s, v, d, m) {
  const rows = m.logs || []
  const page = m.page || 0,
    n = Math.max(1, Math.ceil((m.count || 0) / 40))
  const total = rows.reduce((sum, r) => sum + r.units, 0),
    value = rows.reduce((sum, r) => sum + r.units * item(s, r.ore).price, 0)
  return `<div class="ct-card">${title('军团采矿账本', '近 90 个 UTC 日')}
 ${
   !rows.length
     ? empty('暂无采集记录', 'industry', '所有到场者的实际采集量都会计入本设施的账本。')
     : `
 <div class="ct-stats">${stat('本页开采量', num(total * 10) + ' m³') + stat('本页参考估值', credit(value))}</div>
 ${rows.map((r) => pair(esc(m.pilots?.[r.who] || r.who) + '<br><small>' + new Date(r.day * 86400000).toISOString().slice(0, 10) + '</small>', learn(r.ore, names(s, r.ore), 'small text') + ' × ' + num(r.units))).join('')}
 ${pads(modify('上一页', { moonPage: page - 1, request: true }, 'small', page ? '' : '已到首页'), note(page + 1 + ' / ' + n), modify('下一页', { moonPage: page + 1, request: true }, 'small', page + 1 < n ? '' : '已到末页'))}`
 }
 </div>`
}
export function lunarWorks(s, v, b, y, d, why) {
  const m = y.moon
  if (!m) return empty('正在同步卫星锚地', 'scan')
  const g = m.rig
  return `<div class="ct-dual ct-moonworks"><div>
 ${m.cycle ? ongoing(s, y, d, m, why) : d.admin ? order(s, v, b, y, d, m, why) : ''}
 ${exposed(s, y, d, m) || (!d.admin && !m.cycle ? empty('当前锚地尚无矿带', 'asteroid') : '')}
 </div><div>
 <div class="ct-card">
 ${title('卫星锚地', esc(d.name) + ' ' + outerDigits[d.planet] + '-' + d.moon)}
 ${m.surveys ? assayRows(s, m.surveys) : note('使用取样探针分析矿种和成分。')}
 ${d.admin ? pair('基础牵引量', '30,000 m³ / 时') + pair('体积加成', '+' + g.boost / 100 + '%') + pair('延迟碎裂', remaining(g.delay)) + pair('保留时长', remaining(g.life)) + pair('扩散半径', g.spread + '%') : ''}
 ${pads(d.realm === y.system ? jump('survey', '卫星勘探', { signalPane: 'moon', toMoon: d.planet + '-' + d.moon }) : '', tab('postTab', '设施总览', { k: 'home' }))}
 </div>${d.admin ? logBook(s, v, d, m) : ''}
 </div></div>`
}
