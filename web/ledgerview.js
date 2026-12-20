import { dossierSource } from './pressdoses.js'
import { inFieldbook } from './fieldtypes.js'
import { reactorName,retortInfo,bloomLink } from './retorts.js'
import { pressSource, pressLink, pressData } from './pressmenu.js'
import {
  icon,
  esc,
  num,
  go,
  portName,
  credit,
  dots,
  cubic,
  stamp,
  when,
  title,
  stat,
  note,
  pads,
  empty,
  tab,
  jump,
  modify,
  chooser,
  quote,
  learn,
  pair,
  item,
  names,
  rowItems,
  loadOf,
  pileSize,
  field,
  number,
  form,
  input,
  qty,
  option,
} from './chartkit.js'
import { plate, entries, preflight, badge, dataSheet } from './batchcard.js'
import { hops } from './parceldata.js'
import { buildPanel, hasKeel, buildRoute, planPill } from './yardmanifest.js'
import {cutting,downloadPlan,hasWorkshop,shopButton,toolingPanel} from './tooling.js'
import { labDestinations } from './labdesk.js'
import { gasMarket } from './dewglass.js'
import { originOf, plantPlan } from './provenance.js'
import { stars, regions,atShelter } from './galaxy.js'
import { isolated } from './reach.js'
const fallback = 7067
const types = {
  buy: '买入',
  sell: '卖出',
  supply: '港务采购',
  reclaim: '港务收购',
  'yard-sale': '设施出售',
  'yard-buy': '设施买入',
  'yard-fee': '设施分成',
  customs: '海关税收',
  'expire-buy': '买单到期',
  'expire-sell': '卖单到期',
  'cancel-sell': '撤销卖单',
  'cancel-buy': '撤销买单',
}
const kindName = (side) => (side === 'sell' ? '卖单' : '买单')
const localName = (b) => (b.docked ? esc(portName(b.port)) : '在航　·　停靠后可交割')
const delivery = (port, label) =>
  go('map', label || esc(portName(port)), { item: port, berth: true }, 'text small')
const portCaption = (b, port) =>
  !Number.isFinite(hops(b.port < 0 ? b.sector : b.port, port))?'需经虫洞':port === b.port
    ? '本站'
    : hops(b.port < 0 ? b.sector : b.port, port)
      ? hops(b.port < 0 ? b.sector : b.port, port) + ' 跳'
      : '同星系'
import { weaponSheet } from './gunneryplot.js'
import { waveDetail } from './waves.js'
const mayLoad = (a) =>
  ['base', 'rig', 'module', 'planet'].includes(a.group) || a.role==='archiveKey' || a.branch === 'stores' || a.branch === 'system'
