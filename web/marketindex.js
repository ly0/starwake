import { vehicleSpec } from './capspec.js'
// Price discovery only. Trading always opens the relevant item book, which
// prices and validates the order on the server again.
import { num, escapeHTML as esc, icon } from './icons.js'
import { go, data } from './controls.js'
import { tile } from './fitmedia.js'
import { shipImg, good, available } from './ui.js'
import { free } from './fitdata.js'
import { stars, regions, systemOf, portName } from './galaxy.js'
import { entries, plate, groupKey } from './batchcard.js'
import { details, hops } from './parceldata.js'

export const families = {
  hull: ['舰船', 'ship', '已组装的舰船需要换乘、修复并重新包装。保留实物装配和改装件请使用整装合同。'],
  high: ['高槽装备', 'tune', '已安装的装备须先卸回本港机库。配发件和旧式授权不计入可售库存。'],
  mid: ['中槽装备', 'shield', '按件交易，购买不要求使用技能。装配时还要核对技能、CPU 与能量栅格。'],
  shipSystem: ['舰载系统','battle','旗舰装备、稳芯器、反拦截器、拦截发射器、探针、范围震波器、指挥脉冲及专用补给。请在装配前核对舰型、槽位、技能、CPU 和电网。'],
  electronic: ['舰载电子战','battle','中槽设备。选择型号可查看攻击、推进和反制效果。对友方投射同样受交战保护限制。'],
  low: ['低槽装备', 'hull', '基础、衍生、高级和势力各型号分别报价。机库中的实物可以挂单。'],
  rig: ['改装件', 'settings', '只能交易尚未安装的改装件。拆除改装件会将其销毁。'],
  drone: ['无人机设备', 'drone', '无人机模块和补给包分开交割。配发与已占用的设备不能重复挂单。'],
  wing: ['无人机与舰载机','drone','机库中的整机可直接出售。先从无人机舱卸下并完成整备，才能再次挂牌。'],
  structure: ['太空建筑','habitat','可交易未部署的完整设施。部署和回收取决于地点、军团权限和锚定进度。'],
  service: ['建筑装备','equipment','安装前确认建筑槽位、算力和能量栅格，另备服务燃料。'],
  stationrig: ['建筑改装','blueprint','改装有尺寸与校准限制。已装配的改装拆卸时销毁。'],
  medicine: ['植入体与增效剂','skills','仅未使用的植入体和增效剂可出售，拔出植入体会导致损毁。'],
  colony: ['行星基础设施','planet','指挥中心需匹配行星环境。海关与吊港在轨道上工作。'],
  manual: ['进阶技能书','infoBook','技能书可交易，注入将消耗一本。学习和使用技能均由服务器核对。'],
  supplies: ['行星物资与燃料','cargo','行星产物需经过轨道出口再送到空间站，才能加入订单。'],
  rift: ['深空勘探','scan','八联探针、分析仪、深渊引线和探索产物。部分物资只由玩家供应。'],
  pack: ['补给包', 'hold', '只出售完整包装。备舱内有余量时可以将其封装。'],
  book: ['技能书', 'infoBook', '交易会消耗一本库存。注入后技能归角色所有，额外的实体书仍可交易。'],
  plate: ['蓝图原件', 'industry', '只有原封蓝图原件可挂单。使用过的原件和所有副本通过蓝图合同逐份出售。'],
  materials: [
    '原料及组件',
    'asteroid',
    '挂卖单时可选择随舰货舱或本港仓库。异地买入后，货物保留在卖方所在站。',
  ],
  goods: [
    '贸易货物',
    'cargo',
    '货舱或仓库中的可用实物可以挂单。此处库存只显示本港仓库，不含随舰或已占用的货物。',
  ],
}
export function directoryRows(s, d) {
  const memo = new Map((d.index || []).map((row) => [row.item, row]))
  const rows = []
  const add = (id, kind, name, sub, figure, target, more, retail, note = '无现货') => {
    const b = memo.get(id) || {}
    rows.push({
      id,
      kind,
      name,
      sub,
      figure,
      target,
      retail: (d.docked && retail) || 0,
      note: d.docked ? note : '进站查看',
      ask: b.ask || 0,
      bid: b.bid || 0,
      from: b.from,
      to: b.to,
      stock: b.stock || 0,
      mine: b.mine || 0,
      search: [name, sub, families[kind][0], more, retail ? 'NPC' : note].join(' ').toLowerCase(),
    })
  }
  for (const x of d.catalog) {
    const i = x.item
    add(
      2000 + x.key,
      x.kind,
      x.name,
      details(s, x),
      () =>
        x.kind === 'hull'
          ? shipImg(i)
          : x.kind === 'book'
            ? icon('infoBook', 24)
            : tile(x.kind === 'plate' ? i : 21 + i),
      { tab: 'parcel', parcelKey: x.key },
      x.kind === 'hull' ? s.catalog.hulls[i].code + ' 组装 飞船' : x.kind === 'plate' ? 'BPO 原封 蓝图' : '',
      x.dealer,
      x.kind === 'hull' ? '需制造或转售' : '无现货',
    )
  }
  s.catalog.hardware.forEach((g, i) => {
    if (!i || free(i)) return
    const family = ['high', 'mid', 'low', 'rig', 'drone'][g.position]
    const label = g.corp
      ? s.catalog.workshops[g.corp - 1].name + ' · 势力'
      : g.edition === 'two'
        ? '高级 II'
        : g.series
          ? '衍生'
          : ''
    add(
      1000 + i,
      family,
      g.name,
      [g.category, label].filter(Boolean).join(' · '),
      () => tile(i),
      { tab: 'parts', item: i },
      '装备 ' + (g.corp ? '忠诚点 LP' : ''),
      g.corp ? 0 : g.cost,
      g.corp ? '忠诚点兑换' : '需制造或转售',
    )
  })
  s.catalog.goods.forEach((g, i) => {
    if (!g.tradable) return
    add(
      i,
      ['消耗品', '民生'].includes(g.family) ? 'goods' : 'materials',
      g.name,
      g.family,
      () => good(i, g.name),
      { tab: 'book', item: i, ...(memo.get(i)?.stock ? { orderSource: 'vault' } : {}) },
      '货品 工业',
      d.retail?.[i]?.stock ? d.retail[i].ask : 0,
      d.retail?.[i]?.ask ? '已售罄' : '仅收购',
    )
  })
  for(const {a,cat,tags} of entries(s)){
    add(a.id,groupKey(a),a.name,cat,()=>plate(a,'',false),{tab:'supply',product:a.id},tags,a.field?0:a.price,'玩家供应')
  }
  return rows
}
const control = (act, txt, props, active) =>
  `<button data-do="parcel" type="button" data-act="${act}" ${data(props)} class="pq-btn ${active ? 'on' : ''}" aria-pressed="${!!active}">${txt}</button>`
