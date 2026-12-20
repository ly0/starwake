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
  id === 7074 ||
  id === 7710 ||
  (id >= 7135 && id <= 7153) ||
  (id >= 7176 && id <= 7314) ||
  (id >= 8552 && id <= 8568)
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
      ? (b.millBerth ? '私仓还缺 ' : '本站还缺 ') + num(n - loadOf(b.stock, id)) + ' 份'
      : ''
const intake = (s, b, id, n) =>
  pair(
    '原料　' + learn(id, names(s, id), 'small text'),
    num(n) + ' 份　·　' + cubic(item(s, id).volume * n),
    check(b, id, n) ? 'ct-gold' : 'ct-good',
  )
const groupLabel = { rock: '小行星矿', moon: '月矿', ice: '冰矿', scrap: '炉坯' }
const sectorLabel = { law: '高安', rim: '低安', dark: '零安 / 渊海' }
const privateYard = (b) => b.millBerth > 0
const chosen = (b, v) =>
  b.factory && (privateYard(b) || field(v, 'millLocation', 'npc') === 'facility') ? b.factory : b.mill
const factorText = (x) => '× ' + (x / 10000).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
const priceOf = (a, m, n) => Math.ceil((a.price * m.batch * n * m.duty) / 10000)

// The server sends a reduced ratio. Keep exact integer arithmetic for the
// whole lot, including products that have a single-batch yield below one.
export function gradeTally(p, id, n) {
  const { top, bottom } = p.factors.rate
  return Number((BigInt(p.portion[id]) * BigInt(n) * BigInt(top)) / BigInt(bottom))
}
function breakdown(s, b, p) {
  const f = p.factors,
    scrap = f.scope === 'scrap'
  const factor = (text, amount) => `<div><span>${text}</span><b>${amount}</b></div>`
  const study = (i, n) =>
    factor(
      jump('course', esc(s.products.courses[i].name) + ' ' + grade[b.ranks[i]], { course: i }, 'text small'),
      n ? '+' + n + '%' : '—',
    )
  const plateRows =
    f.fitted
      ?.map(
        (x) =>
          `<div class="mf-rig ${x.item === f.rig ? 'on' : ''}" data-sorter="${x.item}">${plate(item(s, x.item))}${jump('market', names(s, x.item), { product: x.item, stall: 'spec' }, 'small text')}<span>${{ cold: '未就绪', feed: '不适用', weaker: '低于选用值' }[x.why] || '生效'}</span></div>`,
      )
      .join('') || ''
  return `<section class="ct-card mf-factors" data-processing="${f.scope}">
 ${title('回收率明细', groupLabel[f.scope] + ' · ' + (sectorLabel[f.zone] || '空间站'))}
 <div class="mf-calc">
 ${factor(f.rig ? '分选改装' : '设施基准', pct(f.processor))}
 ${!scrap && p.facility ? factor('航区系数', factorText(f.region)) + factor('建筑系数', factorText(10000 + f.frame)) : ''}
 ${!p.facility ? factor('学院声望', (p.standing / 100).toFixed(2)) : ''}
 ${!scrap ? study(102, f.study[0]) + study(112, f.study[1]) : ''}
 ${study(p.track, f.study[2])}
 ${scrap ? '' : factor('植入体', p.bonus ? '+' + pct(p.bonus) : '—')}
 </div>
 ${plateRows ? '<div class="mf-set">' + plateRows + '</div>' : ''}
 ${note(scrap ? '炉坯只计入废料精炼技能与站点基础值。' : p.facility && !f.rig ? '未匹配分选改装，航区系数为 1。' : '各项增益连乘，显示值四舍五入。')}
 </section>`
}
function comparisons(s, b, p, n, id) {
  const a = item(s, id)
  const row = (m) =>
    `<div class="mf-site ${m === p ? 'on' : ''}"><span>${esc(m.name)}</span><b>${pct(m.yield)}</b><small>${credit(priceOf(a, m, n))}</small></div>`
  if (b.mill && b.factory) return `<div class="mf-compare">${row(b.mill)}${row(b.factory)}</div>`
  return privateYard(b)
    ? note('取料、交付均在当前设施私仓。')
    : note('可在上方选择本星系已授权且在线的提炼设施，对比回收率和费用。')
}
function outputLines(s, p, n) {
  let litres = 0
  const rows = p.assay
    .map((x) => {
      const a = item(s, x.item)
      const count = p.joint ? gradeTally(p, x.item, n) : 0
      litres += a.volume * count
      const label = p.joint ? num(count) : x.low === x.high ? num(x.low) : num(x.low) + '–' + num(x.high)
      const target = feedstock(x.item)
        ? slot(x.item, names(s, x.item), 'text small')
        : learn(x.item, names(s, x.item), 'text small')
      return `<div data-assay="${x.item}">${plate(a)}${target}<b class="${p.joint && !count ? 'mf-dust' : ''}">${label}</b>${learn(x.item, '行情', 'small text')}</div>`
    })
    .join('')
  const hint = p.joint
    ? '各材料先合计，再按整件向下取整。'
    : p.assay.length > 1
      ? '每批只抽取一种矿物，确认后分别结算。'
      : '矿物种类固定，确认后结算区间内的具体数量。'
  return `<section class="ct-card mf-out">
 ${title(p.joint ? num(n) + ' 批合计' : '每批产出', p.joint ? cubic(litres) : p.assay.length === 1 ? '指定矿物' : '八种矿物中的一种')}
 <div class="ct-grading">${rows}</div>
 ${note(hint)}
 </section>`
}
function grading(s, v, b, d, id) {
  const p = chosen(b, v)
  if (!p) return empty('提炼服务尚未就绪', 'habitat', '请确认已选择停靠的设施，并核查提炼、仓储许可和供能。')
  const at = p === b.factory
  const amount = number(v, 'millLots', 1, 1, p.limit),
    need = p.batch * amount
  const fee = priceOf(item(s, id), p, amount)
  const can =
    check(b, id, need) ||
    (Number(field(v, 'millLots', 1)) !== amount ? '请输入 1 至 ' + num(p.limit) + ' 的整数批次' : '') ||
    (b.balance < fee ? '可用余额不足' : '')
  const label =
    { ice: '冰矿提炼', moon: '月矿分选', scrap: '炉坯回收' }[p.factors.scope] ||
    (p.assay.length === 1 ? '定向分离' : '随机分离')
  const location = privateYard(b)
    ? pair('设施私仓', esc(p.name))
    : form(
        '地点',
        option(
          v,
          'millLocation',
          [
            ['npc', '本站 · ' + b.mill.name],
            ...(b.factory ? [['facility', '设施 · ' + b.factory.name]] : []),
          ],
          at ? 'facility' : 'npc',
          '提炼服务',
        ),
      )
  return `<section class="ct-card mf-intake">
 ${title(label, '每批 ' + num(p.batch) + ' 份')}
 ${location}
 ${comparisons(s, b, p, amount, id)}
 <div class="ct-stats">${stat('基础', pct(p.base)) + stat('回收率', pct(p.yield), 'ct-good') + stat('服务费率', pct(p.duty))}</div>
 ${meter(p.yield / 100)}
 ${range(s, v, '提炼批次', 'millLots', p.limit, Math.floor(loadOf(b.stock, id) / p.batch))}
 ${intake(s, b, id, need)}
 ${pair('费用', credit(fee))}
 ${pads(quote('确认提炼', 'refineBatch', { mode: at ? 'facility' : 'npc', ticket: at ? p.facility : d?.id || 0, count: amount }, id, 'primary', can), note(can, 'caution'))}
 </section>
 ${outputLines(s, p, amount)}`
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
 ${pads(quote('分馏', 'splitAir', { count, ticket: d?.id || 0 }, id, 'primary', missing), jump('survey', '寻找气云', { signalPane: 'scan' }, 'small'))}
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
 ${note('烧结会消耗选中的矿物。报价包含烧结费用，完成后原料存回交割仓库。')}
 ${pads(quote('烧结', 'sinter', { count, ticket: d?.id || 0 }, id, 'primary', missing), learn(id, '出售矿物', 'small'))}${note(missing, 'caution')}</div>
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
  if (privateYard(b)) b = { ...b, stock: b.millStock || {} }
  const raw =
    a.distill || a.reclaim || id === 7135 || id === 7136 || a.branch === 'partial' || a.role === 'lunarOre'
  const ranks = [
    7135,
    7136,
    7074,
    7710,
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
   ${title('矿物加工', privateYard(b) ? '设施私仓' : '本站库存')}
   ${option(v, 'feed:select', options, id, '原料')}
   ${badge(s, a, true)}
   ${pair(privateYard(b) ? '设施私仓' : '仓库', num(loadOf(b.stock, id)) + ' 份')}
   ${pair('随舰', num(loadOf(b.cargo, id)) + ' 份')}
   ${pads(privateYard(b) ? tab('postTab', '个人仓储', { k: 'custody', product: id, bucket: 'mine' }, 'small') : jump('cargo', '物资库存', { product: id }, 'small'), learn(id, '市场', 'small'), jump('survey', '探针扫描', { signalPane: 'scan' }, 'small'))}
  </div>
  ${stand && raw && chosen(b, v) ? breakdown(s, b, chosen(b, v)) : ''}
  ${id === 7710 ? note('压缩蓝冰每份 0.1 m³。每 1,000 份可分选一批，产出重水、液态臭氧、锶包合物与天氧同位素。') + pads(jump('systems', '冰矿压缩', { sysTab: 'industry' }, 'small'), learn(8715, '冰矿加工教材', 'small')) : ''}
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
  ${privateYard(b) && d?.id !== b.millBerth ? empty('请先切换到停靠设施', 'habitat', '加工时仅能动用本设施私仓。') : !stand ? note('读取生产条件…') : !b.docked ? empty('请停靠空间站', 'station', '需从本站仓库调拨。随舰矿物请先卸至仓库。') : raw ? grading(s, v, b, d, id) : a.branch === 'crystal' || a.branch === 'salts' ? burn(s, v, b, d, id) : gas(s, v, b, id, d)}
 </div></div>`
}
