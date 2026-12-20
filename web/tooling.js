// A market-side shopping list. Only yard quotations include the bonuses
// and inventory at a particular player facility.
import {
  credit,
  cubic,
  esc,
  form,
  grade,
  go,
  item,
  jump,
  loadOf,
  modify,
  names,
  note,
  num,
  number,
  pads,
  pair,
  pileSize,
  qty,
  quote,
  remaining,
  rowItems,
  tab,
  title,
} from './chartkit.js'
import { preflight } from './batchcard.js'

const family = ['', '寻迹电路', '偏场设备', '仿生材料', '供能设备', '传动总成', '舰体骨架']
export const cutting = (a) => a?.branch === 'salvageParts' && a.role === 'worn'
export const hasWorkshop = (a) => a?.fabrication || cutting(a)
const goPart = (id, text, style = 'small text', openTrade = false) =>
  tab('pickLot', text, { id, openTrade, fromSheet: true }, style)
const selected = (x) => (x ? 'small selected' : 'small')

export function shopButton(a, open) {
  if (!hasWorkshop(a) || open) return ''
  return modify(cutting(a) ? '拆检残骸' : '生产工艺', { stall: 'tooling', narrow: false }, 'small')
}

export function cuttingBill(q) {
  if (!q.cut) return ''
  const k = q.cut
  return `<div class="ct-facts">${pair('残骸来源', k.from === 'hold' ? '随舰货舱' : '本站仓库')}
 ${pair('残骸零件', num(k.before) + ' → ' + num(k.after))}${pair('拆检费用', credit(q.charge))}${pair('产物去向', '本站仓库')}</div>`
}

function cutPanel(s, v, b, a) {
  const plan = b.cutting
  if (!plan) return note('正在查验残骸库存…')
  const limit = plan.limit
  const n = number(v, 'scrapLots', 1, 1, limit)
  const dock = plan.port >= 0
  const onboard = v.scrapFrom === 'hold' || (!v.scrapFrom && plan.inHold > 0 && plan.inPort === 0)
  const count = onboard ? plan.inHold : plan.inPort
  const sources = pads(
    modify('本站仓库 · ' + num(plan.inPort), { scrapFrom: 'berth' }, selected(!onboard)),
    modify('随舰货舱 · ' + num(plan.inHold), { scrapFrom: 'hold' }, selected(onboard)),
    go('market', '购买残骸零件', { item: 4, tab: 'book' }, 'small text'),
  )
  const roster = rowItems(plan.yields).sort(([id], [other]) => +(other === a.id) - +(id === a.id))
  const why = !dock
    ? '请停靠常规空间站'
    : count < n
      ? '所选位置还缺 ' + num(n - count) + ' 份残骸零件'
      : ''
  const recovered = item(s, a.id + 19)
  return `<section class="mill-bom" data-cut="${a.id}">
 ${title('残骸拆检', family[a.stats.shop])}
 ${note('先用打捞器或打捞无人机回收残骸零件，也可以在区域市场购买。选择一种受损件作为主要产物，余料分入同组工位。')}
 ${sources}
 ${pads(form('拆检份数', qty(v, 'scrapLots', 1, limit, 1, '拆检份数')), tab('refresh', '重新计算', {}, 'small'))}
 ${pair('残骸打捞', grade[plan.course] || '未学习')}
 ${pair('拆检费用', credit(n * plan.fee))}
 <div class="mill-route">${roster.map(([id, q]) => `<div class="mill-need ${a.id === id ? 'is-lead' : ''}"><span>${names(s, id)}<small>${a.id === id ? '主要产物' : '联产'} · 每份 ${num(q)} 件</small></span><b>+${num(q * n)}</b>${a.id !== id ? goPart(id, '改为主产') : '<i>主产</i>'}</div>`).join('')}</div>
 ${note(why, 'caution')}
 ${pads(quote('拆检入库', 'salvageCut', { count: n, mode: onboard ? 'hold' : 'berth' }, a.id, 'primary', why), modify('返回交易', { stall: 'trade' }, 'small'))}
 ${title('下一道工序', '制造中心')}
 ${note('受损件可直接用来制造基础改装。备好 80 件和辅料，还能修复出 10 件同类部件。')}
 ${pads(goPart(recovered.id, esc(recovered.name), 'small'), jump('stead', '去设施修复', { product: recovered.id, yardTab: 'workshop' }, 'small'))}
 </section>`
}

