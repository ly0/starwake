// Read-only, signed-in corporation survey. Each reason, stock location,
// delivery price and delay comes from the workshop on the current grid.
import {
  credit,
  cubic,
  empty,
  esc,
  field,
  form,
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
import { plate, preflight } from './batchcard.js'
import { hangarName, hasDock, sizeName } from './berthspec.js'
import { outerDigits, seaName } from './reach.js'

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
  hub: '管理星系升级与资源调配。每个星系仅一座中枢。',
  claim: '标示主权归属。每个星系仅一座标志塔。',
  passage: '在两个不同星系配对后开通运输通道。每个星系仅一座跃桥。',
  beacon: '提供舰船跳跃目标。须上线航标广播并向使用者授权。',
  barrier: '上线禁航帷幕后阻止普通引光信标启用。每个星系仅一座。',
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

export function surveyParameters(v) {
  return {
    mode: v.yardTab === 'anchorage' ? 'anchorage' : 'license',
    planet: number(v, 'placeBody', v.planetRef || 1, 1, 32),
    moon: number(v, 'postMoon', 1, 1, 1000),
  }
}
function current(v, y) {
  const r = surveyParameters(v)
  const a = y.survey
  return a && a.planet === r.planet && a.moon === r.moon ? a : null
}
export function verdict(v, y, a) {
  return current(v, y)?.checks?.find((x) => x.item === a.id)
}
export function permitLine(r) {
  if (!r) return ''
  return `<div class="permit-strip">${pair('锚定工期', clock(r.seconds))}${pair('本地驳运费', r.haul ? credit(r.haul) : '无需驳运')}${r.site && r.site !== r.why ? note(esc(r.site), 'caution') : ''}${r.hull ? note('返泊限制　' + esc(r.hull), 'caution') : ''}</div>`
}
function compartment(a) {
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
    outerDigits[y.survey.planet] +
    (lunar(a) && y.worlds[y.survey.planet - 1]?.[2] ? '-' + y.survey.moon : '')
  const sub = [scale(a), kinds[a.branch], tenure(a)].filter(Boolean).join('　·　')
  return `<aside class="permit-detail" data-permit-item="${a.id}">
  <header>${plate(a, '', false)}<div><small>${sub}　/　${a.id}</small><strong>${esc(a.name)}</strong></div></header>
  <div class="permit-actions">${pads(tab('usePermit', '部署设置', { id: a.id }, 'primary'), learn(a.id, '前往市场'))}</div>
  <div class="permit-issues" role="status">${blocked.length ? blocked.map((why, i) => `<div>${i + 1}　${esc(why)}</div>`).join('') : '核验通过，确认部署前将再次检查'}</div>
  ${note(duties[a.role])}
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
