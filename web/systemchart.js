import { stellarWay, reachName } from './reach.js'
import { flightCommand } from './spatial.js'
import { adjustedLeg } from './propulsion.js'
import { companionWay } from './orbitaddress.js'
import { escapeHTML as esc, gateSymbol, icon, num } from './icons.js'
import { button, go, pick, cmd, fly } from './controls.js'
import { shadowLaunch } from './shadowui.js'
import { sunlightButton, sunLabel } from './daybook.js'
import { grade } from './ui.js'
import {
  inDeep,
  midRoute,
  wayAt,
  stars,
  groups,
  regions,
  offices,
  starKinds,
  bodyCode,
  bodyName,
  surfaces,
  pigments,
  gateDest,
  gateSite,
  companionGate,
  edgeLength,
  moonsOf,
  portList,
  stationName,
  orbitalCode,
  gateWay,
  gateType,
  passages,
  starNumber,
  sector,
} from './galaxy.js'
import {
  activity,
  manifest,
  distanceDuring,
  orbitOf,
  bearingName,
  leg,
  foldCost,
  separation,
  orbitalAltitude,
  solarRange,
  KM_AU,
  flag,
  stations,
  nearest,
  distribution,
  travelTo,
  underway,
} from './astrometry.js'
import { tracing, serverTick } from './timetable.js'
import { referencePlanet } from './installation.js'
import { mountOrrery } from './orrery.js'
import { portGrid, mountGrid } from './portgrid.js'
import { fieldMark } from './minerals.js'
const desk = { sights: '天体', ports: '空间站', gates: '星门', survey: '测绘' }
const category = (a, way) =>
  gateDest(a, way) != null
    ? 'gates'
    : way > 0 && way < 5
      ? 'survey'
      : wayAt(a, way)[5]
        ? 'ports'
        : 'sights'
