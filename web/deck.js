import { quayInfo } from './quayline.js'
import { stationBrief, stationNote } from './stationpass.js'
import { harborName, harborLabel } from './berthspec.js'
import { entryPanel } from './portarrival.js'
import { passengerPanel } from './portticket.js'
import { podService, transferStatus } from './lifepod.js'
import { vehicleSpec, pilotingPod } from './capspec.js'
import { firstPickup } from './pickup.js'
import { portrait as birthPortrait } from './origins.js'
import {isolated, night, reachClass,reachKind} from './reach.js'
import { localCelestial } from './ephemerides.js'
import { castoffKey } from './castoff.js'
import { companionWay } from './orbitaddress.js'
import { mailTitle, siblingMail, localDistance } from './mailroute.js'
import { waveConsole } from './riftbridge.js'
import { range3 } from './spatial.js'
import { mooring, kmAltitude, hex, cradle } from './pier.js'
import { sizeName, hangarName } from './citadel.js'
import { departure, serverTick, tickText } from './timetable.js'
import { raceReadout } from './regatta.js'
import { manifest } from './passage.js'
import { arrivalName, arrivalType } from './destination.js'
import { courseReport } from './graph.js'
import { flightCost, journeyTime } from './fastest.js'
import {
  $,
  fill,
  text,
  portrait,
  device,
  good,
  price,
  seconds,
  syncTimes,
  bar,
  own,
  items,
  pads,
  loc,
  capacity,
  progressFor,
  deadline,
  taskNames,
  missionHint,
  roman,
  shipImg,
} from './ui.js'
import { activity, leg, separation, bearingName, orbitOf, shielded, flag, stations, nearest } from './astrometry.js'
import { updateDOM, recipeFor } from './controls.js'
import { nightTracker } from './accord.js'
import { flightCard } from './convoy.js'
import {
  sector,
  stationName,
  herePort,
  portName,
  role,
  orbitalCode,
  bodyCode,
  groups,
  regions,
  starNumber,
  gradeTint,
  gateWay,
  gateDest,
  gateType,
  gateSite,
} from './galaxy.js'
import { gateSymbol, icon, escapeHTML as esc, dist } from './icons.js'

