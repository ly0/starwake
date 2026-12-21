import { pilotingPod } from './capspec.js'
import { returnHull } from './lifepod.js'
import { icon, escapeHTML as esc } from './icons.js'
import { $, $$, loc, price, fill, text, syncTimes } from './ui.js'
import { button, empty, updateDOM } from './controls.js'
import { inspector } from './inspector.js'
import { mountPlanner } from './routes.js'
import { isPort, systemCount, systemOf, gridOf, herePort, portName } from './galaxy.js'
import * as accord from './accord.js'
import * as convoy from './convoy.js'
import * as fieldguide from './fieldguide.js'
import * as regatta from './regatta.js'
import * as relaydesk from './relaydesk.js'
import * as plateoffice from './plateoffice.js'
import * as packets from './packets.js'
import * as freight from './freight.js'
import * as surface from './surface.js'
import { surveyView } from './globe.js'
import * as workshop from './workshop.js'
import * as press from './press.js'
import * as parcel from './shipmarket.js'
import * as resonance from './resonators.js'
import * as outfit from './outfit.js'
import * as parts from './partsmarket.js'
import * as academy from './academy.js'
import * as bluefit from './bluefit.js'
import * as merchant from './merchant.js'
import * as commerce from './commerce.js'
import * as rescue from './rescue.js'
import * as dossier from './dossier.js'
import * as social from './social.js'
import { pendingMuster } from './muster.js'
import * as navigation from './navigation.js'
import * as pilot from './pilot.js'
import * as charter from './charterdesk.js'
import { isolated, realmOf, shelterAt, reachKind } from './reach.js'

