import {fieldOrder,repairable,relief} from './fieldservice.js'
import { relayBoard, relayDesk, chooseRelay } from './relayboard.js'
import { schedulePanel, reagentCard } from './silobook.js'
import { orbitalRights } from './orbitrights.js'
import { towerID, radioTerms, radioDetail, systemPanel, radioGuide } from './radioboard.js'
import { wingDepot } from './wingdepot.js'
import { clockPanel } from './watchscan.js'
import { canObserve } from './deepguide.js'
import { claimCourse, relayPlate } from './claimline.js'
import { workforce, crewAction, clearDraft } from './workforce.js'
import { powerDesk } from './powerdesk.js'
import { siteQuery, planChoice, plotSheet, plotReason, leavePlot, plotInput, plotAfter, plotUpdate, plotAction, siteDetails } from './plotboard.js'
import { longitude, solarAction, solarCourt, stellarLabel, stellarLink } from './solarcourt.js'
import { registerPermits, surveyParameters, permitLine, verdict, archiveRoll, conversionForm } from './anchorage.js'
import { assemblyHeading, hasKeel } from './yardmanifest.js'
import { materialSelection, materialPanel, receiving } from './materialdesk.js'
import { chosenDossier, dossierPicker } from './pressdoses.js'
import { batchProblem, productionTraining } from './tooling.js'
import { hasDock, harborName, inRuinRange, ruinNumber } from './berthspec.js'
import { vehicleSpec } from './capspec.js'
import {depot} from './depot.js'
import { automatedWell, wellMount } from './welldesk.js'
import { citadel, dockIssue, dockLabel } from './citadel.js'
import { lunarWorks } from './lunardesk.js'
import { moonType } from './moonore.js'
import {
  esc,
  num,
  go,
  credit,
  dots,
  cubic,
  when,
  remaining,
  stamp,
  pct,
  meter,
  stat,
  pair,
  title,
  note,
  pads,
  empty,
  tab,
  jump,
  chooser,
  quote,
  act,
  learn,
  item,
  names,
  caption,
  rowItems,
  loadOf,
  pileSize,
  field,
  number,
  form,
  qty,
  input,
  option,
  stars,
} from './chartkit.js'
import { plate, preflight, badge, entries, dataSheet } from './batchcard.js'
import { watch, hookList } from './watchdesk.js'
import { mill, feedstock } from './milldesk.js'
import { chooseReactor,refineryPanel,reactionFees } from './retorts.js'
import { outerDigits, seaName } from './reach.js'
import { exitPath } from './signalroom.js'
import { fitted, unpack } from './fitdata.js'
import { stationName } from './galaxy.js'
const entitled=(y,d,key)=>y.decisions?.[key]?.granted ?? d.allowed
const serviceFee=(y,d,key)=>entitled(y,d,key)?((y.decisions?.[key]?.basis??d.fee*100)/100)+'%':'未获授权'
const profileDesk=(d,slot=5)=>go('guild',slot===5?'管理军团配置':'核对授权名单',{tab:'access',gateSlot:slot,gateRef:d?.profile||0},'small')
function permissions(y,d){
  if (!y.decisions) return ''
  const rows=(y.permissions||[]).filter(row=>y.decisions[row.key].granted)
  return title('我的服务许可',rows.length+' 项') +
    (rows.map(row=>pair(row.label,row.tax?serviceFee(y,d,row.key):'准许','ct-good')).join('')||note('未获此建筑的服务许可。','caution'))+
    note('授权范围与设备状态分开显示。已获准的服务仍需要对应的设备在线。')+
    (d.admin?pads(profileDesk(d,6)):'')
}
const policies = { public: '公开使用', corp: '本军团', private: '仅限授权' }
const bays = ['', '低槽', '中槽', '高槽', '服务槽', '改装件', '核心']
const phases = ['护盾', '装甲', '结构']
const services = {
  forge: '制造中心',
  yard: '重载船台',
  drydock: '巨构船台',
  serum: '生化反应',
  alloy: '复合反应',
  polymer: '混合反应',
  invent: '发明实验室',
  refine: '精炼服务',
  library: '科研服务',
  exchange: '区域交易所',
  clones: '克隆中心',
  drill: '月岩钻机',
  passage: '中继跃桥',
  barrier: '干扰场',
  beacon: '信标',
}
const canSeal = (a) => a?.role === 'log' || a?.role === 'vault'
const stationStock = (b) => b.docked && b.port >= 0
const fieldStock = (b, y, id) =>
  loadOf(stationStock(b) ? b.stock : b.cargo, id) + (stationStock(b) ? 0 : loadOf(y.barge, id))
const ranges = (d, y) =>
  d.indoor
    ? d.here
      ? '当前空间站'
      : esc(stationName(d.realm, d.way))
    : d.here
      ? dots(d.distance, 2) + ' km'
      : d.realm === y.system
        ? dots(d.distance / 149597870.7, 3) + ' AU'
        : esc(d.name)
const deployable = (a) =>
  a?.branch === 'orbit' ||
  (a?.group === 'base' &&
    (a.branch === 'frontier'
      ? ['hub', 'claim'].includes(a.role)
      : a.branch === 'moon'
        ? a.role === 'tower'
        : true))
const choices = (s, cond) => s.products.articles.filter(cond)
const titleOf = (s, k) => item(s, k)?.name || '无'

const linked = (a) => a?.group === 'module' || a?.group === 'rig' || (a?.group === 'base' && !deployable(a))
const byDefault = (s, v, y) =>
  v.yardTab ||
  (deployable(item(s, v.product)) && !v.focusPost
    ? 'deploy'
    : linked(item(s, v.product)) && y.current
      ? 'rack'
      : y.list?.length
        ? 'home'
        : 'deploy')
const selectedType = (s, v) => (item(s, v.product) ? v.product : 5006)
const disabled = (b, y, d) =>
  d && !entitled(y,d,'store')
    ? '没有仓储权限'
    : d?.indoor
      ? d.here && b.docked
        ? ''
        : '请停靠至本柜所在站'
      : (d?.here && !b.docked && d.distance <= 5.001) || (d && !d.mobile && y.system === d.realm && (stationStock(b) || b.docked && d.here))
        ? ''
        : '请靠近至 5 km，或委托本星系空间站驳运'
const rowsOf = (pile) => rowItems(pile).filter(([, n]) => n > 0)
function work(label, action, d, extra = {}, id = 0, cls = '', why = '') {
  return quote(label, action, { ticket: d.id, ...extra }, id, cls, why)
}
const selectDay = (v, key = 'span') =>
  option(
    v,
    key,
    [1, 3, 7, 14, 30, 90].map((j) => [j, j + ' 天']),
    7,
    '委托时长',
  )
function berthButton(s, d, key) {
  const site = citadel(s, d.id)
  if (!site || !d.allowed) return ''
  const issue = dockIssue(s, site)
  return tab('citadelDock', d.here && !(d.distance >= 150) ? '停靠' + harborName(site) : dockLabel(s, site, d.here ? d : null), { ref: d.id }, key || 'primary', issue)
}
const inbound = (d) => !d.here ? '跃迁至设施' : !d.mobile && d.distance >= 150 ? '滑跃至设施' : '接近设施'
const traffic = (s, d, key = '') =>
  d?.realm < 4096 && d.realm !== s.scene.sector.id
    ? go('map', '规划航线', { item: d.realm }, key)
    : d?.indoor
      ? !d.here
        ? tab('postDock', '前往所在站', { way: d.way, realm: d.realm }, key)
        : ''
      : d
        ? s.self.docked
          ? tab('castoff', '离港', {}, key)
          : berthButton(s, d, key) + act(inbound(d), 'yard', { ref: d.id }, key)
        : ''
