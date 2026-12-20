import {
  credit,
  cubic,
  empty,
  esc,
  field,
  form,
  grade,
  item,
  jump,
  learn,
  loadOf,
  meter,
  modify,
  names,
  note,
  num,
  number,
  option,
  pads,
  pair,
  qty,
  quote,
  stat,
  tab,
  title,
} from './chartkit.js'
import { badge, plate } from './batchcard.js'

export const feedstock = (id) =>
  id === 7074 || (id >= 7135 && id <= 7153) || (id >= 7176 && id <= 7314) || (id >= 8552 && id <= 8568)
const pct = (x) => (x / 100).toFixed(2) + '%'
const slot = (id, n, cls = 'small') => tab('postTab', n, { k: 'mill', product: id }, cls)
const aisle = (s, b, id) => names(s, id) + '　·　' + num(loadOf(b.stock, id))
const recipe = (id, t = '定向反应') => tab('postTab', t, { k: 'workshop', product: id }, 'small')
const range = (s, v, k, d, max, count) =>
  pads(
    form(k, qty(v, d, 1, max, 1, k)),
    count
      ? modify(
          '最大 ' + num(Math.min(max, count)),
          { fields: { ...v.fields, [d]: Math.min(max, count) } },
          'small',
        )
      : '',
  )
const check = (b, id, n) =>
  !b.docked
    ? '请停靠后加工'
    : loadOf(b.stock, id) < n
      ? '本站还缺 ' + num(n - loadOf(b.stock, id)) + ' 份'
      : ''
const intake = (s, b, id, n) =>
  pair(
    '原料　' + learn(id, names(s, id), 'small text'),
    num(n) + ' 份　·　' + cubic(item(s, id).volume * n),
    check(b, id, n) ? 'ct-gold' : 'ct-good',
  )