const bodyKind = (w) => surfaces[w[4]] + (w[3] ? '卫星' : '行星')
function state(s, v) {
  const id = sector(v.system)?.id ?? s.scene.sector.id
  const a = stars[id],
    present = id === s.scene.sector.id,
    here = present ? orbitOf(s) : -1
  const cruise = present && s.self.action === 'cross' ? manifest(s) : null
  const i = wayAt(a, v.way) ? v.way : (cruise?.to ?? Math.max(0, here))
  const dest = gateDest(a, i)
  return {
    a,
    id,
    cruise,
    line: s.scene.lines?.find((l) => l.code === v.line),
    here,
    i,
    present,
    district: present && s.scene.navigation?.district ? s.scene.navigation.districtWay : -1,
    anchor: Number.isInteger(v.anchor) && wayAt(a, v.anchor) ? v.anchor : -1,
    dest,
    filter: v.sheet || category(a, i),
    traffic: present ? distribution(s) : [],
    flags: flag(s, id),
  }
}
function lens(key, glyph, label, cls = '') {
  return `<button data-lens="${key}" type="button" aria-label="${label}" title="${label}" class="${cls}">${icon(glyph, 17)}</button>`
}
function track(model) {
  const { a } = model
  return `<div class="local-sky" data-persist data-key="sky-${a.id}">
 <canvas tabindex="0" aria-label="${a.name}轨道图，方向键选择天体，滚轮缩放，双击定位，按住 Shift 拖动转为立体观察"></canvas>
 <div class="local-label"><small>${starKinds[a.star]}　·　${starNumber(a.id)}</small><h3>${a.name} ${grade(a.security)}</h3>
 <p>${a.planets} 颗行星　${moonsOf(a)} 颗卫星</p></div>
 <div class="sky-tools">${lens('plus', 'plus', '放大')}${lens('minus', 'minus', '缩小')}${lens('center', 'target', '聚焦选中航点，等比视图下展开行星周边')}${lens('reset', 'focus', '全星系')}
 ${lens('range', 'location', '从选中航点开始测距，再按一次取消')}${lens('linear', 'ruler', '切换等比视图，天体图标放大显示')}${lens('plane', 'orbit', '切换俯视投影')}${lens('moons', 'planet', '显示卫星', 'enabled')}</div>
 <div class="contact-tags"></div>
 <div class="contact-choice" role="group" aria-label="重叠航点" hidden></div>
 <div class="spin-deck" hidden></div>
 <div class="sky-note"><i></i><span class="orbit-mode">轨道压缩 · 卫星与门区间距放大</span> <span class="sky-power"></span></div>
 <button type="button" data-lens="range" class="orbit-ruler" hidden title="取消测距"></button>
 <button type="button" class="line-plot" data-do="go" data-go="cargo" title="查看班轮时刻表" hidden></button>
 <button type="button" class="orbit-flight" hidden title="定位当前航程"></button>
 <button type="button" class="near-baseline" data-lens="range" hidden title="取消本地测距"></button>
 <button class="site-info" type="button" hidden title="星表静态投影，只显示固定设施。点击重新居中"><small>设施图 · 静态</small><b></b><span></span></button>
 <div class="near-address" hidden></div><div class="near-info" role="group" aria-label="近场目标" hidden></div>
 <div class="sky-tip" hidden></div></div>`
}
function controls(s, m) {
  const { a, id, i, here, present, dest, flags } = m
  const way = wayAt(a, i)
  const where = { home: id, from: here, way: i }
  const busy = underway(s) ? '抵达后可变更航向' : ''
  const draw = present ? foldCost(s, i, here, id) : 0
  const charge = s.self.energy < draw ? '需要 ' + draw + ' 点电容' : ''
  const warp = (title = '折航至此', cls = 'primary') =>
    button('setOrbit', icon('send', 15) + title, where, cls, busy || charge)
  const landing = () => button('orbitRange', icon('tune', 14) + '落点', where, '', busy)
  const dock = (cls = 'primary') =>
    button(
      'mooring',
      icon('dock', 16) + (here === i ? '停靠' : '折航并停靠'),
      where,
      cls,
      busy || charge,
    )
  if (m.cruise) return button('setOrbit', '折航中 · ' + m.cruise.name, {}, 'small', '抵达后可变更航向')
  if (inDeep(i)) {
    if (i === m.district) {
      const ref = s.scene.navigation.district
      const locate = button('setOrbit', icon('send',15)+(i===here?'接近中枢':'折航至中枢'), {...where,district:ref},'primary', busy || (i===here ? '' : charge))
      return (s.self.docked ? fly('undock','离港') : locate) + go('industry','查看中枢',{tab:'estates',yardTab:'home',focusPost:ref})
    }
    const index = s.brief?.career.markers?.findIndex((p) => p.id === id && p.orbit === i) ?? -1
    if (index < 0 && i !== here)
      return button('setOrbit', '未保存的途中位置', {}, 'small', '该处没有可用的个人航标')
    return go(
      'map',
      icon('flag', 16) + (index < 0 ? '保存当前位置' : '查看深空航标'),
      { tab: 'bookmarks', pin: index },
      'primary',
    )
  }
  if (!present)
    return go(
      'map',
      icon('map', 16) + (way[5] ? '规划停靠' : dest != null ? '规划到此门前' : '规划至此航点'),
      { tab: 'planner', item: id, arrival: way[5] ? i : { orbit: i } },
      'primary',
    )
  if (dest != null)
    return (
      button(
        'jump',
        icon(gateSymbol(gateType(stars[id], stars[dest])), 16) +
          (i === here ? '过门至 ' + stars[dest].name : '折航并过门'),
        { dest },
        'primary',
        busy || charge,
      ) +
      (i !== here
        ? warp('只到门前', '') + landing()
        : go('map', '查阅对面星系', { tab: 'orbits', system: dest, way: gateWay(dest, id) }))
    )
  if (here !== i)
    return way[5]
      ? dock() + warp('只折航', '') + landing()
      : warp(s.self.docked ? '离港并折航' : '折航至此')
  if (!i && s.self.docked && flags === 15)
    return cmd(
      '提交测绘 · +' +
        num(a.security < 0.5 ? s.catalog.orbits[0].risk : s.catalog.orbits[0].base) +
        ' CR',
      { op: 'submitChart', origin: id + 1 },
      'primary',
    )
  if (way[5])
    return s.self.docked
      ? go('market', '本站市场', {}, 'primary') + fly('undock', '离港')
      : dock() + go('market', '查看行情')
  if (i < 5) {
    const target = nearest(s)
    const spec = activity(s, i, id)
    const wait = i === 4 ? Math.max(0, (s.brief.career.solarReady || 0) - s.now()) : 0
    return (
      fly(
        'interact',
        icon(spec.subject, 16) + (wait ? '复位中 · ' + wait + 's' : spec.task),
        target?.id,
        'primary',
        busy || (wait ? '集能浮标正在复位' : target?.kind === spec.subject ? '' : '等待目标刷新'),
      ) + (i === 1 ? go('industry', '行星开发', { tab: 'surface', planet: id }) : '')
    )
  }
  return (
    fly('approach', icon('location', 16) + '接近巡天台', nearest(s)?.id, 'primary', busy) +
    fly('scan', '探测')
  )
}
function details(s, m) {
  const { id, here, a, i, dest, present, flags } = m
  const w = wayAt(a, i),
    d = adjustedLeg(leg(id, Math.max(here, 0), i, s.self.class), s.brief?.stats?.drive),
    spec = activity(s, i, id),
    kind = offices[w[5]]
  const actual = m.cruise
    ? (m.cruise.to === i ? '尚余 ' : '距本舰 ') +
      separation(distanceDuring(m.cruise, i)) +
      (m.cruise.to === i ? ' · ' + m.cruise.remaining.toFixed(1) + ' 秒' : '')
    : here === i
      ? '当前所在'
      : !present && !i
        ? '中心港附近'
        : (present ? '' : '距中心港 ') +
          separation(d.au) +
          (present ? '　' + d.time.toFixed(1) + ' 秒　' + foldCost(s, i, here, id) + ' 电容' : '')
  const measuring = m.anchor >= 0
  let travel = actual
  if (measuring) {
    const origin = bearingName(s, m.anchor, id),
      span = adjustedLeg(leg(id, m.anchor, i, s.self.class), s.brief?.stats?.drive)
    travel = `<span><span>从 ${origin} 量起</span> ${m.anchor === i ? '测距起点' : separation(span.au) + ' · ' + span.time.toFixed(1) + ' 秒' + (s.drives ? ' · ' + foldCost(s, i, m.anchor, id) + ' 电容' : '')}</span>`
  }
  const to = stars[dest]
  let label = bearingName(s, i, id)
  let tag = i < 5 ? spec.tag : bodyKind(w)
  let description =
    kind?.benefit ||
    spec?.body ||
    '巡天台为采掘船提供安全锚地。' +
      (w[3] ? '卫星的主矿脉有双倍储量。' : '可扫描遗迹信号，或在附近矿脉采集。')
  const desc =
    i >= 5 && w[2] ? bodyName(id, i) + ' · ' + bodyKind(w) : w[2] ? bodyName(id, i) : starKinds[a.star]
  const seam = fieldMark(a, i)
  if (inDeep(i)) {
    tag = '深空航标'
    const span = midRoute(a, i)
    if (!span) {
      tag='深空信号'
      description='这里的信号会随时间变化。请使用深空探测确认可用通道，在返程前核对出口和航标。'
    } else {
    const distanceTo = (k) => separation(leg(id, i, k).au)
    description =
      (span.feeder
        ? span.historic
          ? '航标坐标已保留，港口和星门均已换轨。'
          : '航标坐标已保留，星门已换轨。'
        : span.historic
          ? '航标坐标已保留，中心港已换轨。'
          : '') +
      `距${esc(bearingName(s, span.a, id))}${span.oldA ? '现址' : ''} ${distanceTo(span.a)}，距${esc(bearingName(s, span.b, id))}${span.oldB ? '现址' : ''} ${distanceTo(span.b)}。本地没有星门或停靠设施。`
    }
  }
  if (seam && i >= 5) {
    tag = seam.name
    description =
      '本地设有巡天台，主矿为' +
      s.catalog.goods[seam.material].name +
      '。' +
      seam.bonus +
      '。在资源总览选择矿脉，按 2 接近并开采。'
  }
  if (!i) {
    tag = '中心港'
    description = flags === 15 ? '四项测绘均已完成，停靠中心港后可以提交本星系航图。' : kind.benefit
  }
  if (to) {
    label = '星门 · ' + to.name + ' ' + grade(to.security)
    tag = passages[gateType(a, to)]
    description =
      groups[to.group].name +
      ' · <button class="doorway-tour" type="button" data-doorway title="查看航程、本侧门、星际间距与接收门">' +
      icon('orbit', 14) +
      edgeLength(a, to).toFixed(2) +
      ' 光年 · 过门巡览</button>。距门 2.5 km 内可通行，出现在对侧门外 12 km。到当地中心港还需飞 ' +
      separation(leg(dest, gateWay(dest, id), 0).au) +
      '。' +
      (to.security < 0.5 ? '低安，注意离门保护。' : '')
    const next = companionGate(a, i)
    if (next >= 0) {
      const gap = separation(leg(id, i, next).au)
      const name = stars[gateDest(a, next)].name
      description +=
        ` <button class="doorway-tour" type="button" data-compare-gates="` +
        next +
        `" title="将两座门与行星放在同一平面，按实距测量">` +
        icon('ruler', 14) +
        '双门测距 · ' +
        name +
        '门 ' +
        gap +
        '</button>'
    }
  }
  if (i === m.district || stellarWay(i)) {
    const live = i === m.district
    if (live) label = '辖区中枢 · ' + (stellarWay(i) ? reachName(i) : '原址')
    tag = live ? '主权设施' : '主星锚地'
    description = live ? (stellarWay(i) ? '方位从主星观测点顺时针量起。' : '既有中枢保留原行星锚地。') + '中枢外缘半径 45 km，无法停靠。接管需要抵达现场并锁定目标。' : '此处只保留坐标。进入本星系后可接收在役中枢的位置。'
  }
  const partner = companionWay(a, i)
  if (partner != null) {
    const name = stationName(id, partner).split(' · ').at(-1)
    const length = separation(leg(id, i, partner).au)
    description += ` <button class="doorway-tour" type="button" data-compare-ports="${partner}" title="围绕同一颗${w[3] ? '卫星' : '行星'} · 在同一平面测量两个港口与球心">${icon('station', 14)}邻港 · ${name} ${length}</button>`
  }
  const dockLead = to ? gateSite(a, i) + ' · ' + regions[to.region].name : desc
  const altitude = orbitalAltitude(a, i)
  const nearby = altitude ? null : referencePlanet(a, i)
  const onBody = altitude ? bodyCode(w) : bodyCode(wayAt(a, nearby.n))
  const note = altitude
    ? '展开 ' +
      onBody +
      ' 参考轨道 · 距球心 ' +
      Math.round(altitude.center).toLocaleString('en-US') +
      ' km'
    : '查看距最近行星 ' + onBody + ' 球心的直距'
  const measurement = altitude
    ? '轨道高度 <b>' + Math.round(altitude.altitude).toLocaleString('en-US') + ' km</b>'
    : '最近行星 ' + onBody + ' <b>' + separation(nearby.km / KM_AU) + '</b>'
  const exterior =
    to || w[5]
      ? `<button type="button" class="orbit-eye" data-vista-id="${id}" data-vista-way="${i}" title="固定视场看外景，切换空间站和星门">${icon('planet', 15)}外景</button>`
      : ''
  const extra = `<div class="orbit-readings"><span>距主星 <b>${separation(solarRange(a, i))}</b></span>
  <button type="button" data-parent-orbit title="${note}">${icon('orbit', 14)}${measurement}</button></div>`
  return `<div class="orbit-target">
 <div class="body-sign"><i style="--rock:${pigments[w[4]]}">${icon(inDeep(i) ? 'flag' : to ? 'gate' : w[5] ? 'station' : spec?.subject || 'planet', 22)}</i><div><small>${tag}　/　${dockLead}</small><h3>${label}</h3></div>
 ${exterior}<button class="orbit-eye" type="button" data-observe="${id}" data-focus="${i}" data-station="${measuring ? m.anchor : Math.max(0, here)}" data-sheet="${m.filter}" title="从${bearingName(s, measuring ? m.anchor : Math.max(0, here), id)}观测" aria-label="天体观测">${icon('optical', 17)}观测</button></div>
 <div class="orbit-separation ${measuring ? 'measured' : ''}">${icon(measuring ? 'ruler' : 'location', 14)}${travel}${sunlightButton(id, i)}</div>
 ${measuring && present && (m.cruise || m.anchor !== here) ? `<div class="orbit-actual">${m.cruise ? '折航中' : '从当前位置'}　${actual}</div>` : ''}
 <p>${shadowLaunch(id, i)}${to || w[5] ? '<button type="button" data-yard class="doorway-tour" title="正投影检视设施与本舰的大小，比较各港与星门距离">' + icon('ruler', 14) + '设施检视</button>　' : ''}${description}</p>${extra}
 <div class="orbit-actions">${controls(s, m)}</div></div>`
}

