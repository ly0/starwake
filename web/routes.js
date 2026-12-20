import { passageWatch } from './passagewatch.js'
import { routeEnergy, refreshEnergy } from './routepower.js'
import { neighborhood, nearestTrip } from './neighborhood.js'
import { mineralQuery } from './minerals.js'
import { pinDestination, sameFix, markWay } from './mooring.js'
import { gateSymbol, icon, escapeHTML as esc } from './icons.js'
import {
  wayAt,
  stars,
  regions,
  groups,
  starKinds,
  starTints,
  portList,
  passages,
  jumps,
  plateColor,
  portalNames,
  sector,
  high,
  stationName,
  gateType,
  orbitalCode,
  starNumber,
  gradeTint,
  edgeLength,
  constellationSpan,
} from './galaxy.js'
import {
  stopAt,
  orbitalSearch,
  inSpace,
  arrivalWay,
  validArrival,
  arrivalType,
  arrivalName,
} from './destination.js'
import { landingList, parseFinish, terminalIcon } from './landinglist.js'
import { separation, leg } from './astrometry.js'
import { direction } from './firmament.js'
import { compareFlights, journeyTime } from './fastest.js'
import { lookup, via, preferences, optimize, maxStops } from './graph.js'
import { solarGuide } from './atlasfocus.js'
import { sectionGauge } from './viewdepth.js'
import { mountStars, mapThemes, laborSummary, watchSummary, battleSummary, publicRaids } from './starmap.js'
import { rangeSelection, rangeMap, rangePair, rangeStep, rangePanel, rangeRows } from './stationrange.js'
import { corridor, corridorSheet } from './corridor.js'
import { terminatorSearch } from './terminatorindex.js'
import { altitudeSearch } from './altitudeindex.js'
import { bandSearch } from './bandindex.js'
import { bandDistance } from './bandorbit.js'
import { pairSearch, harbourSearch } from './twinorbit.js'
import { shadowSearch, footprintsIn, kindOf, codeOf } from './shadowguide.js'
import { sunSearch, lightmarks, prepareDaylight } from './sunmap.js'
import { sunPercent } from './daybook.js'
import { mountTwins } from './twinskies.js'
export { sector } from './galaxy.js'
export { route, searchSectors } from './graph.js'
const rating = (a) =>
  `<em class="nav-grade" style="--grade:${gradeTint(a.security)}">${a.security.toFixed(1)}</em>`
const locationLabel = (a) => a.name + ' · #' + starNumber(a.id)
const labelMode = {
  galaxy: '全景',
  region: '星域',
  group: '星座',
  diagram: '示意',
  detail: '星系',
  system: '星系',
  station: '空间站',
  gate: '星门',
  waypoint: '航标',
}
const tool = (action, glyph, desc, key, val = '') =>
  `<button type="button" data-nav="${action}" ${key ? 'data-' + key + '="' + val + '"' : ''} aria-label="${desc}" title="${desc}">${icon(glyph, 16)}</button>`
const title = (txt, right = '') => `<div class="map-caption">${txt}<span>${right}</span></div>`
const link = (action, name, id, cls = '') =>
  `<button type="button" class="${cls}" data-nav="${action}" data-id="${id}">${name}</button>`
function comparison({ short, quick }, fast) {
  const button = (o, label, id, active) => {
    const { path, risk, time, report } = o
    const note =
      '折航 ' +
      separation(report.au) +
      ' · 含接近、过门' +
      (report.landing ? (report.landing.stop ? '与终点航段' : '与停靠') : '') +
      '约 ' +
      time.seconds.toFixed(1) +
      ' 秒。按当前舰体和推进速度估算，不计增速、等待电容或手动停留。'
    const guard = risk ? `<span class="danger">${risk} 低安</span>` : '<span>高安</span>'
    return `<button type="button" data-nav="policy" data-id="${id}" aria-pressed="${!!active}" title="${note}">
  <span>${label}${guard}</span><strong>${journeyTime(time.seconds)}<small>${path.length} 跳</small></strong></button>`
  }
  const saved = short.time.seconds - quick.time.seconds
  const delta = quick.path.length - short.path.length
  const saving = saved > 0 ? '省 ' + saved.toFixed(1) + ' 秒' : '用时相同'
  const note =
    short === quick ? '两种方案相同' : (delta ? '多 ' + delta + ' 跳' : '同跳数') + ' · ' + saving
  const detail = short === quick ? '含接近与过门' : '虚线为备选'
  return `<div class="flight-options" role="group" aria-label="选择预计用时与航线">
  ${button(short, '最少跳数', 'short', !fast)}${button(quick, '用时较短', 'quick', fast)}
  <div><span>预计用时 · ${detail}</span><b>${note}</b></div></div>`
}
const counts = passages.map((_, i) => jumps.filter((p) => p[2] === i).length)
const filterButtons = passages
  .map(
    (label, i) =>
      `<span class="lane-code"><button type="button" data-nav="filter" data-id="${i}" aria-pressed="false" style="--type:${plateColor[i]}" title="${portalNames[i]} · 单独查看${label}航道 · ${counts[i]} 条，再次点击恢复全部">${icon(gateSymbol(i), 16)}${label}</button></span>`,
  )
  .join('')