const runLimit = (a) => Math.max(1000, a?.batch?.[3] || 0)
export function source(s, v) {
  const n = v.yardTab === 'mill' && !feedstock(v.product) ? 7135 : selectedType(s, v)
  const inspect = v.yardTab === 'anchorage' || v.yardTab === 'deploy' || (!v.yardTab && deployable(item(s, n)))
  return {
    item: n,
    ...(inspect ? { ...surveyParameters(v,n), ...siteQuery(v,n) } : v.yardTab==='relays'?{mode:'relays'}:v.yardTab==='schedules'?{mode:'schedules'}:v.yardTab==='archives'?{mode:'archives'}:v.yardTab==='workforce'?{mode:'workforce'}:{}),
    ticket: v.focusPost || 0,
    link: v.yardTab === 'lunar' ? v.moonPage || 0 : 0,
    ...chosenDossier(v,item(s,n)),
    count: number(v, 'runs', 1, 1, runLimit(item(s,n))),
  }
}
function modes(y, d, model) {
  const base = { home: '总览', deploy: '部署', anchorage: '锚定许可', archives:'旧港档案', schedules:'试剂仓', relays:'跃桥航线', radio:'航路管制' }
  if (d && !d.attached && !d.chain) {
    if (y.mandate?.hub===d.id) base.orbitals = '吊港处置'
    if (repairable(d)) base.relief='现场远修'
    if (model?.role === 'derrick') {
      base.well = '自动月井'
      if (d.admin && y.well?.legacy) base.rack = '装配'
      if (d.admin) base.policy = '管理'
    } else {
      if (model?.branch === 'foundry') base.lunar = '卫星采集'
      if (d.admin && !d.indoor) base.rack = model?.role === 'hub' ? '装配与供能' : '装配'
      if (d.admin && model?.role === 'hub') base.workforce = '人力运输'
      if (d.admin && model?.role === 'log') base.register = '存证'
      if (d.admin && model?.stats?.airStore) base.airStore = '城防机库'
      base.custody = '仓库'
      if (!d.mobile) {
        base.deals = '交易'
        base.workshop = '工业'
      }
      if (d.admin) base.policy = '管理'
    }
  }
  base.mill = '加工'
  base.jumps = '引擎跳跃'
  base.safety = '资产转移'
  return base
}
function head(s, v, b, y, d, mode) {
  const model = d && item(s, d.item)
  const list = y.list || []
  return `<div class="ct-top ct-posthead" data-site="${d?.id || 0}">
 <div><strong>${esc(d?.title || '远港设施')}</strong><small>${d ? esc(d.name) + '　·　' + esc(d.phase) + '　·　' + ranges(d, y) : '本星系与名下资产　·　' + list.length + ' 处'}</small></div>
 ${
   list.length
     ? option(
         v,
         'chooseYard',
         list.map((x) => [x.id, (x.admin ? '◆ ' : '') + x.title + ' · ' + x.name]),
         d?.id,
         '已登记建筑',
       )
     : ''
 }
 ${d?.here && !d.indoor ? tab('pilot', '查看设施', { id: d.ref, kind: 'focusTarget' }, 'small') : ''}${d ? traffic(s, d, 'small') : ''}${tab('refresh', '刷新', {}, 'small')}
 </div><div class="ct-segments ct-posttabs">${Object.entries(modes(y, d, model))
   .map(([k, t]) => tab('postTab', t, { k }, mode === k ? 'selected' : ''))
   .join('')}</div>`
}
function shopChoice(s, v, b, y, key, cond, id, label, available = a => fieldStock(b,y,a.id)) {
  const text = String(field(v, key + 'Find', ''))
    .trim()
    .toLowerCase()
  const all = entries(s).filter(({ a, tags }) => cond(a) && (!text || tags.includes(text)))
  all.sort((x, z) => +!!available(z.a) - +!!available(x.a) || x.a.id - z.a.id)
  const rows = all.slice(0, 100),
    a = item(s, id)
  if (a && !rows.some((x) => x.a === a) && cond(a) && !text) rows.unshift({ a })
  return `<div class="ct-choice">
 <div>${input(v, key + 'Find', '', '搜索' + label + '或编号', 'maxlength="38"')}<small>${all.length > 100 ? '前 100 / ' : ''}${all.length}</small></div>
 ${option(v, key + ':select', [['', '选择' + label], ...rows.map(({ a: k }) => [k.id, k.name + (available(k) ? ' · × ' + available(k) : '')])], id, label)}
 </div>`
}
function localSale(s, b, y, a, units = 1) {
  if (!a) return ''
  const at = fieldStock(b, y, a.id)
  return pads(
    learn(a.id, '市场'),
    !a.field && stationStock(b)
      ? quote('采购 ' + num(units) + ' 件', 'dealer', { count: units, price: a.price }, a.id, 'small')
      : '',
    stationStock(b)
      ? quote(
          '装船',
          'load',
          { count: units },
          a.id,
          'small',
          loadOf(b.stock, a.id) < units ? '库存不足' : '',
        )
      : '',
    note((stationStock(b) ? '本港可用 ' : '随舰可用 ') + num(at)),
  )
}
function location(s, v, b, y) {
  const i = number(v, 'placeBody', v.planetRef || 1, 1, y.worlds.length)
  const opts = y.worlds.map(([k, , moons], j) => [
    j + 1,
    outerDigits[j + 1] + ' · ' + (s.products.worlds[k - 1] || '破碎') + ' · ' + moons + ' 颗卫星',
  ])
  return { i, html: form('锚定位置', option(v, 'placeBody', opts, i, '锚定位置')) }
}
function perms(v, d = {}) {
  const hour = number(v, 'clock', d.hourChange?.hour ?? d.timer ?? 12, 0, 23),
    fee = number(v, 'fee', d.fee ?? 3, 0, 100)
  const rule = field(v, 'policy', d.policy || 'corp')
  return {
    r: { price: fee, mode: rule, slot: hour },
    html: pads(
      form('访问策略', option(v, 'policy', policies, rule, '访问策略')),
      form('费率 %', qty(v, 'fee', fee, 100, 0, '费用百分比')),
      form('防护 UTC', qty(v, 'clock', hour, 23, 0, '防护小时')),
    ),
  }
}
function orbital(s, v, q, idx) {
  const f = q.supply?.[idx - 1]
  if (!f || (!f.material && !f.power && !f.people)) return ''
  return f.material
    ? pair('试剂产量', names(s, f.material) + ' × ' + num(f.output) + ' / 小时')
    : f.people
      ? pair('可用人力', num(f.people))
      : pair('提供电力', num(f.power))
}
function deploy(s, v, b, y) {
  const chosen = item(s, v.product)
  const available = choices(s, deployable),
    a = deployable(chosen) ? chosen : available.find((k) => fieldStock(b, y, k.id)) || item(s, 5006)
  const primary=a.id===5129
  const chart=plotSheet(s,v,y,a)
  if(chart)return chart
  const mob = a.branch === 'mobile'
  const c = location(s, v, b, y),
    perm = perms(v, mob ? { policy: 'private', fee: 0 } : {})
  const sublunar = a.role === 'tower' || a.role === 'derrick' || a.branch === 'foundry'
  const moonCount = sublunar ? y.worlds[c.i - 1]?.[2] || 0 : 0
  const orbit = moonCount ? number(v, 'postMoon', 1, 1, moonCount) : 0
  const options = Array.from({ length: moonCount }, (_, j) => {
    const no = j + 1
    const busy = (y.list || []).find(
      (x) =>
        x.realm === y.system &&
        x.planet === c.i &&
        x.moon === no &&
        (item(s, x.item)?.role === 'tower') === (a.role === 'tower'),
    )
    return [no, outerDigits[c.i] + '-' + no + (busy ? ' · 已有 ' + busy.title : ' · 空闲')]
  })
  const have = fieldStock(b, y, a.id)
  const rank = y.level >= 2
  const station = a.placement?.station
  const school = b.protected && y.system < 4096 && !station
  const highXL = y.system < 4096 && stars[y.system]?.security >= .5 && a.stats?.size===4 && ['haven','works'].includes(a.branch)
  const no = highXL
    ? '高安星系不能新锚定 XL 城塞或 XL 造船坞，请选择低安或零安星系'
    : station
    ? b.docked
      ? ''
      : '停靠至空间站后组装'
    : a.placement && !a.placement.life && a.role !== 'proxy'
      ? '此型号已退役，仅供收藏交易'
      : school
        ? '归航学区不开放部署'
        : mob
          ? b.docked
            ? '携带设施离港，与空间站或星门间隔至少 ' + a.placement.gate + ' km'
            : ''
          : y.broken
            ? '破碎星系不能锚定永久设施'
            : !rank
              ? '需要军团执行官权限'
              : y.earliest > s.now()
                ? '军团成立满 7 天后方可部署'
                : ''
  const path = school ? exitPath(s) : null
  const permit = !mob && verdict(v,y,a)
  const why =
    (primary && (longitude(v)<0 ? '请填写 1 至 359 的整数方位' : !permit ? '正在核对主星锚地' : permit.site)) ||
    plotReason(v) ||
    permit?.why ||
    no ||
    (a.role === 'derrick' && y.system < 4096 && stars[y.system]?.security >= 0.5
      ? '高安星系不开放自动月井'
      : sublunar && !moonCount
        ? '请选择有卫星的行星'
        : !have
          ? '请先采购设施'
          : '')
  const at = station
    ? '本地站内仓储'
    : mob
      ? '随舰货舱'
      : b.docked
        ? '本地空间站驳船'
        : '舰船货舱或远岫建筑货架'
  const r = { moon: orbit, planet: mob || primary ? 0 : c.i, longitude: primary ? longitude(v) : 0, ...siteQuery(v,a.id), ...perm.r, aim: field(v, 'naming', '').trim() }
  if (a.id === 5349) r.node = +field(v,'relayBearing',0)
  const neutral = a.role === 'hub' && !y.sovereign
  const pick=mob || neutral ? 0 : +field(v,'deployProfile',0)
  const linked=pick&&y.profiles?.find(row=>row.id===pick)
  if(pick){
    r.profile=pick
    r.profileRevision=linked?.revision||0
  }
  const freight = pair('运输方式', at)+permitLine(permit)+(!mob ? pair('军团', esc(y.member || '未加入')) + pair('最早锚定', when(s, y.earliest, '已满足')) : '')
  const trustee = neutral ? note('无主零安由联盟军团投放。锚定后暂由中立机构托管，接管胜方可以设置权限。','ct-gold') : ''
  const profileControl=!mob&&!neutral&&rank?form('港务配置',option(v,'deployProfile',[[0,'独立策略'],...(y.profiles||[]).map(f=>[f.id,f.name])],0,'港务配置'))+pads(profileDesk(null,4)):''
  return `<div class="ct-dual">
 <div>
 <div class="ct-card">
 ${title('设施登记', station ? '站内组装' : mob ? '个人部署' : '军团锚定')}
 ${!mob?pads(tab('inspectPortfolio','对照全型号许可',{id:a.id},'small')):''}
 ${shopChoice(s, v, b, y, 'base', deployable, a.id, '设施')}
 <div class="ct-brand">${badge(s, a, true)}</div>
 ${preflight(s, b, a)}
 ${localSale(s, b, y, a)}
 ${!station && b.docked && s.self.class === 5 ? pads(quote('装入建筑货架', 'yardLoad', { count: 1 }, a.id, 'small', have ? '' : '库存不足'), jump('cargo', '物资库存', { product: a.id }, 'small')) : ''}
 </div>
 <div class="ct-card">${title('设施规格', esc(caption(s, a)))}${dataSheet(s, a)}</div>
 ${primary?`<div class="ct-card sc-logistics">${title('锚定与运输','整座投放')}${freight}${trustee}</div>`:''}
 </div><div>
 <div class="ct-card">
 ${title('部署到 ' + esc(y.system >= 4096 ? seaName(y.system) : stars[y.system].name), b.docked ? '已停靠' : '航行中')}
 ${form('设施名称', input(v, 'naming', '', a.name, 'maxlength="24"'))}
 ${mob ? '' : primary ? solarCourt(v,y,permit) : c.html}
 ${planChoice(v,a)}
 ${a.id===5349?chooseRelay(v,y):towerID(a.id)?radioTerms(s,y,a.id):''}
 ${sublunar ? (moonCount ? form('卫星锚地', option(v, 'postMoon', options, orbit, '卫星锚地')) + pads(jump('survey', '勘探此卫星', { signalPane: 'moon', toMoon: c.i + '-' + orbit }, 'small')) : note('此处没有卫星，请选择别的行星。', 'caution')) : ''}
${a.placement?.spent ? note('一次性设施，部署后无法回收。', 'caution') : ''}
 ${profileControl}
 ${neutral?(primary?'':trustee):mob?'':linked?note('使用军团配置「'+esc(linked.name)+'」，解除后恢复独立策略。')+form('防护 UTC',qty(v,'clock',perm.r.slot,23,0,'防护小时')):perm.html}
 ${conversionForm(a,permit,r)}
 ${a.id>=5335&&a.id<=5339?title('成品部署','消耗库存 1 件'):''}
 ${primary?'':freight}
 ${a.role === 'snare' && a.stats?.scramble ? note('牵滞场半径 '+a.stats.scramble/1000+' km。生效后同时影响友舰和敌舰。起跳时，航线与场界的交点若在预定落点前后 500 km 内，舰船将在入场侧退出。', 'caution') : ''}
 ${a.role === 'anchor' ? orbital(s, v, y, c.i) : ''}
 ${a.role === 'customs' ? note('锚定后需四种高阶行星产品各 8 件，改造 15 分钟后开始运行。') : ''}
 ${note(esc(why), why ? 'caution' : '')}
 ${pads(quote(station ? '组装存证柜' : '部署设施', 'yardDeploy', r, a.id, 'primary', why), mob && b.docked && !station ? tab('castoff', '离港') : !mob ? go('guild', '军团事务') : '', path ? tab('away', '前往 ' + esc(stars[path.at(-1)].name), { path }) : '')}
 </div>
 ${a.role === 'derrick' ? wellMount(s, y, a) : ''}${airwaves(s, b, y, a)}${a.role === 'proxy' ? hookList(s, y) : ''}<div class="ct-card">${title(station ? '组装前检查' : '部署前检查')}${note(station ? '物资只能在柜子所在站交接。新柜仅授权本人操作，开放访问前请确认锁定数量。' : mob ? '移动设施使用所在位置，离港后请先飞离停靠区。补给坞提供现场换装和存储，牵引机用于收集残骸。' : a.role === 'derrick' ? '请先取样勘探。非本军团主权的零安区锚定时间为常规的六倍。' : primary ? '每星系限一座，锚定后无法移动。观测点保留通航，锚地与邻近设施外缘至少相距 2,048 km。确认后可在星系图的天体列表定位。' : '永久锚地会与已有的空间站、星门、其他设施拉开距离。城塞类建筑有 15 分钟易损期、24 小时锚定和安装核心后的 15 分钟启动阶段。')}
 ${pads(primary ? (permit?.solar&&!permit.site?go('map','量取观测点距离',{tab:'orbits',system:y.system,way:permit.solar.way,anchor:4,sheet:'sights'}):'') : jump('planet', '行星生产', { body: c.i }), jump('cargo', '物资库存', { product: a.id }), jump('course', '锚定技能', { course: a.role === 'proxy' ? 118 : 3 }))}</div>
 </div></div>`
}
function floorList(s, v, b, y, d) {
  const term = String(field(v, 'ys', ''))
    .trim()
    .toLowerCase()
  const list = (y.list || []).filter(
    (q) => !term || [q.title, q.banner, q.name, q.id].join(' ').toLowerCase().includes(term),
  )
  return `<div class="ct-card">
 ${title('设施目录', list.length + ' 处')}
 ${input(v, 'ys', '', '搜索建筑、星系或业主', 'maxlength="32"')}
 <div class="ct-ports" data-key="yards">
 ${list.map((x) => `<button data-key="post-${x.id}" data-site="${x.id}" data-do="ct" data-cmd="choosePost" data-meta='{"id":${x.id}}' aria-pressed="${x.id === d?.id}">${plate(item(s, x.item))}<div><b>${esc(x.title)}</b><small>${esc(x.name)}${x.item===5129?'　'+stellarLabel(x):''}　·　${esc(x.phase)}　·　${ranges(x, y)}</small></div><small class="${x.allowed ? 'ct-good' : 'ct-gold'}">${x.chain?x.chain.until>s.now()?'锚定':'争夺':x.admin ? '管理' : x.policy==='profile'? x.allowed?'可停靠':'分项授权': x.allowed ? '可用' : '受限'}</small></button>`).join('') || empty('未找到设施', 'habitat')}
 </div>
 </div>`
}

const canVisit = (s, b, d, gap) => (d.indoor ? b.docked && d.here : !b.docked && d.here && d.distance <= gap)
const accessAt = (b, y, d) =>
  d.indoor
    ? d.here && b.docked
      ? ''
      : '请停靠至本柜所在站'
    : (d.here && !b.docked && d.distance <= 5) || (!d.mobile && y.system === d.realm && (stationStock(b) || b.docked && d.here))
      ? ''
      : '请接近至 5 km，或在本星系内停靠'