const services = [
  ['ship', '舰船整备'],
  ['cargo', '物品仓库'],
  ['market', '市场'],
  ['industry', '工业制造'],
  ['skills', '技能研习'],
  ['tasks', '委托处'],
  ['fleet', '舰队'],
  ['guild', '军团'],
  ['mail', '通讯录'],
]
function crew(s) {
  const offers = s.brief.offers
  const nearest = offers.find(siblingMail)
  const choices = nearest ? [nearest, ...offers] : offers
  return choices.filter((a, i, list) => list.findIndex((b) => a.agent === b.agent) === i).slice(0, 3)
}
function nextPacket(s) {
  const tick = serverTick(s),
    place = herePort(s)
  const receipt = s.brief.career.packets?.find((r) => tick >= r.due && r.port === place)
  let service
  for (const l of s.scene.lines || []) {
    if (l.a !== place && l.b !== place) continue
    const at = departure(l, place, tick)
    if (!service || at < service.at) service = { at, l }
  }
  if (!service) return ''
  const { at, l } = service
  return `<button class="dock-call packet-call" data-page="cargo" data-tab="packets" data-line="${receipt?.code ?? l.code}" title="班轮托运 [Alt+L]">${icon('cargo', 15)} ${receipt ? '取件' : '班轮'} <small>${receipt ? receipt.code + '　已到达' : l.code + '　' + tickText(at - tick) + ' 后离港'}</small>${icon('right', 13)}</button>`
}
let currentPier
function specialty(s, site) {
  const kind = site.role
  let page, tab, item, caption, name
  const jobs = [
    ...(s.brief.career.jobs || []).filter((x) => x.dock === site.slot),
    ...(s.brief.production || []).filter((x) => x.port === site.slot),
  ]
  if (kind === 1) {
    page = 'cargo'
    tab = 'packets'
    name = '班轮托运'
    caption = '时刻表与运价'
  } else if (kind === 2 || kind === 3) {
    page = 'industry'
    tab = jobs.length ? 'jobs' : 'design'
    item = jobs.length ? 0 : kind === 2 ? recipeFor(s, 'good', 6) : recipeFor(s, 'ship', 1)
    name = jobs.length ? '本港生产 × ' + jobs.length : kind === 2 ? '材料蓝图' : '舰船蓝图'
    caption = jobs.length ? '查看生产队列' : kind === 2 ? '生产用时 −20%' : '生产用时 −25%'
  } else if (kind === 4 || kind === 5) {
    page = 'market'
    tab = 'desk'
    item = kind === 4 ? 2 : 14
    name = s.catalog.goods[item].name
    caption = kind === 4 ? '收购价 +12%' : '售价 −12%'
  } else {
    page = 'skills'
    tab = s.features?.skillbooks ? 'books' : 'queue'
    name = s.features?.skillbooks ? '技能书' : '研习计划'
    caption = s.features?.skillbooks ? '学宫购书 −15%' : '训练费 −15%'
  }
  return `<button class="bay-route bay-special" data-page="${page}" data-tab="${tab}"${item != null ? ' data-item="' + item + '"' : ''} title="${kind === 1 ? '查看本港实际班次' : role(s).benefit}">${icon(page, 15)}<b>${name}</b><small>${caption}</small>${icon('right', 13)}</button>`
}
function bayDeck(s, id) {
  const way = orbitOf(s)
  const site = currentPier
  if (!site) return ''
  const mode = s.pierView || 'ship'
  if (site.citadel) {
    const card = s.brief.citadels?.find((x)=>x.id===site.citadel)
    const status = card?.hours ? '燃料约 '+Math.floor(card.hours/24)+' 天' : card?.status || harborLabel(site)
    return `<div class="berth-address" data-site="${site.citadel}" data-port="${site.slot}" style="--beam:${hex(site.mark)}">
      <button data-act="citadelVisit" class="bay-line"><span>${site.parent}　/　${sizeName(site.size)} · ${site.port} 号泊位</span><span>${kmAltitude(site)} 高度 ${icon('right',12)}</span></button>
      <div class="bay-lens" role="group" aria-label="机库视角">${[['ship','舰台'],['works','作业区'],['porthole','舷窗']].map(([k,label])=>`<button data-act="bay-${k}" aria-pressed="${mode===k&&!s.tactical}">${label}</button>`).join('')}<button type="button" data-act="exterior">外景</button></div>
      ${quayInfo(s.self.pier)}
      <button class="bay-route" data-act="citadelVisit">${icon('station',15)}<b>${card?.owner?'管理'+harborName(site):harborName(site)+'服务'}</b><small>${esc(status)}</small>${icon('right',13)}</button>
    </div>`
  }
  if(site.sheltered){
    const labels=[['ship','舰台'],['works','作业区'],['porthole','舷窗']]
    return `<div class="berth-address" data-port="${site.slot}" style="--beam:${hex(site.mark)}">
     <button data-act="seaDocks" class="bay-line" title="沉舟海公共港"><span>${site.parent}　/　${site.port} 号泊位</span><span>${kmAltitude(site)} 高度 ${icon('right',12)}</span></button>
     <div class="bay-lens" role="group" aria-label="机库视角">${labels.map(([k,name])=>`<button data-act="bay-${k}" aria-pressed="${mode===k&&!s.tactical}">${name}</button>`).join('')}<button type="button" data-act="exterior">外景</button></div>
     <button class="bay-route" data-act="seaDocks">${icon('station',15)}<b>深空港 · 独立市场</b><small>4 座空间站</small>${icon('right',13)}</button>
    </div>`
  }
  const gate = site.nearest
  const home = sector(id),
    tier = gateType(home, sector(gateDest(home, gate.way)))
  const hop = leg(site.id, way, gate.way, s.self.class || 0)
  const mate = companionWay(home, way)
  let row = ''
  if (mate != null) {
    const name = stationName(site.id, mate)
    const where = bodyCode(home.ways[way])
    const path = leg(site.id, way, mate, s.self.class || 0)
    row = `<button class="bay-route bay-adjacent" data-act="bay-adjacent" data-way="${mate}" title="共同母体 ${where} · ${name}　折航约 ${path.time.toFixed(1)} 秒 · 查看等比轨道">${icon('station', 15)}<b>邻港 · ${name.split(' · ').at(-1)}</b><small>${separation(path.au)}</small>${icon('right', 13)}</button>`
  }
  const mooring = !s.tactical && !s.self.shuttle && stationBrief(s, way)
  const work = ['', '货运栈桥', '冶炼车间', '总装船台', '低温储库', '聚光转子', '星仪大厅'][site.role]
  const labels = [
    ['ship', '舰台'],
    ['works', work],
    ['porthole', '舷窗'],
  ]
  return `<div class="berth-address" data-port="${site.slot}" style="--beam:${hex(site.mark)}">
   <button data-act="orbits" class="bay-line" title="查看空间站轨道${mooring ? ' · ' + esc(mooring.location) : ''}"><span>${site.parent}　/　${site.port} 号泊位</span><span>${kmAltitude(site)} 高度 ${icon('right', 12)}</span></button>
   <div class="bay-lens" role="group" aria-label="机库视角">${labels.map(([key, title]) => `<button data-act="bay-${key}" aria-pressed="${mode === key && !s.tactical}" title="${title}视角">${title}</button>`).join('')}<button type="button" data-vista-id="${id}" data-vista-way="${way}" title="在星表中对照本站与最近星门的外景">外景</button>${s.tactical||s.self.shuttle?'':'<button data-act="stationSection" title="查看坞口剖面与本舰的停靠净空' + (mooring ? ' · ' + esc(stationNote(s, way)) : '') + '">坞口</button>'}</div>
   ${mode === 'works' && !s.tactical ? specialty(s, site) : ''}
   ${mode === 'porthole' && !s.tactical ? `<button class="bay-route bay-probe" data-act="bay-probe" title="点击舷窗中的天体，或在这里量取窗心方向">${icon('focus', 15)}<b>舷窗测距</b><small>点选窗外或测窗心</small>${icon('right', 13)}</button>` : ''}
   ${row}
   <button class="bay-route" data-act="bay-nearest" data-way="${gate.way}" title="到本星系最近的星门 · ${gate.name}　${separation(hop.au)}　折航约 ${hop.time.toFixed(1)} 秒">
     ${icon(gateSymbol(tier), 15)}<b>最近星门 · ${gateSite(home, gate.way)} ${gate.name}</b><small>${separation(gate.au)}</small>${icon('right', 13)}</button></div>`
}
function berthTransfer(s) {
  const m = s.self, c = s.brief.career
  if (m.shuttle) return ''
  const local=herePort(s)
  const eligible=(c.berths||[]).findIndex((n,i)=>n>0 && (n-1!==local || (m.citadel||0)!==(c.quays?.[i]||0)) && (n-1)%4096===s.scene.sector.id && (m.citadel || c.quays?.[i]))
  if(eligible<0) return ''
  return `<button class="dock-call" data-page="ship" data-tab="fleet" data-item="${eligible}" title="在私人机库选择目的港的自有舰。客运只载驾驶员，原舰和装备留港。">${icon('convoy',16)}<span>站间客运</span><small>仅载驾驶员 · 0 CR</small>${icon('right',14)}</button>`
}
function dock(s) {
  if (!s.self.docked) return ''
  currentPier = mooring(s, currentPier)
  if (!currentPier) return ''
  const m = s.self,
    c = s.brief.career,
    id = s.scene.sector.id,
    l = s.catalog.sectors[id % 16],
    h = vehicleSpec(s.catalog, c.active)
  const station = s.entities.find((e) => e.kind === 'station')
  const size = cradle(c.active, s.catalog)
  const brief = s.bayCompact ? '展开空间站服务' : '收起空间站服务'
  const pod = pilotingPod(s)
  const slotHint = s.features?.equipment && !c.equipment?.ships?.[c.active]
  const service = ([page, label]) => {
    if (page === 'ship' && pod) return `<button data-act="podHangar">${icon(page,23)}机库舰船</button>`
    if (page === 'ship' && s.features?.equipment)
      return `<button data-page="ship" data-tab="outfit" title="装配舰船 [Alt+F]${slotHint?' · 预览并启用独立槽位':''}">${icon(page,23)}${slotHint?'槽位装配':'装配舰船'}</button>`
    return `<button data-page="${page}">${icon(page,23)}${label}</button>`
  }
  const terminal = !m.citadel && reachKind(orbitOf(s)) !== 21 && stationBrief(s)
  const awaiting=firstPickup(s)
  const shipCount = s.catalog.hulls.filter((_, i) => own(c, i)).length
  return `<div class="sliphead${s.bayCompact ? ' stowed' : ''}" ${m.citadel ? 'data-site="' + m.citadel + '"' : ''}>
      <button data-act="${m.citadel?'citadelVisit':reachKind(orbitOf(s))===21?'seaDocks':'inspectPort'}" class="stationInsignia" title="设施检视 · ${terminal ? esc(terminal.design) + ' · 跨度 ' + terminal.size : '比较航点距离和空间站尺寸'}" aria-label="设施检视">${terminal?.image || icon('station', 24)}<span>检视</span></button>
      <div title="${esc(m.dockName || station?.name || '空间站')}"><small>${m.citadel?harborLabel(currentPier):reachKind(orbitOf(s))===21?'沉舟海':l.name}　/　${m.citadel?hangarName(currentPier.size, currentPier):orbitOf(s) ? role(s).name : l.industry}</small><strong>${esc(m.dockName || station?.name || '空间站')}</strong></div>
      <button data-act="exterior" class="square" aria-label="查看站外" title="查看站外">${icon('focus')}</button>
      <button class="square" data-act="bay-collapse" aria-expanded="${!s.bayCompact}" title="${brief}" aria-label="${brief}">${icon('down')}</button>
    </div>
    ${bayDeck(s, id)}${entryPanel(s)}${passengerPanel(s)}${berthTransfer(s)}
    ${m.shuttle ? '' : `<div class="portbuttons"><button data-act="undock">${icon('undock')} ${pod?'驾驶太空舱离港':m.citadel?'离开'+harborName(currentPier):s.features?.castoff && station ? '直接离港' : '离开空间站'} <kbd>D</kbd></button>${m.defenseDeck?`<button data-act="gunPost" title="${esc(m.defenseDeck.reason||'驻港火控 · '+(m.defenseDeck.helm||'可接管'))}">${icon('target',17)}驻港火控</button>`:''}${!pod && s.features?.castoff && station ? castoffKey(s.brief.stats?.drive) : ''}${!pod && s.features?.lightRun && station && reachKind(orbitOf(s))!==21 ? `<button data-act="lightDesk" title="港外试航 [Alt+U]" aria-label="港外试航">${icon('approach', 15)} 试航</button>` : ''}</div>`}
    <button class="slipLabel" data-act="directory" title="查看本星系所有航点 [;]">${m.citadel?harborName(currentPier)+'服务':'空间站服务'} <small>· ${s.entities.filter((e) => e.kind === 'player' && e.docked).length} 人停靠</small><span class="grow"></span>星系总览 ${icon('right', 13)}</button>
    <div class="slipServices">${(m.citadel?[['ship','舰船整备'],['skills','技能研习'],['fleet','舰队'],['guild','军团'],['mail','通讯录']]:services).map(service).join('')}${m.citadel?`<button data-act="citadelVisit">${icon('station',23)}城塞设施</button>`:''}</div>
    <button class="slipLabel" data-page="ship" data-tab="fleet"${awaiting?` data-item="${awaiting.id}"`:''}>私人机库 <span class="grow"></span>${awaiting?`<b class="gold">${awaiting.name}</b>`:shipCount+' 艘'} ${icon('right', 13)}</button>
    <button class="slipShip" data-page="ship">${shipImg(c.active)}<span><b>${h.name}　${pod?h.code:roman[m.level]}</b><small>${h.family} · ${h.role}</small><small class="bay-fit">全长 ${size.length} m　泊位 ${size.capacity} m</small></span>${icon('right', 14)}</button>
    ${podService(s)}
    ${pod?'<div class="pod-crew">太空舱　·　仅限驾驶员　·　无货舱</div>':`<div class="slipStores"><button class="slipCargo" data-page="cargo"><span>货舱</span>${bar(items(m), m.capacity)}<b>${capacity(m)} m³</b></button>
      ${s.lift?.can()?'<button type="button" class="dock-lift" data-act="bay-lift" title="泊位货梯 · 查看装卸回放">'+icon('lift',14)+' 货梯</button>':''}</div>`}
    ${m.citadel?`<button class="dock-call" data-site="${m.citadel}" data-act="citadelVisit">${icon('station',16)}<span>${harborName(currentPier)}管理</span><small>访问权限 · 燃料 · 服务</small>${icon('right',14)}</button>`:`${s.assay?.stock.dockLink() || ''}
    ${nextPacket(s)}
    ${s.features?.rescue && c.rescue?.mask ? `<button class="dock-call dock-rescue" data-act="rescue">${icon('rescue', 16)}<span>获救人员已抵港</span><small>移交医疗队</small>${icon('right', 14)}</button>` : ''}
    ${s.brief.facilities?.some((t) => t > s.now()) ? `<button class="dock-call project-status" data-page="tasks" data-tab="accord">${icon('flag', 15)}长夜公约 <small>${s.brief.facilities.filter((t) => t > s.now()).length} 项星港服务中</small>${icon('right', 14)}</button>` : ''}
    ${orbitOf(s) ? `<button class="dock-call orbital-office" data-act="orbits">${icon('planet', 15)}<small>${role(s).benefit}</small></button>` : `<button class="dock-call dock-convoy" data-page="tasks" data-tab="convoy">${icon('trader', 16)}<span>航路护航</span><small>${s.scene.convoy?.name || '查看排班'}</small>${icon('right', 14)}</button>`}
    <div class="slip-issuer">${s.features?.operations ? `<button class="slipLabel op-port" data-page="tasks" data-tab="operations" title="作战行动 · Shift+Y">${icon('battle',14)}作战行动</button>` : ''}<button class="slipLabel" data-page="tasks" data-tab="offers">${s.features?.operations?'代理人':'本港代理人 <span class="grow"></span>全部委托'} ${icon('right', 13)}</button>${s.features?.equipmentMarket?`<button type="button" class="slipLabel slip-loyalty" data-page="wallet" data-tab="loyalty" title="分机构核对忠诚点、代理人和兑换报价 [Alt+W]">${icon('flag',13)}忠诚点</button>`:''}</div>
    <div class="slipAgents">${crew(s)
      .map((a) => {
        const n = s.catalog.agents[a.agent]
        const sibling = siblingMail(a)
        const route = sibling
          ? ` data-adjacent-order="${a.ports.to}" title="邻港专递 · ${portName(a.ports.to)}　${a.units} m³　${a.pay.toLocaleString('en-US')} CR"`
          : ''
        return `<button data-page="tasks" data-tab="offers" data-item="${s.brief.offers.indexOf(a)}"${route}>${portrait(n.portrait, n.name)}
        <span><b>${n.name}</b><small>${a.ports ? mailTitle(a) : taskNames[a.event]} · ${sibling ? localDistance(a) : n.network}</small></span>${icon('right', 14)}</button>`
      })
      .join('')}</div>`}
    <button class="slipWallet" data-page="wallet">${icon('wallet', 16)}<span>可用余额</span><b>${price(m.credits)}</b></button>`
}
function itinerary(s, route) {
  if (!route.active()) return ''
  const path = route.path(),
    manual = route.manual(),
    next = sector(path[0]),
    final = route.end()
  const here = sector(s.scene.sector.id),
    arrival = route.arrival(),
    way = next ? gateWay(here.id, next.id) : route.destinationWay()
  const stop = route.stopsInSpace()
  const label = next
    ? next.name + ' ' + next.security.toFixed(1)
    : esc(arrival?.fix?.name || arrivalName(final, arrival, s.catalog))
  const name = arrival === null ? loc(final) : esc(arrivalName(final, arrival, s.catalog, true))
  const plotted = path
    .slice(0, 24)
    .map(
      (id) =>
        `<i title="${loc(id)}  ${sector(id).security.toFixed(1)}" style="background:${gradeTint(sector(id).security)}"></i>`,
    )
    .join('')
  const guide = manual && !route.going()
  const advance = guide
    ? `<button data-act="nextGate">${next ? '仅飞一跳' : stop ? (arrival?.fix && way === orbitOf(s) ? '前往' : '折航') : '停靠'}</button><button data-act="followPlan">自动</button>`
    : ''
  const color = next ? gradeTint(next.security) : '#b8e2ff'
  const flight = manifest(s)
  const localPin = !next && arrival?.fix && arrival.orbit === orbitOf(s)
  const plan = courseReport(
    here.id,
    orbitOf(s),
    path,
    s.self.class,
    localPin ? { ...arrival, localKm: range3(s.me, arrival.fix) } : arrival,
  )
  if (!plan) return ''
  const gate = s.entities.find((e) => e.kind === 'gate')
  const local = s.entities.find((e) => e.kind === 'station')
  const cost = flightCost(plan, s.self.maxSpeed, gate?.distance, local?.distance, s.brief?.stats?.drive)
  const inFlight = flight?.to === way
  const wait = route.waitingCharge?.()?.wait || 0
  const remaining = Math.max(0.2, wait + cost.seconds - (inFlight ? flight.time - flight.remaining : 0))
  // A moving ship inside the service sphere is still flying. Do not
  // restart the from-rest estimate as its range approaches zero.
  const berth = !next && !stop && way === orbitOf(s) && s.self.action === 'dock' && s.self.helm?.berth
  const timing = berth
    ? berth.ticks ? journeyTime(Math.ceil(berth.ticks / 5)) : ''
    : journeyTime(Math.ceil(remaining - 0.01))
  const eta = timing ? '约 <time class="eta">' + timing + '</time>' : '进港中'
  const near = local?.distance != null && !next ? local : next ? gate : null
  const detail = localPin
    ? range3(s.me, arrival.fix).toFixed(2) + ' km'
    : inFlight
      ? separation(Math.max(0, flight.au - flight.at))
      : way !== orbitOf(s)
        ? separation(leg(here.id, orbitOf(s), way).au)
        : near
          ? near.distance.toFixed(1) + ' km'
          : orbitalCode(here, way)
  return `<button class="plan-dest" data-act="seePlan" title="${name}">${icon('flag', 14)}<span>${name}</span><b>${path.length ? path.length + ' 跳' : stop ? '终点' : '目的港'}</b></button>
 <div>${plotted}${path.length > 24 ? '<small>…</small>' : ''}</div>
 <small class="plan-next">${next ? '星门' : stop ? arrivalType(final, arrival) : '进港'} <b style="color:${color}">${label}</b> · ${detail}</small>
 <footer>${advance || '<span>' + (route.waiting() ? '等待电容' : localPin ? '常规推进' : manual ? '单跳航行中' : '自动导航中') + ' · ' + eta + '</span>'}<button data-act="clearPlan">取消</button></footer>`
}
// Keep active mission and delivery guidance ahead of idle work orders.
function industrialTracker(s) {
  const jobs = s.brief.production
  if (!jobs?.length) return ''
  const local = herePort(s)
  const j = jobs.find((x) => x.ready && x.port === local) || jobs.find((x) => x.ready) ||
    jobs.reduce((a,b) => a.end <= b.end ? a : b)
  const name = s.catalog.hardware[j.item].name
  const status = j.ready ? j.port === local && s.self.docked ? '可交付' : '已完成' : seconds(Math.max(0,j.end - s.now()))
  return `<button class="${j.ready ? 'ready' : ''}" data-page="industry" data-tab="jobs"><div>${icon('industry',15)} ${j.mode === 'make' ? '装备制造' : '蓝图研究'}<em>${status}</em></div><span>${name}<b>${portName(j.port)}</b></span>${bar(Math.min(j.end,s.now()) - j.start,j.end - j.start,'accent')}</button>`
}
function summary(s) {
  const b = s.brief,
    c = b.career,
    agent = s.catalog.agents
  const q = s.catalog.campaign[c.chapter],
    a = c.task
  const done = q && c.achieved >= q.qty
  fill(
    '#dossier',
    q
      ? `<button data-page="tasks" class="${done ? 'ready' : ''}">
    <div>${portrait(agent[q.agent].portrait)}<div><small>主线　/　${pads(c.chapter + 1)}</small><b>${q.title}</b></div>${icon('right', 14)}</div>
    <span>${done ? '向' + agent[q.agent].name + '领取奖励' : q.hint} <b>${c.achieved}/${q.qty}</b></span>${bar(c.achieved, q.qty, 'accent')}
  </button>`
      : `<button data-page="tasks"><div>${icon('flag')} 寂海航篇 · 已完结 ${icon('right', 14)}</div></button>`,
  )
  const haul = s.freight?.active
  if (haul && haul.id === s.self.manifest) {
    const delivered = s.self.docked && herePort(s) === haul.dest
    fill(
      '#tracked',
      `<button class="${delivered ? 'ready' : ''}" data-page="tasks" data-tab="freight"><div>${icon('cargo', 15)} 星际承运<em>${deadline(haul)}</em></div><span>${delivered ? '交付至' : '送往'} ${loc(haul.dest)} <b>${haul.units} m³</b></span></button>`,
    )
  } else if (a?.event) {
    const [n, total, ready] = progressFor(a, s)
    fill(
      '#tracked',
      `<button class="${ready ? 'ready' : ''}" data-page="tasks" data-tab="active"><div>${icon('log', 15)} ${a.ports ? mailTitle(a) : taskNames[a.event]}<em>${deadline(a)}</em></div><span>${ready ? '等待交付' : missionHint(a)}<b>${n}/${total}</b></span>${bar(n, total)}</button>`,
    )
  } else if (c.packets?.length) {
    const t = serverTick(s),
      dest = herePort(s)
    const r =
      c.packets.find((r) => r.port === dest && t >= r.due) || c.packets.find((r) => r.due > t) || c.packets[0]
    const ready = t >= r.due
    fill(
      '#tracked',
      `<button class="${ready ? 'ready' : ''}" data-page="cargo" data-tab="packets" data-line="${r.code}"><div>${icon('cargo', 15)} 班轮 · ${r.code}<em>${ready ? '可取件' : tickText(r.due - t) + ' 后到港'}</em></div><span>${portName(r.port)}</span></button>`,
    )
  } else fill('#tracked', plateTracker(s) || surveyTracker(s) || nightTracker(s) || industrialTracker(s))
  const mail = s.social?.book?.letters?.filter((m) => !m.read && m.to === s.id).length || 0
  const count = (c.jobs?.filter((j) => j.ready).length || 0) + (b.production?.filter((j) => j.ready).length || 0)
  for (const [page, n] of [
    ['mail', mail],
    ['industry', count],
    ['tasks', Number(done || false)],
    ['skills', Number((c.study || []).length === 0)],
  ]) {
    const item = $('nav [data-page=' + page + ']')
    if (n) item.dataset.badge = page === 'skills' ? '•' : n
    else delete item.dataset.badge
  }
  const h = vehicleSpec(s.catalog, s.self.class || 0)
  text('#hullLabel', h.name)
  text('.shipname .class', h.family)
  const system = sector(s.scene.sector.id)
  const site = orbitOf(s)
  const abyss=reachKind(site)===11
  const regionLabel=abyss?'深渊空间':night(site)?'未知星域':regions[system.region].name
  const groupLabel=abyss?'第 '+(1+(site&7))+' 层':night(site)?'虫洞 C'+reachClass(system.id,site):groups[system.group].name
  text('#region',regionLabel)
  text('#constellation',groupLabel)
  const parent = site < 3 ? bodyCode(system.ways[site]) + ' ' : ''
  const body = localCelestial(s.scene.sector)
  const address = body ? body.code + ' 临空航标' : parent + orbitalCode(system, site)
  text('#zone', abyss ? '隔离航区' : isolated(site) ? address : address + ' · ' + starNumber(system.id))
  $('#region').setAttribute('aria-label', '星域 · ' + regionLabel)
  $('#constellation').setAttribute('aria-label', '星座 · ' + groupLabel)
  $('.where [data-chart-at=site]').setAttribute('aria-label', '星系轨道 · ' + bearingName(s) + ' [.]')
  const emblem=c.emblem||-(c.registry?.culture||0)
  if (emblem !== s.visibleEmblem) {
    s.visibleEmblem = emblem
    const el = $('#pilot')
    if (c.emblem === 0) fill(el, `<img src="${emblem?birthPortrait(-emblem-1):'media/pilot.webp'}" alt="" /><span class="status"></span>`)
    else fill(el, portrait(c.emblem) + '<span class="status"></span>')
  }
  const study = c.study?.[0]
  $('nav [data-page=skills]').title = study
    ? s.catalog.skills[study.skill].name + ' ' + roman[study.rank] + ' · ' + (c.books?.paused?'已暂停':seconds(study.end - s.now()))
    : '技能研习 · 队列空闲 [K]'
}
function rack(s) {
  const m = s.self,
    b = s.brief
  if (m.docked) return ''
  return [1, 2, 3, 14, 15]
    .map((id, i) => {
      const part = i < 3,
        mod = part ? s.catalog.modules[10 + id] : s.catalog.goods[id],
        available = part ? b.stats.abilities & (1 << id) : b.career.items[id]
      if (!available || (part && s.features?.equipment && b.career.equipment?.ships?.[m.class||0])) return ''
      const cooldown = m.cd?.[Math.min(i, 3)] || 0
      const scan = i === 2 && m.sensors?.link && m.sensors.tracks.find((c) => c.id === m.sensors.link)
      const sustain = i === 0 ? m.flare : i === 1 ? m.barrier : 0
      return `<button class="aux${scan ? ' scanning' : ''}${sustain ? ' active' : ''}" data-act="${part ? 'module' : 'supply'}-${id}" title="${mod.name} · ${part ? mod.text : mod.description}　[F${7 + i}]" aria-label="${mod.name}">${part ? device(id + 10) : good(id)}<kbd>F${7 + i}</kbd>${scan ? `<b>${(scan.left / 5).toFixed(1)}s</b>` : cooldown ? `<b>${Math.ceil((sustain || cooldown) / 5)}</b>` : part ? '' : `<small>${available}</small>`}</button>`
    })
    .join('')
}