function frame(home) {
  return `<section class="route-planner" aria-label="星图与航线规划">
 <div class="route-toolbar">
  <div class="route-find">${icon('search', 16)}
   <input type="search" placeholder="找星系、星座、双门、邻港、天象或编号" title="试试 曙光 矿带、白鹿径 夜铱、晨星湾 落帆门、夕岚巢 IX、双门、邻港、同月港、星门偏食、环影、月影、跨影界" aria-label="查找星系" maxlength="36" autocomplete="off">
   <div class="route-results" hidden></div>
  </div>
  <div class="route-controls">
   <div class="focus-levels">
    ${['galaxy', 'region', 'group', 'detail', 'diagram'].map((k) => link('scope', labelMode[k], k)).join('')}
   </div>
   <span class="grow"></span>
   <select aria-label="星图着色">${Object.entries(mapThemes)
     .map(([id, t]) => `<option value="${id}">${t}</option>`)
     .join('')}</select>
   <label title="全程避开 0.5 以下的星系，允许从低安出发"><input type="checkbox">避开低安</label>
  </div>
 </div>
 <div class="route-work">
 <div class="route-view">
 <div class="route-sky">
 <canvas tabindex="0" aria-label="星图，拖动平移，右键拖动旋转，双击星系放大，回车深入轨道，退格拉远，点航道量取两端站门距离，方向键沿星门移动"></canvas>
 <div class="chart-address"></div><div class="pair-address" hidden></div>
 <div class="sky-tools">
 ${tool('zoom', 'plus', '放大', 'factor', 1.6)}
 ${tool('zoom', 'minus', '缩小', 'factor', 0.625)}
 ${tool('here', 'location', '定位我的星系')}
 ${tool('all', 'focus', '查看全星域')}
 ${tool('orient', 'orbit', '切换立体投影 · 右键拖动旋转')}
 ${tool('measure', 'ruler', '从选中主星开始测距，再选另一颗主星')}
 ${tool('labels', 'infoBook', '切换标注')}
 </div>
 <div class="star-ruler" aria-live="polite" hidden><button type="button" data-nav="fitStars" title="将测距两端移入视野"></button>${sectionGauge}<button type="button" class="map-face" data-nav="faceStars" hidden title="旋转到正侧，完整显示三维直距">正侧</button><button type="button" class="span-ruler" data-nav="bridge" hidden title="按实际比例比较两星直距与星门航程">${icon('ruler', 14)}<span>星路</span></button>${tool('measure', 'close', '取消测距')}</div>
 <div class="galactic-scale"></div><div class="sky-tip" hidden></div>
 </div>
 <section class="link-inspect" hidden aria-label="星门航道"></section>
 <div class="route-legend"><button type="button" class="chart-fleet" data-nav="ships" title="查看本舰、舰队和公开班轮的船位" aria-pressed="false">${icon('ship', 15)}<b>${home.name}　</b>船位</button><span class="grow"></span>${filterButtons}<span>航线</span>
 <button type="button" data-nav="voyage" class="route-voyage" title="按真实比例查看星港、星门和整条航线">${icon('orbit', 15)}航线巡览</button></div>
 </div>
 <aside class="route-aside">
 <div class="route-scroll">
  <div class="atlas-inspector"></div>
  <div class="solar-inspector" hidden></div>
  <div class="route-edit"></div>
  <details class="route-watch" hidden>
    <summary>沿途治安<span></span></summary>
    <div class="rw-copy"></div><ol aria-label="沿途巡缉与矿带风险"></ol>
  </details>
  <div class="route-details"></div>
 </div>
 <div class="route-summary">
  <button type="button" class="route-alert" hidden title="查看本舰沿途治安" aria-live="polite">${icon('shield',14)}<span></span><small>查看</small>${icon('right',12)}</button>
  <div aria-live="polite"><strong></strong><div class="route-info"></div></div>
  <button type="button" class="btn primary" disabled>自动导航</button>
  <button type="button" class="guide-only" title="只标记航线，手动驾驶" aria-label="只标记航线，手动驾驶" disabled>${icon('flag', 14)} 标记</button>
 </div>
 </aside>
 </div></section>`
}
export function mountPlanner(element, currentSectorID, startRoute, initialTarget, opts = {}) {
  const home = sector(currentSectorID)
  if (!home) throw new RangeError('无效的出发星系')
  const initial = sector(initialTarget)
  let target = initial?.id ?? null,
    path = null,
    reference = sector(opts.reference)?.id ?? null,
    selectKind = opts.scope === 'group' || opts.scope === 'region' ? opts.scope : 'system',
    page = '',
    showPath = opts.showPath ?? true
  const from = home.id,
    near = opts.near
  const prefs = opts.prefs || preferences()
  const viaList = opts.stops ?? prefs.stops
  let avoid = prefs.avoid(),
    message = ''
  let currentOrbit = opts.way || 0,
    arrival = initial && validArrival(initial.id, opts.arrival) ? (opts.arrival ?? null) : null,
    chartData,
    files,
    journeys,
    shipDocked = !!opts.docked
  let activeScope = opts.scope || (near ? 'diagram' : target != null ? 'course' : 'galaxy')
  element.innerHTML = frame(home)
  const root = element.querySelector('.route-planner'),
    $ = (sel) => root.querySelector(sel)
  const sky = $('.route-sky'),
    search = $('input[type=search]'),
    safe = $('input[type=checkbox]'),
    results = $('.route-results'),
    sheet = $('.link-inspect')
  let linkData = null,
    laneType = counts[opts.laneType] ? opts.laneType : null
  const mileage = rangeSelection(opts.mileage)
  let survey = null
  const header = $('.atlas-inspector'),
    edit = $('.route-edit'),
    stack = $('.route-scroll'),
    strong = $('.route-summary strong'),
    info = $('.route-info'),
    launch = $('.route-summary .btn')
  const watch = passageWatch(root, opts.telemetry)
  const guide = $('.guide-only')
  const voyageButton = $('[data-nav=voyage]')
  voyageButton.hidden = !opts.catalog
  safe.checked = prefs.safe
  prepareDaylight()
  const destination = () => stars[target] || home
  let ship = opts.flight || { hull: opts.hull },
    plans = null,
    selected = null
  const marked = () => opts.marked?.() || []
  const pin = (index) => pinDestination(marked()[index], index, opts.pilot, ship.me, shipDocked)
  const validPin = () => !arrival?.fix || sameFix(arrival.fix, marked()[arrival.bookmark])
  const routeTo = () => {
    if (arrival?.fix && validPin()) arrival = pin(arrival.bookmark)
    plans =
      target == null
        ? null
        : compareFlights(from, currentOrbit, [...viaList, target], {
            ...ship,
            safe: safe.checked,
            avoid,
            arrival,
          })
    selected = plans?.[prefs.fast ? 'quick' : 'short']
    return selected?.path ?? null
  }
  const alternate = () =>
    plans && plans.short !== plans.quick ? plans[prefs.fast ? 'short' : 'quick'].path : []
  const chart = mountStars(sky, from, {
    scope: activeScope,
    catalog: opts.catalog,
    atlas: opts.atlas,
    telemetry: opts.telemetry,
    service: opts.service,
    routeTarget: () => target,
    homeID: from,
    solarGuide: (id) => solarGuide(id, from, currentOrbit, path || [], arrival),
    inspect: openStar,
    plan: (id, i) => choose(id, 'system', false, wayAt(stars[id], i)[5] ? i : stopAt(i)),
    passage: showPassage,
    laneType,
    target,
    path: routeTo(),
    alternate: alternate(),
    reference,
    select: (id) => choose(id, 'system', false),
    explore: (kind, id) => choose(id, kind, true),
    level(level, r, g, a) {
      for (const b of root.querySelectorAll('[data-nav=scope]'))
        b.classList.toggle('active', level === b.dataset.id)
      if (level === 'detail') {
        $('.chart-address').innerHTML =
          '<small>' + r.name + '　/　' + g.name + '</small><h3>' + a.name + '</h3>'
        return
      }
      const name = level === 'galaxy' ? '已知星域' : level === 'region' ? r.name : g.name
      const desc =
        level === 'galaxy'
          ? '16 星域　448 星座　4,096 星系'
          : level === 'region'
            ? r.groups.length +
              ' 星座　·　跨度 ' +
              neighborhood(r.capital, 'region').extent.ly.toFixed(2) +
              ' 光年'
            : r.name +
              '　/　' +
              g.members.length +
              ' 星系　·　跨度 ' +
              constellationSpan(g).toFixed(2) +
              ' 光年'
      $('.chart-address').innerHTML = '<small>' + desc + '</small><h3>' + name + '</h3>'
    },
    blueprint: (on) => {
      activeScope = on ? 'diagram' : 'free'
    },
    rotating: (on) => $('[data-nav=orient]').classList.toggle('enabled', on),
  })
  // Export the live planner state for every panel transition, including
  // a lens opened over the map. A selection need not go through openStar.
  function plannerState() {
    return {
      destination: target,
      atlas: chart.atlas(),
      watch: chart.ships?.snapshot(),
      arrival,
      scope: activeScope === 'diagram' ? 'diagram' : path?.length ? 'course' : activeScope,
      scroll: stack.scrollTop,
      reference,
      twins: twins ? (fullOrbits ? 'all' : 'local') : null,
      pair: linkData ? [linkData.a, linkData.b, linkData.origin, linkData.dock] : null,
      laneType,
      mileage: { ...mileage },
      theme: $('.route-controls select').value,
      showPath,
    }
  }
  element._routeState = plannerState
  function openStar(id, way, origin = null, survey) {
    if (opts.system) return opts.system(id, way, origin, plannerState(), survey)
    choose(id, 'system', true)
  }
  function viewCourse(id, origin, report) {
    import('./voyagemenu.js').then(({ openVoyage }) =>
      openVoyage(root, {
        id,
        origin,
        hull: ship.hull,
        catalog: opts.catalog,
        pilot: opts.pilot,
        report,
        inspect: openStar,
        plan(id, way) {
          choose(id, 'system', true, way)
        },
      }),
    )
  }
  function filterLanes(type) {
    laneType = type
    for (const button of root.querySelectorAll('[data-nav=filter]')) {
      const i = Number(button.dataset.id)
      button.setAttribute('aria-pressed', String(i === type))
      button.title =
        portalNames[i] +
        ' · ' +
        (i === type ? '恢复全部航道' : `单独查看${passages[i]}航道 · ${counts[i]} 条`)
    }
    chart.filter(type)
    if (survey) setTheme('mileage')
  }
  let twins = null,
    fullOrbits = opts.twins === 'all'
  function compareSkies(show) {
    twins?.()
    twins = null
    const button = sheet.querySelector('[data-link=twins]')
    button?.setAttribute('aria-pressed', String(show))
    if (show && linkData)
      twins = mountTwins(sky, linkData, fullOrbits, {
        chart: (i) => inspectEnd(i),
        hide: () => {
          compareSkies(false)
          button?.focus({ preventScroll: true })
        },
        scale: (v) => {
          fullOrbits = v
        },
      })
  }
  function inspectEnd(i) {
    const { id, port, gate } = linkData.ends[i]
    openStar(id, i === 0 ? gate : port, i === 0 ? port : gate)
  }
  function closePassage(restore = true) {
    if (!linkData) return
    compareSkies(false)
    linkData = null
    sheet.hidden = true
    sheet.replaceChildren()
    $('.pair-address').hidden = true
    measure()
    chart.unpin(restore)
  }
  function showPassage(a, b, origin, dock, focus = true) {
    if (origin === undefined && linkData?.a === a && linkData.b === b) {
      origin = linkData.origin
      dock = linkData.dock
    }
    const q = corridor(a, b, origin, dock, ship.hull)
    if (!q) return
    linkData = q
    sheet.hidden = false
    sheet.dataset.source = a
    sheet.dataset.destination = b
    sheet.style.setProperty('--passage', plateColor[q.tier])
    sheet.innerHTML = corridorSheet(q, !!opts.catalog)
    compareSkies(!!twins)
    measure()
    if (focus) {
      const A = stars[a],
        B = stars[b],
        head = $('.pair-address')
      const parent = (s) => (q.tier === 2 ? regions[s.region].name : groups[s.group].name)
      const places =
        q.tier === 0 ? regions[A.region].name + '　/　' + parent(A) : parent(A) + ' → ' + parent(B)
      const txt = `${A.name} → ${B.name}`
      head.hidden = false
      head.innerHTML = `<small>${places}</small><b>${txt}</b>`
      sheet.setAttribute('aria-label', txt + ' · ' + passages[q.tier] + '航道')
      chart.pin(q)
      sheet.scrollIntoView({ block: 'end', inline: 'nearest' })
    } else chart.revisePin(q)
  }
  sheet.addEventListener('change', (e) => {
    const q = linkData,
      sel = e.target.closest('select[data-place]')
    if (!q || !sel) return
    const i = +sel.dataset.place,
      way = +sel.value
    showPassage(q.a, q.b, i === 0 ? way : q.origin, i === 1 ? way : q.dock, false)
    sheet.querySelector(`[data-place="${i}"]`)?.focus({ preventScroll: true })
  })
  sheet.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-link]'),
      q = linkData
    if (!btn || !q) return
    const action = btn.dataset.link
    switch (action) {
      case 'close':
        closePassage()
        sky.querySelector('canvas').focus({ preventScroll: true })
        return
      case 'main':
        showPassage(q.a, q.b, 0, 0, false)
        break
      case 'near':
        showPassage(q.a, q.b, q.ends[0].nearest, q.ends[1].nearest, false)
        break
      case 'swap':
        showPassage(q.b, q.a, q.dock, q.origin)
        break
      case 'twins':
        compareSkies(!twins)
        break
      case 'chart':
        inspectEnd(+btn.dataset.side)
        return
      case 'voyage':
        viewCourse(q.a, q.origin, q.report)
        return
      case 'gate':
      case 'quay': {
        const end = q.ends[+btn.dataset.side]
        choose(end.id, 'system', true, stopAt(action === 'gate' ? end.gate : end.port))
        $('.terminal-leg')?.scrollIntoView({ block: 'nearest' })
        return
      }
      case 'plan':
        choose(q.b, 'system', true, q.dock)
        launch.scrollIntoView({ block: 'nearest' })
        return
    }
    sheet.querySelector(`[data-link="${action}"]`)?.focus({ preventScroll: true })
  })
  function head(a, r, g, live) {
    const showRaids = $('.route-controls select').value==='raids'
    const signals = showRaids && publicRaids(chartData?.raids,chartData?.time).get(a.id)
    const bridgeTheme = $('.route-controls select').value==='bridges'
    const passage = bridgeTheme && chartData?.bridges?.find(b=>b.star===a.id)
    const defenseTheme = $('.route-controls select').value==='sovereignty'
    const watch = defenseTheme && chartData?.watches?.find(row=>row.realm===a.id)
    const battles = (chartData?.campaigns||[]).filter(row=>row.star===a.id)
    const crewTheme = $('.route-controls select').value==='workforce'
    const labor = crewTheme && chartData?.workforce?.nodes?.find(hub=>hub.realm===a.id)
    const owned = chartData?.ownership?.[a.id]
    const hold = owned?.name ? '　' + esc(owned.name) : ''
    const sky = selectKind === 'system' ? null : neighborhood(a.id, selectKind)
    const meta = sky ? territoryFacts(sky, a) : ''
    const path =
      selectKind === 'region'
        ? '星域　/　首府 ' + stars[r.capital].name
        : selectKind === 'group'
          ? r.name + '　/　星座'
          : r.name + '　›　' + g.name
    const title = selectKind === 'region' ? r.name : selectKind === 'group' ? g.name : a.name
    const active = live.find((n) => n.id === a.id)?.total || 0
    const isStar = selectKind === 'system'
    const ports = portList(a.id).length
    const physical =
      a.id === from
        ? '当前位置'
        : (reference !== null ? '距' + home.name + ' ' : '直距 ') +
          edgeLength(stars[from], a).toFixed(2) +
          ' 光年'
    const systemMeta = `<div class="galactic-census"><span>${icon('planet', 14)}${a.planets} 行星</span><span>${icon('station', 14)}${ports} 空间站</span><span>${icon('gate', 14)}${a.links.length} 星门</span></div>`
    const extra = isStar
      ? `<div class="galactic-industry">${r.industry}　·　${active} 人在线${hold}</div>`
      : meta
    return `<div class="galactic-profile" style="--tile-x:${((r.id % 4) * 100) / 3}%;--tile-y:${(Math.floor(r.id / 4) * 100) / 3}%">
   <div class="galactic-title"><i style="--sun:${starTints[a.star]}" class="stellar-${a.star}"></i>
    <div><small>${path}</small><h3>${title} ${isStar ? rating(a) : ''}</h3></div>
    ${isStar && a.id !== from && opts.sight ? link('sight', icon('focus', 14) + '寻星', a.id, 'point-star') : ''}
    ${link('inspect', icon('planet', 19), a.id, 'map-orbit')}
   </div>
   <div class="galactic-meta"><span>${isStar ? starKinds[a.star] + '　·　' + physical : sky.members.length + ' 星系 · 跨度 ' + sky.extent.ly.toFixed(2) + ' 光年'}</span>
    ${link('inspect', isStar ? '星系轨道 ' + icon('right', 13) : '查看' + a.name + '轨道 ' + icon('right', 13), a.id, 'map-go')}</div>
   ${isStar ? systemMeta : ''}${extra}
   ${showRaids&&isStar?signals?signals.entries.map(q=>`<div class="galactic-industry rs-alert" data-signal="${q.level}"><span style="color:${q.color}">${q.label}　${q.local?'止':'开'} ${q.time}</span>${link('silo',esc(q.row.name)+'　'+icon('right',13),q.row.port,'map-go')}</div>`).join(''):'<div class="galactic-industry">本星系尚无公开排期</div>':''}
   ${defenseTheme && isStar?'<div class="galactic-industry" data-defense-star="'+a.id+'">'+(watch?esc(watch.tag)+' · '+watchSummary(watch,true)+'<br>战略 '+watch.strategic+'　军事 '+watch.military+'　工业 '+watch.industry+'　窗口锁定 '+(watch.clock.factor/10).toFixed(1)+'×':'本星系没有已启用的主权中枢')+'</div>':''}
   ${defenseTheme && isStar && opts.campaign?battles.map(event=>'<div class="galactic-industry wc-plot">'+link('campaign',esc(battleSummary([event],true))+'　查看战役 '+icon('right',13),event.site,'map-go')+'</div>').join(''):''}
   ${bridgeTheme && isStar?`<div class="galactic-industry" data-bridge-star="${a.id}">${passage?link('bridge',(passage.to>=0?'跃桥至 '+esc(stars[passage.to].name):'跃桥未校准')+' · '+(!passage.live?'未接通':passage.access?'第'+passage.zone+'区':'受限')+' '+icon('right',13),passage.site,'map-go'):'本星系没有独立跃桥'}</div>`:''}
   ${crewTheme && isStar?'<div class="galactic-industry" data-labor-star="'+a.id+'">'+ (labor?esc(labor.tag)+' · '+laborSummary(labor):'本星系没有可见的联盟中枢') +'</div>':''}
  </div>`
  }
  function editor(a) {
    let ops = ''
    if (target !== null && selectKind === 'system') {
      if (a.id !== from) {
        const avoidText = prefs.systems.has(a.id) ? '允许通行' : '避开'
        const add = viaList.includes(a.id) ? '移除经停' : '加为途经点'
        ops = `<div class="route-ops">${link('via', add, a.id)}${link('avoid', avoidText, a.id)}${link('frame', '显示航线', a.id)}</div>`
      } else if (viaList.length)
        ops = `<div class="route-ops">${link('frame', '显示往返航线', a.id)}${link('home', '重选终点', a.id)}</div>`
      ops += landingList(
        a,
        arrival,
        opts.catalog,
        a.id === from && !viaList.length,
        selected?.report.landing,
        marked(),
      )
    } else if (selectKind !== 'system') {
      const region = selectKind === 'region',
        set = region ? prefs.areas : prefs.constellations,
        idx = region ? a.region : a.group
      const scope = region ? '星域' : '星座'
      ops = `<div class="route-ops">${link('select', '定位 ' + a.name, a.id)}${link('frame', '预览航线', a.id)}${link(region ? 'area' : 'groupBlock', (set.has(idx) ? '允许' : '避开') + scope, idx)}</div>`
    }
    const chips = (ids, mode, table = stars) =>
      [...ids].map((n) => link(mode, table[n].name + ' ×', n)).join('')
    const controls =
      viaList.length > 1 && target !== null ? link('optimize', '按跳数排序', 0, 'plan-optimize') : ''
    const waypoints = viaList.length
      ? '<div class="route-chips">途经 ' + controls + chips(viaList, 'via') + '</div>'
      : ''
    const avoidances = avoid.size
      ? '<div class="route-chips avoid">避开 ' +
        chips(prefs.areas, 'area', regions) +
        chips(prefs.constellations, 'groupBlock', groups) +
        chips(prefs.systems, 'avoid') +
        '</div>'
      : ''
    return (
      ops +
      waypoints +
      avoidances +
      (message ? '<small class="route-message" role="status">' + message + '</small>' : '')
    )
  }
  function shadowTable(a) {
    const rows = footprintsIn(a.id)
      .map(
        (e) => `<div class="gate-comparison sun-compare">
      <button class="route-node" type="button" data-shadow-id="${e.id}" data-sphere="${e.way}" title="从最佳航标查看投影">
      <span style="color:#ecbe85">${icon('optical', 15)}</span>
      <span><b>${codeOf(e)}</b><small>${kindOf(e)}　·　投影源 → 受影天体</small></span>
      <small>观测</small>${icon('right', 12)}</button>
      <button type="button" data-nav="solarSite" data-id="${e.id}" data-address="${e.way}" class="lane-open" title="在轨道图定位受影天体">定位</button></div>`,
      )
      .join('')
    return (
      title('天体投影', '在星图搜「月影」「行星影」') +
      (rows || '<div class="no-phenomena">本星系没有天体落入其他天体的影锥。</div>')
    )
  }
  function daylightTable(a) {
    const entries = lightmarks(a.id)
      .slice()
      .sort((u, v) => Number(v.kind !== 'hidden') - Number(u.kind !== 'hidden'))
    return (
      title('天象观测', '搜「环影」「偏食」「凌日」') +
      (entries
        .map((e) => {
          const color =
            e.kind === 'veil'
              ? '#d8aeff'
              : e.kind === 'transit'
                ? '#90ffda'
                : e.kind === 'partial'
                  ? '#ffc787'
                  : '#94bde4'
          return `<div class="gate-comparison sun-compare">
      <button class="route-node" type="button" data-sunview="${a.id}" data-station="${e.way}" title="从此处看主星 · ${e.factor != null ? '透光率' : '日面可见比例'}">
       <span style="color:${color}">${icon('siphon', 15)}</span>
       <span><b>${esc(e.site)}</b><small>${e.type}　·　${e.label}</small></span>
       <small>${esc(sunPercent(e.factor ?? e.fraction))}</small>${icon('right', 12)}</button>
      <button type="button" data-nav="solarSite" data-id="${a.id}" data-address="${e.way}" class="lane-open" title="在轨道图定位观测点">定位</button></div>`
        })
        .join('') || '<div class="no-phenomena">本星系未记录偏食、凌日、环影或港门全遮。</div>')
    )
  }
  function exits(a) {
    const list = a.links
      .map((n, j) => {
        const to = stars[n],
          grid = a.gates[j],
          local = grid === currentOrbit && a.id === from
        const detail = local
          ? '本地'
          : a.id === from
            ? separation(leg(from, currentOrbit, grid).au)
            : orbitalCode(a, grid)
        const jump = gateType(a, to)
        const tip = `比较 ${a.name} 与 ${to.name} 的站门距离`
        const subtitle = a.id === from ? '从当前位置到出发星门' : '出发星门位置'
        return `<div class="gate-comparison"><button type="button" data-nav="select" data-dest="${n}" data-id="${n}" class="route-node ${n === target ? 'chosen' : ''}">
    <span class="lane-${jump}">${icon(gateSymbol(jump), 16)}</span><span><b>${to.name} ${rating(to)}</b><small>${passages[jump]} · ${groups[to.group].name}</small></span><small title="${subtitle}">${detail}</small>${icon('right', 13)}</button>
        <button class="lane-open" data-nav="corridor" data-source="${a.id}" data-id="${n}" title="${tip}" aria-label="${tip}">${icon('ruler', 14)}量距</button></div>`
      })
      .join('')
    return (
      title(
        a.id === from
          ? '<div><i class="atlas-origin-name" style="font-style:normal">' +
              a.name +
              ' · </i>直达星门</div>'
          : a.name + ' · 出口',
        `<button type="button" data-nav="mileage" title="比较每座空间站到星门的航程">${icon('ruler', 14)}站门航程</button>　${a.links.length} 条`,
      ) + list
    )
  }
  function territoryFacts(sky, a) {
    const { a: i, b: j } = sky.extent
    const near = nearestTrip(sky, a.id, a.id === from ? currentOrbit : null)
    const wide = sky.scope === 'region'
    const area = wide ? '域内' : '座内'
    const r = regions[a.region]
    const desc = wide ? r.history : r.industry
    const note = `${area}最近 · ${a.name} 至 ${stars[near.id].name}`
    const status = near.direct ? '直达' : '最少 ' + near.path.length + ' 跳'
    const cmp = `<span>${esc(note)}</span><b>${near.ly.toFixed(2)} 光年 · ${status}</b>${icon('right', 11)}`
    return `<section class="territory-facts" data-span="${sky.extent.ly}" data-system="${a.id}">
    <div title="${esc(desc)}"><span>最远两星</span> <b>${stars[i].name}　↔　${stars[j].name}</b></div>
    <div><span>${sky.internal.length} 对内部星门</span><span>${sky.outbound.length} 座对外星门</span></div>
    ${link('select', cmp, near.id, 'territory-nearest')}
    <div class="territory-measure" title="按星门最少的路线测算，止于接收门。未计避让和途经点。"><span>最少跳数航线</span><span>星际 ${near.distance.toFixed(2)} 光年</span>${near.au == null ? '' : `<span>系内 ${separation(near.au)}</span>`}</div></section>`
  }
  function territory(r, g) {
    const src = destination()
    if (selectKind === 'region') {
      const links = r.groups.map((i) => {
        const t = groups[i]
        return link(
          'group',
          `<span>${icon('map', 16)}</span><b>${t.name}</b><small>${t.members.length} 星系　${constellationSpan(t).toFixed(2)} 光年</small>${icon('right', 13)}`,
          t.members[0],
          'route-node ' + (high(t.members[0]) ? '' : 'risk'),
        )
      })
      return title('所属星座', links.length) + '<div>' + links.join('') + '</div>'
    }
    return (
      title('座内星系　' + g.members.length, '距' + src.name) +
      g.members
        .map((n) => {
          const b = stars[n]
          const info =
            src.id === n
              ? '参照星'
              : (src.links.includes(n) ? '直达' : '需中转') +
                '　' +
                edgeLength(src, b).toFixed(2) +
                ' 光年'
          return link(
            'select',
            `<span style="color:${starTints[b.star]}">${icon('flare', 16)}</span><b>${b.name} ${rating(b)}</b><small class="territory-to">${info}<span>${b.links.length} 星门</span></small>${icon('right', 13)}`,
            n,
            'route-node',
          )
        })
        .join('')
    )
  }
  function course(a) {
    const { report, time: estimate } = selected
    const nodes = report.legs
      .map(({ from, id, gate, back, type, d, time, au }, i) => {
        const b = stars[id],
          start = stars[from]
        const note = time
          ? '折航 ' + separation(au) + ' · ' + time.toFixed(1) + ' s'
          : '接近过门 ' + estimate.approaches[i].toFixed(1) + ' s'
        return `<li class="route-hop" style="--dot:${gradeTint(b.security)}"><button type="button" data-nav="locate" data-id="${id}" title="从 ${start.name} ${orbitalCode(start, gate)} 星门出发，抵达 ${b.name} ${orbitalCode(b, back)}，距回程门 12 km，接近与过门 ${estimate.approaches[i].toFixed(1)} s">
    <i>${String(i + 1).padStart(2, '0')}</i><span><b>${b.name} ${rating(b)}</b>
    <small>${note}　·　${passages[type]}</small></span><small>${d.toFixed(1)} ly</small></button>
    ${opts.system ? tool('preview', 'ruler', '查看 ' + start.name + ' 内 ' + (time ? separation(au) + ' 的折航段' : '本地星门'), 'id', i) : ''}
    ${id !== a.id ? tool('avoid', 'minus', '绕开 ' + b.name, 'id', id) : ''}</li>`
      })
      .join('')
    const end = report.landing
    const berth = end?.stop
      ? `<li class="route-berth orbit-stop"><button type="button" data-nav="preview" data-id="${report.legs.length}">
        ${icon(terminalIcon(a, end.way), 16)}<span><b>${esc(arrivalName(a.id, arrival, opts.catalog))}</b><small>${end.time ? '折航 ' + separation(end.au) + ' · ' + end.time.toFixed(1) + ' s' : end.pin ? '入境后飞行 ' + end.localKm.toFixed(2) + ' km' : '目标门入境 · 12 km'}</small></span><small>${end.rangeKm ? end.rangeKm + ' km' : arrivalType(a.id, arrival)}</small></button>${opts.system ? tool('preview', 'ruler', '查看最后一段航程', 'id', report.legs.length) : ''}</li>`
      : report.landing
        ? `<li class="route-berth" title="预计接近停靠 ${estimate.docking.toFixed(1)} s"><button type="button" data-nav="preview" data-id="${report.legs.length}">
      ${icon('station', 16)}<span><b>${stationName(a.id, arrival)}</b><small>折航 ${separation(report.landing.au)} · ${report.landing.time.toFixed(1)} s</small></span><small>停靠</small></button>${opts.system ? tool('preview', 'ruler', '查看进港折航段', 'id', report.legs.length) : ''}</li>`
        : ''
    const summary =
      report.length.toFixed(2) +
      ' ly' +
      (report.warps ? '　·　' + separation(report.au) + ' / ' + report.delay.toFixed(1) + ' s' : '')
    const hoverText =
      '门间航程 ' +
      report.length.toFixed(2) +
      ' 光年 · ' +
      report.warps +
      ' 次折航。预计折航时间不含进出站、接近和过门。'
    return `<details class="route-legs" ${showPath ? 'open' : ''}><summary title="${hoverText}">逐跳航线 <small>${summary}</small></summary><ol>${nodes}${berth}</ol></details>`
  }
  function measure() {
    const bar = $('.star-ruler'),
      pin = $('.sky-tools [data-nav=measure]')
    bar.hidden = reference === null || linkData !== null
    pin.setAttribute('aria-pressed', String(!bar.hidden))
    pin.classList.toggle('enabled', !bar.hidden)
    if (bar.hidden) return
    const at = stars[reference],
      d = target == null ? null : direction(reference, target)
    const read = d
      ? `<strong>${d.distance.toFixed(3)} 光年</strong><small>方位 ${d.azimuth.toFixed(1)}°　仰角 ${d.elevation.toFixed(1)}°</small><small data-axial title="相对 A 的投影长度和视线方向差，单位为光年。前方表示离观察者更近。"></small>`
      : '<small>点选或搜索另一颗主星</small>'
    const end = d ? ' → ' + stars[target].name : ''
    $('[data-nav=faceStars]').hidden = !d
    $('[data-nav=bridge]').hidden = !d || !chart.ships || reference === target
    const btn = $('[data-nav=fitStars]')
    btn.innerHTML = `<span>${at.name}${end}</span>${read}`
    btn.title = '主星间三维直距 · 仅测量。导航从' + home.name + '出发。点击定位测距点'
  }
  function update() {
    avoid = prefs.avoid()
    const a = destination(),
      r = regions[a.region],
      g = groups[a.group]
    path = routeTo()
    chart.update(target, path, viaList, avoid, alternate(), reference)
    measure()
    header.innerHTML = head(a, r, g, chartData?.live || [])
    edit.innerHTML = editor(a)
    const hasPath = !!path?.length
    voyageButton.disabled = target != null && !path
    voyageButton.title =
      hasPath || selected?.report?.landing
        ? '从泊位到星门，逐段查看本航线'
        : '查看从当前位置到星门的示例航线'
    const direct = hasPath && path.length === 1
    const key = [
      selectKind,
      a.id,
      arrivalWay(arrival),
      inSpace(arrival),
      hasPath,
      safe.checked,
      ...viaList,
      ...avoid,
    ].join(':')
    const offset = page === key ? stack.scrollTop : 0
    page = key
    const lanes = selectKind !== 'system' ? territory(r, g) : survey ? '' : exits(a)
    const snap =
      target != null && target !== home.id ? link('home', '返回 ' + home.name, home.id, 'route-home') : ''
    const meter =
      chart.ships && hasPath && from !== target
        ? `<button type="button" data-nav="rulerRoute" class="span-open">${icon('ruler', 15)} 比较直距与星门航程 ${icon('right', 14)}</button>`
        : ''
    const existing = $('.dc-schedule')
    const energy = opts.system ? routeEnergy(ship, selected, existing?.open) : ''
    const details = hasPath ? comparison(plans, prefs.fast) + meter + energy + course(a) : energy
    const views = survey
      ? rangePanel(a, survey, mileage, ship, a.id === from ? currentOrbit : null)
      : $('.route-controls select').value === 'shadows' && selectKind === 'system'
        ? shadowTable(a)
        : $('.route-controls select').value === 'daylight' && selectKind === 'system'
          ? daylightTable(a)
          : ''
    $('.route-details').innerHTML = views + details + snap + lanes
    const ledger = $('.dc-schedule')
    if (ledger)
      ledger.addEventListener('toggle', () => {
        if (ledger.isConnected) refreshEnergy(ledger, ship, selected)
      })
    const fold = $('.route-legs')
    if (fold)
      fold.addEventListener('toggle', () => {
        if (fold.isConnected) showPath = fold.open
      })
    const local = target === from && arrival != null && !!path && !path.length
    const stopping = inSpace(arrival)
    const present =
      local &&
      arrivalWay(arrival) === currentOrbit &&
      (arrival?.fix ? !shipDocked && arrival.localKm === 0 : stopping || shipDocked)
    launch.disabled = guide.disabled = (!hasPath && !local) || present || !validPin()
    watch.set(
      launch.disabled ? null : [home, ...path.map((n) => stars[n])],
      arrival != null && !stopping,
    )
    stack.scrollTop = offset
    launch.dataset.do = direct ? 'jump' : 'travel'
    launch.textContent =
      stopping && (local || hasPath)
        ? present
          ? '已在终点'
          : local
            ? '折航至终点'
            : arrivalType(a.id, arrival) === '门前'
              ? '导航至门前'
              : arrivalType(a.id, arrival) === '站外'
                ? '导航至站外'
                : '导航至航点'
        : local
          ? arrival === currentOrbit
            ? '停靠'
            : '折航并停靠'
          : arrival != null && hasPath
            ? '导航并停靠'
            : direct
              ? shipDocked
                ? '离港并跃迁'
                : '前往星门并跃迁'
              : shipDocked
                ? '离港并导航'
                : '自动导航'
    if (arrival?.fix)
      launch.textContent = !validPin()
        ? '航标已变更'
        : present
          ? '已在航标处'
          : local && arrival.orbit === currentOrbit
            ? shipDocked
              ? '离港后前往'
              : '前往航标'
            : local
              ? shipDocked
                ? '离港后折航'
                : '折航至航标'
              : '导航至航标'
    strong.textContent = target === null ? '选择目的地' : locationLabel(a)
    if (target === null) {
      info.textContent = viaList.length ? '已设途经点，请选择终点' : '在星图上选择，或搜索星系'
    } else if (!path) {
      const bad = viaList.find((n) => avoid.has(n) || (safe.checked && !high(n)))
      const cause = avoid.has(target)
        ? '目的地在避开列表中'
        : safe.checked && !high(target)
          ? '目的地位于低安区'
          : bad != null
            ? '途经点不可用 · ' + stars[bad].name
            : safe.checked
              ? '没有全程高安的航线'
              : '没有可用航线'
      info.innerHTML = '<span class="danger">' + cause + '</span>'
    } else if (!path.length && arrival?.fix && currentOrbit === arrival.orbit) {
      info.textContent =
        (shipDocked ? '离港后机动 · ' : '本地机动 · ') +
        (arrival.localKm || 0).toFixed(2) +
        ' km　/　' +
        selected.time.seconds.toFixed(1) +
        ' s'
    } else if (!path.length)
      info.textContent = present
        ? stopping
          ? '已在目标航区'
          : '已停靠本港'
        : local && stopping
          ? '本星系 · ' + separation(selected.report.au) + ' / ' + selected.time.seconds.toFixed(1) + ' s'
          : local
            ? currentOrbit === arrival
              ? '本地空间站 · 停靠约 ' + selected.time.seconds.toFixed(1) + ' s'
              : '本星系 · ' +
                separation(selected.report.au) +
                ' / ' +
                selected.time.seconds.toFixed(1) +
                ' s 含停靠'
            : '已位于该星系'
    else {
      const unsafe = path.filter((n) => !high(n)).length
      const risk = unsafe
        ? '<span class="danger">' + unsafe + ' 处低安</span>'
        : !high(from)
          ? '后续均高安'
          : '全程高安'
      const min = Math.min(...path.map((n) => stars[n].security))
      info.innerHTML = '<b>' + path.length + ' 跳</b> · ' + risk + ' · 最低 ' + min.toFixed(1)
    }
  }

  function choose(id, kind = 'system', focus = false, way = null) {
    if (!sector(id)) return
    closePassage(false)
    message = ''
    if (['station', 'gate', 'waypoint'].includes(kind)) kind = 'system'
    arrival = way
    target = id
    selectKind = kind
    results.hidden = true
    search.value = ''
    update()
    if (focus && activeScope !== 'diagram')
      chart.focus(
        reference != null && reference !== id
          ? 'range'
          : kind === 'system'
            ? path?.length
              ? 'course'
              : 'group'
            : kind,
        id,
      )
  }
  let choices = [],
    snapshot = null,
    highlight = 0
  function suggest() {
    const value = search.value.trim()
    snapshot ??= { target, arrival, selectKind, offset: stack.scrollTop }
    const events =
      terminatorSearch(value, opts.catalog) ||
      altitudeSearch(value) ||
      bandSearch(value) ||
      harbourSearch(value, from) ||
      pairSearch(value, from) ||
      sunSearch(value, from) ||
      shadowSearch(value, from)
    const material = mineralQuery(value)
    choices = events || orbitalSearch(material ? '#' + from + ' ' + value : value) || lookup(value)
    highlight = 0
    results.hidden = !value
    results.innerHTML = choices.length
      ? choices
          .map((o, i) => {
            const s = stars[o.id]
            if (events) {
              const where = o.site.replace(s.name + ' · ', '').replace(s.name + ' ', '')
              const hint = esc(s.name + ' · ' + where)
              const measure = o.range
                ? o.range.map((x) => (100 * x).toFixed(1) + '%').join('–')
                : o.survey === 'band'
                  ? bandDistance(o.km)
                  : o.km
                    ? Math.round(o.km).toLocaleString('en-US') + ' km'
                    : o.by != null
                      ? '投影'
                      : esc(sunPercent(o.factor ?? o.fraction))
              return `<button type="button" data-index="${i}" data-route-id="${s.id}" data-solar-way="${o.way}" class="solar-option ${i === 0 ? 'active' : ''}" title="在轨道图定位 · ${hint}"><span>${o.label}</span><b>${hint}</b><small>${measure}</small>${rating(s)}</button>`
            }
            const hint =
              o.meta ??
              (o.kind === 'station'
                ? '#' + starNumber(s.id)
                : o.kind === 'system'
                  ? groups[s.group].name + ' · #' + starNumber(s.id)
                  : o.kind === 'group'
                    ? regions[s.region].name
                    : '首府 ' + s.name)
            return `<button type="button" data-index="${i}" data-route-id="${s.id}" class="${i === 0 ? 'active' : ''}"><span>${labelMode[o.kind]}</span><b>${o.name}</b><small>${hint}</small>${o.kind === 'system' || o.meta ? rating(s) : ''}</button>`
          })
          .join('')
      : events
        ? '<div>没有匹配。可以搜「邻港」「双门」「星门偏食」「环距」「环影」「凌日」「月影」</div>'
        : '<div>没有对应的天区</div>'
    if (events) {
      // IMEs may send individual characters before the completed query.
      // Roll back the transient system match before opening the sky.
      if (
        target !== snapshot.target ||
        arrival !== snapshot.arrival ||
        selectKind !== snapshot.selectKind
      ) {
        ;({ target, arrival, selectKind } = snapshot)
        update()
        stack.scrollTop = snapshot.offset
      }
      return
    }
    message = ''
    if (choices.length === 1) {
      target = choices[0].id
      selectKind = ['station', 'gate', 'waypoint'].includes(choices[0].kind) ? 'system' : choices[0].kind
      arrival = choices[0].way ?? null
    } else {
      target = null
      selectKind = 'system'
      arrival = null
    }
    update()
  }
  function selectOption(i) {
    const choice = choices[i]
    if (!choice) return
    snapshot = null
    if (choice.label) {
      results.hidden = true
      search.value = ''
      choices = []
      openStar(choice.id, choice.way, choice.origin ?? null, choice.survey)
      return
    }
    if (activeScope === 'diagram')
      chart.focus(
        ['system', 'station', 'gate', 'waypoint'].includes(choice.kind) ? 'group' : choice.kind,
        choice.id,
        0,
      )
    choose(choice.id, choice.kind, true, choice.way ?? null)
    search.value = choice.name
  }
  search.addEventListener('input', suggest)
  search.addEventListener('focus', () => search.select())
  $('.route-find').addEventListener('focusout', (ev) => {
    if (!ev.currentTarget.contains(ev.relatedTarget)) {
      results.hidden = true
      snapshot = null
    }
  })
  results.addEventListener('pointerdown', (ev) => ev.preventDefault())
  results.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-index]')
    if (b) selectOption(+b.dataset.index)
  })
  search.addEventListener('keydown', (e) => {
    if (e.isComposing || results.hidden) return
    if (e.key === 'Escape') {
      snapshot = null
      e.preventDefault()
      e.stopPropagation()
      results.hidden = true
      return
    }
    if (!choices.length) return
    if (e.key === 'Enter') {
      e.preventDefault()
      selectOption(highlight)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      highlight = (highlight + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
      Array.from(results.children).forEach((el, i) => el.classList.toggle('active', i === highlight))
      results.children[highlight].scrollIntoView({ block: 'nearest' })
    }
  })
  safe.addEventListener('change', () => {
    prefs.safe = safe.checked
    prefs.save()
    message = ''
    update()
    if (path?.length && !linkData) chart.focus('course', target)
  })
  function setTheme(theme) {
    survey = theme === 'mileage' ? rangeMap(laneType, mileage) : null
    chart.theme(theme, survey)
    update()
  }
  $('.route-details').addEventListener('change', (e) => {
    if (!survey || !e.target.matches('.range-source select')) return
    mileage.id = e.target.value === '' ? null : destination().id
    mileage.port = mileage.id == null ? null : Number(e.target.value)
    update()
    $('.range-source select')?.focus({ preventScroll: true })
  })
  $('.route-controls select').addEventListener('change', (e) => {
    setTheme(e.target.value)
    stack.scrollTop = 0
  })
  edit.addEventListener('change', (e) => {
    const range = e.target.matches('select.terminal-km')
    if (!e.target.matches('.landing-select select') && !range) return
    const value = range
      ? stopAt(arrivalWay(arrival), Number(e.target.value))
      : /^p\d+$/.test(e.target.value)
        ? pin(+e.target.value.slice(1))
        : parseFinish(e.target.value)
    if (!value && e.target.value.startsWith('p')) return update()
    if (!validArrival(target, value)) return
    arrival = value
    update()
    $(range ? 'select.terminal-km' : '.landing-select select')?.focus({ preventScroll: true })
    if (range) return
    if (path?.length && activeScope !== 'diagram' && !linkData) chart.focus('course', target)
  })
  root.addEventListener('keydown', (e) => {
    if (
      e.key !== 'Escape' ||
      !linkData ||
      e.defaultPrevented ||
      e.isComposing ||
      e.target.matches('select,input,textarea')
    )
      return
    e.preventDefault()
    e.stopPropagation()
    if (twins) {
      compareSkies(false)
      sheet.querySelector('[data-link=twins]').focus({ preventScroll: true })
    } else {
      closePassage()
      sky.querySelector('canvas').focus({ preventScroll: true })
    }
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-nav]')
    if (!b) return
    const value = b.dataset.id,
      n = Number(value)
    if (
      ['measure', 'fitStars', 'scope', 'home', 'locate', 'all', 'here', 'frame', 'policy'].includes(
        b.dataset.nav,
      )
    )
      closePassage(false)
    message = ''
    switch (b.dataset.nav) {
      case 'bridge':
        if(chartData?.bridges?.some(q=>q.site===n&&q.star===(target??from)))opts.bridge?.(n)
        return
      case 'silo':
        if(chartData?.raids?.some(q=>q.port===n && q.star===(target??from)))opts.silo?.(n)
        return
      case 'campaign':
        if(chartData?.campaigns?.some(event=>event.site===n && event.star===(target??from)))opts.campaign?.(n,target)
        return
      case 'ships':
        closePassage()
        chart.ships?.toggle()
        break
      case 'bridge':
        if (reference != null && target != null && reference !== target) {
          closePassage(false)
          chart.ships?.survey({
            from: reference,
            to: target,
            origin: reference === from ? currentOrbit : null,
            arrival: arrivalWay(arrival),
          })
        }
        break
      case 'rulerRoute':
        if (path?.length && from !== target) {
          closePassage(false)
          chart.ships?.survey({
            from,
            to: target,
            path: [...path],
            origin: currentOrbit,
            arrival: arrivalWay(arrival),
          })
        }
        break
      case 'mileage': {
        const field = $('.route-controls select')
        field.value = 'mileage'
        setTheme('mileage')
        stack.scrollTop = 0
        $('.range-stat [aria-pressed=true]')?.focus({ preventScroll: true })
        break
      }
      case 'rangeBin':
      case 'rangeStat': {
        if (b.dataset.nav === 'rangeStat') mileage.far = !!n
        else mileage.bin = mileage.bin === n ? null : n
        setTheme('mileage')
        $(`[data-nav="${b.dataset.nav}"][data-id="${n}"]`)?.focus({ preventScroll: true })
        break
      }
      case 'rangeExtreme':
      case 'rangeStep': {
        const p =
          b.dataset.nav === 'rangeExtreme'
            ? survey.picks[0]
            : rangeStep(survey, linkData?.a ?? destination().id, n)
        if (p) showPassage(...rangePair(p))
        break
      }
      case 'rangeShow':
      case 'rangeOrbit': {
        const p = rangeRows(destination(), survey, mileage)[n]
        if (p && b.dataset.nav === 'rangeOrbit') openStar(p.id, p.gate, p.port)
        else if (p) showPassage(...rangePair(p))
        break
      }
      case 'corridor':
        showPassage(+b.dataset.source, n)
        break
      case 'solarSite':
        openStar(n, +b.dataset.address)
        break
      case 'filter':
        filterLanes(laneType === n ? null : n)
        break
      case 'zoom':
        chart.zoom(+b.dataset.factor)
        break
      case 'measure':
        reference = reference == null ? destination().id : null
        update()
        if (reference != null && activeScope === 'diagram') chart.focus('group', reference)
        break
      case 'faceStars':
        chart.faceStars()
        break
      case 'fitStars':
        chart.focus(reference !== target && target !== null ? 'range' : 'system', target ?? reference)
        break
      case 'scope':
        if (value === 'diagram' && reference !== null) {
          reference = null
          update()
        }
        chart.focus(value, destination().id)
        break
      case 'sight':
        if (n !== from && stars[n]) opts.sight?.(n)
        break
      case 'preview': {
        const report = selected.report
        const row = report.legs[n]
        if (row) openStar(row.from, row.gate, row.origin === row.gate ? null : row.origin)
        else if (report.landing) openStar(report.landing.id, report.landing.way, report.landing.origin)
        break
      }
      case 'voyage': {
        if (!opts.catalog || (target != null && !path)) return
        viewCourse(from, currentOrbit, selected?.report)
        break
      }
      case 'inspect':
        openStar(n, arrivalWay(arrival) ?? (n === from ? currentOrbit : 0))
        break
      case 'home':
        target = null
        arrival = null
        selectKind = 'system'
        search.value = ''
        update()
        chart.focus('near', from)
        break
      case 'select':
        choose(n, 'system', true)
        break
      case 'group':
        choose(n, 'group', true)
        break
      case 'locate':
        chart.focus('system', n)
        break
      case 'all':
        chart.focus('galaxy', home.id)
        break
      case 'here':
        chart.focus('system', home.id)
        break
      case 'frame':
        chart.focus(path?.length ? 'course' : 'group', destination().id)
        break
      case 'labels':
        b.classList.toggle('enabled', !chart.labels())
        break
      case 'orient':
        chart.orient()
        break
      case 'via':
        if (viaList.includes(n)) viaList.splice(viaList.indexOf(n), 1)
        else if (viaList.length < maxStops) {
          viaList.push(n)
          prefs.systems.delete(n)
          prefs.save()
          target = null
          arrival = null
          search.value = ''
          search.focus()
        } else message = '最多可添加 ' + maxStops + ' 个途经点'
        update()
        break
      case 'policy':
        prefs.fast = value === 'quick'
        prefs.save()
        update()
        if (path?.length && activeScope !== 'diagram' && !linkData) chart.focus('course', target)
        $('.flight-options [aria-pressed=true]')?.focus({ preventScroll: true })
        break
      case 'optimize': {
        const order = optimize(from, viaList, target, safe.checked, avoid)
        if (!order) message = '没有可用的经停顺序，请检查避开列表'
        else {
          const prev = plans?.short.path.length
          viaList.splice(0, viaList.length, ...order)
          const delta = prev - via(from, [...viaList, target], safe.checked, avoid).length
          message = !prefs.fast && delta > 0 ? '保持起终点，减少 ' + delta + ' 跳' : '已按最少跳数排序'
        }
        update()
        if (path?.length && !linkData) chart.focus('course', target)
        break
      }
      case 'area':
      case 'groupBlock':
      case 'avoid': {
        const set =
          b.dataset.nav === 'area'
            ? prefs.areas
            : b.dataset.nav === 'groupBlock'
              ? prefs.constellations
              : prefs.systems
        if (set.has(n)) set.delete(n)
        else set.add(n)
        prefs.save()
        update()
        if (path?.length && !linkData) chart.focus('course', target)
        break
      }
    }
  })
  function depart(manual) {
    if (!path || (!path.length && arrival == null) || launch.disabled) return
    startRoute([...path], arrival, manual, [...viaList])
    viaList.length = 0
  }
  launch.addEventListener('click', () => depart(false))
  guide.addEventListener('click', () => depart(true))
  update()
  if (laneType != null) filterLanes(laneType)
  if (opts.pair) {
    showPassage(...opts.pair)
    if (linkData && opts.twins) compareSkies(true)
  }
  if (opts.scroll) stack.scrollTop = opts.scroll
  if (opts.watch && !linkData) chart.ships?.start(opts.watch)
  if (mapThemes[opts.theme]) {
    $('.route-controls select').value = opts.theme
    setTheme(opts.theme)
  }
  return (traffic, charts, orbit, docked, flight = ship, travel) => {
    chart.ships?.pulse()
    watch.refresh()
    if (ship.charge !== flight.charge || ship.regen !== flight.regen) {
      ship = { ...ship, charge: flight.charge, regen: flight.regen }
      refreshEnergy($('.dc-schedule'), ship, selected)
    }
    const revision =
      (arrival?.fix &&
        (!validPin() ||
          (markWay(arrival.fix) === orbit &&
            arrival.fix.id === from &&
            (ship.me?.x !== flight.me?.x ||
              ship.me?.y !== flight.me?.y ||
              ship.me?.z !== flight.me?.z)))) ||
      ship.hull !== flight.hull ||
      ship.speed !== flight.speed ||
      ship.drive?.inertia !== flight.drive?.inertia ||
      ship.drive?.mass !== flight.drive?.mass ||
      ship.range !== flight.range ||
      (arrival === orbit && target === from && ship.stationRange !== flight.stationRange)
    if (
      !revision &&
      traffic === chartData &&
      files === charts &&
      journeys === travel &&
      orbit === currentOrbit &&
      docked === shipDocked
    )
      return
    const changed = revision || currentOrbit !== orbit || docked !== shipDocked
    ship = flight
    if (linkData && ship.hull !== linkData.hull)
      showPassage(linkData.a, linkData.b, linkData.origin, linkData.dock, false)
    currentOrbit = orbit
    shipDocked = docked
    chartData = traffic
    files = charts
    journeys = travel
    chart.refresh(traffic, charts, travel)
    if (changed) update()
    else {
      const a = destination()
      header.innerHTML = head(a, regions[a.region], groups[a.group], traffic?.live || [])
    }
  }
}