const offer = (y, k) => y.available?.includes(k)
const hasBays = (a) => a.stats?.key || a.role === 'tower' || a.role === 'hub' || a.branch === 'relay'
function fillBar(label, used, max, unit = '', kind = '') {
  return `<div class="ct-gauge">${pair(label, num(used) + ' / ' + num(max) + ' ' + unit)}${meter(pct(used, max), kind)}</div>`
}
function line(s, a, right, detail = '', cls = '', key = '') {
  return `<div class="ct-postline ${cls}" ${key ? 'data-key="' + esc(key) + '"' : ''}>${plate(a)}<div><b>${esc(a?.name || '')}</b><small>${detail}</small></div>${right}</div>`
}
function bodyCard(s, v, b, y, d) {
  const a = item(s, d.item),
    x = y.settings
  const count = d.left || 0
  const ready = Math.max(d.online, d.anchor)
  const whenText =
    ready > s.now() ? pair(d.online > d.anchor ? '启动倒计时' : '锚定倒计时', when(s, ready), 'ct-gold') : ''
  const active = y.available || [],
    free = d.attached ? 0 : y.storage
  const live = d.ready && d.warm
  return `<div class="ct-card">
 ${d.siege?warPanel(s,d,y.mandate):''}
 ${title('设施状态', '编号 ' + d.id)}
 ${badge(s, a, true)}
 ${siteDetails(x)}
 <div class="ct-facts">
 ${pair(d.corp ? '所属军团' : '所属', esc((d.tag ? '[' + d.tag + '] ' : '') + (d.banner || d.owner)))}${pair('访问策略', d.attached ? '仅管理者' : d.policy==='profile'?esc(d.caption||'军团配置'):policies[d.policy])}
 ${d.indoor ? pair('柜内物资', rowsOf(y.locker).length + ' 种') : pair('服务费率', y.decisions?'按服务计费':d.fee + '%')}${pair('登记时间', stamp(x.born))}
 ${d.corp ? pair('服务收入', '军团金库') : ''}
 ${pair('运行阶段', esc(d.phase), live ? 'ct-good' : 'ct-gold')}${pair('坐标', d.indoor ? esc(stationName(d.realm, d.way)) : esc(d.name) + (d.item===5129 ? ' · '+stellarLabel(d) : d.mobile && !d.attached ? '' : ' ' + outerDigits[d.planet] + (d.moon ? '-' + d.moon : '')))}
 ${d.item===5129 ? pair('星系航标',stellarLink(d)) : ''}
 ${whenText}${count ? pair(x.decay ? '自动失效' : '解除锚定', when(s, count), 'ct-gold') : ''}
 ${d.freeze > s.now() ? pair('强化结束', when(s, d.freeze), 'ct-gold') : ''}
 ${d.admin && (y.rate || x.fuel) ? pair('燃料余量', num(x.fuel) + ' 块 · ' + y.rate + ' / h') : ''}
 </div>
 ${
   d.indoor
     ? ''
     : d.layers
         .map((n, j) => n && fillBar(phases[j], n - d.wounds[j], n, '', j === 2 ? 'gold' : ''))
         .filter(Boolean)
         .join('')
 }
 ${repairable(d)?pads(tab('postTab',d.wounds.some(Boolean)?'派舰远修':'查看防护',{k:'relief'},'small')):d.admin && d.wounds.some((n) => n) ? pads(work('检修', 'yardRepair', d, {}, 0, 'small', (d.attached || y.well) && d.freeze > s.now() ? '强化期间不能检修' : accessAt(b, y, d))) : ''}
 </div>
 <div class="ct-card">
 ${permissions(y,d)}
 ${title('可用服务', live ? '在线' : esc(d.phase))}
 ${a.placement ? note(esc(a.placement.station && !d.indoor ? '旧外置存证柜回收后只可在空间站内组装。' : a.placement.text)) : ''}
${a.role === 'leap' ? pads(work('启动转接', 'yardLeap', d, {}, a.id, 'primary', s.self.slingMS ? '正在预热' : !live ? '尚未就绪' : !canVisit(s, b, d, 5) ? '请接近至 5 km' : '')) : ''}
${a.role === 'depot' && d.admin ? pads(jump('survey', '勘探装配', { signalPane: 'gear' }), jump('wing', '无人机舱')) : ''}
 ${active.length ? `<div class="ct-servicepills">${active.map((k) => '<span>' + esc(services[k] || { dock: '现场整备', depot: '移动补给', siphon: '虹吸收集', extract: '月岩开采' }[k] || k) + '</span>').join('')}</div>` : a.placement ? '' : note(live ? '当前仅提供基础服务' : '请检查锚定、供能及服务模块。')}
 ${free ? pair('储物空间', num(free) + ' m³') : ''}
 ${pads(canObserve(d.item) && !b.docked && d.here ? jump('survey', '建筑侦察', {signalPane:'intel', intelID:d.id}) : '', y.well ? tab('postTab', '自动月井', { k: 'well' }, 'primary') : d.admin && hasBays(a) ? tab('postTab', a.role === 'hub' ? '供能调度' : '管理装配', { k: 'rack' }, 'primary') : '', free ? tab('postTab', '仓库', { k: 'custody' }) : '', offer(y, 'exchange') ? tab('postTab', '市场', { k: 'deals' }) : '', !d.mobile && !y.well ? tab('postTab', '生产', { k: 'workshop' }) : '', offer(y, 'clones') ? jump('clinic', '克隆中心') : '', d.admin && !d.attached ? tab('postTab', '访问策略', { k: 'policy' }) : '', learn(d.item, '查看型号'))}
 </div>`
}
function bridge(s, v, b, y, d) {
  if(d.item===5349) return relayDesk(s,v,y,d,accessAt(b,y,d))
  const x = y.settings
  if (!offer(y, 'passage') && !x.bridge) return ''
  const candidates = y.list.filter(
    (a) =>
      a.id !== x.id &&
      a.admin &&
      a.realm !== d.realm &&
      a.warm &&
      a.ready &&
      item(s, a.item).role === 'tower',
  )
  const node = number(v, 'twin', candidates[0]?.id || 0, 0, Number.MAX_SAFE_INTEGER)
  return `<div class="ct-card">${title('中继跃桥', x.bridge ? '已配对' : '单端')}
 ${
   x.bridge
     ? pair('对侧', esc(y.destination || '未连接')) +
       pads(
         act(
           '跃桥通行',
           'bridge',
           { ref: d.id },
           'primary',
           canVisit(s, b, d, 2.5) && entitled(y,d,'passage') ? '' : '请靠近已授权跃桥至 2,500 m',
           '通行将消耗本侧的储备燃料，按舰船实际质量结算。',
         ),
         d.admin ? work('断开连接', 'yardUnpair', d) : '',
       )
     : d.admin
       ? candidates.length
         ? pads(
             option(
               v,
               'twin',
               candidates.map((a) => [a.id, a.name + ' · ' + a.title]),
               node,
               '另一端',
             ),
             work('配对', 'yardPair', d, { node }, 0, 'primary', accessAt(b, y, d)),
           )
         : note('请先在另一星系启用同一管理权限下的跃桥服务。')
       : note('等待业主配对')
 }
 </div>`
}
function defense(s, v, b, y, d) {
  const ticket = s.self?.defenseDeck
  if (ticket?.post === d.id)
    return `<div class="ct-card">
     ${title('驻港火控', ticket.helm ? esc(ticket.helm)+' 正在值守' : '无人值守')}
     ${note(esc(ticket.reason || '停靠期间指挥建筑武器。发射器使用公共储罐中的城防弹药。'))}
     ${pads('<button class="primary" data-do="gunPost">进入驻港火控</button>')}
    </div>`
  const a = item(s, d.item),
    n = a.stats?.tubes
  if (!n || !d.admin) return ''
  const self = y.chair === s.id
  return `<div class="ct-card">
 ${title('城防中队', self ? '已接管' : y.chair ? '有人值守' : '无人值守')}
 <div class="ct-stats">${stat('发射管', n)}${stat('轻型', a.stats.light || 0)}${stat('支援', a.stats.support || 0)}${stat('重型', a.stats.heavy || 0)}</div>
 ${pads(work(self ? '交还控制权' : '接管控制权', 'yardChair', d, {}, 0, 'primary', !d.warm ? '需要先供能' : !canVisit(s, b, d, 30) ? '请接近至 30 km' : y.chair && !self ? '其他人正在值守' : ''), jump('wing', '舰载机舱'))}
 </div>`
}
function materials(s, v, b, y, list) {
  return rowsOf(list)
    .map(([id, n]) => {
      const a = item(s, id),
        stock = fieldStock(b, y, id)
      const missing = Math.max(0, n - stock)
      return line(
        s,
        a,
        pads(
          missing && stationStock(b) && !a.field
            ? quote('补齐', 'dealer', { count: missing, price: a.price }, id, 'small')
            : '',
          learn(id, '市场', 'small'),
        ),
        `<span class="${missing ? 'ct-gold' : 'ct-good'}">${num(stock)} / ${num(n)} 件</span>　${cubic(a.volume * n)}`,
        '',
        'mat-' + id,
      )
    })
    .join('')
}
function civic(s, v, b, y, d) {
  const a = item(s, d.item),
    x = y.settings,
    f = y.flux
  if (a.branch !== 'orbit') return ''
  const need = accessAt(b, y, d)
  const old = a.role === 'customs' && !x.connected
  return `<div class="ct-card">
 ${title(old ? '海关改造' : '行星海关', esc(d.name) + ' ' + outerDigits[d.planet])}
 ${old ? (d.admin ? materials(s, v, b, y, y.customs) + pads(work('建成海关', 'yardComplete', d, {}, 0, 'primary', need || (d.anchor > s.now() && '等待锚定'))) : note('等待所有者完成改造')) : pair('行星服务税率', serviceFee(y,d,'customs'))}
 ${f ? orbital(s, v, { supply: [f] }, 1) : ''}
 ${y.disorder ? pair('栖舱动荡 · 人力损失', '−' + y.disorder + '%', 'ct-gold') : ''}
 ${reagentCard(s,v,d,y,need)}
 ${d.realm === y.system ? pads(jump('planet', '行星基础设施', { body: d.planet })) : ''}
 </div>`
}
function moon(s, v, b, y, d) {
  if (y.well && !y.well.legacy)
    return `<div class="ct-card">${title('潮涌月井', outerDigits[d.planet] + '-' + d.moon)}
  ${d.warm ? pair('本周期完成', when(s, y.settings.paid)) : note(d.admin ? '预装开采服务。请注入燃料块和熔核气后启动。' : '当前未开采')}
  ${y.well.mix ? pair('产物舱', cubic(y.well.used) + ' / ' + cubic(y.well.limit)) : ''}
  ${pads(tab('postTab', '自动月井', { k: 'well' }, 'primary'), learn(7083, '熔核气'))}</div>`
  if (y.moon) {
    const m = y.moon
    return `<div class="ct-card">${title('卫星锚地', outerDigits[d.planet] + '-' + d.moon)}
    ${m.cycle ? pair('牵引作业', m.cycle.paused ? '已暂停' : when(s, y.settings.cultivation, '等待碎裂')) : ''}
    ${m.belt ? pair('矿带消散', when(s, m.belt.close)) : ''}
    ${pads(tab('postTab', '卫星采集', { k: 'lunar' }, 'primary'), jump('survey', '月面取样', { signalPane: 'moon', toMoon: d.planet + '-' + d.moon }))}</div>`
  }
  const x = y.settings,
    small = offer(y, 'siphon')
  if (!d.admin || (!x.cultivation && !offer(y, 'drill') && !offer(y, 'extract') && !small)) return ''
  const days = small ? 6 : number(v, 'pull', 6, 6, 56)
  return `<div class="ct-card">
 ${title(small ? '虹吸收集' : '月岩牵引')}
 ${x.cultivation ? pair('完成倒计时', when(s, x.cultivation)) + pads(work('收集月壤', 'yardCut', d, {}, 0, 'primary', accessAt(b, y, d) || (x.cultivation > s.now() ? '采集中' : ''))) : pads(small ? note('一轮约 1 小时') : form('牵引天数', qty(v, 'pull', 6, 56, 6)), work('启动采集', 'yardMine', d, { days }, 0, 'primary', accessAt(b, y, d)))}
 </div>`
}
function neutralHub(s, b, d) {
  const route = claimCourse(s)
  const link = s.entities.find(e=>e.id === d.ref)?.chain || d.chain
  const run = s.self.systems?.runs?.find(r=>r.target===d.ref)
  const active = route.sysSlot!=null
  return `<div class="ct-card mt-neutral">
    ${title('辖区中枢', '中立托管')}
    ${relayPlate(s,link,run)}
    ${pair(stellarLabel(d),stellarLink(d))}
    ${pair('锚定状态', link.until>s.now()?when(s,link.until):'已就绪')}
    ${pair('本舰接管链', active?names(s,route.product):'尚未装配')}
    ${pair('燃料', '锶包合物 × 1 / 轮')}
    ${pair('接管进度归属', link.holding?esc(link.holding):'无')}
    ${note('联盟成员在太空锁定中枢，启动高槽接管链。首轮用于校准，第二轮开始推进。作用距离取决于型号。')}
    ${pads(jump('systems',active?'操作舰载接管链':'选购与装配接管链',route,'primary'),learn(7689,'补给燃料','small'))}
    </div>
    <div class="ct-card">
    ${title('争夺规则','联盟间竞争')}
    ${note('同盟同时接入不会加速。不同联盟完成校准后相持，留在场上的一方要先清除对手进度。只有胜方才能指定服务、港务权限和人力运输。')}
    ${pads(go('guild','联盟事务',{tab:'alliance'},'small'),learn(8111,'标准型','small'),learn(8112,'二型','small'))}
    </div>`
}
function home(s, v, b, y, d) {
  if (towerID(d?.item)&&y.radio) return `<div class="ct-dual ct-posthome"><div>${bodyCard(s,v,b,y,d)}${pads(tab('postTab','航路管制',{k:'radio'},'primary'))}</div>${radioDetail(s,y,d,accessAt(b,y,d),work)}</div>`
  if (d?.item===5349) return `<div class="ct-dual ct-posthome"><div>${bridge(s,v,b,y,d)}${floorList(s,v,b,y,d)}</div><div>${bodyCard(s,v,b,y,d)}</div></div>`
  if (d?.chain) return `<div class="ct-dual ct-posthome"><div>${floorList(s,v,b,y,d)}<div class="ct-card">${badge(s,item(s,d.item),true)}${pair('坐标',esc(d.name)+' · '+ranges(d,y))}${traffic(s,d,'small')}</div></div><div>${neutralHub(s,b,d)}</div></div>`
  if (d?.attached)
    return `<div class="ct-dual ct-posthome ct-pier"><div>${watch(s, v, b, y, d)}</div><div>${bodyCard(s, v, b, y, d)}${floorList(s, v, b, y, d)}</div></div>`
  return `<div class="ct-dual ct-posthome">
 <div>${floorList(s, v, b, y, d)}${d ? bridge(s, v, b, y, d) + defense(s, v, b, y, d) + civic(s, v, b, y, d) + moon(s, v, b, y, d) : ''}</div>
 <div>${d ? airwaves(s, b, y, item(s, d.item), d) + bodyCard(s, v, b, y, d) : empty('当前没有可用设施', 'habitat') + pads(tab('postTab', '部署设施', { k: 'deploy' }, 'primary'))}</div>
 </div>`
}