function waveform(n) {
  const a = 2 + ((n - 1) % 3),
    b = 3 + 2 * Math.floor((n - 1) / 3)
  return `<svg viewBox="0 0 140 40" aria-hidden="true"><path d="M0 20H140M35 0V40M70 0V40M105 0V40" stroke="#9dc4e62d" fill="none"/><polyline stroke="currentColor" stroke-width="1.7" fill="none" points="${Array.from(
    { length: 141 },
    (_, x) => {
      const t = (x / 140) * Math.PI * 2
      return x + ',' + (20 - Math.sin(t * a) * 12 - Math.sin(t * b) * 6).toFixed(1)
    },
  ).join(' ')}"/></svg>`
}
function puzzle(s) {
  const m = s.self
  if (!m.signal) return ''
  const count = s.brief.stats.scan >= 3 ? 2 : 3
  const index = m.sync || 0,
    n = m.signal
  let nums = Array.from({ length: 3 }, (_, i) => 1 + ((n - 1 + 3 * i) % 9))
  const at = (n + 2 * index + Math.round(s.me.x)) % 3
  nums.push(...nums.splice(0, (3 + at) % 3))
  return `<div class="decoder glass"><div class="heading">${icon('echo')} 遗迹信号　<span>相位锁 ${index + 1} / ${count}</span><span class="grow"></span><button data-act="stop" title="中止解码">${icon('close', 16)}</button></div>
  <div class="wave">${waveform(n)}</div><div class="waveHint">匹配上方波形 <small>每次消耗 4 点电容</small></div>
  <div class="tones">${nums.map((id, i) => `<button data-signal="${id}" data-index="${index}" data-node="${esc(m.target)}" aria-label="频段 ${i + 1}">${waveform(id)}<small>${roman[i + 1]}</small></button>`).join('')}</div></div>`
}
function plateTracker(s) {
  const exposure = s.brief.career.exposure
  if (!exposure) return ''
  const { system, star, a, b } = exposure
  const local = s.scene.sector.id === system
  const firstStation = !!sector(system).ways[a[0] - 1][5]
  const here = orbitOf(s)
  const reached =
    local && s.self.action === 'idle' && s.entities.some((e) => e.kind === (firstStation ? 'gate' : 'station'))
  const course = manifest(s)
  const label = !local
    ? '返回' + sector(system).name
    : b
      ? s.self.docked
        ? '提交测距记录'
        : '停靠本星系空间站'
      : s.self.action === 'parallax'
        ? '读取 B 点'
        : course
          ? '航行至' + orbitalCode(sector(system), course.to)
          : reached
            ? '在' + orbitalCode(sector(system), here) + '继续观测'
            : firstStation
              ? '前往星门测点'
              : '前往空间站测点'
  return `<button data-page="map" data-tab="parallax" class="${reached || b ? 'ready' : ''}" title="双点测距 [Alt+T]"><div>${icon('optical', 16)} 双点测距<em>${b ? 2 : 1} / 2</em></div><span>${sector(star).name} · ${label}<b>${icon('right', 12)}</b></span>${bar(b ? 2 : 1, 2, 'accent')}</button>`
}
function surveyTracker(s) {
  const i = orbitOf(s),
    f = flag(s)
  if (i > 4 || (!i && f !== 15)) return ''
  const done = i && (f & (1 << (i - 1))) !== 0
  const spec = activity(s, i)
  const collecting = s.self.action === 'sample'
  const label =
    f === 15
      ? s.self.docked
        ? '提交本地航图'
        : '返回星港提交航图'
      : f === 31
        ? '本星系已提交'
        : done
          ? '选择下个航点'
          : spec.objective
  const task = f === 15 && !s.self.docked ? 'dock' : !i || done || collecting ? 'orbits' : 'doSurvey'
  return `<button class="${done || f === 15 ? 'ready' : ''}" data-act="${task}"><div>${icon('planet', 16)} 星系测绘<em>${stations(f).length} / 4</em></div><span>${label}<b>${icon('right', 12)}</b></span>${bar(stations(f).length, 4, 'accent')}</button>`
}
function weather(s) {
  const w = s.scene.weather
  if (!w || s.self.action === 'cross' || s.self.docked) return ''
  const safe = shielded(s),
    spec = activity(s, 4),
    hot = w.until <= spec.warning && !safe
  const left = (w.until / 5).toFixed(1)
  return `<button class="solar-state ${hot ? 'hot' : ''}" data-act="${safe ? 'orbits' : 'cover'}" title="${spec.body}">${icon('siphon', 17)}<b>${spec.hazard} ${left}s</b><span>${safe ? '已遮蔽' : hot ? '立即避险' : '前往掩体'}</span>${icon(safe ? 'shield' : 'right', 13)}</button>`
}
function bearing(s) {
  const m = s.self,
    e = s.entities.find((e) => e.id === m.target)
  if (m.docked)
    return `<button data-act="exterior">${icon(s.exterior ? 'dock' : 'focus', 14)} ${s.exterior ? '返回机库' : '观察站外'}</button>`
  if (m.sectorScan)
    return `<button data-page="scan">${icon('scan', 16)} 正在解析频段 ${bar(m.scanTotal - m.sectorScan, m.scanTotal)} ${(m.sectorScan / 5).toFixed(1)}s</button>`
  if (!e) {
    const i = orbitOf(s),
      target = i && nearest(s),
      spec = activity(s, i)
    if (!m.docked && i && m.action === 'idle' && target && spec) {
      if (
        i === 1 &&
        target.distance <= 4 &&
        s.brief.career.outposts?.some((b) => b.sector === s.scene.sector.id) &&
        flag(s) & 1
      )
        return `<button data-page="industry" data-tab="surface" data-surface-tab="stock">${icon('industry', 16)} 天梯已连接 · 管理仓库</button>`
      if (i === 4 && s.brief.career.solarReady > s.now())
        return `<button data-act="orbits">${icon('siphon', 16)} 集能复位 · ${s.brief.career.solarReady - s.now()}s</button>`
      if (target.kind === spec.subject)
        return `<button data-act="doSurvey">${icon(target.kind, 16)} ${spec.task}　${dist(target.distance)} ${icon('right', 13)}</button>`
    }
    return ''
  }
  switch (m.action) {
    case 'hold':
    case 'orbit':
      return `<button data-act="distance">${icon(m.action, 16)} ${m.orbitKm || 5} km　/　${dist(e.distance)} ${icon('tune', 14)}</button>`
    case 'recover':
    case 'salvage':
    case 'breach':
    case 'dock':
    case 'approach': {
      if (m.signal) return ''
      return `<button data-select="${e.id}">${icon(e.kind, 16)} ${esc(e.name)}　${dist(e.distance)} ${m.taskTime ? bar(m.taskTime, 12) : ''}</button>`
    }
    default:
      return ''
  }
}
export function deck(s, { route, send }) {
  $('#rendezvous').onclick = (ev) => {
    const d = ev.target.closest('[data-signal]')?.dataset
    if (d) send('tune', { target: d.node, slot: +d.index, value: +d.signal })
  }
  function redraw() {
    if (!s.catalog || !s.brief || !s.self || !s.scene || !s.me) return
    summary(s)
    s.air?.sync()
    document.body.classList.toggle('exterior', !!s.exterior)
    updateDOM($('#services'), dock(s))
    if (s.now) transferStatus(s)
    fill('#equipment', rack(s))
    const path = itinerary(s, route)
    fill(
      '#itinerary',
      path +
        (path && s.brief.trial
          ? '<button class="race-inline" data-page="map" data-tab="regatta">折光杯 <time></time></button>'
          : ''),
    )
    raceReadout(s, $('#raceReadout'))
    fill('#rendezvous', puzzle(s))
    refreshContacts()
    fill('#bearing', bearing(s))
    syncTimes(s)
  }
  // A local selection can change halfway between owner snapshots. Keep
  // the visible action buttons attached to that same contact immediately.
  function refreshContacts() {
    s.operationLayout?.sync()
    updateDOM($('#incident'), waveConsole(s) + flightCard(s) + weather(s))
    s.restoreBoxMarks?.()
    s.operationLayout?.coalesce()
    s.combatLinks?.refresh()
  }
  return { redraw, refreshContacts }
}
