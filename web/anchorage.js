// Read-only, signed-in corporation survey. Each reason, stock location,
// delivery price and delay comes from the workshop on the current grid.
import {
  credit,
  cubic,
  empty,
  esc,
  field,
  form,
  go,
  quote,
  portName,
  stamp,
  input,
  item,
  learn,
  note,
  num,
  number,
  option,
  pads,
  pair,
  stars,
  tab,
  title,
  when,
} from './chartkit.js'
import { longitude } from './solarcourt.js'
import { plate, preflight } from './batchcard.js'
import { hangarName, hasDock, sizeName } from './berthspec.js'
import { outerDigits, seaName } from './reach.js'
import { portRegion } from './galaxy.js'
import { hops } from './parceldata.js'

const kinds = {
  haven: '城塞',
  works: '工程坞',
  foundry: '精炼厂',
  moon: '控制塔',
  frontier: '主权设施',
  relay: '航路与月井',
  orbit: '行星轨道',
}
const duties = {
  haven: '为舰船停靠、整备和资产寄存提供泊位。确认核心与服务模块后再开放来访。',
  works: '用于舰船交付和制造。承接旗舰订单前，核对成品能否返泊。',
  foundry: '按卫星安排开采、破碎与提炼。与自动月井共用卫星开采位。',
  tower: '为防御、储存和生产设施供能。一颗卫星可部署一座控制塔。',
  hub: '锚定在主星周围，每个星系限一座。无主零安需联盟投放，完成锚定后仍属中立。各联盟可锁定接管，胜方负责升级与资源调配。',
  claim: '标示主权归属。每个星系仅一座标志塔。',
  passage: '在两个不同星系配对后开通运输通道。每个星系仅一座跃桥。',
  beacon: '一座固定引导塔。中枢导航网供能后可开启内置信标，向获授权驾驶员提供跳跃目标。',
  barrier: '每星系可建三座，仅一座可开机。反跃迁网供能，预热五分钟后阻断新普通信标并关闭固定引导塔。',
  derrick: '自动收集月矿。与精炼厂共用开采位，需补给燃料与气体。',
  anchor: '汇集行星资源与劳动力。与海关桁架共用行星轨道。',
  customs: '行星进出口关口。完成锚定后还需四种高阶行星产品各 8 件进行改造。',
}
const source = { station: '本地仓储', truss: '建筑货架', cargo: '随舰货舱' }
const lunar = (a) => ['foundry', 'tower', 'derrick'].includes(a.role)
const scale = (a) =>
  a.role === 'tower' ? ['', 'S', 'M', 'L'][a.stats.size] : hasDock(a.id) ? sizeName(a.stats.size) : ''
const tenure = (a) =>
  a.id === 5340 ? '全服同时仅一座' : a.id >= 5335 && a.id <= 5339 ? '旧港改建型' : ''
const area = (a) => {
  if (a.id === 5129) return '无主或本军团持有的零安'
  if (a.id === 5346 || a.id === 5347) return '主权零安'
  if (a.role === 'anchor' || a.branch === 'frontier' || (a.branch === 'relay' && a.role !== 'derrick'))
    return '己方主权零安'
  if (a.role === 'customs') return '主权零安以外'
  if (a.role === 'derrick' || (hasDock(a.id) && a.stats.size === 4)) return '低安、零安、渊海'
  return '含高安'
}
function clock(seconds) {
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((v, i) => (v ? v + ['天', '时', '分', '秒'][i] : ''))
    .join(' ')
}