function fitChoice(a, m) {
  if (!a || !linked(a)) return false
  if (m.role === 'tower') return a.branch === 'moon'
  if (m.role === 'hub') return a.branch === 'frontier'
  if (m.branch === 'relay')
    return a.branch === 'service' && a.role === (m.role === 'derrick' ? 'drill' : m.role)
  if (a.group === 'rig') return a.stats.size === m.stats.size
  if (a.role === 'heart') return a.stats.key === m.stats.key
  return a.group === 'module' && !['passage', 'beacon', 'barrier'].includes(a.role)
}
function loadSheet(s, v, y, m) {
  const u = y.stats
  const bars = [
    [u.cpu, u.cap, 'CPU', 'tf'],
    [u.power, u.grid, '能量栅格', 'MW'],
    [u.calibration, u.budget, '校准', ''],
    [u.hard, u.limit, '固定挂点', ''],
  ]
  return `<div class="ct-card">
 ${title('机架负载', m.stats?.size ? ['', '小型', '中型', '大型', '超大型'][m.stats.size] : esc(caption(s, m)))}
 <div class="ct-sockets">${[3, 2, 1, 4, 5]
   .filter((k) => u.slots[k])
   .map(
     (k) =>
       `<button data-do="ct" data-cmd="postSlot" data-meta='{"k":${k}}' class="${v.frame === k ? 'selected' : ''}"><small>${k === 4 && m.role === 'tower' ? '组件' : bays[k]}</small><b>${u.used[k]} / ${u.slots[k]}</b><span>${Array.from({ length: Math.min(u.slots[k], 12) }, (_, j) => '<i class="' + (j < u.used[k] ? 'powered' : '') + '"></i>').join('')}</span></button>`,
   )
   .join('')}</div>
 ${bars
   .filter((q) => q[1])
   .map(([a, b, n, k]) => fillBar(n, a, b, k))
   .join('')}

 </div>`
}
function generator(s, v, b, y, d, m) {
  const x = y.settings,
    source = accessAt(b, y, d),
    core = m.stats?.key
  const k = core ? s.products.articles.find((a) => a.role === 'heart' && a.stats.key === core) : null
  if (!core && m.role !== 'tower' && m.branch !== 'relay') return ''
  const span = y.rate ? Math.max(0, x.paid - s.now()) + Math.floor(x.fuel / y.rate) * 3600 : 0
  return `<div class="ct-card">
 ${title('核心与动力', d.ready && d.warm ? '供能中' : esc(d.phase))}
 ${k ? line(s, k, x.kernel ? note('已锁入', 'ct-good') : work('锁入核心', 'yardCore', d, {}, k.id, 'primary', source || (d.anchor > s.now() ? '锚定中' : !fieldStock(b, y, k.id) ? '缺少核心' : '')), '核心规格 ' + core) + (!x.kernel ? localSale(s, b, y, k) : '') : ''}
 <div class="ct-stats">${stat('燃料储备', num(x.fuel))}${stat('消耗', num(y.rate) + ' / h')}${stat('预计可用', span ? remaining(span) : '—')}</div>
 ${depot(s,v,b,y,d,source,fieldStock,localSale)}
 </div>`
}
import {workcellIssue, workcellPreview, productionPanel} from './workcell.js'
import {processorIssue, fittedBoard, fittingPreview} from './stationoptics.js'
import {shelf,shelfRead,shelfSwitch,recoveryBar} from './fittingstore.js'

function rack(s, v, b, y, d) {
  const m = item(s, d.item),
    x = y.settings
  if (y.well && !y.well.legacy) return well(s, v, b, y, d)
  if (!hasBays(m)) return empty('该设施没有装配槽位', 'equipment')
  const bin = shelf(v,y,d,b,stationStock(b))
  const available = a => shelfRead(b,y,a,bin,fieldStock)
  const list = x.parts || [],
    cond = (a) => fitChoice(a, m) && (!v.frame || (a.slot || 4) === v.frame),
    wanted = item(s, v.product)
  const a = cond(wanted)
    ? wanted
    : s.products.articles.find((z) => cond(z) && available(z) && z.role !== 'heart') ||
      s.products.articles.find((z) => cond(z) && z.role !== 'heart')
  const why =
    accessAt(b, y, d) ||
    (!d.ready
      ? '等待锚定、核心或启动完成'
      : x.retire
        ? '正在解除锚定'
        : d.freeze > s.now()
          ? '强化保护中'
          : '')
  if (towerID(d.item)&&x.radio?.builtin) {
    return `<div class="ct-dual"><div>${loadSheet(s,v,y,m)}${generator(s,v,b,y,d,m)}${pads(tab('postTab','航路管制',{k:'radio'}))}</div>${radioDetail(s,y,d,why,work)}</div>`
  }
  if (d.item===5349 && x.drive?.builtin){
    const i=item(s,5411), online=list[0]?.on
    const issue=why||(d.freeze?'请在现场修满护盾或装甲':'')||(!online&&(y.transit?.grid||(x.fuel<2160?'燃料需补至 2,160 块':'')))
    return `<div class="ct-dual"><div>${loadSheet(s,v,y,m)}
      <div class="ct-card">${title('内置桥接服务',online?'在线':'离线')}
      ${line(s,i,work(online?'离线':'上线',online?'yardDisable':'yardEnable',d,{node:0},i.id,'primary',issue),'服务槽 1 · 固定安装')}
      ${pair('服务燃料',num(x.fuel||0)+' 块')}${pair('启动消耗','2,160 块')}${pair('运行消耗','30 块 / 小时')}
      ${note(esc(issue||''),'caution')}${pads(tab('postTab','总览',{k:'home'},'small'),tab('postTab','现场远修',{k:'relief'},'small'),learn(5127,'采购物流网'))}
      </div>${generator(s,v,b,y,d,m)}</div><div>${relayDesk(s,v,y,d,why)}</div></div>`
  }
  if (m.role === 'hub') {
    return powerDesk(s,v,b,y,d,why,{work,shopChoice,fieldStock,localSale,fits:(type)=>fitChoice(type,m)})
  }
  const lock = a && (why || (!available(a) ? '所选仓库没有可安装的库存' : ''))
  const ordnanceBlock = (part,offline=false) => {
    const rig=processorIssue(s,y,part)||workcellIssue(s,y,part)
    if(rig)return rig
    const kind=({1548:'制导炸弹发射器',4186:'点防御炮'})[part?.stats?.family]
    if (!kind) return ''
    if (m.stats?.size<3) return kind+'需要大型或超大型建筑'
    return !offline&&stars[y.system]?.security>=.5 ? '高安航区禁止上线'+kind : ''
  }
  const fitting = a && a.role !== 'heart'
  return `<div class="ct-dual">
 <div>${loadSheet(s, v, y, m)}
 ${fittedBoard(s,y)}
 <div class="ct-card">
 ${title('已装配', list.length + ' 件')}
 ${list.length?recoveryBar(y,d,bin,stationStock(b)):''}
 ${
   list
     .map((p, node) => {
       const i = item(s, p.item)
       const busy = why || (p.done > s.now() ? '锚定中' : '')
       const state = p.done > s.now() ? when(s, p.done) : p.on ? '在线' : '离线'
       const mag = p.clip
       const rounds = i.stats?.family && (i.branch==='guard'||i.role==='repel') ? (mag?.charge?'　'+esc(item(s,mag.charge).name.split(' · ')[0])+' × '+num(mag.units||0):'　空仓') : ''
       const busyUntil=Math.max(mag?.cycle||0,mag?.reload||0)/1000
       return line(
         s,
         i,
         pads(
           i.slot !== 5
             ? work(
                 p.on ? '离线' : '上线',
                 p.on ? 'yardDisable' : 'yardEnable',
                 d,
                 { node },
                 i.id,
                 'small',
                 busy || (!p.on && ordnanceBlock(i)),
               )
             : '',
           work(
             i.slot === 5 ? '销毁' : '卸下',
             'yardRemove',
             d,
             { node, bin: i.slot === 5 ? '' : bin },
             i.id,
             'small',
             busy || (busyUntil>s.now()?'发射或装弹尚未结束':'') || (p.on && i.branch === 'service' ? '先离线' : ''),
           ),
         ),
         `${bays[i.slot] || '组件'}　<span class="${p.on ? 'ct-good' : 'ct-gold'}">${state}</span>${rounds}`,
         '',
         'part-' + node + '-' + p.item,
       )
     })
     .join('') || note('选择合适的槽位，安装建筑装备、改装件或服务模块。')
 }
 </div>
 ${generator(s, v, b, y, d, m)}
 </div>
 <div class="ct-card">
 ${title('安装组件', v.frame ? bays[v.frame] : '全部槽位')}
 ${shelfSwitch(y,b,d,bin,a,stationStock(b),fieldStock)}
 ${shopChoice(s, v, b, y, 'part', cond, a?.id, '组件', available)}
 ${a ? badge(s, a, true) + fittingPreview(y,a) + workcellPreview(y,a,s) + preflight(s, b, a) + localSale(s, b, y, a) + pads(fitting ? work('装配', 'yardFit', d, {bin}, a.id, 'primary', ordnanceBlock(a)||lock) : work('锁入核心', 'yardCore', d, {}, a.id, 'primary', accessAt(b, y, d) || x.kernel ? '已安装核心或距离过远' : ''), fitting && a.branch !== 'service' && a.slot !== 5 ? work('离线安装', 'yardFit', d, { mode: 'offline', bin }, a.id, '', ordnanceBlock(a,true)||lock) : '') + note(esc((fitting ? why||ordnanceBlock(a) : '') || (a.slot === 5 ? '改装件永久绑定，拆除即损毁。' : a.branch === 'service' ? '服务安装后需手动上线，启动时消耗燃料。' : '')), 'caution') + dataSheet(s, a) : note('没有对应的组件')}
 </div></div>`
}

