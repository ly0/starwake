import { marketBanner,seal } from './loyaltydesk.js'
import { openTrial, previewDrive } from './fitmotion.js'
import { newBench } from './compareparts.js'
import { compareBody, compareAction, wireCompare } from './compareview.js'
// Ship components, station inventory and regional player listings.
// Viewing a quote, a variant or a simulation is always read-only.
import { icon, escapeHTML as esc, num } from './icons.js'
import { portName, herePort,portRegion } from './galaxy.js'
import { roman, items, clock, day, shipImg } from './ui.js'
import { data, recipeFor } from './controls.js'
import { tile, benefits, specimen, mountIcon, rackTints } from './fitmedia.js'
import { fmt, spend, missing, timeNumber, loadNumber } from './fitphysics.js'
import { labelOf, slots, free, actual, sizes } from './fitdata.js'
import { pips, queuedRanks } from './education.js'
import {
  warehouse,
  basket,
  trial,
  variant,
  selected,
  catalogRows,
  company,
  training,
  rarity,
  quote,
  relation,
  label,
  listingPrice,
  wallet,
  specialty,
} from './partsdata.js'

export { selected }
const lookup = (s, id) => s.catalog.hardware[id]
const control = (op, label, fields = {}, cls = '', why = '', hint = '') =>
  `<button type="button" data-do="pm${op}" ${data(fields)} class="pm-btn ${cls}" ${why ? 'disabled' : ''} ${hint || why ? 'title="' + esc(why || hint) + '"' : ''}>${label}</button>`
const msg = (txt, cls = '') => `<div class="pm-note ${cls}">${txt}</div>`
const tools = (...items) => `<div class="pm-actions">${items.join('')}</div>`
const heading = (name, right = '') => `<div class="pm-heading"><b>${name}</b><span>${right}</span></div>`
const fact = (name, value, tone = '') =>
  `<div class="pm-fact"><span>${name}</span><b class="${tone}">${value}</b></div>`
const cash = (n) => num(n) + ' CR'
const partTag = (g, id) => `<span class="pm-flag ${rarity(g)}">${variant(g, id)}</span>`
const positionName = (g) =>
  slots[g.position] + (g.mount === 'turret' ? ' · 炮台' : g.mount ? ' · 发射器' : '')