const by = (v, field, title) =>
  control(
    'sort',
    title + (v.sortField === field ? (v.reverse ? ' ↓' : ' ↑') : ''),
    { field },
    v.sortField === field,
  )
function ranked(items, v) {
  const field = v.sortField
  if (!field) return items
  return items.sort((a, b) => {
    if (field === 'name') return (v.reverse ? -1 : 1) * a.name.localeCompare(b.name, 'zh-CN')
    if (!a[field] || !b[field]) return !a[field] - !b[field]
    return (a[field] - b[field]) * (v.reverse ? -1 : 1) || a.id - b.id
  })
}
export function allGoods(s, v, m) {
  const d = m.d
  if (v.saleGuide) return saleGuide(s, m)
  const key = v.family || 'all'
  const term = (v.skuQuery || '').trim().toLowerCase()
  const rows = directoryRows(s, d)
  const base = rows.filter(
    (o) =>
      (!term || o.search.includes(term)) &&
      (!v.inPort || o.stock) &&
      (!v.quoted || o.ask || o.bid) &&
      (!v.listed || o.mine),
  )
  const count = (id) => (id === 'all' ? base.length : base.filter((o) => o.kind === id).length)
  const visible = ranked(
    base.filter((o) => key === 'all' || o.kind === key),
    v,
  )
  const nav = Object.entries({ all: ['全部商品', 'market'], ...families })
    .map(([id, [title, logo]]) =>
      control('family', icon(logo, 16) + title + `<b>${count(id)}</b>`, { id }, id === key),
    )
    .join('')
  const quote = (cost, p) => {
    if (!cost) return '<span>—</span>'
    const distance = hops(m.port, p),
      way = p === m.port && d.docked ? '本港' : !distance ? '同星系' : distance + ' 跳'
    return `<span title="${esc(portName(p))}">${num(cost)}<small>${way}</small></span>`
  }
  const region = regions[stars[systemOf(m.port)].region].name
  const limit=100,pages=Math.max(1,Math.ceil(visible.length/limit))
  const page=Math.min(pages-1,Math.max(0,Number(v.skuPage)||0))
  const pager=pages>1?`<div class="pi-pages">${control('skuPage','上一页',{num:Math.max(0,page-1)},false)}<b>${page+1} / ${pages}</b>${control('skuPage','下一页',{num:Math.min(page+1,pages-1)},false)}</div>`:''
  const body = visible.slice(limit*page,limit*(page+1))
    .map((o) => {
      const img = o.figure().replace('<img ', '<img loading="lazy" ')
      const retail = o.retail ? num(o.retail) : `<em>${o.note}</em>`
      const data = `<span class="pq-art">${img}</span><span class="pi-name"><b>${esc(o.name)}</b><small>${esc(o.sub)}${o.mine ? '　·　委托 ' + o.mine : ''}</small><small class="pi-mobileprice">NPC　${retail}</small></span><span>${o.stock ? num(o.stock) : '—'}</span>${quote(o.ask, o.from)}${quote(o.bid, o.to)}<span class="pi-retail">${retail}</span>${icon('right', 13)}`
      return go('market', data, o.target, 'pi-row')
    })
    .join('')
  const caption =
    families[key]?.[2] ||
    '显示其他玩家在本星域的最优挂单，价格单位为 CR。库存含本港书库实物，不含随舰、装配和托管中的物品。'
  const choices = [
    ['inPort', '本港有库存'],
    ['quoted', '有玩家报价'],
    ['listed', '我已挂单'],
  ]
  const stockFilter = choices.map(([id, t]) => control('toggle', t, { id }, v[id])).join('')
  return `<div class="pq pq-all" data-key="exchange-all"><div class="pi-title">
 <div><b>${icon('market', 18)} 全部商品</b><small>${esc(region)}　·　${rows.length} 种标准商品</small></div>
 <div>${control('guide', '出售指南', {}, false)}${go('market', '整装合同', { tab: 'parcel', section: 'deeds' }, 'pq-btn')}${go('industry', '蓝图合同', { tab: 'press', listKind: 'offers' }, 'pq-btn')}${control('index', '返回行情', {}, false)}</div></div>
 <div class="pi-body"><aside>${nav}</aside><main>
 <div class="pi-filters"><div class="pq-search">${icon('search', 16)}<input type="search" aria-label="搜索全部商品" autocomplete="off" maxlength="50" placeholder="名称、类别、势力或型号" value="${esc(v.skuQuery || '')}" data-pq="skuQuery"></div>${stockFilter}</div>
 <div class="pi-row pi-sort">${by(v, 'name', '名称 · ' + visible.length)}${by(v, 'stock', '库存')}${by(v, 'ask', '玩家卖价')}${by(v, 'bid', '玩家收购')}${by(v, 'retail', 'NPC 现货')}</div>
 <div class="pi-results" data-total="${visible.length}" data-key="rows-${esc(key)}-${page}-${esc(term)}">${!d.index ? smallMessage('正在汇总星域订单…') : body || smallMessage('未找到符合条件的商品', control('unfilter', '清空筛选', {}, false))}</div>
 <div class="pi-foot ${pager?'with-pages':''}">${icon('info', 16)}<span>${caption}</span>${pager}</div></main></div></div>`
}
function smallMessage(txt, action = '') {
  return `<div class="pq-void">${txt} ${action}</div>`
}