function grading(s, v, b, d, id) {
  const at = field(v, 'millLocation', 'npc') === 'facility' && !!b.factory
  const p = at ? b.factory : b.mill
  if (!p) return empty('提炼服务尚未就绪', 'habitat')
  const amount = number(v, 'millLots', 1, 1, p.bloom ? 10000 : 20),
    need = p.batch * amount
  const can = check(b, id, need)
  const label = p.bloom ? '炉坯回收' : p.joint ? '月矿分选' : p.assay.length === 1 ? '定向分离' : '随机分离'
  const fee = Math.ceil((item(s, id).price * need * p.duty) / 10000)
  const drill = (i) =>
    jump('course', esc(s.products.courses[i].name) + ' ' + grade[b.ranks[i]], { course: i }, 'text small')
  return `<div class="ct-card">
  ${title('提炼服务', label)}
  ${form('地点', option(v, 'millLocation', [['npc', '本站 · ' + b.mill.name], ...(b.factory ? [['facility', '设施 · ' + b.factory.name]] : [])], at ? 'facility' : 'npc', '提炼服务'))}
  ${!b.factory ? note('可直接使用本站服务。若需使用玩家建筑，请在上方选择本星系已授权且在线的提炼设施。') : ''}
  <div class="ct-stats">${stat('基础', pct(p.base)) + stat('回收率', pct(p.yield), 'ct-good') + stat('服务费率', pct(p.duty))}</div>
  ${meter(p.yield / 100)}
  ${pair(at ? '设施费率' : '学院声望', at ? pct(p.duty) : (p.standing / 100).toFixed(2))}
  ${p.bloom ? '' : pair('植入增益', pct(p.bonus))}
  ${pads(...(p.bloom ? [p.track] : [102, 112, p.track]).map(drill))}
  ${range(s, v, '提炼批次', 'millLots', p.bloom ? 10000 : 20, Math.floor(loadOf(b.stock, id) / p.batch))}
  ${intake(s, b, id, need)}
  ${pair('费用', credit(fee))}
  ${pads(quote('确认提炼', 'refineBatch', { mode: at ? 'facility' : 'npc', ticket: d?.id || 0, count: amount }, id, 'primary', can), note(can, 'caution'))}
 </div>
 <div class="ct-card">
  ${title(p.bloom ? num(amount) + ' 块合计' : '每批产出', p.joint ? '联合产出' : p.assay.length === 1 ? '指定矿物' : '八种矿物中的一种')}
  ${note(p.bloom ? '炉坯只受废料精炼技能和站点基础回收率影响。相同材料合计后按整件向下取整。' : p.joint ? '每批同时回收下列材料，数量已计入技能、植入体和设施效率。' : p.assay.length > 1 ? '每批只得到下列一种矿物。确认后逐批抽取，区间已计入回收率。' : '矿物种类固定，确认后结算区间内的具体数量。')}
  <div class="ct-grading">${p.assay.map((x) => `<div>${plate(item(s, x.item))}${slot(x.item, names(s, x.item), 'text small')}<b>${p.bloom ? num(Math.floor((p.bloom[x.item] * amount * p.yield) / 10000)) : x.low === x.high ? num(x.low) : num(x.low) + '–' + num(x.high)}</b>${learn(x.item, '行情', 'small text')}</div>`).join('')}</div>
 </div>`
}
function compact(s, v, b, d, id) {
  const count = number(v, 'compactUnits', 1, 1, 10000),
    why = check(b, id, count) || (!b.factory ? '需选择带提炼服务的本地建筑' : '')
  return `<div class="ct-card">${title('无损压缩', '体积 1 / 100')}
 ${range(s, v, '压缩份数', 'compactUnits', 10000, loadOf(b.stock, id))}
 ${pair('体积', cubic(count * item(s, id).volume) + ' → ' + cubic((count * item(s, id).volume) / 100))}
 ${pads(quote('压缩原矿', 'compactOre', { count, ticket: d?.id || 0 }, id, 'primary', why), slot(id === 7135 ? 7136 : id + 60, '查看压缩矿'))}${note(why)}
 </div>`
}
function gas(s, v, b, id, d) {
  const count = number(v, 'gasUnits', 1, 1, 10000)
  if (id === 7137)
    return `<div class="ct-card">${title('定向反应', '天穹气团')}
 ${note('气团与压缩虹析岩投入合金反应装置。各配方依次消耗不同数量的天穹气团。配方在交付时返还。')}
 ${pads(slot(7074, '分馏气团'), slot(7136, '查看压缩矿'))}
 ${reactionList(s, b, d)}</div>`
  const missing = check(b, id, count)
  return `<div class="ct-card">${title('气体分馏', '1 → 25')}
 ${note('锁定深空云气并用采集器回收氖雾，分馏后可作为反应原料。')}
 ${range(s, v, '分馏份数', 'gasUnits', 10000, loadOf(b.stock, id))}
 ${intake(s, b, id, count)}
 ${pair(slot(7137, '天穹气团', 'text small'), num(25 * count) + ' 份')}
 ${pair('费用', credit(3 * count))}
 ${pads(quote('分馏', 'splitAir', { count }, id, 'primary', missing), jump('survey', '寻找气云', { signalPane: 'scan' }, 'small'))}
 ${note(missing, 'caution')}</div>`
}
function reactionList(s, b, d) {
  return `<div class="ct-grading">${Array.from({ length: 8 }, (_, i) => {
    const a = item(s, 7146 + i)
    return `<div>${plate(a) + learn(7154 + i, names(s, a.id), 'small text')}<b>气团 × ${num(a.stats.gasBill)}</b>${d && !d.mobile ? recipe(a.id, '反应') : learn(a.id, '市场', 'small')}</div>`
  }).join('')}</div>`
}
function burn(s, v, b, d, id) {
  const count = number(v, 'burnLots', 1, 1, 10000),
    p = b.binder
  if (!p) return note('读取烧结配方…')
  const missing = check(b, id, p.need * count)
  return `<div class="ct-card">${title('材料烧结', '工业原料')}
 ${range(s, v, '烧结批次', 'burnLots', 10000, Math.floor(loadOf(b.stock, id) / p.need))}
 ${intake(s, b, id, p.need * count)}
 ${pair(learn(p.result, names(s, p.result), 'small text'), num(count * p.units) + ' 件')}
 ${note('烧结会消耗选中的矿物。报价包含烧结费用，完成后原料存入本站仓库。')}
 ${pads(quote('烧结', 'sinter', { count }, id, 'primary', missing), learn(id, '出售矿物', 'small'))}${note(missing, 'caution')}</div>
 ${
   id >= 7176
     ? `<div class="ct-card">${title('月矿分选', '常见矿源') + pads(...s.products.lunar.flatMap((samples, k) => (k % 3 === 0 && samples.some((x) => x[0] === id) ? [slot(7195 + k, names(s, 7195 + k))] : [])))}</div>`
     : `<div class="ct-card">${title('同类粗矿', '投入反应或收购')}
 ${badge(s, item(s, id + 8))}${pads(slot(id + 8, '分离粗矿'), d && !d.mobile ? recipe(id + 8) : '', learn(id + 16, '反应配方', 'small'))}
 </div>`
 }`
}