function refit(s, v, b, y, d) {
  if (!(item(s, d.item).stats?.key || offer(y, 'depot') || offer(y, 'dock'))) return ''
  const drafts = (s.brief.career.designs || []).filter((z) => unpack(s, z.code)?.hull === (s.self.class || 0))
  const aim = field(v, 'designCode', '').trim() || field(v, 'design', drafts[0]?.code || '')
  const why = !canVisit(s, b, d, 2.5)
    ? '请接近至 2,500 m'
    : !d.warm
      ? '设施未供能'
      : !unpack(s, aim)
        ? '请选择或粘贴方案'
        : aim === fitted(s)
          ? '已是当前装配'
          : ''
  return `<div class="ct-card">
 ${title('现场整备', vehicleSpec(s.catalog, s.self.class || 0).name)}
 ${
   drafts.length
     ? form(
         '已保存的方案',
         option(
           v,
           'design',
           drafts.map((z) => [z.code, z.name]),
           drafts[0].code,
           '装配方案',
         ),
       )
     : ''
 }
 ${form('指定装配码', input(v, 'designCode', '', 'SW2-…', 'maxlength="48"'))}
 ${note('在补给坞 2,500 m 内更换配置，使用随船设备。请先关闭在用设备并召回无人机。')}
 ${entitled(y,d,'refit') ? pads(jump('survey', '装配勘探仪器', { signalPane: 'gear' }), jump('wing', '整备无人机')) : ''}
${pads(work('应用装配', 'yardRefit', d, { aim }, 0, 'primary', why), go('ship', '舰船装配', { tab: 'outfit' }))}
 </div>`
}
function custody(s, v, b, y, d) {
  const shared = d.mobile || (d.admin && v.bucket === 'shared'),
    bin = shared ? y.locker : y.private
  const load = stationStock(b) ? { ...b.stock } : { ...b.cargo }
  if (!stationStock(b)) for (const [id, n] of rowsOf(y.barge)) load[id] = (load[id] || 0) + n
  const ids = [...new Set([...rowsOf(bin), ...rowsOf(load)].map(([k]) => k))]
  const current = ids.includes(v.product) ? v.product : ids[0] || v.product || 5006
  const a = item(s, current)
  const numIn = loadOf(load, current),
    stored = loadOf(bin, current)
  const req = { count: number(v, 'storeLots', 1), mode: shared ? 'shared' : '' }
  const sealing = canSeal(item(s, d.item)),
    seals = y.settings.seals,
    frozen = loadOf(seals, current),
    canTake = stored - frozen,
    access = sealing
      ? !d.allowed
        ? '未授权使用此柜'
        : !canVisit(s, b, d, 2.5)
          ? d.indoor
            ? '请停靠至本柜所在站'
            : '请接近至 2,500 m'
          : ''
      : ''
  const quota = y.storage,
    why = access || accessAt(b, y, d)
  const deposits = (y.settings.stalls || []).filter((x) => x.pilot === s.id)
  const reserve = shared ? 0 : deposits.reduce((r, x) => r + item(s, x.item).volume * x.count, 0)
  const list = (rows, key, heading) => {
    const text = String(field(v, key, ''))
      .trim()
      .toLowerCase()
    const withStock = rowsOf(rows).filter(
      ([id]) => !text || String(id).includes(text) || item(s, id).name.toLowerCase().includes(text),
    )
    return `<div class="ct-card">
    ${title(heading, withStock.length + ' 种')}
    ${key === 'inside' && quota ? fillBar(reserve ? '已用容量（含挂牌）' : '已用容量', Math.ceil((pileSize(s, bin) + reserve) / 1000), quota, 'm³') : ''}
    ${rowsOf(rows).length > 8 ? input(v, key, '', '搜索仓库') : ''}
    <div class="ct-ports ct-wares" data-key="${key}">
    ${withStock.map(([id, n]) => `<button data-do="ct" data-cmd="set" data-key="w${id}" data-meta='{"product":${id}}' aria-pressed="${id === current}">${plate(item(s, id))}<div><b>${names(s, id)}</b><small>${cubic(item(s, id).volume * n)}${key === 'inside' && sealing && seals?.[id] ? '　·　已锁定 ' + num(seals[id]) : ''}</small></div><span>× ${num(n)}</span></button>`).join('') || note('没有可用物资')}
    </div></div>`
  }
  return `<div class="ct-dual">
 <div>
 ${d.admin && !d.mobile ? chooser(shared ? 'shared' : 'mine', { mine: '我的仓库', shared: '公共储罐' }, 'bucket') : ''}
 ${list(bin, 'inside', sealing ? '柜内物资' : shared ? '公共储罐' : '建筑个人仓库')}
 ${list(load, 'outside', stationStock(b) ? '本地空间站' : '随舰物资')}
 </div><div>
 <div class="ct-card">
 ${title('保管与提取', d.indoor ? '站内交接' : stationStock(b) ? '站内驳运' : b.docked ? '城塞内交接' : '现场交接')}
 ${a ? badge(s, a, true) : ''}
 <div class="ct-stats">${stat('设施保管', num(stored))}${stat(stationStock(b) ? '空间站' : '货舱', num(numIn))}${stat('本批体积', cubic((a?.volume || 0) * req.count))}</div>
 ${pads(form('交割数量', qty(v, 'storeLots')), work('存入', 'yardKeep', d, req, current, 'primary', access || (d.admin&&shared?accessAt(b,y,d):disabled(b, y, d)) || (!d.warm ? '未供能' : numIn < req.count ? '可用数不足' : '')), work('取出', 'yardTake', d, req, current, '', why || (canTake < req.count ? (frozen ? '锁定物资需先解锁' : '可用数不足') : '')))}
 ${sealing ? sealPanel(s, v, b, y, d, { why, current, frozen, canTake, req }) : ''}
 ${note(why || (sealing ? '有权限的驾驶员可以取走未锁定的物资。只有柜主可以变更锁定数量。' : !quota ? '此设施没有可用储物空间' : shared ? '管理员共用库存。值守员可在驻港火控装填这里的弹药。主权中枢从这里消耗试剂。' : '挂牌占用个人仓库容量，成交时释放。拥有者关闭访问权限后仍可取回存货。'))}
 ${pads(jump('cargo', '物资库存', { product: current }), !shared && offer(y, 'exchange') ? tab('postTab', '挂牌出售', { k: 'deals', product: current }) : '', a ? learn(a.id, '区域市场') : '')}
 </div>
 ${refit(s, v, b, y, d)}
 </div></div>`
}
function deals(s, v, b, y, d) {
  const sales = y.settings.stalls || [],
    term = String(field(v, 'saleFind', ''))
      .trim()
      .toLowerCase()
  const items = rowsOf(y.private)
  const current = items.some(([id]) => id === v.product) ? v.product : items[0]?.[0]
  const a = item(s, current)
  const n = number(v, 'sellLots', 1, 1, 10000),
    price = number(v, 'askPrice', a?.price || 1)
  const why = accessAt(b, y, d)
  const closed = why || (!entitled(y,d,'exchange') ? '无访问权' : !offer(y, 'exchange') ? '交易所未上线' : '')
  const days = number(v, 'span', 7)
  const results = sales
    .filter((x) => [x.item, titleOf(s, x.item), x.name].join(' ').toLowerCase().includes(term))
    .sort((x, y) => x.price - y.price || x.ref - y.ref)
  return `<div class="ct-dual">
 <div class="ct-card">
 ${title('本设施卖单', results.length + ' 笔')}
 ${input(v, 'saleFind', '', '查找商品、编号或卖家', 'maxlength="48"')}
 ${
   results
     .map((x) => {
       const owns = x.pilot === s.id
       const count = owns ? x.count : number(v, 'buy' + x.ref, 1, 1, x.count)
       return `<div class="ct-offer" data-key="sale-${x.ref}">
  ${line(s, item(s, x.item), '<b>' + credit(x.price) + '</b>', esc(x.name) + '　·　剩余 ' + num(x.count) + ' 件' + (owns&&x.postedFee?'　·　签约费率 '+(x.postedFee-1)/100+'%':''))}
  ${pads(note(when(s, x.until, '等待清算')), owns ? '' : qty(v, 'buy' + x.ref, 1, x.count), work(owns ? '撤销挂牌' : '购买 · ' + credit(x.price * count), owns ? 'yardCancel' : 'yardDeal', d, { node: x.ref, count, price: x.price }, x.item, owns ? 'small' : 'small primary', owns ? why : closed))}
  </div>`
     })
     .join('') || empty('没有匹配的卖单', 'market')
 }
 </div>
 <div>
 <div class="ct-card">
 ${title('挂牌出售', '成交费率 ' + serviceFee(y,d,'exchange'))}
 ${
   a
     ? `${form(
         '个人仓库',
         option(
           v,
           'listing',
           items.map(([id, n]) => [id, titleOf(s, id) + ' × ' + n]),
           current,
           '挂牌商品',
         ),
       )}
 ${badge(s, a, true)}
 ${pads(form('数量', qty(v, 'sellLots', 1, 10000)), form('单价 CR', qty(v, 'askPrice', a.price)), form('有效期', selectDay(v)))}
 ${pair('总价', credit(n * price))}
 ${pads(work('挂牌出售', 'yardList', d, { count: n, price, days }, a.id, 'primary', closed || (n > loadOf(y.private, current) ? '库存不足' : '')), learn(a.id, '区域比价'))}`
     : note('先把商品存入这座建筑的个人仓库。')
 }
 ${note(esc(closed), 'caution')}
 ${pads(tab('postTab', '个人仓库', { k: 'custody', bucket: 'mine' }), jump('market', '货款结算', { product: a?.id || 6606 }))}
 </div>
 <div class="ct-card">${title('本地交割')}${note('此处的委托仅限这座设施。买入直接进入个人仓库，出售所得转入市场待结算。撤销和到期的物资退回本设施。')}</div>
 </div></div>`
}