function routeFor(a) {
  if (a.stats?.labGas) return jump('survey','寻找实验场',{signalPane:'scan'},'small')+destinationFor(a)
  if(a.id>=8522&&a.id<=8527)return jump('survey',a.id===8522?'查看远征':'探针扫描',{signalPane:a.id===8522?'trail':'scan'},'small')+jump('stead','反应生产',{yardTab:'workshop'})
  return (a.stats?.keys||a.stats?.dies||a.branch==='dispatch'?jump('consulate','云海交换所',{certificate:a.stats?.dies||a.id, ...(a.role==='annals'?{tender:1}:{})},'small'):'')+destinationFor(a)
}
function destinationFor(a) {
  if(a.role==='prismDose')return jump('systems','深渊重构',{sysTab:'prism',psMode:'make',psDose:a.id,psOnly:0,product:a.id})
  if(a.branch==='drillGlass'||a.branch==='phaseOre')return jump('systems','采矿与压缩',{product:a.id,sysTab:'industry'})
  if(a.group==='capital')return (a.role==='ringPulse'&&a.stats.pulseSize!==1&&a.id!==8210?jump('systems','重构',{sysTab:'prism',psMode:'make',psBase:a.id,psOnly:a.id,psDose:0},'small'):'')+jump('systems',a.stats?.rack?'舰载系统装配':'操作与补给',{
    product:a.stats?.rack?a.id:0,sysAmmo:a.id,sysMode:a.stats?.rack?'browse':'control'
  })
  if(a.stats?.reaction) return jump('stead','使用配方',{product:a.stats.reaction,yardTab:'workshop'})
  if(a.distill)return jump('stead','冰矿提炼',{product:a.id,yardTab:'mill'})
  if(a.reclaim)return jump('stead','炉坯回收',{product:a.id,yardTab:'mill'})
  if(a.fabrication?.formula && a.branch!=='partial')return jump('stead','反应生产',{product:a.id,yardTab:'workshop'})
  if (hasKeel(a)) return jump('stead','设施生产',{product:a.id,yardTab:'workshop'})
  if (a.branch==='keelMaterials') return jump('stead','查找船台',{yardTab:'workshop'})
  if(a.branch==='seal')return jump('stead','使用蓝图匣',{product:a.stats.imprint,yardTab:'workshop'})
  if(a.role==='annals')return jump('survey','寻找遗迹',{signalPane:'scan'})
  if(a.role==='lunarProbe')return jump('survey','卫星勘探',{signalPane:'moon',fields:{sample:a.id}})
  if(a.role==='brace')return jump('stead','自动月井',{product:5348,yardTab:'deploy'})
  if(a.id>=7176 && a.id<=7314)return jump('stead','月矿加工',{product:a.id,yardTab:'mill'})
  if (a.role==='archiveKey')return jump('stead','边卫栖舱',{product:5034,yardTab:'deploy'})
  if(a.id===7074||a.id>=7135&&a.id<=7153)return jump('stead',a.id===7074?'气体分馏':'矿物加工',{product:a.id,yardTab:'mill'})
  if (a.branch==='districtParts' && a.role==='cell') return jump('stead','燃料舱',{product:a.id,yardTab:'rack',gradePick:a.id})
  if(a.branch==='cloudGas')return jump('systems',a.role==='compactCloud'?'气云解压':'舰载压缩',{sysTab:'industry',product:a.id})
  if (a.role==='flightLog') return jump('survey','寻找防卫秘库',{signalPane:'scan'})
  if(a.branch==='districtParts'||a.branch==='salvageParts'||a.branch==='partsShop') return jump('market',cutting(a)?'拆检残骸':a.fabrication?'生产工艺':'查看交易',{product:a.id,stall:hasWorkshop(a)?'tooling':'trade'})
  if (a.role === 'isotope') return jump('stead', '跳跃燃料舱', { product: a.id, yardTab: 'jumps' })
  switch (a.group) {
    case 'drone':
      return jump('wing', '无人机舱', { product: a.id })
    case 'study':
      return jump('course', '研习这门技能', { course: a.stats.course })
    case 'neural':
      return jump('clinic', '克隆中心', { product: a.id })
    case 'electronic': return jump('electronic','装配电子战设备',{product:a.id},'primary')
    case 'rift':
      return a.branch === 'kit'
        ? jump('survey', a.stats.rack ? '装配仪器' : '探针阵列', {
            signalPane: a.stats.rack ? 'gear' : 'scan',
            product: a.id,
          })
        : jump('survey', a.branch === 'filament' ? '深渊远征' : '探针扫描', {
            signalPane: a.branch === 'filament' ? 'abyss' : 'scan',
            product: a.id,
            fields: { filament: a.id },
          })
    case 'planet':
      return a.branch === 'orbit'
        ? jump('stead', '轨道部署', { product: a.id })
        : jump('planet', '行星生产', { product: a.id })
    case 'supply':
      if (a.branch==='siegeStock'||a.branch==='flak') return jump('stead','设施仓库',{product:a.id,yardTab:'custody'})
      return a.branch === 'stores'
        ? jump('stead', '设施管理', { product: a.id })
        : jump('planet', '行星生产', { product: a.id })
    default:
      return jump('stead', a.group === 'base' ? '部署设施' : '设施装配', { product: a.id })
  }
}
export function source(s, v, key) {
  buildRoute(s, v)
  const first = key === 'cargo' && v.board ? rowItems(piles(s, v.board, v))[0]?.[0] : 0
  return { item: item(s, v.product) ? v.product : first || fallback }
}
const pileTabs = (s, b) => ({
  [b.docked ? 'station' : 'aboard']: b.docked ? '本站仓库' : '随舰货舱',
  ...(b.docked ? { aboard: '随舰货舱' } : {}),
  ...(s.self.class === 5 || s.brief.career.truss ? { rack: '建筑货架' } : {}),
  all: '异地仓库',
})
const location = (s, b, v) => v.fromPile || (b.docked ? 'station' : 'aboard')
const piles = (s, b, v) =>
  ({ station: b.stock, aboard: b.cargo, rack: s.brief.career.truss })[location(s, b, v)] || {}