export function surveyParameters(v, id=v.product) {
  return {
    mode: v.yardTab === 'anchorage' ? 'anchorage' : 'license',
    ...(id===5129||v.yardTab==='anchorage'?{longitude:longitude(v)}:{}),
    node: number(v,'relayBearing',0,0,4096),
    planet: number(v, 'placeBody', v.planetRef || 1, 1, 32),
    moon: number(v, 'postMoon', 1, 1, 1000),
  }
}
function current(v, y) {
  const a = y.survey
  const r = surveyParameters(v, a?.checks?.[0]?.item)
  return a && a.planet === r.planet && a.moon === r.moon && (!r.longitude || a.longitude===r.longitude) ? a : null
}
export function verdict(v, y, a) {
  return current(v, y)?.checks?.find((x) => x.item === a.id)
}
function sovereigntyFee(r) {
  return r.factor ? note('外盟锚定　当地倍率 ' + (r.factor/10).toFixed(1) + '×　战略 ' + (r.delay||0) + ' 级，工期已计入额外 ' + (r.delay||0) + ' 天。') : ''
}
export function permitLine(r) {
  if (!r) return ''
  return `<div class="permit-strip">${sovereigntyFee(r)}${pair('锚定工期', clock(r.seconds))}${pair('本地驳运费', r.haul ? credit(r.haul) : '无需驳运')}${r.site && r.site !== r.why ? note(esc(r.site), 'caution') : ''}${r.hull ? note('返泊限制　' + esc(r.hull), 'caution') : ''}</div>`
}
function compartment(a) {
  if (a.id===5129) return '主星锚地'
  return lunar(a)
    ? a.role === 'tower'
      ? '卫星塔位'
      : '卫星开采位'
    : a.branch === 'orbit'
      ? '海关轨道'
      : '行星外锚地'
}
function detail(s, v, b, y, row) {
  if (!row) return ''
  const { a, r } = row
  const blocked = [...new Set([r.site, r.skills, r.why].filter(Boolean))]
  const bay = hasDock(a.id),
    key = a.stats?.key
  const core =
    key && bay ? s.products.articles.find((t) => t.role === 'heart' && t.stats?.key === key) : null
  const location =
    a.id===5129 ? (r.solar ? String(r.solar.longitude).padStart(3,'0')+'°' : '主星') :
    outerDigits[y.survey.planet] +
    (lunar(a) && y.worlds[y.survey.planet - 1]?.[2] ? '-' + y.survey.moon : '')
  const sub = [scale(a), kinds[a.branch], tenure(a)].filter(Boolean).join('　·　')
  return `<aside class="permit-detail" data-permit-item="${a.id}">
  <header>${plate(a, '', false)}<div><small>${sub}　/　${a.id}</small><strong>${esc(a.name)}</strong></div></header>
  <div class="permit-actions">${pads(tab('usePermit', '部署设置', { id: a.id }, 'primary'), legacy(a) ? tab('postTab', '旧港档案', { k: 'archives', model: a.id }) : '', learn(a.id, '前往市场'))}</div>
  <div class="permit-issues" role="status">${blocked.length ? blocked.map((why, i) => `<div>${i + 1}　${esc(why)}</div>`).join('') : '核验通过，确认部署前将再次检查'}</div>
  ${r.rebuild ? note('本地改建　' + esc(r.refusal || '可办理，无需消耗库存。进入部署设置查看费用。'), r.refusal ? 'caution' : '') : ''}
  ${note(duties[a.role])}
  ${sovereigntyFee(r)}
  ${pair('适用区域', area(a))}
  ${pair('选定位置', location + '　' + compartment(a))}
  ${pair('锚定工期', clock(r.seconds))}
  ${pair('包装体积', cubic(a.volume))}
  ${pair(source[r.source] || '库存', num(r.stock || 0) + ' 件')}
  ${r.haul ? pair('每件驳运费', credit(r.haul)) : ''}
  ${bay ? pair('返泊舰种', hangarName(a.stats.size, { item: a.id })) + note(r.hull ? esc(r.hull) : r.site ? '' : '启用并获授权后本舰可返泊', r.hull ? 'caution' : '') : ''}
  ${core ? pair('所需核心', learn(core.id, esc(core.name), 'small')) : ''}
  ${a.need?.length ? preflight(s, b, a) : ''}
 </aside>`
}