// Visit parents before every shared dependency. Demand and stock are
// combined once per product and intermediate lots round up only once.
export function procurement(book, a, runs, stock = {}, expand = true) {
  const item = (id) => book.articles[id - 5000]
  const active = new Set(),
    seen = new Set(),
    order = []
  function visit(id) {
    if (active.has(id)) throw Error('生产链发生循环')
    if (seen.has(id)) return
    active.add(id)
    if (expand) for (const [k] of rowItems(item(id).fabrication?.inputs)) visit(k)
    active.delete(id)
    seen.add(id)
    order.push(id)
  }
  const needed = {}
  for (const [id, n] of rowItems(a.fabrication.inputs)) {
    needed[id] = n * runs
    visit(id)
  }
  return order.reverse().flatMap((id) => {
    const want = needed[id] || 0
    if (!want) return []
    const have = Math.min(want, loadOf(stock, id)),
      lack = want - have,
      part = item(id)
    const make = expand && !!part.fabrication
    const lots = make ? Math.ceil(lack / part.batch[1]) : 0
    if (lots)
      for (const [k, n] of rowItems(part.fabrication.inputs)) needed[k] = (needed[k] || 0) + lots * n
    return [{ id, want, have, lack, make, lots, extra: lots ? lots * part.batch[1] - lack : 0 }]
  })
}

function component(s, q) {
  const a = item(s, q.id)
  const badge = q.lack ? num(q.lack) : '已备齐'
  const work =
    q.make && q.lots ? ' · ' + num(q.lots) + ' 批' + (q.extra ? ' · 余 ' + num(q.extra) : '') : ''
  return `<div data-line="${q.id}" class="mill-need ${q.lack ? '' : 'ready'}">
 <span>${esc(a.name)}<small>需 ${num(q.want)}${q.have ? ' · 抵扣 ' + num(q.have) : ''}${work}</small></span>
 <b>${badge}</b>${pads(hasWorkshop(a) ? goPart(q.id, cutting(a) ? '拆检' : '工艺') : a?.id === 7438 ? goPart(q.id, '部件') : '', goPart(q.id, '市场', 'small text', true))}
 </div>`
}

export function productionTraining(s, b, a) {
  const work = a?.fabrication
  if (!work) return ''
  return `<div class="mill-licence">${title('生产技能', '按开工时等级核验')}${preflight(s, b, { need: work.skills })}</div>`
}

export function toolingPanel(s, v, b, a) {
  if (cutting(a)) return cutPanel(s, v, b, a)
  if (!a.fabrication) return ''
  const [time, units, , cap] = a.batch
  const n = number(v, 'shopRuns', 1, 1, cap)
  const fromStock = b.port >= 0 && v.netShop
  const rows = procurement(s.products, a, n, fromStock ? b.stock : {}, !!v.shopExpand)
  const materials = rows.filter((x) => !x.make)
  const work = rows.filter((x) => x.make)
  const missing = materials.filter((x) => x.lack)
  const needed = Object.fromEntries(missing.map((q) => [q.id, q.lack]))
  const amount = pileSize(s, needed)
  const trades = work.reduce((q, r) => q + (r.lots ? Math.ceil(r.lots / item(s, r.id).batch[3]) : 0), 0)
  return `<section class="mill-bom" data-plan="${a.id}">
 ${title(a.role === 'restored' ? '部件修复' : '生产工艺', '制造中心')}
 ${pads(form('生产批次', qty(v, 'shopRuns', 1, cap, 1, '生产批次')), tab('refresh', '计算物料', {}, 'small'))}
 <div class="ct-facts">${pair('标准工时', remaining(time * n))}${pair('产出', num(n * units) + ' 件')}${pair('批次上限', num(cap))}${pair('待备体积', cubic(amount))}</div>
 ${productionTraining(s, b, a)}
 ${pads(jump('stead', '前往设施生产', { product: a.id, yardTab: 'workshop', fields: { runs: n } }, 'primary'), modify('返回交易', { stall: 'trade' }, 'small'))}
 ${note('这里显示标准配方。建筑改装、角色技能、个人仓与运费在设施工业页核算。')}
 ${pads(modify(v.shopExpand ? '收起上游' : '展开上游', { shopExpand: !v.shopExpand }, selected(v.shopExpand)), b.port >= 0 ? modify(fromStock ? '已抵扣本站库存' : '抵扣本站库存', { netShop: !fromStock }, selected(fromStock)) : '')}
 ${work.length ? title('中间品', num(trades) + ' 张工单') + work.map((q) => component(s, q)).join('') : ''}
 ${title(v.shopExpand ? '原料采购' : '直接投料', missing.length ? '待备 ' + num(missing.length) + ' 种' : '已备齐')}
 ${materials.map((q) => component(s, q)).join('')}
 </section>`
}