function workshop(s, v, b, y, d) {
  const k = selectedType(s, v),
    a = item(s, k),
    n = number(v, 'runs', 1, 1, runLimit(a)),
    m = b.item === k && y.plan?.batches === n && (!a.dossier || (b.request.blueprint||0)===(chosenDossier(v,a).blueprint||0)) && y.plan
  const invalid = batchProblem(v, 'runs', m?.ceiling || runLimit(a))
  const jobs = y.jobs || [],
    mine = jobs.filter((j) => j.user === s.id)
  const guard = m?.reactor?.remote ? m.reactor.distance||'' : accessAt(b, y, d)
  const choice = materialSelection(v,b,d,m)
  const shortage = choice.pick?.missing && '请先补齐选定仓库中的原料'
  const valid = (a) =>
    a.group !== 'study' &&
    a.role !== 'heart' && ![5401,5402,5411].includes(a.id) &&
    !(a.id >= 5335 && a.id <= 5339) &&
    !(a.group === 'supply' && !a.fabrication && !hasKeel(a) && !['stores', 'partial','siegeStock','flak'].includes(a.branch)) &&
    a.branch !== 'prize' &&
    a.branch !== 'seal' &&
    a.branch !== 'accelerator'
  return `<div class="ct-dual">
 <div>
 ${y.console ? refineryPanel(s,v,b,y,a,m) : chooseReactor(s,y,a)}
 <div class="ct-card">
 ${title('设施生产', mine.length + ' 条占用')}
 ${shopChoice(s, v, b, y, 'make', valid, k, '产品')}
 ${badge(s, a, true)}
 ${pads(form('生产批次', qty(v, 'runs', 1, m?.ceiling || runLimit(a), 1, '生产批次')), tab('refresh', '计算配方', {}, 'small'), a.fabrication ? jump('market','生产工艺',{product:a.id,stall:'tooling',fields:{shopRuns:n,match:String(a.id)}},'small') : '', learn(a.id, '市场', 'small'))}
 ${
   m
     ? `${m.baseSeconds ? assemblyHeading(s,m,true)+preflight(s,b,a) : `<div class="ct-facts">
 ${pair('所需服务', services[m.service] || esc(m.service))}
 ${pair('批次上限', num(m.ceiling))}
 ${pair('产出', num(m.units) + ' 件')}${pair('耗时', remaining(m.seconds))}
 ${pair('安装费用', credit(m.fee))}${pair('产出体积', cubic(m.units * a.volume))}
 </div>`}
 ${dossierPicker(s,v,a,m)}
 ${reactionFees(m)}
 ${productionTraining(s,b,a)}
 ${productionPanel(s,m.performance)}
 ${note(esc(invalid || m.why || guard), 'caution')}
 ${pads(work(m.hull?'签署整舰工单':'开始生产', 'yardBuild', d, { count:n, ...choice.params }, a.id, 'primary', invalid || guard || m.why || shortage || (!entitled(y,d,m.service) ? '缺少访问权限' : '')))}`
     : note(b.item === k && b.request.count === n ? '该商品无法通过本设施制造。' : '正在计算材料需求…')
 }
 </div>
 ${moon(s, v, b, y, d)}
 </div>
 <div>
 ${
   m
     ? materialPanel(s,v,b,d,m,choice)
     : ''
 }
 <div class="ct-card">
 ${title('生产队列', jobs.length + ' / 128')}
 ${jobs.map((j) => line(s, item(s, j.product), j.user === s.id ? receiving(b,d,j,(y.console?.remote && item(s,j.product)?.fabrication?.formula ? y.console.distance||'' : accessAt(b,y,d)) || (j.pause ? '已暂停' : j.until > s.now() ? '未完成' : ''),work, y.console?.remote && item(s,j.product)?.fabrication?.formula) : note('他人委托'), (item(s,j.product)?.role==='keel'?'整舰 1 艘':num(j.units)+' 件'+(j.private?' · 设施个人仓':'')) + ' · ' + (j.pause ? '已暂停' : when(s, j.until, '可以交付'))+(j.blueprint?' · 蓝图 #'+j.blueprint+' 扣 '+j.units+' 次':''), '', 'job-' + j.id)).join('') || note('暂无生产任务')}
 </div></div></div>`
}
function titleEditor(s, v, d) {
  if (!d.admin || !hasDock(d.item)) return ''
  const name = String(field(v, 'newPostTitle', d.title)).trim()
  const count = [...name].length
  const problem = !count || count > 24 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)
    ? '请输入 1 至 24 个字符的单行名称' : ''
  const reason = problem || (name === d.title ? '请输入新名称' : '')
  return `<div class="ct-card title-editor">
    ${title('城塞改名', count + ' / 24')}
    ${form('城塞名称', input(v, 'newPostTitle', d.title, '新城塞名称', 'maxlength="48" spellcheck="false"'))}
    ${note(problem || '更名保留全部泊位和访问权限。', problem ? 'alert' : '')}
    ${pads(work('更改名称', 'yardRename', d, { aim: name }, 0, 'primary', reason))}
  </div>`
}
export function after(c) {
  plotAfter(c)
  const el = c.v.editTitle && document.querySelector('#content [data-ct="newPostTitle"]')
  if (!el) return
  c.v.editTitle = false
  el.focus({ preventScroll: true })
  el.select()
  el.scrollIntoView({ block: 'nearest' })
}
function policy(s, v, b, y, d) {
  const x = y.settings,
    perm = perms(v, x),
    aim = String(field(v, 'permit', '')).trim()
  const users = Object.entries(x.guests || {})
  const at = accessAt(b, y, d),
    repackAt = (x.register?.at(-1)?.at || 0) + 21 * 86400
  const sealed = canSeal(item(s, d.item))
  if (sealed) {
    perm.r.price = 0
    perm.r.slot = 0
  }
  return `<div class="ct-dual">
 <div>
 ${titleEditor(s, v, d)}
 ${canObserve(d.item) && d.item!==5129 ? clockPanel(s, x, perm.r.slot, d.profile
   ? work('撤销排期','yardClock',d,{slot:x.timer},0,'small')
   : work('撤销排期','yardPermit',d,{slot:x.timer, price:x.fee, mode:x.policy},0,'small')) : ''}
 <div class="ct-card">
 ${d.profile?title('军团配置',esc(d.caption))+
   note('每项服务的访问名单和费率由军团统一维护。切换配置不改变防护时区。')+
   pads(profileDesk(d),profileDesk(d,6))+
   pads(form('防护 UTC',qty(v,'clock',perm.r.slot,23,0,'防护小时')),work('更改防护时区','yardClock',d,{slot:perm.r.slot},0,'primary')):
   (d.corp?pads(profileDesk(d)):'')+` ${title(sealed ? '访问权限' : '访问与费用', d.attached ? '仅管理者' : policies[d.policy])}
 ${sealed ? form('访问策略', option(v, 'policy', policies, perm.r.mode, '访问策略')) + note('驾驶员名单优先于访问策略。开放访问后，对方可以取走全部未锁定库存。', 'caution') : perm.html + (canObserve(d.item) && d.item!==5129 ? '' : pair('防护时段', String(x.timer).padStart(2, '0') + ':00 UTC'))}
 ${pads(work('保存访问策略', 'yardPermit', d, perm.r, 0, 'primary'))}`}
 </div>
 <div class="ct-card">
 ${d.siege?warControls(s,b,d):` ${title(d.indoor ? '重新包装' : '设施回收', esc(d.phase))}
 ${d.indoor ? pair('存证等待', when(s, repackAt, '已满足')) : ''}
 ${x.retire ? pair('解除锚定', when(s, x.retire)) : ''}
 ${note(item(s, d.item).placement?.spent ? '一次性设施将在寿命结束后自行消失。' : d.indoor ? '清空物资，最后一条记录满 21 天后可在此站重新包装。' : d.mobile ? '先清空存货，并驾驶舰船接近至 2,500 m。' : '解锚前请卸下可拆卸配件，交付所有作业、撤下卖单并清空仓库。回收时改装件会被销毁。', 'caution')}
 ${item(s, d.item).placement?.spent ? '' : pads(d.mobile || (x.retire && x.retire <= s.now()) ? work(d.indoor ? '重新包装' : '回收设施', 'yardScoop', d, {}, d.item, '', d.indoor ? at || (repackAt > s.now() ? '最近一条记录不足 21 天' : rowsOf(y.locker).length ? '请先清空存货' : '') : d.mobile && !canVisit(s, b, d, 2.5) ? '接近至 2,500 m' : at) : x.retire ? work('中止解锚', 'yardAbort', d) : work('开始解锚', 'yardRemoveAll', d, {}, 0, '', item(s, d.item).branch === 'orbit' && d.ready ? '运营中的海关或吊港无法解锚' : ''))}`}
 </div>
 </div><div class="ct-card">
 ${d.profile?permissions(y,d):` ${title('驾驶员访问名单', users.length + ' / 64')}
 ${input(v, 'permit', '', '驾驶员 ID', 'maxlength="32"')}
 ${pads(
   ...[
     [1, '允许访问'],
     [-1, '拒绝访问'],
   ].map(([slot, name]) =>
     work(name, 'yardGuest', d, { aim, slot }, 0, slot === 1 ? 'primary' : '', aim ? '' : '请输入驾驶员 ID'),
   ),
 )}
 ${users.map(([id, n]) => pair(esc(id), pads(note(n === 1 ? '允许' : '拒绝', n === 1 ? 'ct-good' : 'ct-bad'), work('移除', 'yardGuest', d, { aim: id, slot: 0 }, 0, 'small')))).join('') || note('未单独指定权限的驾驶员按默认策略访问。')}`}
 </div></div>`
}
// The contact and the asset desk spend the same lot tickets. Never offer a
// protected delivery, a nearby wreck with the same name, or a second roll.
function claimCargo(s, v, y, o, why, fromRuin = false) {
  if (o.piece?.serial)
    return line(s, item(s, o.piece.base), pads(
      jump('systems', '序号 #' + o.piece.serial, { sysTab: 'prism', psMode: 'vault', psId: o.piece.serial }, 'small'),
      quote(o.free ? '拾取' : '提取', 'prismClaim', { ticket: o.id, profile: o.piece.serial }, 0, 'small', why),
    ), '重构')
  const rows = rowsOf(o.sealed)
  const limit = ([id, n]) => Math.min(n, y.ruinRoom?.[id] ?? n)
  if (fromRuin) rows.sort((a, b) => Number(!limit(a)) - Number(!limit(b)) || a[0] - b[0])
  return rows.map(([id, n]) => {
    const a = item(s, id)
    const key = 'lot' + o.id + '-' + id
    const fit = fromRuin ? limit([id, n]) : n
    const initial = fit || 1
    const count = number(v, key, initial, 1, n)
    const blocked = why || (count > fit ? '可装载 ' + num(fit) + ' 件' : '')
    const measure = fromRuin ? '　' + cubic(a.volume) + ' / 件' +
      (fit < n ? (fit ? '　可装 ' + num(fit) : '　舱容不足') : '') : ''
    return line(s, a, pads(
      qty(v, key, initial, n),
      work(o.free ? '拾取' : '提取', 'yardRelease', o, { count }, id, fromRuin ? 'small primary' : 'small', blocked),
    ), '× ' + num(n) + measure, '', fromRuin ? key : '')
  }).join('')
}

function wreckHold(s, v, b, y) {
  const e = s.entities.find((entity) => ruinNumber(entity) === v.ruin)
  const crates = (y.claims || []).filter((o) => o.free && o.ruin === v.ruin && o.drop + 7200 > s.now())
  const atSite = inRuinRange(e) && !b.docked && s.self?.action !== 'slip'
  const cargo = atSite ? crates.sort((a, b) => a.id - b.id).map((o) => claimCargo(s, v, y, o, '', true)).join('') : ''
  const until = crates.length ? '剩余 ' + when(s, crates[0].drop + 7200) : ''
  return `<section class="ct-card" data-port-ruin="${v.ruin}">
    ${title(esc(e?.name || '城塞废墟'), atSite && cargo ? until : '')}
    ${note('距废墟外缘 2,500 米内可拾取。物资由在场驾驶员共享，确认后装入本舰。')}
    ${pair('货舱剩余', num(b.room) + ' m³')}
    ${cargo || empty(b.docked ? '请先离港' : !e ? '废墟已消散或不在本航区' : !atSite ? '请先抵近废墟外缘' : e.badge === '已拾空' ? '现场物资已拾空' : '请重新查看废墟物资', 'cargo')}
    ${pads(jump('cargo', '查看货舱'), tab('postTab', '全部资产转移', { k: 'safety' }, 'small'))}
  </section>`
}