function readyUse(s, a, b, count) {
  const available = loadOf(b.docked ? b.stock : b.cargo, a.id)
  if (!available) return ''
  switch (a.group) {
    case 'study':
      return quote(
        '注入技能书',
        'inject',
        { course: a.stats.course },
        a.id,
        'primary',
        b.pages.academic.file.injected[a.stats.course] ? '已注入' : '',
      )
    case 'neural':
      return quote(
        a.branch === 'implant' ? '植入' : '使用增效剂',
        a.branch === 'implant' ? 'implant' : 'dose',
        {},
        a.id,
        'primary',
        b.ready || '',
      )
    case 'drone':
      return quote(
        '移至无人机舱',
        'bayIn',
        { count, mode: b.docked ? '' : 'cargo' },
        a.id,
        'primary',
        b.docked ? '' : '请先停靠空间站',
      )
    default:
      return ''
  }
}
export function storage(s, v, b, a) {
  const id = a.id,
    station = loadOf(b.stock, id),
    cargo = loadOf(b.cargo, id),
    held=loadOf(b.reserved,id),
    rack = loadOf(s.brief.career.truss, id)
  const ready = b.docked ? '' : '请先停靠空间站'
  const n = number(v, 'units', 1, 1, 10000)
  const move = (label, k, limit, why = '') =>
    quote(label, k, { count: n }, id, '', ready || why || (n > limit ? '库存不足' : ''))
  const tow = mayLoad(a) && s.self.class === 5
  return `<div class="ct-warehouse">
 <div class="ct-stats">${stat('本站仓库', b.docked ? num(station) : '—')}${stat('随舰货舱', num(cargo))}
 ${tow ? stat('建筑货架', num(rack)) : ''}${stat('货舱剩余', num(b.room) + ' m³')}</div>
 ${held ? note('其中 '+num(held)+' 枚已装填或在外，当前可卸 '+num(cargo-held)+' 枚。')+jump('survey','前往探针装填',{signalPane:'scan',tubes:true,probeId:id},'small') : ''}
 ${pads(
   form('数量', qty(v, 'units', 1, 10000)),
   move(
     '装船',
     'load',
     station,
     b.room * 1000 + ((1000 - ((b.cargoLitres??pileSize(s, b.cargo)) % 1000)) % 1000) < n * a.volume ? '剩余货舱容量不足' : '',
   ),
   move('卸货', 'store', cargo-held,held&&n>cargo-held?'请先收回或卸载探针':''),
   pressLink(s,pressSource('cargo',id,cargo-held)),
   jump('holds','专用舱',{product:id}),
   tow ? move('装入货架', 'yardLoad', station) + move('卸下货架', 'yardLand', rack) : '',
   readyUse(s, a, b, n),
   routeFor(a),
 )}
 </div>`
}
const pageSize = 40
function directory(s, v, b, k) {
  const stock = piles(s, b, v)
  const market = k === 'market'
  const term = field(v, 'match', '').trim().toLowerCase()
  const family = field(v, 'category', '')
  const rows = entries(s).filter(
    ({ a, tags }) =>
      (market || stock[a.id]) && (!term || tags.includes(term)) && (!family || family === a.group),
  )
  const bands = new Map(b.index?.map((x) => [x.item, x]))
  const total = rows.length,
    page = Math.min(Math.max(0, v.sheetPage || 0), Math.max(0, Math.ceil(total / pageSize) - 1))
  if (market && v.product && !term && !family && !v.moved) {
    const i = rows.findIndex((x) => x.a.id === v.product)
    if (i >= 0) rows.unshift(...rows.splice(i, 1))
  }
  if (!market) rows.sort((u, w) => stock[w.a.id] * w.a.volume - stock[u.a.id] * u.a.volume || u.a.id - w.a.id)
  const hits = rows
    .slice(page * pageSize, (page + 1) * pageSize)
    .map(({ a, cat }) => {
      const x = bands.get(a.id)
      const side = market
        ? x?.ask
          ? credit(x.ask)
          : a.field
            ? '玩家供应'
            : credit(a.price)
        : '× ' + num(stock[a.id])
      const offered=!market&&location(s,b,v)==='aboard'&&pressSource('cargo',a.id,stock[a.id]-loadOf(b.reserved,a.id))
      return `<button ${pressData([offered])} data-key="lot-${a.id}" data-do="ct" data-cmd="pickLot" data-meta='{"id":${a.id}}' data-id="${a.id}" aria-pressed="${a.id === b.item}" class="ct-lot">${plate(a)}
   <span><b>${esc(a.name)}</b><small>${esc(cat)}<em>${side}</em></small></span></button>`
    })
    .join('')
  const groups = s.products.groups.map((g) => [g.key, g.name])
  const nav = `<div class="ct-picker">${input(v, 'match', '', '查找物资、制造商或编号', 'maxlength="48"')}<div>${option(v, 'category', [['', '全部分类'], ...groups], '', '商品分类')}<span>${total} 种</span></div></div>`
  const overflow = total > pageSize
  return `<aside class="ct-bookaside">
  ${nav}
  <div class="ct-lots" data-key="lots-${esc(term)}-${page}-${esc(family)}-${location(s, b, v)}">${hits || empty(market ? '没有匹配的商品' : '没有匹配的库存', 'cargo')}</div>
  ${overflow ? `<div class="ct-panelrow">${modify('上页', { sheetPage: page - 1 }, 'small', page ? '' : '已是首页')}<small>${page + 1} / ${Math.ceil(total / pageSize)}</small>${modify('下页', { sheetPage: page + 1 }, 'small', (page + 1) * pageSize >= total ? '已是末页' : '')}</div>` : ''}
 </aside>`
}
function sellPanel(s, v, b, a) {
  const no = b.docked ? '' : '请先停靠空间站'
  const count = number(v, 'units', 1, 1, 10000),
    price = number(v, 'unitPrice', a.price)
  const days = number(v, 'life', 7, 1, 90),
    n = loadOf(b.stock, a.id)
  const npc = b.vendor || b.reclaim
  const stock = b.vendor
    ? quote('向港务购买', 'dealer', { count, price: b.vendor }, a.id, 'primary', no)
    : b.reclaim
      ? quote(
          '卖给港务',
          'redeem',
          { count, price: b.reclaim },
          a.id,
          '',
          no || (n < count ? '本站库存不足' : ''),
        )
      : ''
  const ask = (side) =>
    quote(
      side === 'bid' ? '发布买单' : '发布卖单',
      side,
      { count, price, days },
      a.id,
      '',
      no || (side === 'ask' && n < count ? '本站库存不足' : ''),
    )
  return `<div class="ct-orders">
   <div>
   ${a.id >= 5335 && a.id <= 5339 ? pads(jump('stead','旧港档案',{yardTab:'archives',archiveKind:a.id,product:a.id},'small'),note('历史限量，未提供生产配方。')):a.id===5340?note('由巨构船台生产。全服同时只能锚定一座。'):''}
   ${title(b.reclaim ? '港务收购' : '港务现货', npc ? credit(npc) + ' / 件' : '由玩家供应')}
   <div class="ct-pads">${stock || note('在下方查找玩家委托，也可以自行报价。')}<b class="ct-gold">${npc ? credit(npc * count) : ''}</b></div>
   ${b.assay && !b.reclaim ? pads('<small>轨道学宫收购 · ' + credit(b.assay.price) + ' / 件</small>', delivery(b.assay.port, esc(portName(b.assay.port)) + ' · ' + b.assay.hops + ' 跳')) : ''}
   ${note(b.reclaim ? '港务只收购此物品。购入请查玩家卖单。' : npc ? '按上方数量交割到本站。' : '查找卖单，或发布买单等候其他玩家交付。')}
   </div>
   <div>${title('玩家委托', credit(price * count) + '　/　' + num(count) + ' 件')}
   <div class="ct-pads">${form('每件 CR', qty(v, 'unitPrice', a.price, 999999999, 1, '委托单价'))}
    ${form(
      '有效期',
      option(
        v,
        'life',
        [1, 3, 7, 14, 30, 90].map((i) => [i, i + ' 天']),
        7,
        '委托期限',
      ),
    )}${ask('bid')}${ask('ask')}</div>
   ${note('买单托管资金，卖单托管本站实物。价格相同时先到先成交。')}</div>
 </div>`
}