export function registerPermits(s, v, b, y, where) {
  const n = y.worlds[where.i - 1]?.[2] || 0
  const moons = Array.from({ length: n }, (_, i) => [i + 1, outerDigits[where.i] + '-' + (i + 1)])
  const sec = y.system >= 4096 ? '渊海' : Number(stars[y.system]?.security || 0).toFixed(1)
  const system = y.system >= 4096 ? seaName(y.system) : stars[y.system].name
  const query = String(field(v, 'permitFilter', ''))
    .toLowerCase()
    .trim()
  const group = field(v, 'permitFamily', 'all')
  const filter = field(v, 'permitCondition', 'all')
  const survey = current(v, y)
  const checks = survey?.complete ? survey.checks : null
  const plans = (checks || []).map((r) => ({ r, a: item(s, r.item) })).filter((x) => x.a)
  const viable = plans.filter((o) => !o.r.site)
  const ready = plans.filter((o) => !o.r.why)
  const rows = plans
    .filter(({ a, r }) => {
      if (group !== 'all' && group !== a.branch) return false
      if (
        (filter === 'ready' && r.why) ||
        (filter === 'site' && r.site) ||
        (filter === 'dock' && !hasDock(a.id)) ||
        (filter === 'stock' && !r.stock)
      )
        return false
      return (
        !query ||
        [a.id, a.name, a.maker, kinds[a.branch], scale(a), tenure(a), duties[a.role], area(a)]
          .join(' ')
          .toLowerCase()
          .includes(query)
      )
    })
    .sort(
      (x, z) =>
        Object.keys(kinds).indexOf(x.a.branch) - Object.keys(kinds).indexOf(z.a.branch) ||
        x.a.id - z.a.id,
    )
  const chosen =
    rows.find((q) => q.a.id === v.permitPick) || rows.find((q) => q.a.id === v.product) || rows[0]
  const office = !y.member
    ? '未加入军团'
    : y.level < 2
      ? '需要执行官权限'
      : y.earliest > s.now()
        ? '最早锚定 ' + when(s, y.earliest)
        : '有锚定权限'
  return `<section class="permit-chart" aria-label="军团锚定许可">
 <div class="permit-banner">${title(esc(system) + '　' + sec, esc(y.member || '军团选址') + '　·　' + office)}
 <div class="permit-orbit">${where.html}${n ? form('卫星', option(v, 'postMoon', moons, 1, '卫星编号')) : '<small>无卫星</small>'}
 ${checks ? `<div class="permit-count"><b>${viable.length}</b> 选址通过　<b>${ready.length}</b> 可部署</div>` : ''}</div></div>
 <div class="permit-tools">
 ${input(v, 'permitFilter', '', '名称、型号、用途或编号', 'maxlength="50"')}
 ${option(v, 'permitFamily', [['all', '全部类别'], ...Object.entries(kinds)], 'all', '建筑类别')}
 ${option(
   v,
   'permitCondition',
   [
     ['all', '全部条件'],
     ['site', '选址通过'],
     ['ready', '可立即部署'],
     ['dock', '舰船可停靠'],
     ['stock', '已有库存'],
   ],
   'all',
   '核验条件',
 )}
 </div>
 ${
   !checks
     ? empty('正在核对锚地与库存', 'habitat')
     : rows.length
       ? `<div class="permit-body">
 <div class="permit-table"><div class="permit-columns"><span>军团设施　${rows.length} / ${plans.length}</span><span>工期</span><span>本地核验</span></div>
 <div class="permit-scroll" data-key="permit-list" role="group" aria-label="建筑型号">
 ${rows
   .map(({ a, r }) => {
     const verdict = r.site ? '选址受限' : !r.why ? '可以部署' : !r.stock ? '缺少库存' : '待处理'
     const selected = a === chosen.a
     return `<div data-permit-row="${a.id}" data-status="${r.site ? 'closed' : !r.why ? 'ready' : 'open'}">${tab('inspectPermit', `<span>${plate(a)}<span>${esc(a.name)}<small>${[scale(a), compartment(a), area(a)].filter(Boolean).join('　·　')}</small></span></span><span>${clock(r.seconds)}</span><span>${verdict}</span>`, { id: a.id }, 'permit-pick' + (selected ? ' selected' : ''))}</div>`
   })
   .join('')}</div></div>
 ${detail(s, v, b, y, chosen)}
 </div>`
       : empty('没有符合条件的设施', 'habitat', '更换类别或清空检索词')
 }
 </section>`
}

const legacy = (a) => a?.id >= 5335 && a.id <= 5339
const redeemed = (r) =>
  r.receipt ? '已改建' : r.disputed ? '争夺中' : r.ours ? '己方控制' : r.owner ? '他方控制' : '待接管'
const titleOf = (a) => a.name.split(' ')[0]

export function conversionForm(a, r, order) {
  if (!legacy(a)) return ''
  const use = r?.rebuild
  return `<section class="roll-contract" data-conversion="${a.id}">
    ${title('旧港改建', use ? '限用一次' : '历史限量')}
    ${note(use ? '按上方选址和访问设置改建。改建费由驾驶员支付，不消耗库存。解锚或战损均不恢复档案。' : '接管指定中心港可直接改建。持有成品也可以按通常方式部署。')}
    ${use ? pair('改建费', credit(a.price)) + note(esc(r.refusal || ''), 'caution') : ''}
    ${pads(use ? quote('核对改建', 'yardRebuild', order, a.id, 'primary', r.refusal || '') : '', tab('postTab', '查阅原址', { k: 'archives', model: a.id }))}
  </section>`
}