function safety(s, v, b, y) {
  return `<div class="ct-dual">
 <div class="ct-card">
 ${title('安全转移', num(y.claims?.length || 0) + ' 份')}
 ${note('常规航区的封存货物在 5 天后可在原星系空间站领取，费用为估价的 0.5%。满 20 天后也可异地取回，费用为 15%。')}
 ${note('残存物资保留 2 小时。驻港废墟中的物资需离港并靠近到外缘 2,500 米内才能查看和拾取。', 'caution')}
 </div>
 <div>${
   (y.claims || [])
     .map((o) => {
       const end = o.drop + 86400 * (y.system === o.realm ? 5 : 20)
       const why = o.free
         ? b.docked
           ? '先离港'
           : o.ruin && !inRuinRange(s.entities.find((e) => ruinNumber(e) === o.ruin))
             ? '请靠近到废墟外缘 2,500 米内'
             : ''
         : !b.docked
           ? '请先停靠'
           : end > s.now()
             ? '尚在转移'
             : ''
       return `<div class="ct-card">
  ${title((o.corp ? '军团 · ' : '') + esc(o.title), o.free ? '剩余 ' + when(s, o.drop + 7200) : when(s, end, '可以领取'))}
  ${pair('原星系', esc(o.realm < 4096 ? stars[o.realm].name : seaName(o.realm)))}
  ${claimCargo(s, v, y, o, why)}
  </div>`
     })
     .join('') || empty('暂无待领物资', 'cargo')
 }</div></div>`
}
const lunar = (s, v, b, y, d) => lunarWorks(s, v, b, y, d, accessAt(b, y, d))
const well = (s, v, b, y, d) => automatedWell(s, v, b, y, d, accessAt(b, y, d), fieldStock, localSale)
const panes = {
  relief,
  orbitals: orbitalRights,
  workforce: (s, v, b, y, d) => workforce(s, v, b, y, d, accessAt(b, y, d)),
  relays: relayBoard,
  radio:(s,v,b,y,d)=>`<div class="ct-dual nt-board">${systemPanel(s,y)}${d&&y.radio?radioDetail(s,y,d,accessAt(b,y,d),work):radioGuide(s,y)}</div>`,
  schedules: (s,v,b,y,d) => schedulePanel(s,v,b,y,d,d ? accessAt(b,y,d) : ''),
  archives: archiveRoll,
  anchorage: (s, v, b, y) => registerPermits(s, v, b, y, location(s, v, b, y)),
  well,
  lunar,
  mill,
  register,
  jumps,
  deploy,
  home,
  rack,
  airStore: (s,v,b,y,d) => wingDepot(s,v,b,y,d,work,accessAt(b,y,d)),
  custody,
  deals,
  workshop,
  policy,
  safety,
}
export function render(s, v, b) {
  const y = b.pages?.stead
  if (!y) return empty('正在读取设施清单', 'habitat')
  if (v.yardTab === 'safety' && v.ruin) return wreckHold(s, v, b, y)
  const d = y.current
  let k = byDefault(s, v, y)
  if(!d && k==='workshop' && item(s,v.product)?.fabrication?.formula) return head(s,v,b,y,d,'home') + chooseReactor(s,y,item(s,v.product))
  if(!d && k==='workshop' && hasKeel(item(s, v.product))) {
    return head(s,v,b,y,d,'home') + `<div class="ct-pad"><div class="ct-card">
     ${title('尚未选择船台')}
     ${note('本地没有可用设施。可前往有工业服务的星系，或在符合安等要求的地点部署工程坞。')}
     ${pads(jump('market','核对材料',{product:v.product,stall:'build'}),tab('postTab','部署工程坞',{k:'deploy',product:5342},'primary'))}
    </div></div>`
  }
  if (!modes(y, d, d && item(s, d.item))[k]) k = d ? 'home' : v.focusPost ? 'home' : 'deploy'
  return head(s, v, b, y, d, k) + panes[k](s, v, b, y, d)
}
function changePost(c, n, tab) {
  const { v } = c
  leavePlot(v)
  clearDraft(v)
  v.focusPost = n
  delete v.writPorts
  delete v.siloPost
  delete v.upgradeRow
  v.moonPage = 0
  v.yardTab = tab || 'home'
  v.frame = 0
  v.bucket = 'mine'
  v.fields = {}
  c.need()
  c.refresh()
}
export function signed(c, m) {
  const v = c.v,
    y = m.pages?.stead
  if (m.done === 'yardLeap')
    setTimeout(() => {
      if (c.v === v && v.receipt?.text === m.message) c.close()
    }, 400)
  if (m.done === 'yardDeploy' || m.done === 'yardRebuild') {
    leavePlot(v)
    const owned = (y?.list || [])
      .filter((x) => x.owner === c.s.id && x.item === m.item)
      .sort((a, b) => b.id - a.id)
    v.focusPost = owned[0]?.id || 0
    v.yardTab = 'home'
    v.fields = {}
  }
  if (m.done === 'yardPorts') {delete v.writPorts; c.s.request('social', { note: c.s.search || '' })}
  if (m.done === 'yardPermit' || m.done === 'yardClock') {
    delete v.fields?.clock
    delete v.fields?.policy
    delete v.fields?.fee
  }
  if (m.done === 'yardWorkforce') clearDraft(v)
  if (m.done === 'yardPrioritize') v.upgradeRow = m.request.link || 0
  if (m.done === 'yardRemove') delete v.upgradeRow
  if (m.done === 'yardScoop') {
    v.focusPost = 0
    v.yardTab = ''
    v.fields = {}
    v.product = 0
  }
  if (m.done === 'yardDeal' || m.done === 'yardTake' || m.done === 'yardKeep') v.product = m.item
  if (m.done === 'yardList') delete v.fields?.listing
  if (m.done === 'yardGuest') delete v.fields?.permit
  if (m.done === 'yardRename') {
    delete v.fields?.newPostTitle
    c.s.request('social', { note: c.s.search || '' })
  }
}
export function receive(c, m) {
  plotUpdate(c,m)
  if (m.type === 'survey') {
    if (m.done === 'dispatch') c.open('scan', { tab: 'signal', signalPane: 'scan' })
    if (m.status) c.v.problem = m.status
    return
  }
  if (m.type !== 'workshop' || m.request.action || m.request.page !== 'stead') return
  const { v } = c,
    y = m.pages?.stead
  if (!y || v.ruin || y.current || !y.list?.length || (m.request.ticket && v.focusPost !== m.request.ticket)) return
  const a = item(c.s, v.product)
  if (!v.yardTab && deployable(a)) v.yardTab = 'deploy'
  if (!v.yardTab && linked(a)) v.yardTab = 'rack'
  const plant = v.yardTab==='workshop' && a?.fabrication?.formula && y.list.find(x=>x.item===5344||x.item===5345)
  const moored = v.yardTab==='mill' && y.list.find(x=>x.id===m.millBerth)
  v.focusPost = moored?.id || plant?.id || y.list[0].id
  c.need()
}
function retainSeat(v) {
  return { solarLongitude:field(v,'solarLongitude',60), placeBody: field(v, 'placeBody', v.planetRef || 1), postMoon: field(v, 'postMoon', 1) }
}
export function action(cmd, x, c, ev) {
  if (solarAction(cmd,x,c,ev))return
  const { v, s, route } = c
  if(plotAction(cmd,x,c))return
  if(cmd==='postTab'||cmd==='usePermit'||cmd==='inspectPortfolio')leavePlot(v)
  if(['frAcquire','frPulse','frLight'].includes(cmd))return fieldOrder(cmd,x,c)
  if(cmd==='ntSelect'){
    changePost(c,x.site,x.page)
    document.querySelector('.ct-window')?.scrollTo(0,0)
    return
  }
  if(cmd==='relayChoose'||cmd==='relayInspect'){
    const filter=v.fields?.relaySearch
    changePost(c,x.site,cmd==='relayChoose'?'relays':'home')
    if(cmd==='relayChoose'&&filter){v.fields.relaySearch=filter;c.refresh()}
    if(cmd==='relayInspect') document.querySelector('.ct-window')?.scrollTo(0,0)
    return
  }
  if (cmd === 'citadelDock') {
    const issue = dockIssue(s, citadel(s, x.ref))
    if (issue) return c.toast(issue)
    c.close()
    return c.act('citadelDock', x.ref)
  }
  if (cmd === 'postDock' && s.scene.sector.id === x.realm) {
    c.close()
    return route.start([], true, x.way)
  }
  if (cmd === 'lunaTouch') {
    if (!s.entities.find((e) => e.id === x.id && e.hp > 0 && moonType(e) === x.ore)) return c.need()
    c.select(x.id)
    if (s.selected === x.id) {
      c.close()
      c.act('assay')
    }
    return
  }
  if(cmd==='siloOpen'){
    v.siloPost=x.port
    if (x.star === s.scene.sector.id || v.siloBook==='own') {
      v.focusPost=x.port
      delete v.fields?.securedUnits
      c.need()
    }
    c.refresh()
    document.querySelector('.rs-detail')?.scrollIntoView({block:'nearest'})
    return
  }
  if(cmd==='siloSelect'){
    const e=s.entities.find(e=>e.silo?.port===x.port)
    if(!e||s.self.docked)return c.need()
    c.close()
    c.select(e.id)
    if(x.order) c.act(e.distance>30 && s.self.reagent?.port!==x.port?'approach':'siloLink',e.id)
    return
  }
  if (cmd === 'choosePost') return changePost(c, x.id)
  if (cmd.startsWith('crew')) return crewAction(cmd,x,c)
  if (cmd === 'dispatchBack') {
    const active = document.querySelector('.dispatch-row[aria-pressed=true]') || document.querySelector('.dispatch-order')
    active?.scrollIntoView({ block: 'center' })
    return
  }
  if (cmd === 'dispatchSelect' || cmd === 'dispatchOpen') {
    if (cmd === 'dispatchSelect') {
      v.product = x.product
      v.upgradeRow = x.node
      v.yardTab = 'rack'
      v.fields = {}
      c.need()
      c.refresh()
    }
    const panel = document.querySelector('.dispatch-console')
    if (panel && panel.offsetTop > panel.previousElementSibling.offsetTop + 60) {
      panel.scrollIntoView({ block: 'start' })
    } else if (panel) {
      const visible = panel.parentElement.getBoundingClientRect().top
      if (visible < panel.closest('.ct-window').getBoundingClientRect().top) panel.scrollIntoView({ block: 'start' })
    }
    return
  }
  if(cmd==='pickFitStore'||cmd==='pickReturnStore'){
    v.fitStores={site:x.site,bin:x.bin}
    c.refresh()
    return
  }
  if (cmd === 'postSlot') {
    v.frame = v.frame === x.k ? 0 : x.k
    delete v.fields?.['part:select']
    delete v.fields?.partFind
  }
  if (cmd === 'inspectPermit') {
    v.permitPick = x.id
    c.refresh()
    const card = document.querySelector('.permit-detail')
    if (card && card.offsetTop > card.previousElementSibling.offsetTop + 60) card.scrollIntoView({block:'start'})
    return
  }
  if (cmd === 'usePermit' || cmd === 'inspectPortfolio') {
    v.yardTab = cmd === 'usePermit' ? 'deploy' : 'anchorage'
    v.product = v.permitPick = x.id
    v.fields = retainSeat(v)
    c.need()
    c.refresh()
    document.querySelector('.ct-window')?.scrollTo(0,0)
    return
  }
  if (cmd==='rollKind') {
    v.fields ||= {}
    v.fields.archiveKind=+field(v,'archiveKind',v.archiveKind||0)===x.id?0:x.id
    c.refresh()
    return
  }
  if (cmd === 'postTab') {
    clearDraft(v)
    if(x.k==='archives')v.archiveKind=x.model||0
    delete v.ruin
    v.yardTab = x.k
    v.historyPage = 0
    v.moonPage = 0
    v.fields = x.k === 'anchorage' || x.k === 'deploy' ? retainSeat(v) : {}
    if (x.product) v.product = x.product
    if (x.k === 'mill' && !feedstock(v.product)) v.product = 7135
    if (x.bucket) v.bucket = x.bucket
    if (x.k === 'workshop' && !item(s, v.product)) v.product = 6606
    c.need()
  }
  if (cmd === 'away' && x.path?.[0] === s.scene.sector.id) {
    c.close()
    return route.start(x.path.slice(1), true, null)
  }
  c.refresh()
  if (cmd === 'postTab') document.querySelector('.ct-window')?.scrollTo(0, 0)
}
export function change(k, el, c) {
  const { v } = c
  if(/^dose[0-9]+$/.test(k)){c.need();c.refresh();return true}
  if(plotInput(k,c))return true
  if(k==='placeBody'||k==='base:select'||k==='feed:select')leavePlot(v)
  if (k === 'placeBody' || k === 'postMoon' || k==='relayBearing' || k==='solarLongitude') {
    if (k === 'placeBody') delete v.fields.postMoon
    c.need()
    c.refresh()
    return true
  }
  if(k==='siloFind'||k==='siloSort'){
    v.siloIndex=0
    delete v.siloPost
    c.refresh()
    return true
  }
  if (k === 'chooseYard') {
    changePost(c, +el.value, ['mill','schedules','relays','radio','workshop'].includes(v.yardTab) ? v.yardTab : null)
    return true
  }
  if(k==='reactor:select'){
    v.product=+el.value
    v.fields={}
    clearDraft(v)
    c.need()
    c.refresh()
    return true
  }
  if (k === 'feed:select') {
    v.product = +el.value
    v.fields = { millLocation: v.fields.millLocation }
    c.need()
    c.refresh()
    return true
  }
  if (k.endsWith(':select') || k === 'listing') {
    if (el.value) v.product = +el.value
    if (k === 'listing') delete v.fields.askPrice
    delete v.fields[k]
    c.need()
  } else if (k === 'runs') {
    clearTimeout(v.runRefresh)
    v.runRefresh = setTimeout(() => {
      if (v.yardTab === 'workshop' && el.isConnected) c.need()
    }, 250)
  }
}