const table = (cols, lines) =>
  `<div class="ct-scroll"><table class="ct-table"><thead><tr>${cols.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${lines.join('')}</tbody></table></div>`
function orders(s, v, b, a, side) {
  const sell = side === 'sell',
    list = (b.orders || [])
      .filter((o) => o.side === side && o.expires > s.now())
      .sort((x, y) => (sell ? 1 : -1) * (x.price - y.price) || x.id - y.id)
  const used = new Set(),
    n = number(v, 'units', 1, 1, 10000)
  const lines = list.map((o) => {
    const port = o.sector
    const cause = !b.docked
      ? '请先停靠'
      : !sell && port !== b.port
        ? '请前往收购站'
        : used.has(port)
          ? '先成交本站最优报价'
          : n > o.units
            ? '调低上方数量'
            : !sell && n > loadOf(b.stock, a.id)
              ? '库存不足'
              : ''
    if (!o.mine) used.add(port)
    const buy = quote(
      (sell ? '买入' : '出售') + ' × ' + num(n),
      sell ? 'takeAsk' : 'takeBid',
      { count: n, price: o.price, ticket: o.id, port },
      a.id,
      'small',
      cause,
    )
    return `<tr><td>${portCaption(b, port)}</td><td class="${sell ? 'ct-gold' : 'ct-good'}">${credit(o.price)}</td><td>${num(o.units)}</td><td>${delivery(port)}</td><td>${esc(o.name)}</td><td>${when(s, o.expires)}</td><td>${o.mine ? modify('我的委托', { stall: 'own' }, 'small') : buy}</td></tr>`
  })
  return `<div class="ct-listblock">${title(sell ? '卖方报价' : '买方收购', list.length + ' 笔')}
 ${lines.length ? table(['距离', '单价', '剩余', '交割站', '发布人', '有效期', '操作'], lines) : note('本星域暂时没有其他' + (sell ? '卖家' : '买家') + '发布委托。')}</div>`
}
function history(s, b) {
  const tape = b.tape || []
  const total = tape.reduce((n, a) => n + a.volume, 0)
  const mean = tape.reduce((n, a) => n + a.volume * a.price, 0) / total
  if (!total) return empty('此站暂无成交', 'market', '时间和价格来自本站实际交割记录。')
  const low = Math.min(...tape.map((x) => x.price)),
    high = Math.max(...tape.map((x) => x.price))
  const point = (x, i) => [
    10 + 720 * (tape.length === 1 ? 0.5 : i / (tape.length - 1)),
    115 - 98 * (high > low ? (x.price - low) / (high - low) : 0.5),
  ]
  const grid = Array.from(
    { length: 6 },
    (_, i) => `<path d="M0 ${17 + 19.6 * i} H740" stroke="#85cdec20"/>`,
  ).join('')
  return `<div class="ct-stats">${stat('成交量', num(total))}${stat('加权均价', credit(Math.round(mean)))}${stat('最低', credit(low))}${stat('最高', credit(high))}</div>
 <svg class="ct-history" role="img" aria-label="历史逐笔成交价" viewBox="0 0 740 130">${grid}<polyline points="${tape.map(point).join(' ')}" fill="none" stroke="#6ccbec" stroke-width="1.5"/>
 ${tape
   .map((x, i) => {
     const [u, w] = point(x, i)
     return `<circle cx="${u}" cy="${w}" r="3.1" fill="#a2f1de"><title>${stamp(x.at)}　${credit(x.price)}</title></circle>`
   })
   .join('')}</svg>
 ${table(
   ['时间', '来源', '数量', '成交单价'],
   [...tape]
     .reverse()
     .map(
       (x) =>
         `<tr><td>${stamp(x.at)}</td><td>${types[x.source] || '玩家'}</td><td>${num(x.volume)}</td><td>${credit(x.price)}</td></tr>`,
     ),
 )}`
}
function description(s, b, a) {
  const raw = a.batch
  const ammo=a.branch==='siegeStock'||a.branch==='flak'
  const fitting=a.branch==='power'&&['drain','cell','feed','repel'].includes(a.role)
  const detail=ammo||fitting||a.id>=5393&&a.id<=5398?originOf(s.products,a):null
  const supply=detail ? title(fitting?'建筑工程':'驻港火控',ammo?'匹配机架':fitting?'配套设备与教材':'匹配弹药')+
    note(esc(detail.hint))+
    pads(...(ammo?detail.kit:fitting?[...new Set([...detail.kit,...detail.next])]:detail.next).map(id=>learn(id,names(s,id),'small text'))):''
  return `<div class="ct-productview"><div>${title('技术参数', a.maker ? esc(a.maker) : '')}
  ${a.group==='electronic'?waveDetail(a):weaponSheet(a)}
  ${dossierSource(s,a)}
  ${dataSheet(s, a)}
  ${a.stats?.reaction?formulaSpecs(s,a.stats.reaction):retortInfo(s,a)+bloomLink(s,a)}
  ${raw ? `<div class="ct-stats">${stat('标准制造时间', dots(raw[0] / 60) + ' 分钟')}${stat('批次产量', num(raw[1]))}${stat('原料种类', num(raw[2]))}${stat('上限', num(raw[3]) + ' 流程')}</div>` : ''}</div>
 <div>${title('技能要求', '购买无需技能')}${preflight(s, b, a)}${note(esc(b.ready || '已满足物品使用技能。设施、环境和船体条件会在使用前复核。'), b.ready ? 'caution' : '')}
 ${pads(routeFor(a))}${labDestinations(s,a)}${supply}</div></div>`
}
function formulaSpecs(s,id) {
  const a=item(s,id)
  return `<div class="rx-return">${title('可复用配方',reactorName(a.fabrication.service))}
    ${pair('单批产出',names(s,id)+' × '+num(a.batch[1]))}
    ${pair('标准工时',dots(a.batch[0]/60)+' 分钟')}
    ${note('一张工单暂存一份，随成品交付时退回。不能研究、发明或复制。')}
    ${pads(jump('market','看完整投料',{product:id,stall:'tooling'},'small'),learn(id,'产物行情','small text'))}</div>`
}
function saleRecord(s, v, b) {
  const rows = (b.open || []).filter((o) => o.expires > s.now())
  const lines = rows.map(
    (
      o,
    ) => `<tr><td>${kindName(o.side)}</td><td>${learn(o.item, names(s, o.item), 'text small')}</td><td>${num(o.units)}</td><td>${credit(o.price)}</td><td>${delivery(o.sector)}</td><td>${when(s, o.expires)}</td>
 <td>${quote('撤销', 'cancel', { count: o.units, price: o.price, ticket: o.id, port: o.sector }, o.item, 'small', b.docked ? '' : '请先停靠')}</td></tr>`,
  )
  const records = (b.receipts || [])
    .slice()
    .sort((u, w) => w.at - u.at)
    .map(
      (r) =>
        `<tr><td>${stamp(r.at)}</td><td>${types[r.side] || esc(r.side)}</td><td>${learn(r.item, names(s, r.item), 'small text')}</td><td>${num(r.units)}</td><td>${credit(r.price)}</td><td>${credit(r.side === 'customs' || r.side.startsWith('yard-') ? r.amount : r.price * r.units)}</td><td>${r.side === 'customs' ? '海关' : r.side.startsWith('yard-') ? '建筑市场' : delivery(r.sector)}</td></tr>`,
    )
  return `<div class="ct-pad"><div class="ct-card">${title('星港物资委托', rows.length + ' / 32')}
 <div class="ct-panelrow">${stat('待提取资金', credit(b.proceeds), 'ct-gold')}${quote('提取至钱包', 'settle', {}, 0, 'primary', !b.docked ? '请先停靠' : !b.proceeds ? '暂无待清算款' : '')}</div>
 ${lines.length ? table(['类型', '商品', '剩余', '单价', '交割站', '有效期', '操作'], lines) : note('尚无未成交的星港物资委托。')}
 ${pads(modify('继续交易', { stall: 'trade' }, 'primary'), go('market', '其他委托', { tab: 'open' }))}
 </div><div class="ct-card">${title('近期交割', '成交金额含已托管款项')}
 ${records.length ? table(['时间', '业务', '商品', '数量', '单价', '总额', '所在站'], records) : note('暂无交割记录。')}</div></div>`
}
function remote(s, v, b) {
  const lots = Object.entries(b.other || {})
  const blocks = lots.map(
    ([
      k,
      stock,
    ]) => `<div class="ct-card">${title(esc(portName(+k)), portCaption(b, +k) + '　·　' + cubic(pileSize(s, stock)))}
 ${table(
   ['名称', '数量', '体积', ''],
   rowItems(stock).map(
     ([id, n]) =>
       `<tr><td>${learn(id, names(s, id), 'small text')}</td><td>${num(n)}</td><td>${cubic(n * item(s, id).volume)}</td><td>${delivery(+k, '前往交割站')}</td></tr>`,
   ),
 )}</div>`,
  )
  return `<div class="ct-pad">${blocks.join('') || empty('没有异地库存', 'cargo', '跨站买入的商品会保存于交割站。')}</div>`
}
function detail(s, v, b, k) {
  const market = k === 'market'
  const first = market ? fallback : rowItems(piles(s, b, v))[0]?.[0]
  const id = v.product || first
  const a = item(s, id)
  if (!a) return empty('请选择物资', 'cargo', jump('market', '浏览星港物资', {}, 'primary'))
  const ready = b.item === a.id
  if (v.inspect === a.id) return inspection(s, v, a)
  const action = market ? ((v.stall==='build' && !hasKeel(a) || v.stall==='tooling' && !hasWorkshop(a))?'trade':v.stall || 'trade') : 'cargo'
  const trail = market ? jump('cargo', '库存', { product: id }, 'small') : learn(id, '前往市场', 'small')
  const reader = ready
    ? action === 'tooling' ? toolingPanel(s,v,b,a) : action === 'build' ? buildPanel(s,b,a) : action === 'spec'
      ? description(s, b, a)
      : action === 'tape'
        ? history(s, b)
        : action === 'trade'
          ? sellPanel(s, v, b, a) + orders(s, v, b, a, 'sell') + orders(s, v, b, a, 'buy')
          : description(s, b, a)
    : empty('正在读取商品', 'market')
  return `<div class="ct-read" data-key="ledger-${id}-${action}">
 <div class="ct-pad">
 <div class="ct-productbar">${badge(s, a, true)}<div>${market?shopButton(a,action==='tooling')+planPill(s,a,action==='build'):''}${trail}${tab('inspectArt', '查看模型', { id }, 'small')}</div></div>
 ${action === 'tooling' ? '' : storage(s, v, b, a)}
 ${ready && action !== 'tooling' && b.ready ? note('使用要求　' + esc(b.ready), 'caution') : ''}
 ${ready && a.field && action !== 'tape' && action!=='tooling' ? originPanel(s, v, b, a, action === 'spec') : ''}
 ${reader}
 </div></div>`
}
export function render(s, v, b, k) {
  const market = k === 'market'
  const inside = isolated(s.scene.sector.orbit)
  const subtitle = inside
    ? b.docked&&atShelter(b.port)?'独立市场　·　'+localName(b):'已脱离常规星门网络'
    : esc(regions[stars[b.sector].region].name) + '　·　' + localName(b)
  const nav = market
    ? chooser(
        v.stall || 'trade',
        { trade: '买卖', ...(hasWorkshop(item(s,v.product))?{tooling:cutting(item(s,v.product))?'拆检':'工艺'}:{}), ...(hasKeel(item(s,v.product))?{build:'船台'}:{}), spec: '属性', tape: '成交记录', own: '我的委托 ' + (b.open?.length || 0) },
        'stall',
      )
    : chooser(location(s, b, v), pileTabs(s, b), 'fromPile')
  const top = `<div class="ct-top"><div><strong>${market ? '星港物资' : '物资库存'}</strong><small>${subtitle}</small></div>
 ${nav}${go('market', '全部商品', { tab: 'parcel', allGoods: true }, 'small')}${tab('refresh', icon('refresh', 14) + ' 刷新', {}, 'small')}</div>`
  if (market && v.stall === 'own') return top + saleRecord(s, v, b)
  if (!market && location(s, b, v) === 'all') return top + remote(s, v, b)
  return (
    top +
    `<div class="ct-book ${v.narrow ? 'ct-show-list' : ''}"><div class="ct-toggle">${modify(v.narrow ? '返回详情' : '选择商品　·　搜索及分类', { narrow: !v.narrow }, 'small')}</div>${directory(s, v, b, k)}${detail(s, v, b, k)}</div>`
  )
}
export function receive(c, m) {
  const { s, v } = c
  if (
    m.type !== 'workshop' ||
    m.request.page !== 'cargo' ||
    v.product ||
    v.check ||
    v.sending ||
    m.request.sequence !== v.ctKey
  )
    return
  const first = rowItems(piles(s, m, v))[0]?.[0]
  if (first && first !== m.item) c.need()
}
export function change(k, node, c) {
  if (k === 'category' || k === 'match') c.v.sheetPage = 0
}
export function action(cmd, x, c) {
  const { v } = c
  if (cmd === 'inspectArt') {
    Object.assign(v, {
      inspect: x.id, explode: false, solo: false, part: '', parts: [], viewReset: 0,
      inWing: false, previewSize: 0, previewBurn: 'cruise',
      castReady: false, castFault: '', attempt: (v.attempt || 0) + 1,
    })
    return c.refresh()
  }
  if (cmd==='downloadPlan')return downloadPlan(c.s,v)
  if (cmd==='shopBuy'){
    const buy=new Set(v.shopOwner===v.product?v.shopBuy||[]:[])
    if(x.buy)buy.add(x.id)
    else buy.delete(x.id)
    v.shopOwner=v.product
    v.shopBuy=[...buy]
    return c.refresh()
  }
  if (cmd === 'pickLot') {
    Object.assign(v, {
      inspect: 0,
      product: x.id,
      ...(v.stall==='build'&&!hasKeel(item(c.s,x.id))||x.openTrade?{stall:'trade'}:{}),
      ...(v.stall==='tooling'&&!x.openTrade&&!hasWorkshop(item(c.s,x.id))?{stall:hasKeel(item(c.s,x.id))?'build':'trade'}:{}),
      narrow: false,
      moved: true,
      ...(x.fromSheet ? {sheetPage:0}:{}),
      ...(x.openCycle ? {stall:'spec',sourcing:x.id}:{}),
      desire:x.planned?{id:x.id,runs:x.planned}:null,
      shopOwner:x.id,shopBuy:[],shopShort:false,
      fields: { ...v.fields, ...(x.fromSheet ? {match:String(x.id),category:''}:{}), billFilter:'', units: Math.min(10000,x.amount||1), shopRuns:Math.min(item(c.s,x.id).batch?.[3]||1,x.planned||1), unitPrice: item(c.s, x.id).price },
    })
    c.need()
    c.refresh()
  }
}
export function signed(c, m) {
  const { v } = c
  if (['ask', 'bid', 'cancel'].includes(m.done)) v.stall = 'own'
}

