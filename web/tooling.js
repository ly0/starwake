// A market-side shopping list. Only yard quotations include the bonuses
// and inventory at a particular player facility.
import {
  credit,
  cubic,
  esc,
  form,
  field,
  input,
  grade,
  go,
  item,
  jump,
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
import { dossierSource } from './pressdoses.js'
import { procurement } from './yardlist.js'
import { bloomLink, retortInfo, reactorName } from './retorts.js'
import { plate, preflight } from './batchcard.js'

const family = ['', '寻迹电路', '偏场设备', '仿生材料', '供能设备', '传动总成', '舰体骨架']
const recoveredMaterial = (a) => a?.branch === 'partsShop' && a.role === 'recovered'
export const cutting = (a) => (a?.branch === 'salvageParts' && a.role === 'worn') || recoveredMaterial(a)
export const hasWorkshop = (a) => a?.fabrication || cutting(a)
const goPart = (id, text, style = 'small text', openTrade = false) =>
  tab('pickLot', text, { id, openTrade, fromSheet: true }, style)
const selected = (x) => (x ? 'small selected' : 'small')

export function shopButton(a, open) {
  if (!hasWorkshop(a) || open) return ''
  return modify(cutting(a) ? '拆检残骸' : '生产工艺', { stall: 'tooling', narrow: false }, 'small')
}

export function batchProblem(v, key, limit, unit = '批') {
  const raw = Number(field(v, key, 1))
  return Number.isSafeInteger(raw) && raw >= 1 && raw <= limit
    ? ''
    : '请输入 1 到 ' + num(limit) + ' 之间的整数（' + unit + '）。'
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
  const why =
    batchProblem(v, 'scrapLots', limit, '份') ||
    (!dock ? '请停靠常规空间站' : count < n ? '所选位置还缺 ' + num(n - count) + ' 份残骸零件' : '')
  const sorted = recoveredMaterial(a)
  const recovered = sorted ? null : item(s, a.id + 19)
  const use = sorted
    ? successors(s, a)
    : `${title('下一道工序', '制造中心')}
 ${note('受损件可直接用来制造基础改装。备好 80 件和辅料，还能修复出 10 件同类部件。')}
 ${pads(goPart(recovered.id, esc(recovered.name), 'small'), jump('stead', '去设施修复', { product: recovered.id, yardTab: 'workshop' }, 'small'))}`
  return `<section class="mill-bom" data-cut="${a.id}">
 ${title('残骸拆检', sorted ? ['', '嵌装回收', '耐久回收', '长程回收'][a.stats.sort] : family[a.stats.shop])}
 ${note(sorted ? '从一份残骸中精选三种同组材料。主产物每级打捞技能增加一件，另两种材料随主产物一同入库。' : '先用打捞器或打捞无人机回收残骸零件，也可以在区域市场购买。选择一种受损件作为主要产物，余料分入同组工位。')}
 ${sources}
 ${pads(form('拆检份数', qty(v, 'scrapLots', 1, limit, 1, '拆检份数')), tab('refresh', '重新计算', {}, 'small'))}
 ${pair('残骸打捞', grade[plan.course] || '未学习')}
 ${pair('拆检费用', credit(n * plan.fee))}
 <div class="mill-route">${roster.map(([id, q]) => `<div class="mill-need ${a.id === id ? 'is-lead' : ''}"><span>${names(s, id)}<small>${a.id === id ? '主要产物' : '联产'} · 每份 ${num(q)} 件</small></span><b>+${num(q * n)}</b>${a.id !== id ? goPart(id, '改为主产') : '<i>主产</i>'}</div>`).join('')}</div>
 ${note(why, 'caution')}
 ${pads(quote('拆检入库', 'salvageCut', { count: n, mode: onboard ? 'hold' : 'berth' }, a.id, 'primary', why), modify('返回交易', { stall: 'trade' }, 'small'))}
 ${use}
 </section>`
}

function successors(s, a) {
  const links = s.products.articles.filter((b) => b.fabrication?.inputs?.[a.id])
  if (!links.length) return ''
  return `<div class="mill-successors">${title('用它制造', num(links.length) + ' 种')}
  ${links.map((b) => `<div class="mill-need mill-part" data-next="${b.id}"><span>${plate(b)}<span>${esc(b.name)}<small>每批用 ${num(b.fabrication.inputs[a.id])} 件</small></span></span><b>#${b.id}</b>${pads(goPart(b.id, '看工艺'))}</div>`).join('')}</div>`
}
function dependency(s, a, n) {
  if (a.group !== 'module') return a.branch === 'partsShop' ? successors(s, a) : ''
  const lower = rowItems(a.fabrication.inputs).find(([id]) => item(s, id)?.group === 'module')
  if (!lower) return successors(s, a)
  const from = item(s, lower[0])
  return `<div class="mill-convert" data-predecessor="${from.id}"><span>${plate(from)}${plate(a)}</span>
    <div><strong>${a.tier === 4 ? '特制改装' : '装备升级'}</strong>${note('消耗 ' + num(n * lower[1]) + ' 件 ' + from.name + '。已装在建筑上的设备须先卸下。')}</div>
    ${pads(goPart(from.id, '原型工艺'), goPart(from.id, '购买原型', 'small', true))}</div>`
}
function component(s, q) {
  const a = item(s, q.id)
  const badge = q.lack ? num(q.lack) : '已备齐'
  const work = q.lots
    ? ' · ' +
      num(q.lots) +
      (q.planet ? ' 次' : ' 批') +
      (q.orders > 1 ? ' · ' + num(q.orders) + ' 单' : '') +
      (q.extra ? ' · 余 ' + num(q.extra) : '')
    : ''
  const canPick = hasWorkshop(a)
  const craft = canPick
    ? tab(
        'pickLot',
        cutting(a) ? '拆检' : '工艺',
        { id: q.id, fromSheet: true, planned: q.lots },
        'small text',
      )
    : a?.id === 7438
      ? goPart(q.id, '部件')
      : a.branch === 'raw'
        ? jump('planet', '开采', { product: q.id }, 'small text')
        : q.planet
          ? tab(
              'pickLot',
              '配方',
              { id: q.id, fromSheet: true, openCycle: true, amount: q.lack },
              'small text',
            )
          : ''
  const swap = q.canMake
    ? tab('shopBuy', q.make ? '外购' : '自制', { id: q.id, buy: q.make }, 'small text')
    : ''
  return `<div data-line="${q.id}" class="mill-need mill-part ${q.lack ? '' : 'ready'}">
    <span>${plate(a)}<span>${esc(a.name)}<small>${q.reusable ? '配方返还 · ' : ''}需 ${num(q.want)}${q.have ? ' · 抵扣 ' + num(q.have) : ''}${work}</small></span></span>
    <b>${badge}</b>${pads(craft, swap, goPart(q.id, '市场', 'small text', true))}
  </div>`
}

export function productionTraining(s, b, a) {
  const work = a?.fabrication
  if (!work) return ''
  return `<div class="mill-licence">${title('生产技能', '按开工时等级核验')}${preflight(s, b, { need: work.skills })}</div>`
}

function currentPlan(s, v, b, a, n) {
  const buy = v.shopOwner === a.id ? v.shopBuy || [] : []
  return procurement(
    s.products,
    a,
    n,
    b.port >= 0 && v.netShop ? b.stock : {},
    !!v.shopExpand,
    !!v.shopPlants,
    buy,
  )
}

export function downloadPlan(s, v) {
  const a = item(s, v.product)
  if (!a?.fabrication || v.board?.item !== a.id) return
  const n = number(v, 'shopRuns', 1, 1, a.batch[3])
  if (batchProblem(v, 'shopRuns', a.batch[3])) return
  const rows = currentPlan(s, v, v.board, a, n)
  const csv = [
    [
      '目标编号',
      '目标名称',
      '目标批次',
      '目标件数',
      '来源',
      '物料编号',
      '物料名称',
      '总用量',
      '库存抵扣',
      '还需',
      '生产批次或加工次数',
      '工单张数',
      '多出',
      '标准工时秒',
      '采购参考价 CR',
      '待备体积 L',
    ],
  ]
  for (const q of rows) {
    const part = item(s, q.id)
    const source = q.reusable
      ? '可复用配方'
      : q.make
        ? q.planet
          ? '行星加工'
          : '设施生产'
        : q.canMake
          ? '外购'
          : '原料'
    csv.push([
      a.id,
      a.name,
      n,
      n * a.batch[1],
      source,
      q.id,
      part.name,
      q.want,
      q.have,
      q.lack,
      q.lots,
      q.orders,
      q.extra,
      q.seconds,
      q.make ? 0 : part.price * q.lack,
      q.make ? 0 : part.volume * q.lack,
    ])
  }
  const encode = (v) =>
    typeof v === 'number' ? String(v) : '"' + (/^[+=@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"'
  const data = '\uFEFF' + csv.map((row) => row.map(encode).join(',')).join('\r\n') + '\r\n'
  const aTag = document.createElement('a')
  aTag.href = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
  aTag.download = 'starwake-' + a.id + '-x' + n + '.csv'
  aTag.click()
  setTimeout(() => URL.revokeObjectURL(aTag.href), 1500)
}

export function toolingPanel(s, v, b, a) {
  if (cutting(a)) return cutPanel(s, v, b, a)
  if (!a.fabrication) return ''
  const [time, units, , cap] = a.batch
  const n = number(v, 'shopRuns', 1, 1, cap)
  const issue = batchProblem(v, 'shopRuns', cap)
  const fromStock = b.port >= 0 && v.netShop
  const buy = v.shopOwner === a.id ? v.shopBuy || [] : []
  const rows = currentPlan(s, v, b, a, n)
  const canGrow = rows.some((q) => q.planet)
  const growing = v.shopExpand && v.shopPlants && canGrow
  const query = String(field(v, 'billFilter', ''))
    .trim()
    .toLowerCase()
  const show = (q) =>
    !(v.shopShort && q.lack === 0) &&
    (!query || (q.id + ' ' + item(s, q.id).name).toLowerCase().includes(query))
  const visible = rows.filter(show).length
  const materials = rows.filter((x) => !x.make)
  const work = rows.filter((x) => x.make)
  const missing = materials.filter((x) => x.lack)
  const needed = Object.fromEntries(missing.map((q) => [q.id, q.lack]))
  const amount = pileSize(s, needed)
  const trades = work.reduce((q, r) => q + r.orders, 0)
  const factory = work.filter((r) => !r.planet),
    colonies = work.filter((r) => r.planet)
  const cycles = colonies.reduce((q, r) => q + r.lots, 0)
  const reference = missing.reduce((q, r) => q + item(s, r.id).price * r.lack, 0)
  const planned = v.desire?.id === a.id ? v.desire.runs : 0
  return `<section class="mill-bom" data-plan="${a.id}">
 ${title(a.role === 'restored' ? '部件修复' : '生产工艺', a.fabrication.service === 'drydock' ? '巨构船台' : reactorName(a.fabrication.service) || '制造中心')}
 ${retortInfo(s, a)}${bloomLink(s, a)}
 ${pads(form('生产批次', qty(v, 'shopRuns', 1, cap, 1, '生产批次')), tab('refresh', '计算物料', {}, 'small'))}
 <div class="ct-facts">${pair('标准工时', remaining(time * n))}${pair('产出', num(n * units) + ' 件')}${pair('批次上限', num(cap))}${pair('待备体积', cubic(amount))}</div>
 ${note(issue, 'caution')}
 ${planned > cap ? note('上游需 ' + num(planned) + ' 批。单张最多 ' + num(cap) + ' 批，分 ' + num(Math.ceil(planned / cap)) + ' 张工单完成。', 'caution') : ''}
 ${dossierSource(s,a)}
 ${productionTraining(s, b, a)}
 ${dependency(s, a, n)}
 ${pads(tab('jump', '前往设施生产', { desk: 'stead', product: a.id, yardTab: 'workshop', fields: { runs: n } }, 'primary', issue), modify('返回交易', { stall: 'trade' }, 'small'))}
 ${rows.some((q) => q.reusable) ? note('清单按顺序投产，同一配方可反复使用。并行同种反应时，每张工单需要独立配方。') : ''}
 ${note('这里显示标准配方。建筑改装、角色技能、个人仓与运费在设施工业页核算。')}
 ${pads(modify(v.shopExpand ? '收起上游' : '展开上游', { shopExpand: !v.shopExpand }, selected(v.shopExpand)), b.port >= 0 ? modify(fromStock ? '已抵扣本站库存' : '抵扣本站库存', { netShop: !fromStock }, selected(fromStock)) : '')}
 ${pads(v.shopExpand && (canGrow || v.shopPlants) ? modify(v.shopPlants ? '收起行星加工' : '展开行星加工', { shopPlants: !v.shopPlants }, selected(growing)) : '', v.shopShort || rows.some((q) => !q.lack) ? modify(v.shopShort ? '显示全部' : '只看缺料', { shopShort: !v.shopShort }, selected(v.shopShort)) : '', v.shopExpand && buy.length ? modify('恢复自制 · ' + buy.length, { shopBuy: [] }, 'small') : '')}
 <div class="mill-totals ct-facts">${pair('缺料参考价', credit(reference))}${pair('待备品种', num(missing.length) + ' 种')}</div>
 ${note('参考价只统计未备齐的原料，未计入运费与工费。' + (work.length ? '中间品可逐项改为外购。' : ''))}
 <div class="mill-filter">${input(v, 'billFilter', '', '查找用料或编号', 'maxlength="42"')}<small>${num(visible)} / ${num(rows.length)}</small>${tab('downloadPlan', '导出完整清单', {}, 'small', issue)}</div>
 ${visible ? '' : note(query ? '清单里没有匹配的物料。' : '当前工单的投料均已备齐。')}
 ${
   factory.some(show)
     ? title('中间品', num(trades) + ' 张工单') +
       factory
         .filter(show)
         .map((q) => component(s, q))
         .join('')
     : ''
 }
 ${
   colonies.some(show)
     ? title('行星加工', num(cycles) + ' 次加工') +
       colonies
         .filter(show)
         .map((q) => component(s, q))
         .join('')
     : ''
 }
 ${materials.some(show) ? title(v.shopExpand ? '原料采购' : '直接投料', missing.length ? '待备 ' + num(missing.length) + ' 种' : '已备齐') : ''}
 ${materials
   .filter(show)
   .map((q) => component(s, q))
   .join('')}
 </section>`
}