// These are inventory shortcuts only. The corresponding trading desk checks
// the live location, quantity, ownership and individual transfer conditions.
function saleGuide(s, m) {
  const d = m.d
  const link = (title, target, page = 'market') => go(page, title, target, 'pq-btn')
  const toParcel = (key, title) => link(title, { tab: 'parcel', parcelKey: key })
  const ready = (d.index || []).filter((b) => b.stock > 0).length
  const held = s.catalog.goods.filter((g, i) => g.tradable && available(s, i) > 0).length
  const cards = [
    ['habitat','建筑、无人机与殖民物资','从机库里选择实物，在交割站挂牌。','部署中的建筑、装船的无人机和已插入的植入体无法出售。回收、整备或从货舱卸到本站后再挂牌。',link('星港物资',{tab:'supply'})+link('物资库存',{tab:'reserves'},'cargo')],
    [
      'ship',
      '舰船',
      '重新包装后挂单，保留装配用整装合同。',
      '换乘并维修后，在舰船市场选择对应型号。重新包装会退回可拆的实物装备并销毁改装件。合同可以保留装配与改装件，角色授权、涂装和备舱物资留给原主。新手配发的巡光者不可出售。',
      toParcel(1, '舰船市场') + link('整装合同', { tab: 'parcel', section: 'deeds' }),
    ],
    [
      'tune',
      '装备、无人机与改装件',
      '实体库存可以出售，配发件和授权不可出售。',
      '普通、高级、衍生与势力型号分开报价。已安装的普通实物要先卸回装备机库。安装过的改装件不能单独拆卖。未安装的改装件可以直接挂单。',
      link('装备机库', { tab: 'parts', section: 'assets' }, 'cargo') + link('装备市场', { tab: 'parts' }),
    ],
    [
      'industry',
      '蓝图',
      '只有原封原件可进入普通订单。',
      '已登记但从未用过的原件可以原封入库。使用、研究或复制后，即使效率仍为零，也要用蓝图合同。副本和无法核实使用记录的旧版蓝图同样走合同。',
      toParcel(177, '原封原件') + link('蓝图档案', { tab: 'press', listKind: 'own' }, 'industry'),
    ],
    [
      'infoBook',
      '技能书',
      '未注入的实体书可以挂单，学习进度随角色保留。',
      '本港书库与包装库存都可用于卖单。随舰的书先卸到空间站。已注入的书已消耗，出售多余书册不会改变技能等级。',
      toParcel(14, '技能书市场') + link('我的技能书', { tab: 'books' }, 'skills'),
    ],
    [
      'hold',
      '补给包',
      '按整包交割，已装填的部分不计入可售量。',
      '在备舱中凑齐对应规格后选择备舱打包，或直接转卖整包库存。购买补给包不检查装配，拆入备舱时才检查对应设备和容量。',
      toParcel(42, '补给包市场'),
    ],
    [
      'cargo',
      '原料、组件与贸易货物',
      '选择随舰货舱或本港仓库作为出售来源。',
      '选品后进入玩家订单，选择卖出并核对数量、单价及交割站。已冻结的货物、任务承运物和绑定的潮汐结晶不可重复挂牌。',
      link('玩家订单', { tab: 'book', side: 'sell' }) + link('仓库', { tab: 'vault' }, 'cargo'),
    ],
  ]
  const ship = vehicleSpec(s.catalog, s.brief.career.active || 0)
  const pending = d.catalog.flatMap((g) => {
    let n = d.sellable[g.key],
      reason = { book: '书库实物', hull: '可重新包装', plate: '可原封入库', pack: '备舱可封装' }[g.kind]
    if (!n || g.kind === 'book') return []
    return [toParcel(g.key, esc(g.name) + '　·　' + reason + ' × ' + num(n))]
  })
  const cargo = d.catalog
    .filter((g) => d.cargo[g.key])
    .map((g) => toParcel(g.key, esc(g.name) + '　·　随舰 × ' + num(d.cargo[g.key])))
  const rows = cards
    .map(
      ([logo, title, summary, desc, actions]) =>
        `<section><h3>${icon(logo, 17)}${title}</h3><b>${summary}</b><p>${desc}</p><div>${actions}</div></section>`,
    )
    .join('')
  return `<div class="pq pq-all" data-key="sell-guide">
 <div class="pi-title"><b>${icon('market', 17)} 出售指南</b><div>${control('guide', '返回全部商品', {}, true)}</div></div>
 <div class="pi-guide" data-key="eligibility">
 <div class="pi-scope"><div><b>${esc(portName(m.port))}</b><small>${d.docked ? '已停靠' : '停靠后可办理交易'}　·　${esc(ship.name)} 正在驾驶</small></div>
 <div>${control('stockOnly', d.index ? '本港库存 ' + num(ready) + ' 种' : '正在读取库存', {}, true)}
 ${link('随舰散货 ' + num(held) + ' 种', { tab: 'hold' }, 'cargo')}${link('我的委托', { tab: 'open' })}</div></div>
 ${pending.length || cargo.length ? `<div class="pi-pending"><b>可整理的资产</b>${pending.join('')}${cargo.join('')}</div>` : ''}
 <div class="pi-guide-grid">${rows}</div>
 <p>挂卖单会托管对应物品。未成交的部分在撤单或到期后返回原站，已成交的货款在市场提取。异地买入须到交割站提货。</p>
 </div></div>`
}