export function mill(s, v, b, y, d) {
  const id = feedstock(v.product) ? v.product : 7135
  const a = item(s, id)
  const raw = a.reclaim || id === 7135 || id === 7136 || a.branch === 'partial' || a.role === 'lunarOre'
  const ranks = [
    7135,
    7136,
    7074,
    7137,
    ...Array.from({ length: 16 }, (_, i) => 7138 + ((i + 8) % 16)),
    ...Array.from({ length: 139 }, (_, i) => 7176 + i),
    ...Array.from({ length: 17 }, (_, i) => 8552 + i),
  ]
  const options = ranks
    .sort((x, y) => +!!loadOf(b.stock, y) - +!!loadOf(b.stock, x))
    .map((n) => [n, aisle(s, b, n)])
  const stand = b.item === id
  return `<div class="ct-dual ct-mill"><div>
  <div class="ct-card">
   ${title('矿物加工', '本站库存')}
   ${option(v, 'feed:select', options, id, '原料')}
   ${badge(s, a, true)}
   ${pair('仓库', num(loadOf(b.stock, id)) + ' 份')}
   ${pair('随舰', num(loadOf(b.cargo, id)) + ' 份')}
   ${pads(jump('cargo', '物资库存', { product: id }, 'small'), learn(id, '市场', 'small'), jump('survey', '探针扫描', { signalPane: 'scan' }, 'small'))}
  </div>
  ${
    a.branch === 'lunarFeed'
      ? note('月矿须在太空中使用已开启工业核心的舰载月矿压缩机。原矿和压缩矿均可直接在这里提炼。') +
        pads(jump('systems', '舰载压缩', { sysTab: 'industry' }, 'small'), slot(id + 60, '查看压缩矿'))
      : ''
  }
  ${id === 7135 && stand && b.docked ? compact(s, v, b, d, id) : ''}
  ${
    a.branch === 'partial'
      ? `<div class="ct-card">${title('定向反应', '配方可复用')}
   ${pair(slot(7136, '压缩虹析岩', 'text small'), num(a.batch[1]) + ' 份')}
   ${pair(slot(7137, '天穹气团', 'text small'), num(a.stats.gasBill) + ' 份')}
   ${pair(learn(id + 8, names(s, id + 8), 'small text'), '1 份')}
   ${note('基础投入，安装时按实际材料效率修正。低安、零安或渊海的合金反应装置可承接此订单。')}
   ${pads(d && !d.mobile ? recipe(id, '送往反应装置') : tab('postTab', '查看设施', { k: 'home' }, 'small'))}
   </div>`
      : ''
  }
  ${id === 7136 ? `<div class="ct-card">${title('精确选矿', '先反应，再分离') + pads(slot(7137, '选择反应产物'), slot(7135, '原矿压缩'))}</div>` : ''}
 </div><div>
  ${!stand ? note('读取生产条件…') : !b.docked ? empty('请停靠空间站', 'station', '需从本站仓库调拨。随舰矿物请先卸至仓库。') : raw ? grading(s, v, b, d, id) : a.branch === 'crystal' || a.branch === 'salts' ? burn(s, v, b, d, id) : gas(s, v, b, id, d)}
 </div></div>`
}