function contents(s, m) {
  const { a, id, i, here, filter, dest, flags, traffic } = m
  function entry(k, exit = null) {
    const w = wayAt(a, k),
      to = stars[exit],
      selected = k === i && exit === dest
    const local = k === here && !m.cruise,
      moon = filter === 'sights' && w[3]
    const seam = fieldMark(a, k)
    const hub = k === m.district
    const color = hub ? '#fbca7d' : to ? '#baaef6' : w[5] ? '#8fceec' : seam?.tone || pigments[w[4]]
    const framed = !!to || w[5] || k < 5 || !!seam
    const pict = hub ? icon('habitat',16) : framed
      ? icon(to ? 'gate' : w[5] ? 'station' : seam ? 'asteroid' : s.catalog.orbits[k].subject, 16)
      : '<i></i>'
    const dist =
      m.anchor >= 0
        ? m.anchor === k
          ? '测距起点'
          : separation(leg(id, m.anchor, k).au)
        : m.cruise
          ? separation(distanceDuring(m.cruise, k))
          : local
            ? '当前'
            : !k && here < 0
              ? '中心港'
              : separation(leg(id, Math.max(here, 0), k).au)
    const mark = k > 0 && k < 5 && flags & (1 << (k - 1))
    const office = offices[w[5]]
    const name = hub ? '辖区中枢' : to
      ? to.name + ' ' + grade(to.security)
      : filter === 'ports'
        ? k === 0
          ? stationName(id)
          : office.name
        : k < 5
          ? bearingName(s, k, id)
          : bodyCode(w) + '　' + (w[5] ? office.name : bodyKind(w))
    const meta = hub ? (stellarWay(k)?reachName(k):'原行星锚地') : to
      ? passages[gateType(a, to)] + ' · ' + orbitalCode(a, k)
      : filter === 'ports'
        ? bodyCode(w) + ' · ' + bodyKind(w)
        : filter === 'survey'
          ? mark
            ? '已记录'
            : activity(s, k, id).objective
          : seam?.name || ''
    return `<button data-do="waypoint" data-way="${k}" ${to ? 'data-exit="' + exit + '"' : ''} class="orbital-row ${selected ? 'chosen' : ''} ${local ? 'current' : ''} ${moon ? 'satellite' : ''}" title="${to ? '前往 ' + to.name : bearingName(s, k, id)}" style="--marker:${color}">
   <span>${pict}</span><span><b>${name}</b>${meta ? '<small>' + meta + (to || filter === 'ports' ? sunLabel(id, k) : '') + '</small>' : ''}</span><span>${traffic[k] > 0 ? '<small>' + traffic[k] + ' 人</small>' : ''}${mark ? icon('check', 13) : ''}${dist}</span></button>`
  }
  if (filter === 'gates') return a.links.map((n) => entry(gateWay(id, n), n)).join('')
  if (filter === 'ports')
    return portList(id)
      .map((n) => entry(n))
      .join('')
  if (filter === 'survey') {
    const price = a.security < 0.5 ? s.catalog.orbits[0].risk : s.catalog.orbits[0].base
    return (
      `<div class="orbit-payout">${flags === 31 ? '已提交航图' : '航图奖励　' + num(price) + ' CR ＋ 4 声望'}</div>` +
      [1, 2, 3, 4].map((n) => entry(n)).join('') +
      entry(0)
    )
  }
  const seq = m.district>0?[m.district]:[]
  for (let j = 1; j <= a.planets; j++) {
    seq.push(j + 4)
    for (let k = a.planets + 5; k < a.gates[0]; k++) if (wayAt(a, k)[2] === j) seq.push(k)
  }
  return seq.map((n) => entry(n)).join('')
}
export function orbits(s, v) {
  const m = state(s, v),
    { a, id, present, flags, filter } = m
  if (v.pairGrid) return portGrid(s, m, v)
  const nums = [a.bodies.length, portList(id).length, a.links.length, stations(flags).length + '/4']
  const menu = Object.entries(desk)
    .map(([key, name], j) =>
      pick(name + ' <em>' + nums[j] + '</em>', { sheet: key }, key === filter ? 'active' : ''),
    )
    .join('')
  const nav = (scope, name) => go('map', name, { tab: 'planner', item: id, scope }, 'text small')
  const controls = m.cruise
    ? pick(
        icon('location', 14) + '抵达点',
        { way: m.cruise.to, sheet: category(a, m.cruise.to), exit: m.cruise.exit?.id },
        'text small',
      )
    : present
      ? pick(
          icon('location', 14) + '当前位置',
          { way: m.here, sheet: category(a, m.here), exit: null },
          'text small',
        )
      : go('map', '返回本地', { tab: 'orbits' }, 'small')
  return `<div class="orbit-layout">
 <div class="chart-crumb">${nav('galaxy', icon('map', 16) + '星域')}${icon('right', 12)}${nav('region', regions[a.region].name)}${icon('right', 12)}${nav('group', groups[a.group].name)}${icon('right', 12)}<b>${a.name}</b><span class="grow"></span>${pick(icon('ruler', 14) + '站门表', { pairGrid: true, gridHome: null, holdPort: null, holdGate: null }, 'small pg-open')}${controls}</div>
 <div class="orbit-spread"><div class="ephemeris">${track(m)}
 <div class="orbit-legend">
 <div class="orbit-scale-tabs" data-persist data-key="dist-${a.id}" aria-label="图幅">
  <button type="button" data-scale="system" title="全部轨道 · 等比俯视">全星系</button>
  <button type="button" data-scale="space" title="立体观察，拖动旋转，按住 Shift 平移">立体</button>
  <button type="button" data-scale="family" title="展开选中天体附近的轨道">行星群</button>
  <button type="button" data-scale="section" title="沿航段侧视，按同一比例读出真实的高度差" hidden>剖面</button>
  <button type="button" data-scale="site" title="查看选中航点的建筑图，只有本地航点显示实时交通">设施</button>
  <button type="button" data-scale="near" title="展开当前位置，显示真实的公里间距">近场</button>
 </div><span>${icon('gate', 15)} 星门</span><span>${icon('station', 15)} 空间站</span><span>${icon('echo', 15)} 测绘点</span><span class="grow"></span>${go('industry', '主行星开发 ' + icon('right', 13), { tab: 'surface', planet: id }, 'text small')}</div></div>
 <div class="system-list">${details(s, m)}<div class="sky-filter">${menu}</div><div class="orbital-drawer" data-key="${filter}">${contents(s, m)}</div></div>
 </div></div>`
}
export function mountSystem({ s, v, update }) {
  const grid = document.querySelector('.port-board')
  if (grid) return mountGrid(grid)
  const root = document.querySelector('.local-sky')
  if (!root) return
  const m = state(s, v)
  const initial = !root._draw
  root._draw ??= mountOrrery(
    root,
    m.a,
    (n, origin) => {
      const dest = gateDest(m.a, n)
      update({
        way: n,
        exit: dest,
        sheet: category(m.a, n),
        ...(origin == null ? {} : { anchor: origin }),
      })
      document.querySelector('.orbital-row.chosen')?.scrollIntoView({ block: 'nearest' })
    },
    { runtime: s, anchor: m.anchor, way: m.i, onMeasure: (anchor) => update({ anchor }) },
  )
  const tick = serverTick(s)
  const craft = m.line ? { ...tracing(m.line, tick), code: m.line.code, tick } : null
  root._draw(m.i, m.here, m.traffic, s.self.class ?? 0, m.anchor, craft)
  if (initial && ['band', 'height'].includes(v.survey) && m.i === v.way)
    root.dispatchEvent(new CustomEvent('orbitalview', { detail: { survey: v.survey } }))
  const inspect = document.querySelector('.orbit-target [data-yard]')
  if (inspect)
    inspect.onclick = () =>
      import('./yardview.js').then(({ openStudy }) => {
        if (root.isConnected) openStudy(s, m.id, m.i, update)
      })
  const survey = document.querySelector('.orbit-target [data-doorway]')
  if (survey)
    survey.onclick = () =>
      import('./voyagemenu.js').then(({ openVoyage }) =>
        openVoyage(root, {
          id: m.id,
          origin: m.anchor >= 0 ? m.anchor : Math.max(0, m.here),
          hull: s.self.class,
          catalog: s.catalog,
          pilot: s.id,
          gate: m.i,
        }),
      )
  const twin = document.querySelector('.orbit-target [data-compare-gates]')
  if (twin)
    twin.onclick = () =>
      root.dispatchEvent(
        new CustomEvent('twinview', { detail: { from: m.i, to: +twin.dataset.compareGates } }),
      )
  const mate = document.querySelector('.orbit-target [data-compare-ports]')
  if (mate)
    mate.onclick = () =>
      root.dispatchEvent(
        new CustomEvent('twinview', { detail: { from: m.i, to: +mate.dataset.comparePorts } }),
      )
  const button = document.querySelector('.orbit-target [data-parent-orbit]')
  if (button) button.onclick = () => root.dispatchEvent(new Event('orbitalview'))
}
export function orbitAction(op, d, { s, route, send, close, update, toast }) {
  if (op === 'waypoint') return update({ way: +d.way, exit: d.exit == null ? null : +d.exit })
  if (+d.home !== s.scene.sector.id || +d.from !== orbitOf(s)) return toast('出发地已改变，请重新选择')
  if (op === 'orbitRange') return s.approachPlan.show(+d.way, close)
  if (op === 'setOrbit' && d.district) {
    const n=s.scene.navigation
    if (!n || +d.district!==n.district || +d.way!==n.districtWay) return toast('中枢已更换或撤除，请重新选择')
    if (s.self.docked) return toast('请先离港')
    close()
    route.interrupt()
    return send('explore',flightCommand(s.scene.sector,{mode:'yard',ref:n.district}))
  }
  const dock = op === 'mooring'
  close()
  return travelTo(s, send, route, toast, +d.way, dock)
}