const screens = {
  ship: [
    '舰船整备',
    'ship',
    workshop,
    {
      outfit: '装配',
      shipSystems: '舰载系统',
      radio: '电子战',
      squadrons: '无人机舱',
      fitting: '设备分析',
      battery: '弹药与频段',
      bluefit: '旧版方案',
      fleet: '机库与采购',
      dockGuide: '停靠指南',
      core: '舰体升级',
      cover: '货运保险',
      paint: '舰船涂装',
    },
  ],
  industry: [
    '工业与制造',
    'industry',
    workshop,
    {
      design: '蓝图库',
      press: '蓝图档案',
      colonies: '行星生产',
      estates: '远港设施',
      jobs: '生产队列',
      surface: '行星开发',
      holdings: '殖民地',
    },
  ],
  skills: [
    '技能研习',
    'skills',
    workshop,
    {
      queue: '技能队列',
      books: '技能书',
      specialty: '专业技能',
      clinic: '克隆与植入',
      plans: '技能计划',
      ranks: '全部技能',
    },
  ],
  market: [
    '星港市场',
    'market',
    commerce,
    {
      desk: '区域行情',
      supply: '星港物资',
      tenders: '云海交换所',
      parcel: '舰船市场',
      parts: '舰船装备',
      press: '蓝图档案',
      books: '技能书',
      merchant: '星际商路',
      book: '玩家订单',
      open: '我的委托',
      quay: '同港交易',
    },
  ],
  cargo: [
    '舰船货舱',
    'cargo',
    commerce,
    {
      hold: '随舰物资',
      reserves: '物资库存',
      specialCargo: '专用舱',
      vault: '港内仓库',
      parcel: '包装与整装',
      parts: '装备机库',
      press: '蓝图档案',
      books: '技能书',
      assets: '星际资产',
      packets: '班轮托运',
    },
  ],
  wallet: [
    '钱包',
    'wallet',
    commerce,
    { ledger: '资金流水', loyalty: '忠诚点', fills: '成交凭据', transfer: '同港划转' },
  ],
  tasks: [
    '任务中心',
    'tasks',
    dossier,
    {
      story: '寂海航篇',
      operations: '作战行动',
      accord: '长夜公约',
      offers: '星港委托',
      relaySurvey: '中继选址',
      convoy: '航路护航',
      rescue: '鲸灯搜救',
      freight: '玩家货运',
      active: '任务追踪',
    },
  ],
  scan: [
    '信号分析',
    'scan',
    dossier,
    {
      scanner: '频谱与遗迹',
      signal: '深空探测',
      direction: '定向扫描',
      rift: '裂隙行动',
      signals: '舰影档案',
    },
  ],
  guild: [
    '军团',
    'guild',
    social,
    { home: '军团总部', premises: '军团建筑', browse: '查找军团', frontier: '边境领地', campaign:'星座战役', roles: '组织管理', alliance: '联盟', access: '港务权限' },
  ],
  fleet: [
    '舰队',
    'fleet',
    social,
    { roster: '舰队编组', muster: '入队管理', wing: '编队折航', meeting: '会合航标', beacon: '星系内飞行员' },
  ],
  mail: ['通讯', 'mail', social, { inbox: '收件箱', outbox: '已发送', write: '写信', friends: '联系人' }],
  map: [
    '星图',
    'map',
    navigation,
    {
      planner: '全星域航线',
      nearby: '星座示意',
      orbits: '星系轨道',
      parallax: '双点测距',
      travel: '航迹簿',
      regatta: '折光杯',
      bookmarks: '航标',
      locations: '航标库',
      shoals: '虫洞航图',
      atlas: '领地与活动',
    },
  ],
  distance: ['飞行参数', 'orbit', navigation, { ranges: '航行距离' }],
  profile: [
    '飞行员档案',
    'player',
    pilot,
    {
      records: '生涯',
      origins: '出身与声望',
      medals: '勋章陈列室',
      identity: '身份与称号',
      account: '保存与恢复',
    },
  ],
  settings: [
    '驾驶舱设置',
    'settings',
    pilot,
    { preferences: '界面与声音', manual: '操作指南', guide: '航行学院' },
  ],
  inspect: ['飞行员档案', 'player', pilot, { public: '公开档案' }],
}
function availablePage(s, page, tab) {
  if (tab === 'operations') return !!s.features?.operations
  if (page === 'ship' && pilotingPod(s)) return tab === 'fleet' || tab === 'dockGuide' || tab === 'shipSystems'
  if (
    page === 'map' &&
    isolated(s.scene?.sector?.orbit) &&
    !['bookmarks', 'locations', 'shoals'].includes(tab)
  )
    return false
  if (charter.managed(tab)) return !!s.features?.workshop
  if (
    page === 'ship' &&
    (tab === 'fitting' || tab === 'bluefit') &&
    s.features?.equipment &&
    s.brief?.career?.equipment?.ships?.[s.self?.class || 0]
  )
    return false
  if (tab === 'parcel') return !!s.features?.shipMarket
  if (tab === 'press') return !!s.features?.industryPrints
  if (tab === 'outfit') return !!s.features?.equipment
  if (tab === 'parts' || tab === 'loyalty') return !!s.features?.equipmentMarket
  if (tab === 'books') return !!s.features?.skillbooks
  if (page === 'skills' && tab === 'plans') return !!s.features?.studyPlans
  if (page === 'ship' && tab === 'battery') return !!s.features?.emitters
  if (page === 'tasks' && (tab === 'rescue' || tab === 'relaySurvey')) return !!s.features?.[tab]
  if (page === 'fleet' && tab === 'muster') return !!s.features?.muster
  if (page === 'fleet' && tab === 'wing') return !!s.features?.wing
  return true
}
export function panelDirectory(s) {
  return Object.entries(screens).flatMap(([page, [group, glyph, , tabs]]) =>
    page === 'inspect'
      ? []
      : Object.entries(tabs)
          .filter(([tab]) => availablePage(s, page, tab))
          .map(([tab, name]) => ({ page, group, glyph, tab, name })),
  )
}
export function panels(s, api) {
  const dialog = $('#dialog'),
    root = $('#window'),
    globe = surveyView(),
    studio = inspector(s, (options) => open('map', options, true))
  const { send, toast, act, cue, route, select } = api
  let v = null,
    past = [],
    lastRefresh = 0,
    lastRoster = 0,
    prompt,
    updatePrompt,
    drag,
    shrunk = false
  root.innerHTML = `<div class="panel-title" title="拖动移动窗口 · 双击还原位置">
   <button class="square" data-do="back" title="返回上一级" aria-label="返回上一级">${icon('right', 15)}</button>
   <i id="officeIcon"></i><h2 id="officeTitle"></h2>
   <span id="stationStatus"></span><span class="grow"></span>
   <button class="workcredits" data-do="funds"></button>
   <button class="square" data-do="minimize" title="最小化" aria-label="最小化">${icon('minus', 17)}</button>
   <button class="square" data-do="expand" title="切换全屏" aria-label="切换全屏">${icon('expand', 15)}</button>
   <button class="square" data-do="close" aria-label="关闭" title="关闭 [Esc]">${icon('close', 19)}</button>
 </div><div class="paneTabs" role="tablist"></div><div id="content"></div>
 <div id="panelNotice" role="status"></div><div id="checkAction" hidden></div>`
  dialog.setAttribute('aria-labelledby', 'officeTitle')
  const content = $('#content'),
    checker = $('#checkAction')

  function highlight() {
    $$('nav [data-page]').forEach((b) =>
      b.classList.toggle('active', b.dataset.page === (v?.page || 'cockpit')),
    )
  }
  const home = () => {
    dialog.style.removeProperty('left')
    dialog.style.removeProperty('top')
    dialog.classList.remove('moved')
  }
  function hidePrompt() {
    prompt = null
    updatePrompt = null
    checker.hidden = true
    checker.replaceChildren()
    content.inert = false
  }
  function close() {
    s.stow?.unmount()
    studio.stop()
    globe.release()
    past = []
    v = null
    shrunk = false
    drag = null
    hidePrompt()
    highlight()
    if (dialog.open) dialog.close()
    dialog.classList.remove('wide', 'folded')
    home()
    $('#panelNotice').replaceChildren()
    content.replaceChildren()
    content._template = null
  }
  function confirm(title, body, fn, submit = '确认', refreshReading) {
    prompt = fn
    updatePrompt = typeof refreshReading === 'function' ? refreshReading : null
    checker.hidden = false
    content.inert = true
    const sheet = body instanceof HTMLElement
    checker.innerHTML = `<div role="alertdialog" aria-modal="true" aria-labelledby="checkTitle" aria-describedby="checkBody"><h3 id="checkTitle">${esc(title)}</h3><p id="checkBody">${sheet ? '' : esc(body)}</p>
    <div class="actionline">${button('no', '取消')}${button('yes', esc(submit), {}, 'primary')}</div></div>`
    if (sheet) {
      body.id = 'checkBody'
      checker.querySelector('#checkBody').replaceWith(body)
    }
    $('[data-do=no]', checker).focus()
  }
  function dismiss() {
    if (prompt) hidePrompt()
    else if (!v || !activeModule().dismiss?.(context())) close()
  }
  const socialPages = ['guild', 'mail', 'fleet', 'inspect']
  const economics = ['market', 'cargo', 'wallet']
  const activeModule = () =>
    charter.managed(v.tab)
      ? charter
      : v.tab === 'parcel' && s.features?.shipMarket
        ? parcel
        : v.tab === 'press' && s.features?.industryPrints
          ? press
          : v.tab === 'parts' && s.features?.equipmentMarket
            ? parts
            : v.page === 'ship' && v.tab === 'outfit'
              ? outfit
              : s.features?.skillbooks && (v.page === 'skills' || v.tab === 'books')
                ? academy
                : v.page === 'ship' && v.tab === 'battery'
                  ? resonance
                  : v.page === 'ship' && v.tab === 'bluefit'
                    ? bluefit
                    : v.page === 'tasks' && v.tab === 'rescue'
                      ? rescue
                      : v.page === 'tasks' && v.tab === 'relaySurvey'
                        ? relaydesk
                        : v.tab === 'merchant'
                          ? merchant
                          : v.page === 'map' && v.tab === 'regatta'
                            ? regatta
                            : v.page === 'map' && v.tab === 'parallax'
                              ? plateoffice
                              : v.tab === 'packets'
                                ? packets
                                : v.tab === 'accord'
                                  ? accord
                                  : v.tab === 'convoy'
                                    ? convoy
                                    : v.tab === 'signals'
                                      ? fieldguide
                                      : v.tab === 'freight'
                                        ? freight
                                        : v.page === 'industry' && ['surface', 'holdings'].includes(v.tab)
                                          ? surface
                                          : screens[v.page][2]
  function need() {
    if (!v || !s.request) return
    if(v.page==='guild'&&v.tab==='campaign'){
      lastRefresh=performance.now()
      return s.request('campaign')
    }
    if (charter.managed(v.tab)) return charter.need(context())
    if (v.tab === 'parcel' && s.features?.shipMarket) parcel.ask(s, v)
    else if (v.tab === 'press' && s.features?.industryPrints) press.ask(s, v)
    else if (v.tab === 'loyalty' && s.features?.equipmentMarket) {
      if (s.features.partCompare && s.self?.docked) s.request('parts', { item: v.lpGear || 81, value: 1 })
    } else if (v.tab === 'parts' && s.features?.equipmentMarket)
      s.request('parts', {
        item: parts.selected(s, v),
        ...(s.features.industryPrints && s.self?.docked ? { slot: parts.lotSize(v) } : {}),
        ...((v.bench || v.section === 'lp' || (!v.customer && (v.launchComparison || v.view === 'lp'))) &&
        s.features.partCompare &&
        s.self?.docked
          ? { value: 1 }
          : {}),
        ...(v.basket && s.features.stationQuotes ? { target: v.basket } : {}),
      })
    else if (v.tab === 'outfit' && s.features?.equipmentMarket && s.self?.docked) s.request()
    else if (economics.includes(v.page) && v.tab !== 'packets')
      s.request('exchange', {
        item: v.item || 0,
        ...(v.tab === 'merchant'
          ? { note: 'routes' }
          : v.tab === 'book' && s.features?.shipMarket
            ? { note: 'regional' }
            : {}),
      })
    if (socialPages.includes(v.page)) {
      const origin = v.page === 'guild' ? ({ roles: 1, browse: 2, alliance: 3, access: 4 }[v.tab] || 0) : 0
      s.socialParams = origin===4 ? {origin,slot:v.gateSlot||0,ref:v.gateRef||0,value:v.rollPage||0,target:v.gatePilot||''} : origin ? {
        origin, value: v.rollPage || 0, slot: origin === 3 ? v.council || 0 : v.rolerank || 0,
        item: v.presence || 0,
      } : {}
      s.request('social', { ...s.socialParams, note: s.search || '' })
    }
    if (v.page === 'fleet' && s.features?.muster && ['muster', 'roster'].includes(v.tab))
      send('muster', { mode: 'sync' })
    if (v.page === 'inspect' && v.target) s.request('inspect', { target: v.target })
    if (v.page === 'map' && ['atlas', 'nearby', 'planner'].includes(v.tab)) s.request('atlas')
    if (v.tab === 'regatta') s.request('regatta')
    if (v.tab === 'freight') s.request('freight', { value: v.port ?? herePort(s) })
    if (v.tab === 'surface') s.request('planet', { value: v.planet ?? s.scene.sector.id })
    if (
      s.fleet.code &&
      (v.page === 'fleet' ||
        (v.page === 'map' && v.tab === 'planner' && (v.watch || $('#planner .ship-live'))))
    ) {
      send('roster')
      lastRoster = performance.now()
    }
    lastRefresh = performance.now()
  }
  function resetBody() {
    s.stow?.unmount()
    studio.stop()
    globe.release()
    content.replaceChildren()
    content._template = null
    content.scrollTop = content.scrollLeft = 0
  }
  function apply(next, save = false) {
    if (!screens[next.page]) return
    if (save && v) {
      const routeState = v.page === 'map' ? $('#planner')?._routeState?.() : null
      past.push({ ...v, ...routeState })
      if (past.length > 12) past.shift()
    }
    v = next
    s.search = v.query || ''
    hidePrompt()
    resetBody()
    shrunk = false
    dialog.classList.remove('folded')
    dialog.dataset.page = v.page
    highlight()
    need()
    refresh(true)
    fit()
  }
  function open(page, opts = {}, save = false) {
    if (page === 'fleet' && s.wingLesson && !opts.tab) opts = { ...opts, tab: 'wing' }
    if (page === 'fleet' && !opts.tab && pendingMuster(s)) opts = { ...opts, tab: 'muster' }
    if (page === 'fleet' && opts.tab === 'muster' && !opts.msPage && !s.fleet.code && s.muster?.pending?.length)
      opts = { ...opts, msPage: 'inbox' }
    if (page === 'cockpit') return close()
    if (s.clinic && !['ship','logs','settings','options','fleet','object','inspect','info','combat'].includes(page))
      return toast('演练期间只开放飞行和救援操作。返回机库可选择正式驾驶员。',false)
    if (!s.self || !s.scene || !screens[page]) return
    const tabs = screens[page][3]
    if (page === 'map' && isPort(opts.item) && (opts.item >= systemCount || opts.berth)) {
      const id = systemOf(opts.item),
        way = gridOf(opts.item)
      const destination = shelterAt(id, way),
        here = realmOf(s.scene.sector.id, s.scene.sector.orbit)
      if (destination || here === 6694) {
        if (destination && here === 6694 && reachKind(s.scene.sector.orbit) !== 11)
          opts = { tab: 'shoals', chartMode: 'harbor', pierTarget: way }
        else opts = { tab: 'shoals', chartMode: 'chain', seaGoal: portName(opts.item) }
      } else opts = id === s.scene.sector.id ? { tab: 'orbits', way } : { ...opts, item: id, arrival: way }
    }
    if (page === 'ship' && pilotingPod(s) && !['dockGuide','shipSystems'].includes(opts.tab)) opts = { ...opts, tab: 'fleet', item: opts.item ?? returnHull(s) }
    let tab = opts.tab
    if (page === 'ship' && (tab === 'fitting' || tab === 'bluefit') && !availablePage(s, page, tab)) {
      if ((opts.mod || opts.module) && !opts.equipment) opts = { ...opts, equipment: opts.mod || opts.module }
      tab = 'outfit'
    }
    if (!tab && page === 'market' && opts.item == null && s.exchange?.lot?.state === 'open') tab = 'merchant'
    if (!tab && page === 'map' && opts.item != null) tab = 'planner'
    if (
      page === 'map' &&
      isolated(s.scene.sector.orbit) &&
      !['bookmarks', 'locations', 'shoals'].includes(tab)
    )
      tab = 'shoals'
    if (!(tab in tabs) || !availablePage(s, page, tab))
      tab = Object.keys(tabs).find((key) => availablePage(s, page, key))
    const selected =
      page === 'tasks' && tab === 'story' ? s.brief?.career.chapter : page === 'ship' ? s.self.class || 0 : 0
    if (!save) past = []
    if (page === 'map' && tab === 'planner' && opts.item != null) opts.destination = opts.item
    apply(
      {
        item: opts.item ?? selected ?? 0,
        focusItem: page === 'cargo' && opts.item != null,
        slot: 0,
        mod: 1,
        count: 1,
        query: '',
        ...opts,
        page,
        tab,
      },
      save,
    )
  }
  function tab(name) {
    if (!v || !screens[v.page][3][name]) return
    open(v.page, { tab: name }, true)
  }
  function pickState(changes) {
    const old = v.item
    Object.assign(v, changes)
    if (changes.site != null) v.recenter = (v.recenter || 0) + 1
    if ('port' in changes || changes.planet != null) need()
    if (changes.query != null) s.search = changes.query
    if ((old !== v.item && economics.includes(v.page)) || changes.query != null) need()
    refresh()
  }
  function choose(id, action) {
    if (id != null && !s.entities.some((e) => e.id === id)) return toast('目标已离开本地航区')
    close()
    if (id != null) select(id)
    if (action) act(action)
  }
  function commit(packet) {
    if (!send(packet.op, packet)) return
    if (
      economics.includes(v?.page) ||
      packet.op === 'contact' ||
      packet.op === 'guild' ||
      packet.op === 'alliance' ||
      packet.op === 'access' ||
      packet.op === 'haul' ||
      packet.op === 'outpost' ||
      packet.op === 'claimZone'
    )
      need()
  }
  function context() {
    return {
      ...api,
      s,
      v,
      inspectPart: (source) => studio.inspect(source),
      open: (p, o) => open(p, o, true),
      close,
      tab,
      update: pickState,
      choose,
      confirm,
      commit,
      refresh,
      need,
    }
  }
  function poll() {
    if (!v || shrunk) return
    updatePrompt?.()
    if(v.page==='guild'&&v.tab==='campaign'){
    if(!document.hidden&&performance.now()-lastRefresh>=900)need()
    return
    }
    if (charter.managed(v.tab)) return charter.poll(context(), !!prompt)
    if (v.tab === 'press' || v.tab === 'parcel') {
      if (!prompt && performance.now() - (v.requested || 0) > 3300) need()
      refresh()
      return
    }
    if (v.tab === 'battery') refresh()
    const dt = performance.now() - lastRefresh
    if (
      s.fleet.code &&
      !document.hidden &&
      ((v.page === 'fleet' && ['roster', 'wing'].includes(v.tab) && dt <= 5000) ||
        (v.page === 'map' && v.tab === 'planner' && dt <= 7500 && $('#planner .ship-live'))) &&
      performance.now() - lastRoster >= 1050
    ) {
      lastRoster = performance.now()
      send('roster')
    }
    if (
      (v.tab === 'surface' &&
        dt > 800 &&
        (dt > 9500 ||
          s.planet?.sector !== (v.planet ?? s.scene.sector.id) ||
          s.planet?.ref !==
            (s.brief?.career.outposts?.find((b) => b.sector === (v.planet ?? s.scene.sector.id))?.ref ||
              0))) ||
      (v.tab === 'freight' && (dt > 5000 || (dt > 650 && s.freight?.sector !== (v.port ?? herePort(s))))) ||
      (v.tab === 'regatta' && dt > 4500) ||
      (s.features?.equipmentMarket &&
        (((v.tab === 'parts' || (v.tab === 'loyalty' && s.self.docked)) && dt > 3400) ||
          (v.tab === 'outfit' && s.self.docked && dt > 6500))) ||
      (v.page === 'market' &&
        (dt > 4000 ||
          (v.tab === 'merchant' &&
            dt > 600 &&
            (!s.exchange?.markets || s.exchange?.sector !== herePort(s))))) ||
      (v.page === 'fleet' && dt > 5000) ||
      ((v.page === 'guild' || (v.page === 'map' && ['atlas', 'nearby', 'planner'].includes(v.tab))) &&
        dt > 7500) ||
      ((v.page === 'cargo' || v.page === 'wallet') && dt > 9500)
    )
      need()
    if (
      (v.page === 'map' && ['orbits', 'parallax', 'regatta', 'travel'].includes(v.tab)) ||
      v.page === 'scan' ||
      v.page === 'fleet' ||
      v.page === 'guild' ||
      v.page === 'tasks' ||
      v.page === 'industry' ||
      v.page === 'mail'
    )
      refresh()
  }

  // Opening the empty native dialog, measuring its tabs, then filling the
  // body used to force three layout passes while ships were still moving.
  // Stage every DOM write first. Measured tools still mount after show().
  function showPanel(changed) {
    if (!dialog.open) dialog.show()
    if (!changed) return
    const strip = $('.paneTabs')
    const active = strip.querySelector('.selected')
    if (!active || strip.scrollWidth <= strip.clientWidth) return
    const left = active.getBoundingClientRect().left - strip.getBoundingClientRect().left
    if (left < 0 || left + active.offsetWidth > strip.clientWidth)
      strip.scrollLeft += left + (active.offsetWidth - strip.clientWidth) / 2
  }
  function refresh(opening = false) {
    if (!v || (!dialog.open && opening !== true)) return
    if (v.page === 'ship' && pilotingPod(s) && !['dockGuide','shipSystems'].includes(v.tab)) {
      v.tab = 'fleet'
      if (!s.catalog.hulls[v.item]) v.item = returnHull(s)
    }
    if (v.tab === 'outfit' && (!s.features?.equipment || (v.captain && v.captain !== s.id)))
      v = { page: 'ship', tab: s.features?.equipment ? 'outfit' : 'fitting', item: s.self?.class || 0 }
    if (v.tab === 'bluefit' && v.captain && v.captain !== s.id)
      v = { page: 'ship', tab: 'bluefit', item: s.self?.class || 0 }
    if (v.tab === 'parcel' && !s.features?.shipMarket) v.tab = v.page === 'cargo' ? 'hold' : 'desk'
    if (v.tab === 'press' && !s.features?.industryPrints)
      v.tab = v.page === 'cargo' ? 'hold' : v.page === 'market' ? 'desk' : 'design'
    if (v.tab === 'loyalty' && !s.features?.equipmentMarket) v.tab = 'ledger'
    if (v.tab === 'parts' && !s.features?.equipmentMarket) v.tab = v.page === 'market' ? 'desk' : 'hold'
    if (v.tab === 'battery' && !s.features?.emitters) v.tab = 'fitting'
    if (v.tab === 'rescue' && !s.features?.rescue) v.tab = 'story'
    if (v.tab === 'relaySurvey' && !s.features?.relaySurvey) v.tab = 'story'
    if (v.page === 'fleet' && !availablePage(s, v.page, v.tab)) v.tab = 'roster'
    const [heading, glyph, , tabs] = screens[v.page]
    const mod = activeModule()
    const z = s.scene.sector,
      m = s.self
    $('#stationStatus').textContent =
      (isolated(z.orbit) ? z.name : loc(z.id)) + '　/　' + (m.docked ? '停靠' : '航行')
    fill('.workcredits', icon('wallet', 15) + ' ' + price(m.credits))
    text('#officeTitle', heading)
    fill('#officeIcon', icon(glyph, 19))
    $('[data-do=back]', root).disabled = !past.length
    if (shrunk) return
    fill(
      '.paneTabs',
      Object.entries(tabs)
        .filter(([key]) => availablePage(s, v.page, key))
        .filter(([key]) => key !== 'rescue' || s.features?.rescue)
        .filter(([key]) => key !== 'relaySurvey' || s.features?.relaySurvey)
        .filter(([key]) => v.page !== 'fleet' || key !== 'wing' || s.features?.wing)
        .map(([key, label]) => {
          const active = v.tab === key
          return `<button data-tab="${key}" data-do="${['nearby', 'planner'].includes(key) ? key : 'tab'}" role="tab" class="${active ? 'selected' : ''}" aria-selected="${active}">${label}</button>`
        })
        .join(''),
    )
    const changed = dialog.dataset.tab !== v.tab || !dialog.open
    dialog.dataset.tab = v.tab
    if (!s.catalog || !s.brief || !s.me) {
      updateDOM(content, empty('正在同步星域资料'))
      showPanel(changed)
      return
    }
    if (v.tab === 'offers' && v.watchContract && s.brief.career.task?.event) {
      v.tab = 'active'
      v.watchContract = false
      return refresh(opening)
    }
    if (v.tab === 'story' && v.autoNext && s.brief.career.chapter > v.item) {
      v.item = s.brief.career.chapter
      v.autoNext = false
    }
    const previousMap = v.page === 'map' ? $('#planner') : null
    const crossing = previousMap?.dataset.mounted && previousMap.dataset.sector !== String(z.id)
    const carry = crossing ? previousMap._routeState?.()?.watch : null
    const html = mod.render(s, v)
    updateDOM(content, html)
    showPanel(changed)
    if (v.page === 'ship' && v.tab === 'fleet') {
      const track = $('.berth-track', content),
        current = $('.berth-track .chosen', content)
      if (track && current && (changed || !track._presented)) {
        track._presented = true
        if (track.scrollHeight > track.clientHeight + 2)
          track.scrollTop = Math.max(0, current.offsetTop - track.clientHeight * 0.33)
        else track.scrollLeft = Math.max(0, current.offsetLeft - track.clientWidth * 0.2)
      }
    }
    const model = $('[data-model]', content)
    if (model)
      studio.attach(model, +model.dataset.model, +model.dataset.fit || 0, !api.view.available || s.saver)
    else studio.stop()
    const map = $('#planner')
    const flight = map && {
      hull: m.class ?? 0,
      drives: s.drives,
      charge: m.energy,
      regen: s.brief?.stats?.energy || 5,
      nonlinear: !!s.brief?.stats?.equipment,
      fraction: m.cellFraction || 0,
      speed: m.maxSpeed,
      drive: s.brief?.stats?.drive,
      range: s.entities.find((e) => e.kind === 'gate')?.distance,
      stationRange: s.entities.find((e) => e.kind === 'station')?.distance,
      me: s.me,
    }
    if (map && !map.dataset.mounted) {
      map.dataset.mounted = 'true'
      map.dataset.sector = String(z.id)
      map._refresh = mountPlanner(
        map,
        z.id,
        (ids, arrival, manual, stops) => {
          if (!map.isConnected) return
          route.start(ids, true, arrival, manual, stops)
          close()
        },
        v.destination,
        {
          sight: api.view.available
            ? (id) => {
                close()
                api.act('sight', id)
              }
            : null,
          catalog: s.catalog,
          pilot: s.id,
          marked: () => s.brief?.career?.markers || [],
          prefs: route.rules(),
          // An unpublished return plan owns its own editable stops.
          // Opening it must not change the pilot's saved itinerary.
          stops: v.inRoute ? route.stops() : v.retrace,
          near: v.tab === 'nearby',
          scope: v.scope,
          atlas: crossing ? null : v.atlas,
          watch: crossing ? carry : v.watch,
          telemetry: () => s,
          service: (line) => open('cargo', { tab: 'packets', line }, true),
          way: z.orbit || 0,
          flight,
          docked: m.docked,
          arrival: v.arrival,
          theme: v.theme,
          bridge: (port) => open('industry', {tab:'estates',yardTab:'relays',focusPost:port},true),
          silo: (port) => open('industry', {tab:'estates',yardTab:'schedules',focusPost:port,siloPost:port},true),
          campaign: (warSite,warStar) => open('guild',{tab:'campaign',warSite,warStar},true),
          reference: v.reference,
          pair: v.pair,
          twins: v.twins,
          laneType: v.laneType,
          mileage: v.mileage,
          scroll: v.scroll,
          showPath: v.showPath,
          system: (id, way, anchor, _plan, survey) =>
            open('map', { tab: 'orbits', system: id, way, anchor, survey }, true),
        },
      )
    }
    if (map)
      map._refresh?.(s.atlas, s.brief.career.charts, z.orbit || 0, !!m.docked, flight, s.brief.career.travel)
    if (mod === surface) surface.attach(globe, context())
    else globe.release()
    mod.after?.(context())
    syncTimes(s, content)
  }
  // Native dialog runs non-modally; the overview stays usable alongside
  // the workshop. Interaction with a text field never pilots the ship.
  function fit() {
    if (!dialog.open || !dialog.classList.contains('moved') || dialog.classList.contains('wide')) return
    const b = dialog.getBoundingClientRect()
    dialog.style.left = Math.min(Math.max(0, b.left), Math.max(0, innerWidth - b.width)) + 'px'
    dialog.style.top = Math.min(Math.max(0, b.top), Math.max(0, innerHeight - b.height)) + 'px'
  }
  const handle = $('.panel-title', root)
  handle.addEventListener('pointerdown', (ev) => {
    if (ev.button || ev.target.closest('button') || dialog.classList.contains('wide')) return
    const r = dialog.getBoundingClientRect()
    drag = [ev.clientX - r.left, ev.clientY - r.top]
    handle.setPointerCapture(ev.pointerId)
  })
  handle.addEventListener('pointermove', (e) => {
    if (!drag) return
    dialog.classList.add('moved')
    dialog.style.left = e.clientX - drag[0] + 'px'
    dialog.style.top = e.clientY - drag[1] + 'px'
    fit()
  })
  for (const n of ['pointerup', 'lostpointercapture', 'pointercancel'])
    handle.addEventListener(n, () => (drag = null))
  handle.addEventListener('dblclick', (e) => {
    if (!e.target.closest('button')) home()
  })
  window.addEventListener('resize', fit)
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss()
  })
  dialog.addEventListener('click', (ev) => {
    const b = ev.target.closest('button')
    if (!b || !v || b.disabled || b.closest('#planner')) return
    const d = b.dataset,
      op = d.do
    if (!op) return
    cue('click')
    if (op === 'no') return hidePrompt()
    if (op === 'yes') {
      const fn = prompt
      hidePrompt()
      fn?.()
      return
    }
    if (op === 'close') return dismiss()
    if (prompt) return
    if (op === 'gunPost') return act('gunPost')
    if (op === 'back' && past.length) return apply(past.pop())
    if (op === 'minimize') {
      shrunk = !shrunk
      dialog.classList.toggle('folded', shrunk)
      if (shrunk) {
        globe.release()
        studio.stop()
        dialog.classList.remove('wide')
      } else {
        need()
        refresh()
      }
      fit()
      return
    }
    if (op === 'expand') {
      shrunk = false
      dialog.classList.remove('folded')
      dialog.classList.toggle('wide')
      home()
      refresh()
      return
    }
    if (op === 'funds') return open('wallet', {}, true)
    if (op === 'go') return open(d.go, JSON.parse(d.options || '{}'), true)
    if (op === 'pick') return pickState(JSON.parse(d.changes))
    if (op === 'tab' || op === 'planner' || op === 'nearby') return tab(d.tab || op)
    if (op === 'fly') return choose(d.target, d.action)
    if (d.packet) {
      if (op === 'chapter') v.autoNext = true
      if (op === 'contract') v.watchContract = true
      return commit(JSON.parse(d.packet))
    }
    activeModule().action?.(op, d, context(), ev)
  })
  dialog.addEventListener('submit', (ev) => {
    ev.preventDefault()
    if (!v || prompt) return
    activeModule().submit?.(ev.target.dataset.form, { ...context(), submitted: ev.target })
  })
  function change(ev) {
    if (!v || prompt) return
    activeModule().input?.(ev.target, context(), ev.type)
  }
  dialog.addEventListener('input', change)
  dialog.addEventListener('change', change)
  function cargoSide(tab) {
    if (v?.page !== 'cargo' || !['hold', 'vault'].includes(v.tab)) return
    v.tab = tab
    refresh()
  }
  function syncBills() {
    if (v && economics.includes(v.page) && v.tab !== 'packets') need()
  }
  function recipeOpen(id, count) {
    return (
      dialog.open &&
      !shrunk &&
      !prompt &&
      v.page === 'industry' &&
      v.tab === 'design' &&
      v.item === id &&
      v.count === count
    )
  }
  function message(m) {
    if(m.type==='campaign'&&v?.tab==='campaign'&&v.page==='guild')return refresh()
    if (v && charter.managed(v.tab)) charter.receive(context(), m)
  }
  return {
    open,
    close,
    refresh,
    poll,
    message,
    dismiss,
    cargoSide,
    syncBills,
    recipeOpen,
    folded: () => shrunk,
  }
}
