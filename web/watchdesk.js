import {
  act,
  esc,
  num,
  pair,
  pads,
  stat,
  title,
  when,
  note,
  loadOf,
  cubic,
  qty,
  number,
  form,
  learn,
  jump,
  quote,
  tab,
  item,
  stamp,
} from './chartkit.js'
import { badge } from './batchcard.js'
import { outerDigits } from './reach.js'

const key = 7164
const gauge = (label, value, line, style = '') => `<div class="ct-curve ${style}">
${pair(label, line)}
<div role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}" class="ct-strip">
<b style="width:${Math.max(0, Math.min(100, value))}%"></b>${[20, 40, 70].map((t) => `<i style="left:${t}%"></i>`).join('')}</div>
<div class="ct-legend"><span>0</span><span>20</span><span>40</span><span>70</span><span>100</span></div></div>`
function contract(s, y, d, r) {
  const need =
    d.realm !== y.system
      ? '请先抵达 ' + d.name
      : s.self.docked
        ? '请先离港'
        : r.until <= s.now()
          ? '委托已到期'
          : ''
  const [loss, gain, bonus] = r.changes
  const reward = y.lease.growth >= 100 ? '密存凭证 +' + num(bonus) + '（受容量限制）' : '发展 +' + gain
  return `<section class="ct-order" data-key="patrol-${r.serial}">
 ${title(esc(r.title), r.public ? esc(r.code) + ' · 公开信标' : '私人坐标')}
 ${pair(esc(r.lineage), when(s, r.until, '已到期'), 'ct-gold')}
 ${note('动荡 −' + Math.abs(loss) + '　·　' + reward)}
 ${pads(act(r.public ? '返回入口' : '前往委托', 'dispatch', { ref: d.id, value: r.serial }, 'primary', need, r.public ? '' : '一旦进入跃迁，其他舰长也能看到信标并争夺现场补给。确认出发？'), r.public ? jump('survey', '定位信标', { sig: r.code, signalPane: 'scan' }, 'small') : '')}
 </section>`
}
export function watch(s, v, b, y, d) {
  const o = y.lease,
    stock = loadOf(y.locker, key),
    a = item(s, key)
  if (!o)
    return `<div class="ct-card">${title('边卫栖舱', '个人设施')}${note('运营数据和存放的凭证仅向管理者开放。')}</div>`
  const n = number(v, 'keyLots', 1, 1, Math.max(1, stock))
  const at = !d.here || s.self.docked || d.distance > 2.5 ? '请接近至 2,500 m' : ''
  const why = !o.canClaim ? (d.freeze > s.now() ? '强化中' : !d.ready ? '锚定中' : '护盾须高于 50%') : at
  const pending = (o.tasks || []).length
  return `<div class="ct-card ct-watch">
 ${title('边卫委托', pending + ' / 3')}
 ${o.bound ? pair('下次派发', stamp(o.offer)) : note('吊港已离线，生产与委托已终止。取回余货后可回收栖舱。', 'alert')}
 ${(o.tasks || []).map((r) => contract(s, y, d, r)).join('')}
 ${o.bound ? note('委托保留 96 小时。出港后在同星系启动，巡洋舰及以下可过门。管理者需在场并参与清场或支援，才会结算指数。') : ''}
 </div>
 <div class="ct-card ct-watch">
 ${title('吊港联络', o.bound ? '温带 · ' + outerDigits[d.planet] : '已断开')}
 ${gauge('发展　' + o.growth, o.growth, '凭证产量 +' + o.boost + '%')}
 ${gauge('动荡　' + o.disorder, o.disorder, '人力损失 ' + o.loss + '%', 'amber')}
 ${o.bound ? pair('下一次指数增长', when(s, o.next, '正在同步')) + note('每天两项各增加 5 点。强化期间暂停增长，凭证仍然生产。') : ''}
 ${pads(o.bound ? tab('choosePost', '查看吊港', { id: o.hook }, 'small') : '', jump('course', '栖舱管理', { course: 118 }, 'small'))}
 </div>
 <div class="ct-card ct-watch">
 ${title('密存仓', num(stock) + ' / ' + num(o.maximum))}
 ${badge(s, a, true)}
 <div class="ct-facts">${stat('占用空间', cubic(stock * a.volume))}${stat('每小时', o.bound ? Math.floor((65 * (100 + o.boost)) / 100) + ' – ' + (100 + o.boost) + ' 份' : '停止')}</div>
 ${o.bound ? pair('下一批', stock >= o.maximum ? '仓满暂停' : when(s, o.income, '正在同步')) : ''}
 ${note(why, why ? 'caution' : '')}
 ${pads(form('提取份数', qty(v, 'keyLots', 1, Math.max(1, stock))), quote('提取凭证', 'yardTake', { ticket: d.id, count: n }, key, 'primary', why || (!stock ? '仓库为空' : '')), learn(key, '区域市场', 'small'))}
 ${pads(quote('回收栖舱', 'yardScoop', { ticket: d.id }, d.item, 'small', why || (stock ? '请先清空凭证' : '')))}
 </div>`
}
export function hookList(s, y) {
  const hooks = (y.list || []).filter(
    (r) => r.item === 6833 && r.realm === y.system && y.worlds[r.planet - 1]?.[0] === 1,
  )
  return `<div class="ct-card">
 ${title('本地温带吊港', num(hooks.length) + ' 处')}
 ${hooks
   .map(
     (h) => `<div class="ct-order">${pair(esc(h.title), '行星 ' + outerDigits[h.planet])}
 ${pads(s.self.docked ? tab('castoff', '离港', {}, 'small') : act(h.here ? '接近吊港' : '跃迁至吊港', 'yard', { ref: h.id }, 'small'), tab('choosePost', '设施详情', { id: h.id }, 'small'))}</div>`,
   )
   .join('')}
 ${note('每座吊港最多一座栖舱。栖舱将投放在距舰体 1 km 处，该点须在已上线的零安温带吊港 10 km 内。')}
 ${pads(jump('course', '栖舱管理', { course: 118 }), learn(6833, '查询吊港'))}
 </div>`
}