const doublet = (a, b, unit, reverse = false) => {
  const change = b - a
  if (!change) return `<strong>${fmt(b)} ${unit}</strong>`
  return `<small>${fmt(a)} →</small><strong class="${change > 0 !== reverse ? 'plus' : 'minus'}">${fmt(b)} ${unit}</strong>`
}
export function lotSize(v){
  const qty=Number(v.quantity??v.lotToList??v.lotToBuy??1)
  return Number.isInteger(qty)&&qty>=1&&qty<=10000?qty:0
}
function prepare(s, v) {
  if (v.customer === s.id) return
  const carry = !v.customer
  v.customer = s.id
  v.item = selected(s, v)
  const hangar = v.page === 'cargo'
  v.section = (carry && v.view) || (hangar ? 'assets' : 'data')
  v.basket = carry ? v.basket : null
  v.filter = hangar ? 'have' : 'all'
  v.fromJob = carry && Number.isInteger(v.lotToList) && v.lotToList >= 1 && v.lotToList <= 25
  v.fromPlan = carry && Number.isInteger(v.lotToBuy) && v.lotToBuy >= 1 && v.lotToBuy <= 25
  v.quantity = v.fromJob||v.fromPlan ? String(lotSize(v)) : '1'
  v.limit = null
  v.corp = (carry && v.issuer) || lookup(s, v.item).corp || 1
  v.rack = -1
  v.term = ''
  v.mobile = v.fromJob || v.fromPlan ? 'trade' : 'details'
  v.serial = 0
  v.explode = false
  v.preferred = undefined
  v.bench = carry && v.launchComparison ? newBench(s, v.item, v.seat, v.comparePattern) : null
  v.reveal = true
}
function list(s, v, box) {
  const focus = v.bench?.focus || v.item
  const rows = catalogRows(s, v.bench ? { ...v, rack: v.bench.group } : v, box)
  const filters = [
    ['all', '全部'],
    ['have', '持有'],
    ['named', '衍生'],
    ['two', '科技 II'],
    ['fleet', '势力'],
    ['ready', '可用'],
  ]
  const tabs = filters
    .map(([key, title]) => control('Filter', title, { key }, v.filter === key ? 'active' : ''))
    .join('')
  return `<aside class="pm-catalog" data-key="catalog">
  <div class="pm-search">${icon('search', 15)}<input id="pm-find" type="search" spellcheck="false" data-key="search-${v.serial}" value="${esc(v.term)}" aria-label="搜索装备、技能或公司" placeholder="装备、技能或公司" maxlength="64">${control('Clear', icon('repeat', 14), {}, 'plain', '', '重置筛选')}</div>
  <div class="pm-filter">${tabs}</div>
  <div class="pm-racks">${['全槽', ...slots].map((name, j) => control('Rack', j === 0 ? name : mountIcon(j - 1, 16), { rack: j - 1 }, v.rack === j - 1 ? 'active' : '', '', name)).join('')}</div>
  <div class="pm-listhead">${v.bench ? slots[v.bench.group] + ' · 点选或拖入比较' : v.filter === 'studio' ? s.catalog.workshops[v.corp - 1].name : '装备目录'}<span>报价 / CR　·　${rows.length} 项</span></div>
  <div class="pm-scroll pm-shelf" data-key="shelf">${
    rows
      .map((id) => {
        const g = lookup(s, id)
        const ready = missing(s, g)
        const n = box.stock[id] || 0,
          carrier = box.cargo[id] || 0
        const status = n
          ? '本港 ' + num(n)
          : carrier
            ? '随船 ' + num(carrier)
            : box.sum[id]
              ? '装配 ' + box.sum[id]
              : box.remote[id]
                ? '异地 ' + num(box.remote[id])
                : box.listed[id]
                  ? '挂单 ' + num(box.listed[id])
                  : ''
        const right = status || (g.corp ? g.lp + ' LP' : g.cost ? num(g.cost) : free(id) ? '配发' : '制造')
        return `<button type="button" ${v.bench ? 'draggable="true"' : ''} class="pm-part ${id === focus ? 'active' : ''}${v.bench?.ids.includes(id) ? ' compared' : ''}" data-do="pmSelect" data-id="${id}" data-key="part-${id}" aria-pressed="${id === focus}" title="${esc([g.name, label(s, g, id), training(s, g), positionName(g), status].filter(Boolean).join('\n'))}">
  <span class="pm-tile ${rarity(g)}">${tile(id)}</span>
  <span><b>${esc(g.name)}</b><small>${slots[g.position]}　${g.requires ? esc(s.catalog.skills[g.requires[0]].name) + ' <i class="' + (ready ? 'minus' : 'plus') + '">' + roman[g.requires[1]] + '</i>' : variant(g, id)}</small></span>
  <em class="${status ? 'plus' : g.corp ? 'loyal' : ''}">${right}</em></button>`
      })
      .join('') ||
    msg(
      v.filter === 'have'
        ? '没有符合条件的库存。选择「全部」查看可采购装备。'
        : '没有匹配的装备。可按槽位或所属公司查找。',
    )
  }
 </div></aside>`
}
function hero(s, v, box) {
  const id = v.item,
    g = lookup(s, id),
    r = s.brief.career.ranks
  const { cpu, pg } = spend(g, r)
  const skill = g.requires?.[0],
    rank = g.requires?.[1],
    need = missing(s, g),
    queued = need && queuedRanks(s)[skill] >= rank
  const skillText = training(s, g)
  const skillBtn = g.requires
    ? control(
        'Skill',
        icon('infoBook', 15) +
          `<span>${esc(skillText)}</span>${pips(s, skill, rank)}<em>${need ? (queued ? '已排队' : '规划训练') : '已满足'}</em>${icon('right', 12)}`,
        {},
        'pm-skill ' + (need ? 'missing' : ''),
        '',
        '查看技能和前置训练',
      )
    : '<div class="pm-skill neutral">' + icon('check', 15) + ' 无额外技能要求</div>'
  const top = g.corp ? company(s, g).name : !free(id) ? g.category : '初始配备'
  const effects = benefits(s, id, r)
  if (g.active) effects.push(fmt(loadNumber(g, actual(s), s)) + ' GJ / ' + fmt(timeNumber(g, 1)) + ' s')
  if (!g.cost && !free(id)) effects.push('工业台生产')
  if (g.position === 3) effects.push('拆卸时损毁')
  if (g.hulls) effects.push('适配 ' + g.hulls.map((h) => s.catalog.hulls[h].name).join('、'))
  const facts =
    g.position === 3
      ? [
          ['校准值', g.calibration],
          ['尺寸', sizes[g.size]],
        ]
      : g.position === 4
        ? [
            ['挂舱', '15 m³'],
            ['带宽', '15 Mbit/s'],
          ]
        : [
            ['CPU', fmt(cpu) + ' tf'],
            ['能量栅格', fmt(pg) + ' MW'],
          ]
  facts.push(['包装体积', g.volume + ' m³'])
  const theArt = `<div class="pm-art" data-key="art-${id}"><div class="pm-scale"></div>${specimen(id, v)}${control('Explode', icon(v.explode ? 'repeat' : 'tune', 14) + (v.explode ? '组装' : '拆解'), {}, 'pm-explode')}</div>`
  return `<header class="pm-hero">
 ${theArt}<div class="pm-meta">
 <div class="pm-crumb">${partTag(g, id)} ${mountIcon(g.position, 14)} ${positionName(g)}<span> / </span>${esc(top)}</div>
 <h2>${esc(g.name)}</h2>
 <div class="pm-properties" title="${esc(effects.join('\n'))}">${effects.map(esc).join('<i> · </i>') || '通用装备'}</div>
 <div class="pm-nums">${facts.map(([t, n]) => `<span><small>${t}</small><b>${n}</b></span>`).join('')}</div>
 ${skillBtn}
 </div></header>`
}
function alternatives(s, v, box) {
  const family = relation(s, v.item)
  const text = family.length > 1 ? '同系列 ' + family.length + ' 个型号' : '独立型号'
  const rows = family
    .map((id) => {
      const g = lookup(s, id)
      const price = g.corp ? g.lp + ' LP + ' + num(g.cost) : g.cost ? num(g.cost) : free(id) ? '配发' : '制造'
      const { cpu, pg } = spend(g, s.brief.career.ranks)
      const ready = !missing(s, g)
      const req = g.requires?.[1]
      return `<button type="button" class="pm-alt ${id === v.item ? 'active' : ''}" data-id="${id}" data-do="pmSelect" title="${esc([g.name, training(s, g), ...(benefits(s, id, s.brief.career.ranks) || []), label(s, g, id)].join('\n'))}">
   <span class="pm-item">${tile(id)}<span><b>${esc(g.name)}</b><small>${specialty(s, g, id) || variant(g, id)}</small></span></span>
   <span>${fmt(cpu)}</span><span>${fmt(pg)}</span><span class="${ready ? 'plus' : 'minus'}">${roman[req] || '—'}</span>
   <span class="${g.corp ? 'loyal' : 'gold'}">${price}</span></button>`
    })
    .join('')
  return (
    heading(text, control('Compare', icon('ruler', 14) + ' 属性比较', { key: 'open' }, 'small blue')) +
    `<div class="pm-compare"><div class="pm-alt legend"><span>名称与特性</span><span>tf</span><span>MW</span><span>技能</span><span>报价 / CR</span></div>${rows}</div>` +
    msg(
      '选择型号可核对所需技能、市场价格与装配效果。' +
        (family.length > 1
          ? '衍生型号各有侧重，势力型可向对应机构兑换，或从其他玩家处购得。'
          : '该型号暂无同系列衍生型。'),
    )
  )
}