function jumps(s, v, b, y) {
  const e = y.beacons
  if (!e) return empty('请连接新版港务系统')
  const kind = item(s, v.product)?.role === 'isotope' ? v.product - 7112 : 0,
    id = 7112 + kind,
    fuel = item(s, id)
  const used = e.tank.reduce((n, x) => n + x, 0),
    routes = e.routes || []
  const avail = loadOf(b.stock, id),
    amount = number(v, 'pumps', Math.max(1, Math.min(10000, avail || e.tank[kind] || 1)))
  const drive = e.capacity > 0,
    online = e.cool <= s.now()
  const pump = `<div class="ct-card">${title('跳跃燃料舱', drive ? cubic(used * 30) : '无引擎')}
 ${drive ? fillBar('已装载', used, e.capacity, '单位') : note('请换乘带跳跃引擎的舰船。特勤战列舰和焚星可接入隐蔽信标。')}
 <div class="ct-fuels">${e.tank
   .map((n, i) => {
     const a = item(s, 7112 + i)
     return `<button aria-pressed="${i === kind}" data-do="ct" data-cmd="set" data-key="salt-${i}" data-meta='{"product":${a.id},"fields":{}}'>${plate(a)}<div><b>${esc(a.name)}</b><small>${num(n)} 单位${drive ? '　·　' + num(e.rates[i]) + ' / 光年' : ''}</small></div></button>`
   })
   .join('')}</div>
 ${b.docked ? pair('本港仓库 · ' + esc(fuel.name), num(avail) + ' 单位') : note('请在空间站装卸同位素。每次跳跃需选定一种燃料。')}
 ${pads(learn(id, '市场'), b.docked ? qty(v, 'pumps', amount) : '', b.docked && drive ? quote('注入', 'yardFill', { count: amount }, id, 'primary', amount > avail ? '库存不足' : amount > e.capacity - used ? '燃料舱已满' : '') + quote('卸下', 'yardEmpty', { count: amount }, id, '', amount > e.tank[kind] ? '余量不足' : '') : '')}
 </div>`
  const ready = drive
    ? `<div class="ct-card">${title('引擎状态', online ? '就绪' : '冷却中')}<div class="ct-facts">
 ${pair('最大距离', dots(e.span, 2) + ' 光年') + pair('所需电容', num(e.charge) + ' 点') + pair('再次启动', when(s, e.cool, '可用'), online ? 'ct-good' : 'ct-gold') + pair('疲劳消退', when(s, e.fatigue, '无疲劳'))}</div>
 ${pads(jump('course', '引擎操作', { course: 109 }, 'small'), jump('course', '燃料管理', { course: 110 }, 'small'), jump('course', '航程校准', { course: 111 }, 'small'))}</div>`
    : ''
  return `<div class="ct-dual ct-posthome ct-transit"><div>${ready}${pump}</div><div>
 <div class="ct-card">${title('引光网络', e.group ? '舰队已连接' : '未组队')}
 ${pair('接收范围', '已授权的固定信标与舰队临时信标')}
 ${note('临时信标仅限常规低安和零安，需由舰队成员在目的地部署。请在出发前刷新列表并核对燃料。')}
 ${pads(tab('postTab', '部署普通信标', { k: 'deploy', product: 5013 }, 'small'), tab('postTab', '部署隐蔽信标', { k: 'deploy', product: 5012 }, 'small'), b.docked ? tab('castoff', '离港') : '', tab('refresh', '刷新'))}</div>
 ${
   routes
     .map((d) => {
       const why =
         d.reason ||
         (d.until && d.until <= s.now()
           ? '信标已失效'
           : e.tank[kind] < d.cost[kind]
             ? '还缺 ' + num(d.cost[kind] - e.tank[kind]) + ' 单位'
             : '')
       return `<div class="ct-card ct-arc" data-key="arc-${d.id}">${title(esc(d.place), dots(d.range, 3) + ' 光年')}
 ${pair(esc(d.name), d.until ? when(s, d.until, '已失效') : '常设')}
 ${note(esc(item(s, d.model).name))}
 ${drive ? pair(esc(fuel.name), num(d.cost[kind]) + ' 单位', e.tank[kind] < d.cost[kind] ? 'ct-bad' : 'ct-good') + pair('预计冷却 / 疲劳', remaining(d.delay) + ' / ' + remaining(d.wear)) : ''}
 ${pads(go('map', '星图', { item: d.sector }, 'small'), work('跳跃至信标', 'yardSignal', d, {}, id, 'primary', why), why ? note(esc(why), 'ct-gold') : '')}</div>`
     })
     .join('') || empty('当前没有可用信标', 'gateway', '同一舰队的驾驶员可以用 F 组队。')
 }</div></div>`
}

function airwaves(s, b, y, a, d) {
  if (!a || !['radio', 'ear', 'assay'].includes(a.role)) return ''
  const x = d && y.progress,
    n = s.now(),
    auth = d?.admin
  const carrier = a.id === 5001,
    link = a.role === 'assay',
    points = y.waves?.influence || [0, 0, 0, 0],
    id = link ? 0 : a.id - (a.role === 'radio' ? 5037 : 5008)
  const culture = (i) => esc(s.schools?.cultures[i]?.name || '文明 ' + (i + 1))
  const local = !d || d.realm === y.system
  const heat = Math.max(0, (y.waves?.drift || 0) - n),
    debt = Math.max(0, (y.relayKey?.full || 0) - n)
  const pre = link
    ? pair('个人密钥', dots(Math.max(0, 100 - debt / 792), 1) + ' / 100') +
      meter(100 - debt / 792) +
      (local
        ? pair('星系信号干扰', heat ? dots(heat / 900, 1) + '%　·　' + remaining(heat) + ' 后消散' : '无') +
          meter(heat / 900)
        : '') +
      pair(carrier ? '机群专用型' : '通用型', carrier ? '16 分钟 · 5 波' : '10 分钟 · 4 波') +
      note(
        '由具备舰载机发射管的舰船停稳后接入，连接需要 4 分钟。连接及其后 60 秒内禁用移动、跃迁、光隐与系留，获得 10% 防御加成。' +
          (carrier ? '本型优先攻击舰船，忽略无人机与舰载机。' : '') +
          '个人密钥从空到满需 22 小时，满额可启动 ' +
          (carrier ? 4 : 3) +
          ' 次。',
      )
    : pair(
        culture(id),
        a.role === 'radio' ? '广播成功 · 影响力 +1%' : '监听成功 · ' + culture(id ^ 1) + ' −1%',
      ) +
      (local
        ? `<div class="ct-facts">${points.map((q, i) => pair(culture(i), q + '%', i === id ? 'ct-good' : '')).join('')}</div>`
        : '') +
      note('累计 10 分钟稳定信号，守住 3 波来袭编队。优势方学员在本地协防、清理警戒区时按净优势增加收益。')
  let task = ''
  if (x) {
    const open = d.ready && canVisit(s, b, d, 2.5),
      limit = x.ready ? x.ready + 120 : 0,
      why = !open ? '请接近已启用的设施至 2,500 m' : !auth ? '仅限部署者' : ''
    const status = !d.ready
      ? '等待锚定'
      : !x.linked
        ? '待连接'
        : x.ready
          ? '研究完成'
          : x.linked > n
            ? '连接中'
            : x.halt
              ? '遭遇干扰'
              : '运行中'
    task =
      title(
        status,
        x.linked > n
          ? when(s, x.linked)
          : x.ready
            ? '独占 ' + when(s, limit, '已结束')
            : '已接触 ' + x.wave + ' / ' + x.waves + ' 波',
      ) +
      pair('有效计时', remaining(x.seconds) + ' / ' + remaining(x.goal)) +
      meter(pct(x.seconds, x.goal)) +
      (x.halt ? note('敌群仍在附近，清场后继续计时。', 'ct-gold') : '') +
      (y.relayKey?.fixed > n ? pair('本舰解除限制', when(s, y.relayKey.fixed), 'ct-gold') : '') +
      (x.ready ? note('遗留数据卷、折光外壳与失落方尖碑。两分钟内未回收将产生公开残留物资。') : '') +
      pads(
        link && !x.linked ? work('连接分析台', 'yardLink', d, {}, 0, 'primary', why) : '',
        x.ready
          ? work('回收研究品', 'yardSample', d, {}, 0, 'primary', why || (limit <= n ? '独占结束' : ''))
          : '',
        !open ? traffic(s, d) : '',
        tab('refresh', '刷新'),
      )
  }
  return `<div class="ct-card ct-broadcast">${task}${title(link ? '远场分析' : '争夺区信号', link ? '研究任务' : '文明影响')}${pre}</div>`
}

const registryEvents = {
  yardDeploy: '组装',
  yardRebuild: '旧港改建',
  yardTake: '取出',
  yardKeep: '存入',
  yardLock: '锁定',
  yardFree: '解锁',
  yardAuto: '入柜设置',
  yardGuest: '访问名单',
  yardPermit: '访问策略',
  yardRename: '更名',
}
function sealPanel(s, v, b, y, d, { why, current, frozen, canTake, req }) {
  const locked = y.settings.autoLock
  return `<section class="ct-seal">
 <div class="ct-stats">${stat('可取出', num(canTake))}${stat('已锁定', num(frozen))}${stat('新入库', locked ? '自动锁定' : '可取用')}</div>
 ${d.admin ? pads(work('锁定', 'yardLock', d, req, current, 'small', why || (canTake < req.count ? '未锁定数量不足' : '')), work('解锁', 'yardFree', d, req, current, 'small', why || (frozen < req.count ? '锁定数量不足' : '')), work(locked ? '取消自动锁定' : '开启自动锁定', 'yardAuto', d, { slot: locked ? 0 : 1 }, 0, 'small', why), item(s, d.item).role === 'log' ? tab('postTab', '查存证', { k: 'register' }, 'small') : '') : ''}
 </section>`
}
function register(s, v, b, y, d) {
  const log = y.settings.register || []
  const term = String(field(v, 'historyFind', ''))
      .trim()
      .toLowerCase(),
    what = field(v, 'historyType', 'any')
  const list = log
    .map((m, i) => ({ ...m, i }))
    .reverse()
    .filter(
      (m) =>
        (what === 'any' || what === m.key) &&
        (!term || [m.by, m.note, m.type, item(s, m.type)?.name].join(' ').toLowerCase().includes(term)),
    )
  const length = Math.ceil(list.length / 16),
    page = Math.max(0, Math.min(length - 1, v.historyPage || 0))
  const rows = list.slice(page * 16, page * 16 + 16)
  const show = (m) => {
    const state = m.type
      ? esc(item(s, m.type)?.name)
      : esc(m.key === 'yardPermit' ? policies[m.note] || m.note : m.note || '—')
    return `<li data-key="kept-${m.i}">
 <div><time>${stamp(m.at)}</time><small>${m.by === s.id ? '本人' : esc(m.by)}</small></div>
 <b class="${m.key === 'yardTake' ? 'ct-gold' : m.key === 'yardKeep' ? 'ct-good' : ''}">${registryEvents[m.key] || '变更'}</b>
 <div>${state}${m.type ? '　× ' + num(m.qty) : ''}</div>
 <span>${m.type ? '结存 ' + num(m.balance || 0) + '　锁定 ' + num(m.locked || 0) : '—'}</span>
 </li>`
  }
  return `<div class="ct-card ct-record">
 ${title('出入存证 · ' + esc(d.title), list.length + ' / ' + log.length + ' 条')}
 ${pads(input(v, 'historyFind', '', '物资名称、编号或驾驶员 ID'), option(v, 'historyType', { any: '全部操作', ...registryEvents }, what, '筛选操作'), tab('postTab', '返回仓库', { k: 'custody' }))}
 <ol>${rows.map(show).join('')}</ol>
 ${rows.length ? '' : empty('没有匹配的记录', 'inventory')}
 ${length > 1 ? pads(tab('set', '较新', { historyPage: page - 1 }, 'small', page ? '' : '已到开头'), page + 1 + ' / ' + length, tab('set', '较早', { historyPage: page + 1 }, 'small', page + 1 < length ? '' : '已到末尾')) : ''}
 ${note('仅柜主可查。按发生时间倒序保留最近 768 条记录。' + (d.indoor ? '重新包装需等待最后一条记录满 21 天。' : ''))}
 </div>`
}

function warPanel(s,d,m){
 const chain=s.entities.find(e=>e.id===d.ref)?.chain||d.siege
 return `<section class="wc-status">${title('联盟主权','['+esc(d.siege.holding)+']')}
 ${relayPlate(s,chain,s.self.systems?.runs?.find(r=>r.target===d.ref))}
 ${d.scuttle?pair('中枢自毁',when(s,d.scuttle),'ct-gold'):''}
 ${pads(go('guild','查看星座战役',{tab:'campaign',warSite:d.id},'small primary'),m?tab('postTab','吊港处置'+(m.ports.length?' · '+m.ports.length:''),{k:'orbitals'},'small'):'')}</section>`
}
function warControls(s,b,d){
 const active=d.scuttle>0
 const why=!d.here||b.docked||d.distance>250.001?'请驾驶舰船靠近至 250 km':!d.admin?'需要持有军团的执行官或团长权限':''
 return title('中枢自毁',active?'正在计时':'待命')+
  (active?pair('距解体',when(s,d.scuttle),'ct-gold'):'')+
  note('中枢已登记主权，无法解锚。自毁将在 24 小时后解除主权、终止运输并销毁中枢与已装升级。','caution')+
  pads(work(active?'撤销自毁':'启动自毁',active?'yardRecall':'yardScuttle',d,{},0,active?'primary':'red',why))
}