function inspection(s, v, a) {
  const parts = v.parts || []
  const live = v.castReady && !s.saver
  const failure = v.castFault === 'failed'
  const limit = a.branch === 'fighter' ? a.stats.count : 0
  const count = limit && v.inWing ? Math.max(1, Math.min(limit, v.previewSize || limit)) : 0
  const hint = count && live
    ? '点机体查看单机　·　拖动旋转　·　滚轮缩放'
    : live
    ? '点选组件　·　拖动旋转　·　滚轮缩放　·　双击复位'
    : failure
      ? '未能读取三维组件，已保留商品图'
      : s.saver || v.castFault === 'static'
        ? '原型图　·　三维预览需启用硬件加速并关闭节能模式'
        : '正在载入三维组件…'
  const drawer = modify('返回商品', { inspect: 0 }, 'small')
  // Public, read-only view. Never carry a pilot or a price into the new tab.
  const fieldbook = inFieldbook(a.id)
    ? `<a href="fieldbook.html#${a.id}" class="btn small ct-fieldbook" target="_blank" rel="noopener noreferrer">设施图鉴 ↗</a>`
    : ''
  const switcher = live && limit
    ? modify(count ? '查看单机' : '编队预览', { inWing: !count, viewReset: v.viewReset + 1 }, 'small ct-switchwing' + (count ? ' selected' : ''))
    : ''
  const members = count && live ? pads(
    modify('减少一架',{previewSize:count - 1},'small', count <= 1 ? '至少一架' : ''),
    `<span class="ct-planes" role="status">${count} / ${limit} 架</span>`,
    modify('增加一架',{previewSize:count + 1},'small', count >= limit ? '已满编' : ''),
    modify('满编',{previewSize:limit},'small', count >= limit ? '已满编' : ''),
    modify('重置视角',{viewReset:v.viewReset+1},'small'),
  ) : ''
  const thrust = count && live ? chooser(v.previewBurn, {coast:'收油',cruise:'巡航',full:'加力',turn:'转向'},'previewBurn') : ''
  return `<div class="ct-read ct-inspect" data-key="view-${a.id}">
 <div class="ct-panelrow"><strong>${esc(a.name)}</strong>${fieldbook}${switcher}${drawer}</div>
 <div class="ct-casting" data-key="casting-${a.art}-${v.attempt || 0}" data-casting="1" ${limit ? `data-aircraft="${limit}" data-formation="${count}" data-burn="${esc(v.previewBurn)}"` : ''} data-inspect="1" data-model="-1" data-equipment="${10000 + a.art}" data-explode="${Number(v.explode)}" data-role="${esc(v.part)}" data-solo="${Number(v.solo)}" data-reset="${v.viewReset}" data-persist aria-label="${esc(a.name)} 装配模型">${plate(a, '', false)}</div>
 <div class="ct-panelrow">${members || (live ? pads(modify(v.explode ? '合拢组件' : '拆分组件', { explode: !v.explode }, 'small selected'), modify('重置视角', { viewReset: v.viewReset + 1 }, 'small'), modify(v.solo ? '全部显示' : '单独显示', { solo: !v.solo }, 'small', v.part ? '' : '先选择组件')) : '')}
 <small role="status">${hint}</small>${failure ? tab('inspectArt', '重新载入', { id:a.id }, 'small') : ''}</div>
 <div class="ct-panelrow">${thrust || (live ? chooser(v.part, { '': '整机', ...Object.fromEntries(parts.map((k) => [k, k])) }, 'part') : '')}<span>${count ? '仅作预览　·　' + cubic(count * a.volume) : cubic(a.volume)}</span></div></div>`
}
export function after(c) {
  const area = document.querySelector('.ct-casting')
  const v = c.v
  if (!v.inspect || !area) return
  area.inspectMember = () => {
    if (!area.isConnected || !v.inWing) return
    v.inWing = v.explode = v.solo = false
    v.part = ''
    v.viewReset++
    c.refresh()
  }
  area.selectPart = (name) => {
    if (!area.isConnected || !area.dataset.mounted || (name && !v.parts.includes(name))) return
    if (v.part === name) return
    v.part = name
    if (!name) v.solo = false
    c.refresh()
  }
  const fault = area.castFault || ''
  if (v.castReady !== !!area.dataset.mounted || fault !== v.castFault || (area.partNames && v.parts !== area.partNames)) {
    v.castFault = fault
    v.parts = area.partNames || []
    v.castReady = !!area.dataset.mounted
    c.refresh()
  }
}