export function archiveRoll(s, v, b, y) {
  const entries = y.archives
  if (!entries) return empty('正在调取原址档案', 'habitat')
  const portfolio = s.products.articles.filter(legacy)
  const model = +field(v, 'archiveKind', v.archiveKind || 0)
  const state = field(v, 'archiveState', 'all')
  const q = String(field(v, 'archiveQuery', ''))
    .trim()
    .toLowerCase()
  const recs = entries
    .map((r) => {
      const port = portName(r.port),
        region = portRegion(r.port),
        a = item(s, r.item)
      const n = y.system >= 4096 ? Infinity : hops(y.system, r.port)
      return { ...r, portName: port, region, a, n, here: y.system === r.port }
    })
    .sort((x, y) => x.n - y.n || x.port - y.port)
  const local = recs.find((x) => x.here)
  const open = entries.filter((r) => !r.receipt)
  const tally = portfolio.map((a) => ({
    a,
    total: entries.filter((r) => r.item === a.id).length,
    left: open.filter((r) => r.item === a.id).length,
  }))
  const rows = recs.filter((r) => {
    if (model && model !== r.item) return false
    if (
      q &&
      ![r.port, r.portName, r.region, r.owner, r.receipt?.by, r.a.name, r.item].some(
        (t) => t != null && String(t).toLowerCase().includes(q),
      )
    )
      return false
    switch (state) {
      case 'open':
        return !r.receipt && !r.disputed
      case 'sealed':
        return !!r.receipt
      case 'ours':
        return r.ours && !r.receipt
      case 'free':
        return !r.receipt && !r.owner && !r.disputed
      case 'war':
        return !!r.disputed && !r.receipt
      default:
        return true
    }
  })
  const place = (r) => tab('usePermit', '改建设置', { id: r.item }, 'primary small')
  return `<section class="port-roll" aria-label="旧港档案">
 <div class="roll-band">
  <div><strong>零安旧港　/　迁址档案</strong><small>每座旧港仅可改建一次。军团成立满 7 天且控制当地时，由执行官在中心港办理。争夺期间暂停。</small></div>
  <div><strong>${open.length} <small>/ ${entries.length}</small></strong><small>尚未改建</small></div>
 </div>
 <div class="roll-types">${tally.map(({ a, total, left }) => `<div data-legacy-type="${a.id}">${tab('rollKind', `${plate(a, '', false)}<span>${esc(titleOf(a))}<small>${left} / ${total}</small></span>`, { id: a.id }, model === a.id ? 'selected' : '')}</div>`).join('')}</div>
 ${
   local
     ? `<div class="roll-here" data-here="${local.port}">
   <span>本星系　<b>${esc(stars[local.port].name)}</b>　·　${esc(titleOf(local.a))} 高垒　·　${redeemed(local)}</span>
   ${local.receipt ? note(esc(local.receipt.by) + '　' + stamp(local.receipt.at) + '　登记号 ' + local.receipt.yard) : local.ours && !local.disputed && b.port === local.port ? place(local) : go('map', '定位中心港', { item: local.port, berth: true }, 'small')}
 </div>`
     : ''
 }
 <div class="roll-filter">
 ${form('型号', option(v, 'archiveKind', [[0, '全部型号'], ...portfolio.map((a) => [a.id, titleOf(a) + '　' + a.id])], model, '改建型号'))}
 ${form('状态', option(v, 'archiveState', { all: '全部状态', open: '未改建 · 休战', free: '无主权 · 休战', ours: '己方未改建', war: '争夺中', sealed: '已改建' }, 'all', '改建状态'))}
 ${form('查找', input(v, 'archiveQuery', '', '星域、中心港或军团', 'maxlength="48"'))}
 </div>
 ${title('中心港及管辖权', rows.length + ' 条　·　按星门跳数排序')}
 <div class="roll-grid" data-key="roll-table">
 ${
   rows
     .map(
       (
         r,
       ) => `<article data-roll="${r.port}" class="${r.here ? 'current' : ''} ${r.receipt ? 'sealed' : ''}">
 <div><strong>${esc(r.portName)}</strong><small>${esc(r.region)}　·　${r.here ? '本星系' : Number.isFinite(r.n) ? r.n + ' 跳' : '无连续星门'}</small></div>
 <div><strong>${esc(titleOf(r.a))} 高垒</strong><small>${r.item}　·　${credit(r.a.price)}</small></div>
 <div><strong>${redeemed(r)}</strong><small>${r.receipt ? esc(r.receipt.by) + '　' + stamp(r.receipt.at) : r.owner ? '[' + esc(r.owner) + ']' : '未登记主权'}</small></div>
 <div>${r.receipt ? learn(r.item, '查看成品', 'small') : r.here && b.port === r.port && r.ours && !r.disputed ? place(r) : go('map', '中心港', { item: r.port, berth: true }, 'small')}</div>
 </article>`,
     )
     .join('') || empty('没有符合条件的原址', 'habitat', '清空搜索或选择其他状态。')
 }
 </div>
 ${note('改建后只登记军团资产。经营需安装核心并完成启动。玩家回收的成品仍可交易，旧址记录永久保留。')}
 </section>`
}