function impact(s, v) {
  const id = v.item
  const effect = trial(s, id, v.preferred)
  if (effect.reason) return msg(esc(effect.reason), 'warning') + tools(control('Fit', '查看适配舰型'))
  const { before: a, after: b, plan, idx, previous, allowed } = effect
  const hull = s.catalog.hulls[plan.hull]
  const reasons = [...new Set(b.issues.map((q) => q.text))]
  const field = (name, x, y, unit, low = false) =>
    `<div class="pm-change"><span>${name}</span>${doublet(x, y, unit, low)}</div>`
  const slots = allowed.map((i) => control('Seat', labelOf(i), { i }, idx === i ? 'active' : '')).join('')
  const replacing =
    previous && previous !== id ? '替换 ' + lookup(s, previous).name : previous ? '已在此槽位' : '空槽试装'
  return (
    heading(hull.name + ' · ' + replacing, control('Fit', '打开装配模拟', {}, 'blue')) +
    `<div class="pm-seat">${slots}</div>
 ${s.brief.stats?.drive ? previewDrive(s.brief.stats.drive, b.drive, lookup(s, id).active === 'boost') : ''}
 <div class="pm-impact">${
   field('CPU 余量', a.cpu - a.usedCPU, b.cpu - b.usedCPU, 'tf') +
   field('栅格余量', a.pg - a.usedPG, b.pg - b.usedPG, 'MW') +
   field('静态质量', a.drive.mass / 1000, b.drive.mass / 1000, 't', true) +
   field('推进质量', a.drive.hotMass / 1000, b.drive.hotMass / 1000, 't', true) +
   field('对齐时间', a.align, b.align, 's', true) +
   field('推进峰值', a.drive.peak, b.drive.peak, 'm/s') +
   field('护盾', a.shield, b.shield, 'HP') +
   field('装甲', a.armor, b.armor, 'HP') +
   field('结构', a.frame, b.frame, 'HP') +
   field('信号半径', a.receiver.signature, b.receiver.signature, 'm', true) +
   field('锁定距离', a.receiver.range, b.receiver.range, 'km') +
   field('货舱', a.hold, b.hold, 'm³') +
   field('巡航速度', a.drive.cruise, b.drive.cruise, 'm/s') +
   (b.mine !== a.mine ? field('采集量', a.mine, b.mine, 'm³') : '') +
   (b.scan !== a.scan ? field('扫描', a.scan, b.scan, '×') : '')
 }
 </div>` +
    (reasons.length
      ? msg(reasons.map(esc).join('　·　'), 'warning')
      : msg('满足当前槽位、挂点、技能与装配资源要求。', 'good')) +
    msg(
      '装甲板会增加舰船质量，推进器运转时又会增加质量。对齐时间按静止至 75% 巡航速度计算。已包装的物品按体积占用货舱。',
    )
  )
}
function ledgerRow(s, v, box, row, mode, best) {
  const mine = mode === 'cancel'
  const id = row.item
  const remote = row.sector !== herePort(s)
  const quoteNow = quote(s, v, box, mode, row)
  const place = control('Map', esc(portName(row.sector)), { port: row.sector }, 'pm-place', '', '查看交割站')
  const side = row.side === 'sell' ? '出售' : '收购'
  const status = mine ? '撤单' : row.mine ? '本人' : best ? (mode === 'takeAsk' ? '买入' : '卖出') : '排队'
  const why = mine
    ? quoteNow.reason
    : row.mine
      ? '自己的订单'
      : !best
        ? '该站优先成交报价更优或时间更早的订单'
        : quoteNow.reason
  return `<div class="pm-bookrow" data-key="order-${row.id}">
  <div><b>${mine ? side + ' · ' + esc(lookup(s, id).name) : esc(row.name)}</b>${place}</div>
  <span>${num(row.units)} 件</span>
  <strong class="${row.side === 'sell' ? 'gold' : 'plus'}">${num(row.price)}<small> CR</small></strong>
  ${control('Order', status, { mode, trade: row.id }, 'small ' + (best ? 'blue' : ''), why || '', why || (remote ? '异地交割' : '本港交割'))}
  </div>`
}
function book(s, v, box, view) {
  const source = box.data?.item === v.item ? box.data : null
  if (!source) return msg('正在同步区域行情…')
  const g = lookup(s, v.item)
  const board = source.book || []
  const table = (side, title) => {
    const seen = new Set()
    const rows = board.filter((o) => o.side === side && (!v.localOnly || o.sector === herePort(s)))
    const lines = rows
      .map((row) => {
        const best = !row.mine && !seen.has(row.sector)
        if (best) seen.add(row.sector)
        return ledgerRow(s, v, box, row, side === 'sell' ? 'takeAsk' : 'takeBid', best)
      })
      .join('')
    const offer = side === 'sell'
    const price = offer ? g.cost : listingPrice(g)
    const official = !g.corp && price > 0 && !free(v.item)
    const officialRow = official
      ? `<div class="pm-bookrow npc"><div><b>${offer ? '本港装备供应处' : '本港回收处'}</b><small>${esc(portName(herePort(s)))}</small></div><span>常备</span><strong class="${offer ? 'gold' : 'plus'}">${num(price)}<small> CR</small></strong>${orderBtn(s, v, box, offer ? 'buy' : 'sell', offer ? '购买' : '卖出', 'small')}</div>`
      : ''
    return `<div class="pm-book">${heading(title, '数量　 /　 单价') + officialRow + lines}${!lines && !officialRow ? msg('暂无' + (offer ? '卖单' : '买单')) : ''}</div>`
  }
  const noRetail = free(v.item)
    ? msg('此为民用配备，可从装配台直接安装，无需购买。')
    : g.corp
      ? `<div class="pm-direct">${icon('flag', 17)}<div>${company(s, g).name}<small>${g.lp} LP + ${cash(g.cost)}</small></div>${control('Tab', '忠诚商店', { key: 'lp' }, 'loyal')}</div>`
      : !g.cost
        ? `<div class="pm-direct">${icon('industry', 17)}<div>工业制造<small>生产后交付至本港机库</small></div>${control('Craft', '制造蓝图')}</div>`
        : ''
  const head = `<div class="pm-line pm-scope"><b>${icon('map', 15)} ${esc(portRegion(herePort(s)))}星域</b>
 ${s.features?.industryPrints && s.catalog.pressPlans?.[v.item] ? control('Press',icon('industry',14)+' 制造蓝图',{id:v.item},'pm-blueprint') : ''}
 ${control('Scope', v.localOnly ? '只看本港' : '整个星域', {}, v.localOnly ? 'active' : '')}
 ${control('Refresh', icon('repeat', 14), {}, 'plain', '', '刷新报价')}</div>`
  return (
    head +
    noRetail +
    (free(v.item) ? '' : table('sell', '卖方报价') + table('buy', '买方报价') + tape(source.tape))
  )
}
function tape(rows) {
  const head = heading('本港成交记录', rows?.length ? '最近 ' + rows.length + ' 笔' : '')
  if (!rows?.length) return head + msg('尚无成交。成交后将显示单价和数量。')
  const lo = Math.min(...rows.map((r) => r.price)),
    hi = Math.max(...rows.map((r) => r.price))
  const maxQty = Math.max(...rows.map((r) => r.volume))
  const x = (i) => 12 + (376 * (i + 1)) / (rows.length + 1)
  const y = (p) => (hi === lo ? 29 : 49 - (39 * (p - lo)) / (hi - lo))
  const points = rows.map((r, i) => [x(i), y(r.price)].join(',')).join(' ')
  return (
    head +
    `<div class="pm-chart"><svg viewBox="0 0 400 80" preserveAspectRatio="none" role="img" aria-label="本港近期成交单价和数量">
 <path d="M0 10H400 M0 29H400 M0 49H400 M0 77H400" stroke="#6796ae33"/>
 ${rows.map((r, i) => `<path d="M${x(i)} 77v-${Math.max(1, (18 * r.volume) / maxQty)}" stroke="#4a92b699" stroke-width="${Math.min(18, 235 / rows.length)}"/>`).join('')}
 <polyline fill="none" stroke="#84d5e3" stroke-width="1.5" points="${points}"/>
 ${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.price)}" r="2.5" fill="#eac987"><title>${clock(r.at)} · ${num(r.volume)} 件　${cash(r.price)}</title></circle>`).join('')}
 </svg><small>低 ${num(lo)}　高 ${num(hi)}　最近 ${cash(rows.at(-1).price)}</small></div>`
  )
}
function loyalty(s, v, box) {
  const works = s.catalog.workshops
  const id = v.item
  const list = works
    .map((w, j) => {
      const n = wallet(s, j + 1)
      return `<button type="button" data-do="pmCorp" data-corp="${j + 1}" class="${j + 1 === v.corp ? 'active' : ''}" style="--accent:${w.color}">
   ${seal(j+1)}<span>${esc(w.name)}<b>${num(n)} LP</b></span></button>`
    })
    .join('')
  const offers = s.catalog.hardware
    .map((g, k) => {
      if (g.corp !== v.corp) return ''
      return `<button type="button" data-do="pmSelect" data-id="${k}" class="pm-offer ${k === id ? 'active' : ''}">${tile(k)}
   <span><b>${esc(g.name)}</b><small>${training(s, g)}</small></span>
   <span class="loyal">${g.lp} LP<small>${cash(g.cost)}</small></span>${icon('right', 14)}</button>`
    })
    .join('')
  const org = works[v.corp - 1]
  return (
    marketBanner(s,v,box) +
    heading('忠诚点余额', control('Mission', '前往委托板', {}, 'small')) +
    `<div class="pm-corps">${list}</div>` +
    heading(esc(org.name) + ' · 兑换目录', num(wallet(s, v.corp)) + ' LP') +
    offers +
    msg('完成该机构的星港委托可获得 160 LP，完成对应的航篇章节可获得 120 LP。各机构的余额分别累计。')
  )
}

function stores(s, v, box) {
  const k = v.item
  const total = box.cargo.reduce((m, n, i) => m + (n ? lookup(s, i).volume * n : 0), 0)
  const remote = (box.data?.assets || []).slice().sort((a, b) => (b.item === k) - (a.item === k))
  const here = herePort(s)
  const local = s.catalog.hardware
    .map((g, id) => {
      if (!id || (!box.stock[id] && !box.cargo[id])) return ''
      return `<button type="button" class="pm-stockrow ${id === k ? 'active' : ''}" data-do="pmSelect" data-id="${id}">
    <span class="pm-item">${tile(id)}<span><b>${esc(g.name)}</b><small>${g.volume} m³ / 件</small></span></span>
    <span>${num(box.stock[id])}</span><span>${num(box.cargo[id])}</span><span>${num((box.cargo[id] || 0) * g.volume)} m³</span></button>`
    })
    .join('')
  const installed = box.fitted
    .map((x) => {
      const h = s.catalog.hulls[x.hull]
      return `<div class="pm-loaded"><button type="button" data-do="pmSelect" data-id="${x.id}" class="pm-item ${x.id === k ? 'active' : ''}">${tile(x.id)}<span><b>${esc(lookup(s, x.id).name)}</b><small>${labelOf(x.slot)} · ${x.off ? '已停用' : x.paid ? '可卸入本港' : free(x.id) ? '初始配备' : x.slot >= 24 && x.slot < 27 ? '拆卸将损毁' : '已有授权'}</small></span></button>
   ${control('Hull', shipImg(x.hull) + esc(h.name), { hull: x.hull }, 'plain', '', '在装配台查看')}</div>`
    })
    .join('')
  const distant = remote
    .map(
      (
        r,
      ) => `<div class="pm-loaded"><button type="button" data-do="pmSelect" data-id="${r.item}" class="pm-item ${r.item === k ? 'active' : ''}">
 ${tile(r.item)}<span><b>${esc(lookup(s, r.item).name)} ×${num(r.units)}</b><small>${esc(portName(r.port))}</small></span></button>${control('Map', '查看航线', { port: r.port }, 'small')}</div>`,
    )
    .join('')
  return (
    heading('本港机库与货舱', '装备占用 ' + num(total) + ' m³') +
    (local
      ? `<div class="pm-stockrow legend"><span>型号</span><span>机库</span><span>随船</span><span>占用体积</span></div>` +
        local
      : msg(esc(portName(here)) + ' 的机库和随船货舱没有散装装备。')) +
    heading('异地库存', remote.length + ' 项') +
    (distant || msg('其他站点暂无储存的装备。')) +
    heading('已安装', box.fitted.length + ' 件') +
    (installed || msg('尚未启用独立装配槽位。'))
  )
}
function transactions(s, v, box) {
  const rows = box.data?.open || []
  const receipts = (box.data?.receipts || []).slice().reverse()
  const labels = {
    'dealer-ask': '采购',
    'dealer-bid': '回收',
    redeem: '兑换',
    fit: '装配采购',
    craft: '制造',
    buy: '买入',
    sell: '卖出',
    'cancel-buy': '撤买单',
    'cancel-sell': '撤卖单',
    'expired-sell': '卖单到期',
    'expired-buy': '买单到期',
  }
  const log = receipts
    .map((r) => {
      const g = lookup(s, r.item)
      const amount = r.units * r.price
      const value = r.side === 'buy' ? -amount : r.amount
      const sub =
        r.side === 'redeem'
          ? num(g.lp * r.units) + ' LP'
          : r.side === 'buy' && r.amount
            ? '退差 ' + cash(r.amount)
            : portName(r.sector)
      return `<button type="button" class="pm-ledger" data-do="pmSelect" data-id="${r.item}"><span>${day(r.at)}<small>${clock(r.at)}</small></span>
   <b>${esc(labels[r.side] || '交割')}</b><span>${esc(g.name)} ×${num(r.units)}<small>${esc(sub)}</small></span>
   <strong class="${value > 0 ? 'plus' : value < 0 ? 'gold' : ''}">${value ? (value > 0 ? '+' : '') + cash(value) : '—'}</strong></button>`
    })
    .join('')
  return (
    heading('我的装备订单', rows.length + ' 笔') +
    (rows.map((row) => ledgerRow(s, v, box, row, 'cancel', false)).join('') ||
      msg('没有未成交的装备委托。')) +
    heading('成交与交付', control('Wallet', '钱包流水', {}, 'small')) +
    (log || msg('采购、制造、装配和订单交割后，凭据会出现在这里。'))
  )
}
function supplyDesk(s, v, box) {
  const b = basket(s, v, box)
  const dest = b?.offer
  const here = herePort(s)
  const quotes = (b?.offers || [])
    .map((q) => {
      const current = q.port === dest?.port
      const home = q.port === here
      const availability =
        q.blocked || (q.missing ? '缺 ' + q.missing + ' 件' : q.count || q.stored ? '可备齐' : '已备齐')
      return `<button type="button" class="pm-destination ${current ? 'active' : ''}" data-do="pmDelivery" data-port="${q.port}" aria-pressed="${current}">
    <b>${icon(home ? 'dock' : 'station', 15)}${esc(portName(q.port))}</b>
    <span class="pm-summary"><span class="${q.blocked || q.missing ? 'minus' : 'plus'}">${home ? '本港' : '异地'} · ${availability}</span><strong>${q.count ? cash(q.total) : q.stored ? '提货' : q.missing ? '—' : '无须采购'}</strong></span>
    ${q.peer || q.stored ? `<small>${[q.peer ? '玩家卖单 ' + q.peer + ' 件' : '', q.stored ? '已有库存 ' + q.stored + ' 件' : ''].filter(Boolean).join('　')}</small>` : ''}
   </button>`
    })
    .join('')
  return `<aside class="pm-terminal pm-scroll pm-supply" data-key="supply">
  ${heading('选择交割站', control('Refresh', icon('repeat', 14), {}, 'plain', '', '刷新全部报价'))}
  <div class="pm-depots">${quotes || msg('正在获取报价…')}</div>
  ${heading('清单结算', dest && dest.port !== here ? control('Map', '查看航线', { port: dest.port }, 'small') : '本星系')}
  <div class="pm-pad">
    ${dest ? fact('玩家卖单', num(dest.peer) + ' 件', 'plus') + fact('供应处', num(dest.count - dest.peer) + ' 件') + fact('本次采购', cash(dest.total), 'gold') + fact('钱包余额', cash(s.self.credits)) + fact('结算后余额', cash(s.self.credits - dest.total), dest.total > s.self.credits ? 'minus' : 'plus') : ''}
  </div>
  ${msg('按价格从低到高采购，同价优先较早的玩家卖单。不会花费忠诚点。')}
  ${tools(control('Tab', '查看单件行情', { key: 'data' }), control('Back', '返回装配'))}
 </aside>`
}

function supplySheet(s, v, box, b) {
  const offer = b.offer
  const title = heading(
    s.catalog.hulls[b.plan.hull].name + ' · 采购清单',
    control('Back', '返回装配', {}, 'small'),
  )
  if (!offer) return title + msg('正在核对机库、已装配部件和本星系报价…')
  const remote = offer.port !== herePort(s)
  const node = `<div class="pm-arrival ${remote ? 'distant' : ''}">${icon(remote ? 'map' : 'dock', 16)}<span>${remote ? '异地提货' : '本港交割'}　<b>${esc(portName(offer.port))}</b></span>${remote ? control('Map', '航线', { port: offer.port }, 'small') : ''}</div>`
  const trouble = quote(s, v, box, 'bulk').reason
  const foot = `<div class="pm-cartfoot"><span>${offer.count ? '采购 ' + offer.count + ' 件' : offer.missing ? '缺 ' + offer.missing + ' 件' : remote ? '已备货' : '已备齐'}</span>
   <b>${cash(offer.total)}</b>${offer.count ? orderBtn(s, v, box, 'bulk', offer.missing ? '只买现货' : '确认采购', 'blue') : remote ? control('Map', '前往提货', { port: offer.port }, 'blue') : offer.missing ? control('Tab', '查看市场', { key: 'data' }) : control('Back', '返回装配', {}, 'blue')}</div>`
  const table = b.rows
    .slice()
    .sort((a, b) => Number(b.n > 0) - Number(a.n > 0))
    .map((r) => {
      const line = b.map.get(r.id)
      const g = lookup(s, r.id)
      const source = !r.n
        ? '装配、机库或授权'
        : [
            line.stored ? '该站已有 ×' + line.stored : '',
            line.peer ? '玩家 ×' + line.peer : '',
            line.local ? '供应处 ×' + line.local : '',
            r.n > line.stored + line.peer + line.local
              ? '缺货 ×' + (r.n - line.stored - line.peer - line.local)
              : '',
          ]
            .filter(Boolean)
            .join(' · ')
      const unresolved = !!(line && line.need > line.peer + line.local + line.stored)
      const unit = line?.min
        ? '单价 ' + num(line.min) + (line.max !== line.min ? ' – ' + num(line.max) : '') + ' CR'
        : ''
      const amount = line?.amount ? num(line.amount) : unresolved ? '缺货' : line?.stored ? '提货' : '已有'
      return `<button type="button" data-do="pmSelect" class="pm-cartrow pm-multiline ${r.id === v.item ? 'active' : ''}" data-id="${r.id}" title="${esc([g.name, source, unit].filter(Boolean).join('\n'))}">
    <span class="pm-item">${tile(r.id)}<span><b>${esc(g.name)}</b><small class="${unresolved ? 'minus' : ''}">${source}</small></span></span>
    <span>${r.avail}</span><span>${r.count}</span>
    <span class="${unresolved ? 'minus' : r.n ? 'gold' : 'plus'}">${amount}</span>
    </button>`
    })
    .join('')
  return (
    title +
    node +
    `<div class="pm-cartrow legend"><span>型号与来源</span><span>可用</span><span>需求</span><span>小计 / CR</span></div>` +
    table +
    foot +
    (trouble && offer.count ? msg(esc(trouble), 'warning') : '') +
    (remote ? msg('装备留在交割站，提货后运回本港才能用于此处装配。', 'warning') : '') +
    (offer.missing
      ? msg('仍缺 ' + offer.missing + ' 件，可选择该型号查看市场、制造或忠诚商店。', 'warning')
      : '') +
    msg('已计入本港机库、可复用的已装配部件和已有授权。未装船的异地库存留在原站。')
  )
}

function cart(s, v, box) {
  const b = basket(s, v, box)
  if (!b) return msg('没有装配清单。')
  if (s.features?.stationQuotes && s.self.docked) return supplySheet(s, v, box, b)
  const pending = b.q.locked.length
  return (
    heading(s.catalog.hulls[b.plan.hull].name + ' · 装配采购清单', control('Back', '返回装配', {}, 'small')) +
    `<div class="pm-cartrow legend"><span>型号</span><span>可用</span><span>需求</span><span>缺件小计</span></div>` +
    b.rows
      .map((row) => {
        const { id, n, count, avail } = row
        const g = lookup(s, id)
        return `<button type="button" class="pm-cartrow ${id === v.item ? 'active' : ''}" data-id="${id}" data-do="pmSelect"><span class="pm-item">${tile(id)}<b>${esc(g.name)}</b></span>
   <span>${avail}</span><span>${count}</span><span class="${n ? 'gold' : 'plus'}">${!n ? '已有' : row.locked ? (g.corp ? '兑换 / 挂单' : '制造 / 挂单') : cash(n * g.cost)}</span></button>`
      })
      .join('') +
    `<div class="pm-cartfoot">普通装备　<b>${cash(b.total)}</b>${b.total ? orderBtn(s, v, box, 'bulk', '买齐普通件', 'blue') : '已备齐'}</div>` +
    msg(
      pending
        ? '还有 ' + pending + ' 种装备需另行取得，可逐项查看市场或兑换。'
        : '采购按本港供应处单价结算，已装配、授权或在本港机库的装备不会重复购买。',
    )
  )
}
function orderBtn(s, v, box, mode, title, cls = '') {
  const q = quote(s, v, box, mode)
  return control('Order', title || q.action, { mode }, cls, q.reason || '')
}
function matchedBatch(s,v,box,qty){
  if(!s.features?.industryPrints || !s.self.docked || !qty || free(v.item))return ''
  const quoteNow=box.data?.counter
  const row=quoteNow?.rows?.[0]
  if(!row||row.item!==v.item||row.need!==qty)return ''
  if(!row.peer && !v.fromPlan)return ''
  const q=quote(s,v,box,'counter')
  const info=[row.peer?'玩家 '+num(row.peer)+' 件':'',row.local?'供应处 '+num(row.local)+' 件':''].filter(Boolean).join(' · ')
  return `<div class="pm-match">
    ${fact('本港成品 × '+num(qty),quoteNow.missing?'缺 '+num(quoteNow.missing)+' 件':cash(quoteNow.total),'gold')}
    ${info?`<small>${info}</small>`:''}
    ${q.reason?msg(esc(q.reason),'warning'):tools(orderBtn(s,v,box,'counter','按本港低价买入','blue'))}
  </div>`
}
function orderPanel(s, v, box) {
  const id = v.item,
    g = lookup(s, id),
    issuer = company(s, g)
  const n = Number(v.quantity)
  const regular = !!g.cost && !g.corp
  const cant = free(id)
  const prime = g.corp ? 'redeem' : 'buy'
  const q = quote(s, v, box, prime)
  const valid = Number.isInteger(n) && n >= 1 && n <= 10000
  const local = box.stock[id] || 0,
    aboard = box.cargo[id] || 0,
    parts = box.sum[id] || 0
  const qty = valid ? n : 0
  const capacity = s.self.capacity
  const filled = items(s.self)
  const reason = !s.self.docked
    ? '停靠后可交易与转运'
    : !valid
      ? '请输入 1 至 10,000 件'
      : !box.aligned
        ? '正在同步库存'
        : g.cost
          ? q.reason
          : ''
  const credits = box.data?.clearing || 0
  const bid = quote(s, v, box, 'bid')
  const ask = quote(s, v, box, 'ask')
  const unit = Number(v.limit ?? (g.cost || 10000))
  const volume = qty * g.volume
  return `<aside class="pm-terminal pm-scroll" data-key="terminal">
  <div class="pm-trade-name">${tile(id)}<div><b>${esc(g.name)}</b><small>${esc(training(s, g))}　·　${g.volume} m³ / 件</small></div></div>
  ${heading('本港交割', control('Refresh', icon('repeat', 14), {}, 'plain', '', '刷新市场'))}
  <div class="pm-pad">
    <div class="pm-port">${icon('dock', 16)}<b title="${esc(portName(herePort(s)))}">${esc(portName(herePort(s)))}</b></div>
    <div class="pm-qty"><label for="pm-count">交易数量</label><div>${control('Step', '−', { dir: -1 }, 'plain', n <= 1 ? '最少一件' : '')}<input type="number" id="pm-count" min="1" max="10000" step="1" inputmode="numeric" value="${esc(v.quantity)}" data-key="n-${v.quantityKey || 0}">${control('Step', '＋', { dir: 1 }, 'plain', n >= 10000 ? '已达上限' : '')}</div></div>
    ${matchedBatch(s,v,box,qty)}
    ${g.corp ? fact(issuer.name, num(wallet(s, g.corp)) + ' LP', 'loyal') : ''}
    ${fact(issuer ? '兑换单价' : '供应单价', label(s, g, id), 'gold')}
    ${
      !cant && g.cost
        ? `<div class="pm-total"><span>合计</span><b>${g.corp ? num(g.lp * qty) + ' LP + ' : ''}${cash(qty * g.cost)}</b></div>` +
          tools(
            orderBtn(s, v, box, prime, g.corp ? '兑换装备' : '购买装备', 'blue'),
            regular ? orderBtn(s, v, box, 'sell', '回收', 'quiet') : '',
          )
        : cant
          ? msg('此型号可在装配台直接取用。')
          : tools(control('Craft', '工业蓝图', {}, 'blue'))
    }
    ${reason ? msg(esc(reason), 'warning') : ''}
    ${regular && local ? fact('回收单价', cash(listingPrice(g))) : ''}
    ${tools(control('Fit', icon('ship', 15) + ' 装配模拟'), g.requires ? control('Skill', icon('skills', 14) + ' 技能要求') : '')}
  </div>
  ${heading('装备库存', control('Tab', '查看全部', { key: 'assets' }, 'small'))}
  <div class="pm-pad">
    <div class="pm-counters">${[
      ['机库', local],
      ['货舱', aboard],
      ['已装', parts],
      ['异地', box.remote[id] || 0],
    ]
      .map(([t, q]) => `<span>${t}<b class="${q ? 'plus' : ''}">${num(q)}</b></span>`)
      .join('')}</div>
    ${fact('货舱剩余', num(capacity - filled) + ' / ' + num(capacity) + ' m³')}
    <div class="pm-hold"><span style="width:${(100 * filled) / capacity}%"></span><i class="${volume > capacity - filled ? 'full' : ''}" style="width:${local >= qty ? Math.min(100, (100 * volume) / capacity) : 0}%"></i></div>
    ${!cant ? tools(orderBtn(s, v, box, 'pack', '装船'), orderBtn(s, v, box, 'unpack', '存入机库')) : ''}
    ${!cant && volume > capacity - filled && local >= qty ? msg('装船还差 ' + num(volume - (capacity - filled)) + ' m³', 'warning') : ''}
  </div>
  ${
    !cant
      ? heading('玩家限价单', '72 小时') +
        `<div class="pm-pad">
   <label class="pm-qty" for="pm-limit">单价 / CR<input type="number" id="pm-limit" data-key="p-${id}" min="1" max="1000000" step="1" inputmode="numeric" value="${esc(v.limit ?? (g.cost || 10000))}"></label>
   ${fact('委托总额', Number.isInteger(unit) && unit >= 1 && unit <= 1000000 && valid ? cash(unit * n) : '请核对单价')}
   ${tools(orderBtn(s, v, box, 'bid', '挂买单'), orderBtn(s, v, box, 'ask', '挂卖单'))}
   ${s.self.docked && bid.reason && ask.reason ? msg(esc(bid.reason), 'warning') : ''}
  </div>`
      : ''
  }
  <div class="pm-clear">${fact('交易所待清算', cash(credits), 'plus')}${control('Settle', '提取', {}, 'small', !credits || !s.self.docked ? '请在港内提取待清算款' : '')}</div>
  </aside>`
}

const content = {
  data: book,
  compare: alternatives,
  trial: impact,
  assets: stores,
  lp: loyalty,
  history: transactions,
  basket: cart,
}
const tabs = {
  data: '市场数据',
  compare: '衍生型',
  trial: '装配效果',
  assets: '库存',
  lp: '忠诚商店',
  history: '我的订单',
}
const panes = { catalog: '装备目录', details: '装备详情', trade: '购买与转运' }
export function render(s, v) {
  prepare(s, v)
  const box = warehouse(s, v)
  const current = lookup(s, v.item)
  if (v.bench) {
    const swap = v.mobile === 'catalog'
    return `<div class="parts-market mc-mode" data-mode="${v.mobile}" data-key="bench-main" style="--rack:${rackTints[v.bench.group]}">
      <div class="pm-mobile">${control('Pane', '添加型号', { key: 'catalog' }, swap ? 'active' : '')}${control('Pane', '比较 ' + v.bench.ids.length + ' 项', { key: 'details' }, swap ? '' : 'active')}${control('Compare', '市场详情', { key:'market' })}</div>
      ${list(s,v,box)}
      ${compareBody(s,v,box)}
    </div>`
  }
  const options = v.basket ? { basket: '采购清单', ...tabs } : tabs
  if (!(v.section in options)) v.section = 'data'
  const grouped = v.section === 'basket' && s.features?.stationQuotes && s.self.docked
  const small = Object.entries(grouped ? { ...panes, trade: '交割站报价' } : panes)
    .map(([key, name]) => control('Pane', name, { key }, v.mobile === key ? 'active' : ''))
    .join('')
  const sub = Object.entries(options)
    .map(([key, name]) =>
      control(
        'Tab',
        name + (key === 'history' && box.data?.open?.length ? ' ' + box.data.open.length : ''),
        { key },
        v.section === key ? 'active' : '',
      ),
    )
    .join('')
  return `<div class="parts-market" data-mode="${v.mobile}" data-key="pm-main" style="--rack:${rackTints[current.position]};--brand:${company(s, current)?.color || rackTints[current.position]}">
 <div class="pm-mobile">${small}</div>
 ${list(s, v, box)}
 <main class="pm-center">
 ${hero(s, v, box)}
 <div class="pm-tabs" role="navigation" aria-label="装备信息">${sub}</div>
 <section class="pm-scroll pm-body" data-key="page-${v.section}">${content[v.section](s, v, box)}</section>
 <div class="pm-bottom">${grouped ? control('Back', '返回装配') + control('Pane', '比较交割站', { key: 'trade' }, 'blue') : control('Fit', '模拟装配') + control('Pane', '购买与转运', { key: 'trade' }, 'blue')}</div>
 </main>
 ${grouped ? supplyDesk(s, v, box) : orderPanel(s, v, box)}
 </div>`
}
function choose(ctx, id, keep = false, seat) {
  const { v, s, update } = ctx
  const g = lookup(s, id)
  if (!g || !id) return
  v.preferred = seat
  v.explode = false
  v.mobile = 'details'
  v.fromPlan = false
  v.limit = null
  v.reveal = true
  if (v.section === 'lp') {
    if (g.corp) v.corp = g.corp
    else v.section = 'data'
  }
  if (!keep && v.section === 'history') v.section = 'data'
  if (v.filter === 'studio' && g.corp !== v.corp) v.filter = 'all'
  update({ item: id })
}
// Use text labels from the same quote that is being confirmed. Never
// repaint an open invoice from a later market snapshot.
function purchaseSheet(s, v, box, q) {
  const packet = q.packet
  const sheet = document.createElement('section')
  sheet.className = 'pm-slip'
  const row = (id, line, total) =>
    `<div class="pm-purchase">${tile(id)}<span><b>${esc(lookup(s, id).name)}</b><small>${esc(line)}</small></span><strong>${esc(total)}</strong></div>`
  let contents = ''
  if (packet.mode === 'source') {
    const order = basket(s, v, box).offer
    const remote = order.port !== herePort(s)
    contents += `<div class="pm-arrival ${remote ? 'distant' : ''}">${icon(remote ? 'map' : 'dock', 16)}<span>交割站　<b>${esc(portName(order.port))}</b></span></div>`
    if (remote) contents += msg('异地交割，装备留在该站，需自行提货。', 'warning')
    for (const a of order.rows) {
      if (!a.amount) continue
      const source = [a.peer ? '玩家 ×' + a.peer : '', a.local ? '供应处 ×' + a.local : '']
        .filter(Boolean)
        .join('、')
      contents += row(a.item, source, cash(a.amount))
    }
    if (order.missing) contents += msg('尚缺 ' + order.missing + ' 件，仅结算以上现货。', 'warning')
    contents += msg('保留当前装配。若报价或库存变化，整单取消。')
  } else if (packet.item) {
    const text = q.body
      .split('\n')
      .slice(1)
      .filter((t) => !t.startsWith('支付　') && !t.startsWith('收入　'))
    contents += row(packet.item, training(s, lookup(s, packet.item)), '× ' + num(packet.value))
    contents += text
      .map((t) => msg(esc(t), t.includes('异地订单') || t.includes('仍需') ? 'warning' : ''))
      .join('')
  } else return q.body
  const sum = q.cost || q.receive
  const cashIn = q.receive ? '收入' : packet.mode === 'bid' ? '托管' : '支付'
  const due = packet.mode === 'redeem' ? num(packet.slot) + ' LP + ' : ''
  sheet.innerHTML = `<div class="pm-slip-lines" tabindex="0">${contents}</div>${sum ? `<div class="pm-slip-total"><span>${cashIn}</span><strong>${due}${cash(sum)}</strong></div>` : ''}`
  return sheet
}
function ask(ctx, mode, trade) {
  const { s, v, commit, confirm, toast, need } = ctx
  const box = warehouse(s, v)
  const row = trade
    ? (mode === 'cancel' ? box.data?.open : box.data?.book)?.find((o) => o.id === trade)
    : null
  const q = quote(s, v, box, mode, row)
  if (q.reason) {
    need()
    return toast(q.reason, false)
  }
  const { packet } = q
  confirm(
    q.action + '确认',
    purchaseSheet(s, v, box, q),
    () => {
      if (
        v.customer !== s.id ||
        (packet.mode === 'source' && packet.note !== basket(s, v, warehouse(s, v))?.offer?.key) ||
        (packet.mode === 'counter' && packet.note !== warehouse(s,v).data?.counter?.key) ||
        packet.origin !== herePort(s) + 1 ||
        packet.ref !== (s.brief.career.equipment?.order || 0) + 1
      ) {
        need()
        return toast('报价已变化，请重新确认', false)
      }
      commit(packet)
      s.request()
    },
    q.action,
  )
}
export function action(op, d, ctx) {
  const { s, v, open, refresh, need, commit } = ctx
  const id = v.item,
    g = lookup(s, id)
  switch (op) {
    case 'pmCompare':
      return compareAction(ctx, d, (item, section, seat) => {
        v.bench = null
        v.section = section
        if (section === 'lp') v.corp = lookup(s, item).corp || v.corp
        return choose(ctx, item, true, seat)
      })
    case 'pmSelect':
      if (v.bench) return compareAction(ctx, { key: 'add', option: d.id })
      return choose(ctx, +d.id)
    case 'pmDelivery':
      v.delivery = +d.port
      v.mobile = 'details'
      break
    case 'pmBack':
      return document.querySelector('#window [data-do="back"]')?.click()
    case 'pmRefresh':
      return need()
    case 'pmPane':
      v.mobile = d.key
      break
    case 'pmFilter':
      v.filter = d.key
      v.reveal = true
      break
    case 'pmRack':
      v.rack = +d.rack
      v.reveal = true
      break
    case 'pmClear':
      v.term = ''
      v.rack = -1
      v.filter = 'all'
      v.serial++
      v.reveal = true
      break
    case 'pmTrial': {
      const a = trial(s, id, v.preferred)
      if (a.plan) return openTrial(s, a.plan, a.after, g.name, d.scenario)
      return
    }
    case 'pmSeat':
      v.preferred = +d.i
      break
    case 'pmTab':
      v.section = d.key
      v.mobile = 'details'
      v.reveal = true
      if (v.section === 'lp' && !g.corp) {
        const first = s.catalog.hardware.findIndex((a) => a.corp === v.corp)
        if (first > 0) return choose(ctx, first, true)
      }
      need()
      break
    case 'pmCorp': {
      v.corp = +d.corp
      v.rack = -1
      v.filter = 'studio'
      v.term = ''
      v.serial++
      return choose(
        ctx,
        s.catalog.hardware.findIndex((a) => a.corp === v.corp),
        true,
      )
    }
    case 'pmExplode':
      v.explode = !v.explode
      break
    case 'pmScope':
      v.localOnly = !v.localOnly
      break
    case 'pmStep':
      v.quantity = String(Math.min(10000, Math.max(1, Math.trunc(Number(v.quantity) || 0) + Number(d.dir))))
      v.quantityKey = (v.quantityKey || 0) + 1
      if(s.features?.industryPrints)need()
      break
    case 'pmSettle':
      commit({ op: 'settle' })
      s.request()
      return
    case 'pmOrder':
      return ask(ctx, d.mode, +d.trade)
    case 'pmMap':
      return open('map', { item: +d.port, berth: true })
    case 'pmHull':
      return open('ship', { tab: 'outfit', item: +d.hull })
    case 'pmWallet':
      return open('wallet', { tab: 'ledger' })
    case 'pmFit': {
      const a = trial(s, id, v.preferred)
      if (a.reason) return open('ship', { tab: 'outfit', equipment: id })
      return open('ship', { tab: 'outfit', pattern: a.code, fromControls: true, focusSlot: a.idx })
    }
    case 'pmCraft': {
      const recipe = recipeFor(s, 'module', id)
      if (recipe >= 0) return open('industry', { item: recipe, tab: 'design' })
      return
    }
    case 'pmMission': {
      const issuer = s.catalog.workshops[v.corp - 1].name
      const idx = s.brief.offers.findIndex((o) => s.catalog.agents[o.agent].network === issuer)
      return open('tasks', { tab: 'offers', item: Math.max(0, idx) })
    }
    case 'pmPress': return open('industry',{tab:'press',part:v.item})
    case 'pmSkill': {
      const [skill, rank] = g.requires || []
      if (skill == null) return
      if (!missing(s, g)) return open('skills', { tab: 'ranks', item: skill })
      return open('skills', {
        tab: 'plans',
        item: skill,
        goals: [{ skill, rank }],
        planName: g.name + ' · 要求',
      })
    }
    default:
      return
  }
  refresh()
}
export function input(el, { v, refresh, s, need }, event) {
  if (event !== 'input') return
  if (el.id === 'pm-find') {
    v.term = el.value
    v.reveal = true
  } else if (el.id === 'pm-count') {
    v.quantity = el.value
    if(s.features?.industryPrints&&lotSize(v)>0)need()
  } else if (el.id === 'pm-limit') v.limit = el.value
  else return
  refresh()
}
export function after(ctx) {
  const { v } = ctx
  const root = document.querySelector('#content .parts-market')
  if (!root) return
  if (v.bench) wireCompare(root, ctx)
  if (v.fromJob && root.querySelector('#pm-limit')) {
    v.fromJob = false
    root.querySelector('#pm-limit').scrollIntoView({block:'center',inline:'nearest'})
  }
  const line = root.querySelector('.pm-tabs')
  const tab = line?.querySelector('.active')
  if (
    tab &&
    (tab.offsetLeft < line.scrollLeft ||
      tab.offsetLeft + tab.offsetWidth > line.scrollLeft + line.clientWidth)
  )
    line.scrollLeft = tab.offsetLeft + (tab.offsetWidth - line.clientWidth) / 2
  if (!v.reveal) return
  const shelf = root.querySelector('.pm-shelf')
  const sel = shelf.querySelector('.active')
  if (
    sel &&
    (sel.offsetTop < shelf.scrollTop ||
      sel.offsetTop + sel.offsetHeight > shelf.scrollTop + shelf.clientHeight)
  )
    shelf.scrollTop = sel.offsetTop - (shelf.clientHeight - sel.offsetHeight) / 2
  if (!sel) shelf.scrollTop = 0
  v.reveal = false
}