function originPanel(s, v, b, a, full) {
  const { headline, hint, cycle, kit, next } = originOf(s.products, a)
  const n = number(v, 'units', 1, 1, 10000)
  const lots = cycle ? Math.ceil(n / cycle.units) : 0
  const show = full || v.sourcing === a.id
  const pick = (id, label = names(s, id)) => tab('pickLot', label, { id }, 'small text')
  const section = (k, ids) =>
    ids.length ? pads(`<small>${k}</small>`, ids.map((id) => pick(id)).join('')) : ''
  const ctl = full
    ? ''
    : modify(show ? '收起' : cycle ? '生产清单' : '获取详情', { sourcing: show ? 0 : a.id }, 'small')
  const summary = `<div class="ct-panelrow"><strong>${esc(headline)}</strong>${ctl}</div>`
  let body = ''
  if (show) {
    body = note(esc(hint)) + gasMarket(s,a) + (full?'':labDestinations(s,a))
    if (cycle) {
      const consume = b.docked && v.netMaterials
      const rows = plantPlan(s.products, a.id, n, consume ? b.stock : {})
      const raw = rows.filter((q) => q.level === 0)
      const volume = raw.reduce((d, q) => d + q.lack * item(s, q.id).volume, 0)
      body += pads(
        `<small>投料 · ${num(lots)} 批</small>`,
        cycle.need.map(([id, units]) => pick(id, names(s, id) + ' × ' + num(units * lots))).join(''),
      )
      body += `<div class="ct-panelrow"><strong>${num(n)} 件生产清单</strong>${b.docked ? modify(consume ? '已抵扣本站库存' : '抵扣本站库存', { netMaterials: !consume }, consume ? 'small selected' : 'small') : ''}</div>`
      body += note(
        '原料运输量 ' +
          cubic(volume) +
          '　·　逐级合并共用原料，按整批进位。' +
          (consume ? '仅抵扣本站中间品和原料。' : '未抵扣现有库存。'),
      )
      body += table(
        ['级别', '物资', '需求', '抵扣', '缺口', '批次', '余料'],
        rows.map(
          (q) =>
            `<tr data-mat="${q.id}"><td>P${q.level}</td><td>${q.id === a.id ? names(s, q.id) : pick(q.id)}</td><td>${num(q.target)}</td><td>${num(q.available)}</td><td class="ct-gold">${num(q.lack)}</td><td>${q.steps ? num(q.steps) : '—'}</td><td>${q.extra ? num(q.extra) : '—'}</td></tr>`,
        ),
      )
    }
    body += section(
      a.branch === 'filament' ? '上一级' : a.branch === 'raw' ? '匹配指挥中心' : '相关装备',
      kit,
    )
    body += section(a.branch === 'reservoir' ? '适用设备' : '可生产', next)
  }
  return `<section class="ct-origin" data-stock-source="${a.id}">${summary}${body}</section>`
}
