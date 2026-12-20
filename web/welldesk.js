import {
  title,
  esc,
  num,
  dots,
  cubic,
  quote,
  jump,
  names,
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
  when,
} from './chartkit.js'
import { outerDigits } from './reach.js'
import { plate } from './batchcard.js'

function stores(s, v, b, y, d, source, stock, shop, id) {
  const ore = item(s, id),
    a = item(s, d.item).stats
  const gas = id === 7083,
    qtyKey = gas ? 'wellGas' : 'wellBlocks',
    unit = gas ? a.gasUse : a.primeBlocks
  const amount = number(v, qtyKey, unit, 1, 10000000),
    have = stock(b, y, id)
  const saved = gas ? y.well.gas || 0 : y.settings.fuel || 0
  const free = saved - (gas && d.warm ? a.gasUse : 0),
    req = { ticket: d.id, count: amount }
  return `<div class="ct-card">
 ${title(gas ? '熔核气舱' : '燃料舱', gas ? num(a.gasUse) + ' 份 / 小时' : num(a.autoFuel) + ' 块 / 小时')}
 <div class="ct-luna-stratum">${plate(ore)}<div>${learn(id, names(s, id), 'text small')}<small>${b.docked ? '站内可用' : '随舰携带'}　${num(have)}</small></div>
 <strong>${num(saved)}</strong></div>
 ${pads(form(gas ? '份数' : '块数', qty(v, qtyKey, unit, 10000000, 1, gas ? '熔核气份数' : '燃料块数')), quote('注入', gas ? 'yardGas' : 'yardFuel', req, id, 'primary', source || (amount > have ? '库存不足' : '')), quote('抽取', gas ? 'yardVent' : 'yardDrain', req, id, '', source || (amount > free ? '余量不足或已预留' : '')))}
 ${gas ? pads(learn(7083, '市场采购'), jump('planet', '轨道吊港', { body: d.planet })) : shop(s, b, y, ore, amount)}
 </div>`
}
function product(s, v, b, y, d, why, id) {
  const o = y.well,
    stored = o.bin?.[id] || 0,
    skip = o.select?.[id] > 0,
    able = Object.keys(o.mix).length - Object.keys(o.select || {}).length
  const n = number(v, 'well' + id, 1, 1, 10000000),
    field = item(s, id)
  return `<div class="ct-well-cut">
 <div class="ct-luna-stratum">${plate(field)}<div>${learn(id, names(s, id), 'text small')}<small>${d.admin ? (skip ? '暂停回收' : dots(o.mix[id] / 10000, 4) + ' 份 / 小时') : cubic(stored * field.volume)}</small></div>
 <strong>× ${num(stored)}</strong></div>
 ${pads(form('份数', qty(v, 'well' + id, 1, 10000000, 1, field.name + ' 提取量')), quote('提取', 'yardSalt', { ticket: d.id, count: n }, id, 'primary', why || (stored < n ? '产物不足' : '')), stored > 1 ? quote('全取', 'yardSalt', { ticket: d.id, count: stored }, id, 'small', why) : '', d.admin ? quote(skip ? '恢复回收' : '停收', 'yardSetSalt', { ticket: d.id, mode: skip ? 'include' : 'skip' }, id, 'small', why || (!skip && able <= 1 ? '需保留一种产物' : '')) : '')}
 </div>`
}
export function wellMount(s, y, a) {
  const fast = y.wellWait ? y.wellWait===2700 : y.system >= 4096 || y.sovereign || s.scene.sector.security > 0
  const g = a.stats
  return `<div class="ct-card">${title('自动月井 · 预装服务', fast ? '45 分钟' : '4 小时 30 分钟')}
 ${pair('投入运行', num(g.primeBlocks) + ' 块燃料')}
 ${pair('每小时', g.autoFuel + ' 块燃料 · ' + g.gasUse + ' 份熔核气')}
 ${pair('提取效率', g.purity + '%')}
 ${note('低安、零安或普通虫洞星系可用。每颗卫星限一座月井或精炼环厂。井架和服务已预装，开放访问也会允许对方取走产物。', 'caution')}
 ${pads(learn(7017, '封装燃料块'), learn(7083, '熔核气'), learn(7175, '预装支架'))}</div>`
}
export function automatedWell(s, v, b, y, d, source, stock, shop) {
  const o = y.well,
    x = y.settings,
    a = item(s, d.item),
    g = a.stats
  if (!o) return empty('正在同步月井状态', 'habitat')
  if (o.legacy)
    return (
      empty('旧版外置服务', 'equipment', '请先在总览收回旧批次，再去装配页拆下全部附属模块。') +
      pads(tab('postTab', '总览', { k: 'home' }), tab('postTab', '装配', { k: 'rack' }))
    )
  const reason = !(d.admin||(y.decisions?.lunar?.granted??d.allowed))
    ? '未获授权'
    : !d.ready
      ? '锚定中 · ' + when(s, d.anchor)
      : d.freeze > s.now()
        ? '强化结束还需 ' + when(s, d.freeze)
        : x.retire
          ? '正在解除锚定'
          : ''
  if (reason || !o.mix)
    return (
      empty(reason || '月井服务已停用', 'habitat', '可在总览查看设施当前状态。') +
      pads(tab('postTab', '设施总览', { k: 'home' }))
    )
  const gate =
    source ||
    (x.reinforced
      ? '请在现场修满护盾或装甲'
      : x.fuel < g.primeBlocks
        ? '启动需要 ' + num(g.primeBlocks) + ' 块燃料'
        : !(o.gas >= g.gasUse)
          ? '至少需要 ' + g.gasUse + ' 份熔核气'
          : !o.cycles
            ? '没有足够舱位'
            : '')
  const span = (o.cycles || 0) * g.wellCycle - (d.warm ? Math.max(0, g.wellCycle + s.now() - x.paid) : 0)
  const ids = Object.keys(o.mix).map(Number)
  return `<div class="ct-dual ct-moonworks ct-autowell"><div>
 <div class="ct-card">${title('自动月井', esc(d.name) + ' ' + outerDigits[d.planet] + '-' + d.moon)}
 <div class="ct-lunar-stage">${plate(a, '', false)}<div><span>${d.warm ? '下一次入舱' : '预装开采服务'}</span><strong>${d.warm ? remaining(x.paid - s.now()) : esc(d.phase)}</strong></div></div>
 ${d.warm ? meter(pct(g.wellCycle + s.now() - x.paid, g.wellCycle)) : ''}
 ${
   d.admin
     ? `<div class="ct-stats">${stat('累计周期', num(o.turns || 0))}${stat('提取效率', g.purity + '%')}${stat('可运行', remaining(span))}</div>
 ${d.warm ? pair('预计停机', stamp(s.now() + span)) : pair('启动成本', num(g.primeBlocks) + ' 块燃料')}
 ${pads(d.warm ? quote('停止开采', 'yardStopWell', { ticket: d.id }, 0, '', source) : quote('启动月井', 'yardStartWell', { ticket: d.id }, 0, 'primary', gate), x.reinforced ? quote('检修月井', 'yardRepair', { ticket: d.id }, 0, 'primary', source) : '', tab('postTab', '访问策略', { k: 'policy' }))}
 ${note((d.warm ? source : gate) || '首小时含在启动费用中。产物舱满或补给耗尽时自动停机。', (!d.warm && gate) || source ? 'caution' : '')}`
     : note('授权成员可提取产物，运行设置由军团管理。')
 }
 </div>
 <div class="ct-card">${title('产物舱', ids.length + ' 种月矿原料')}
 ${pair('占用', cubic(o.used) + ' / ' + cubic(o.limit))}
 ${meter(pct(o.used, o.limit))}
 ${ids.map((id) => product(s, v, b, y, d, source, id)).join('')}
 ${note('只回收月矿原料，未满一份的余量自动结转。' + (d.admin ? ' 停收某种原料不会增加其他产量。' : ''))}
 </div></div>
 <div>${d.admin ? stores(s, v, b, y, d, source, stock, shop, 7017) + stores(s, v, b, y, d, source, stock, shop, 7083) : ''}
 <div class="ct-card">${title('卫星锚地', esc(d.title))}
 ${pads(d.realm === y.system ? jump('survey', '月面取样', { signalPane: 'moon', toMoon: d.planet + '-' + d.moon }) : '', tab('postTab', '矿物加工', { k: 'mill', product: ids[0] }), tab('postTab', '总览', { k: 'home' }))}
 ${note('强化结束后，请到现场修满护盾或装甲，另行启动服务。解除锚定需 3 天，先修复、停机并取空物资。')}
 </div></div></div>`
}
