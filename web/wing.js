// A fleet code is a chat group. An accepted seat covers exactly one
// public leg. A flight never inherits a dock, gate jump or route action.
import {
  stars,
  gateDest,
  gateType,
  gateSite,
  passages,
  groups,
  stationName,
  bodyCode,
  warpSpeed,
} from './galaxy.js'
import { leg, separation, manifest, orbitOf, foldCost } from './astrometry.js'
import { stripChoices } from './flightstrip.js'
import { courseFrame } from './course.js'
import { chartLayer, needle } from './transect.js'
import { solarRange, orbitalAltitude, KM_AU } from './astrometry.js'
import { installation, referencePlanet } from './installation.js'
import { button, tab, empty, go, pick } from './controls.js'
import { icon, escapeHTML as esc } from './icons.js'
import { shipImg } from './ui.js'
import { scenery } from './regions.js'

const publicHub = (star, way) =>
  !!star?.ways[way] && (!!star.ways[way][5] || gateDest(star, way) != null)
const signed = (q, id) => q?.members?.some((row) => row.pilot === id)
function place(a, i) {
  const exit = stars[gateDest(a, i)]
  const name = exit
    ? exit.name.replace(/星系$/, '') + '门'
    : stationName(a.id, i).split(' · ').at(-1)
  const host = exit ? gateSite(a, i) : bodyCode(a.ways[i])
  const kind = exit ? passages[gateType(a, exit)] + '星门' : '空间站'
  return { name, host, kind, exit }
}
const state = (s, r) => s.fleet.members.find((x) => x.id === r.pilot)
const rosterName = (s, r) =>
  state(s, r)?.name || s.scene.entities?.find((e) => e.id === r.pilot)?.name || '已离线'
export function wingInvite(s, msg, toast, line) {
  const q = msg.wing
  const nav = document.querySelector('nav [data-page="fleet"]')
  if (nav) nav.classList.toggle('wing-on', !!q)
  if (q && q.ref !== s.fleet?.wing?.ref)
    document.querySelector('#panelNotice div[data-wing-end]')?.remove()
  if (!q || q.ref === s.fleet?.wing?.ref || signed(q, s.id)) return
  const a = stars[q.system]
  const author = msg.members.find((e) => e.id === q.members[0].pilot)?.name || '领航员'
  const str =
    author +
    ' 邀你从' +
    a.name +
    ' ' +
    place(a, q.from).name +
    '同行至' +
    place(a, q.to).name +
    ' · ' +
    separation(leg(a.id, q.from, q.to).au) +
    ' · F 编队折航'
  line('team', '同行', str)
  if (!document.querySelector('#dialog[open][data-page=fleet][data-tab=wing]:not(.folded)'))
    toast(str, false)
}
export function wingStatus(s, to) {
  const q = s.fleet?.wing
  if (
    !q ||
    q.system !== s.scene.sector.id ||
    q.from !== orbitOf(s) ||
    to !== q.to ||
    !signed(q, s.id)
  )
    return null
  const ready = q.members.filter((r) => r.ready).length
  return { ...q, ready, total: q.members.length, lead: q.members[0].pilot === s.id }
}

function courseFor(s, v) {
  const trip = s.self.wing && manifest(s)
  if (trip) return { system: trip.a.id, from: trip.from, to: trip.to, pace: trip.pace, trip }
  if (s.fleet.wing) return s.fleet.wing
  const id = s.scene.sector.id,
    from = orbitOf(s),
    a = stars[id]
  if (!publicHub(a, from) || s.self.action === 'cross') return null
  const items = stripChoices(id, from)
  const lane = items[v.side]?.length ? v.side : items.first
  const to = items[lane].find((q) => q.other === v.berth)?.other ?? items[lane][0]?.other
  if (to == null) return null
  return { system: id, from, to, items, lane, pace: s.self.class ?? 0 }
}

function choice(a, route) {
  const { items, lane, to } = route
  const by = (id, label) =>
    pick(
      label + '　' + items[id].length,
      { side: id },
      lane === id ? 'highlight' : '',
      items[id].length ? '' : '本地无其他航点',
    )
  const cells = items[lane]
    .map((q) => {
      const d = place(a, q.other)
      return pick(
        `<b>${esc(d.name)}</b><small>${esc(d.host || d.kind)}</small><i>${separation(q.au)}</i>`,
        { berth: q.other, side: lane },
        'wing-port' + (to === q.other ? ' current' : ''),
      )
    })
    .join('')
  return `<section class="wing-choice"><div class="wing-tabs">${by('gates', '星门')}${by('ports', '空间站')}</div>
 <div class="wing-ports" aria-label="按距离选择同行目的地">${cells}</div></section>`
}

function track(a, q) {
  const body = orbitalAltitude(a, q.to)
  const near = !body && referencePlanet(a, q.to)
  const label = body
    ? '距' + bodyCode(a.ways[q.to]) + '表面'
    : '距最近行星 ' + bodyCode(a.ways[near.n]) + ' 球心'
  const km = body ? body.altitude : near.km
  const ref = a.star === 5 ? '距黑洞中心' : '距主星中心'
  const path = { tab: 'orbits', system: q.system, way: q.to, anchor: q.from }
  return `<section class="wing-track"><header>${icon('orbit', 15)}航段剖面${go('map', '查看轨道图 ' + icon('right', 13), path, 'text')}</header>
 <div class="wing-profile" data-persist data-key="${q.system}/${q.from}/${q.to}"><canvas aria-label="沿同行方向的等比例侧视图"></canvas></div>
 <div class="wing-site"><span>终点${label}<b>${separation(km / KM_AU)}</b></span><span>${ref}<b>${separation(solarRange(a, q.to))}</b></span></div></section>`
}
export function mountWing({ s, v }) {
  const node = document.querySelector('.wing-profile canvas')
  const q = node && courseFor(s, v)
  if (!q) return
  const w = node.clientWidth,
    h = node.clientHeight
  if (w < 220 || h < 104) return
  const key = w + '/' + h
  if (node._size !== key) {
    const frame = courseFrame(stars[q.system], q.from, q.to)
    if (!frame) return
    const layer = chartLayer(
      frame,
      w,
      h,
      2,
      false,
      () => {
        node._size = null
      },
      true,
    )
    node.width = layer.chart.width
    node.height = layer.chart.height
    node._layer = layer
    node._size = key
    node._at = -1
  }
  const at = q.trip ? q.trip.at / q.trip.au : 0
  if (at !== node._at) {
    needle(node.getContext('2d'), node._layer, at)
    node._at = at
  }
}

function team(s, q) {
  const list = q.trip ? s.self.wing.seats : q.members || []
  const present = new Set(list.map((r) => r.pilot))
  const standby = s.fleet.members.filter((x) => !present.has(x.id))
  const row = (r, i, waiting = false) => {
    const id = r.pilot
    const e = s.scene.entities?.find((e) => e.id === id)
    const hull = r.class ?? e?.class ?? 0
    const role = i === 0 ? '领航' : String(i + 1).padStart(2, '0')
    let text = q.trip ? '同行' : r.ready ? '就绪' : '定向中'
    if (waiting)
      text = r.moving
        ? '在途'
        : r.sector !== q.system || r.orbit !== q.from
          ? '异地'
          : e?.docked
            ? '已停靠'
            : '未确认'
    return `<div class="wing-member${waiting ? ' waiting' : ''}" data-key="${esc(id)}">
    <i>${waiting ? '··' : role}</i>${!waiting || e ? shipImg(hull) : icon('fleet', 22)}
    <b>${esc(rosterName(s, r))}${id === s.id ? ' · 我' : ''}</b>
    <small>${e || !waiting ? esc(s.catalog.hulls[hull]?.name || '') : '—'}</small>
    <em class="${r.ready ? 'lit' : ''}">${text}</em>
  </div>`
  }
  return `<section class="wing-status">
 <header>${icon('fleet', 16)}<b>${esc(s.fleet.code || '编队')}</b><span>${list.length} 艘${q.trip ? '同行' : '确认'}</span></header>
 <div class="wing-people">
 ${list.map((r, i) => row(r, i)).join('')}
 ${!q.trip ? standby.map((p, i) => row({ ...p, pilot: p.id }, i, true)).join('') : ''}
 </div></section>`
}

function panelAction(s, q) {
  const trip = q.trip
  if (trip)
    return [
      trip.remaining.toFixed(1) + ' 秒后抵达 · 船速已同步',
      button('close', '观察编队', {}, 'primary'),
    ]
  const packet = {
    ref: q.ref || 0,
    origin: q.system + 1,
    item: q.from,
    value: q.to,
    slot: q.edition || 0,
    note: s.fleet.code,
  }
  const control = (mode, label, style, why = '') =>
    button('sail', label, { ...packet, mode }, style, why)
  if (signed(q, s.id)) {
    const leader = q.members[0].pilot === s.id,
      n = q.members.length
    const cause = n < 2 ? '至少两艘舰船' : !q.members.every((x) => x.ready) ? '等待全员定向' : ''
    const cancel = control('leave', leader ? '取消同行' : '退出同行', 'red')
    if (q.countdown) return ['出发倒计时 ' + q.countdown + ' s · 可按空格退出', cancel]
    const ready = q.members.filter((x) => x.ready).length
    return [
      `${ready} / ${n} 就绪 · ${leader ? cause || '可以出发' : '等待领航员'} · ${q.left} s`,
      cancel + (leader ? control('fire', '开始 3 秒倒计时', 'primary', cause) : ''),
    ]
  }
  const here = s.scene.sector.id === q.system && orbitOf(s) === q.from
  if (!here)
    return [
      '请先到达领航员所在的出发航区',
      go('map', '查看出发地', { tab: 'orbits', system: q.system, way: q.from }, 'primary'),
    ]
  if (q.countdown) return ['即将出发，名单已锁定', button('close', '返回太空', {}, 'small')]
  if (s.self.docked)
    return ['出发前请先离港，离港后仍需确认同行', button('wingUndock', '离港', {}, 'primary')]
  const locked =
    s.self.action !== 'idle' && !(s.self.action === 'standby' && s.self.target === 'way-' + q.to)
      ? '请先停船'
      : s.self.energy < foldCost(s, q.to)
        ? '需要 ' + foldCost(s, q.to) + ' 点电容'
        : ''
  return [
    locked ||
      (q.ref
        ? '确认后定向，等待领航员出发 · ' + q.left + ' s'
        : '发起后定向，等待队友确认 · 120 s'),
    q.ref
      ? control('join', '确认同行并定向', 'primary', locked)
      : control('offer', '发起同行并定向', 'primary', locked),
  ]
}

export function wingPanel(s, v) {
  if (!s.fleet.code && !s.self.wing)
    return empty(
      '编队折航',
      '先和同行的舰长加入同一支舰队。每次只约定一个航段。',
      tab('roster', '舰队编组', 'primary'),
      'fleet',
    )
  const q = courseFor(s, v)
  if (!q)
    return empty(
      '等待抵达公共航区',
      '在空间站或星门附近停船后，即可邀请队友一起折航。',
      tab('roster', '查看舰队'),
      'orbit',
    )
  const a = stars[q.system],
    l = place(a, q.from),
    r = place(a, q.to)
  const { au, time } = leg(q.system, q.from, q.to, q.pace)
  const type = r.exit
    ? 'gate' + gateType(a, r.exit)
    : 'port' + installation(a, q.to, s.catalog).variant
  const [hint, action] = panelAction(s, q)
  const preview = !!q.items
  const banner = `<div class="wing-cover" style="--sky:url(media/${scenery[a.region].sky}.webp)">
  <img src="media/plan/${type}.webp" alt="">
  <small>${esc(groups[a.group].name)}　/　${esc(a.name)}　·　${r.kind}</small>
  <div class="wing-names"><div><i>${esc(l.host)}</i><strong>${esc(l.name)}</strong></div>${icon('arrow', 19)}<div><i>${esc(r.host)}</i><strong>${esc(r.name)}</strong></div></div>
  <div class="wing-measures"><b>${separation(au)}</b><span>${(time - 2.6).toFixed(1)} s 在途</span> <span>${q.to === 0 ? '免费返航' : '28 能量'}</span></div>
 </div>`
  const handoff = r.exit ? '接近至 2.5 km 内自行过门' : '自行接近并停靠'
  const note = `<div class="wing-note">
 <span>${icon('send', 14)}${preview ? '本舰' : '编队'} ${warpSpeed[q.pace].toFixed(2)} AU/s　·　按最慢舰型同步</span>
 <span>${icon('orbit', 14)}落距 7.8 km　·　${handoff}</span></div>`
  return `<div class="wing-room${preview ? ' planning' : ''}${q.countdown ? ' ticking' : ''}">
 ${banner}
 <div class="wing-floor">${preview ? choice(a, q) : track(a, q)}${team(s, q)}</div>
 ${note}
 <div class="wing-foot"><strong>${esc(hint)}</strong><div>${action}</div></div></div>`
}

export function wingAction(op, d, { s, v, route, send, toast }) {
  const q = courseFor(s, v)
  if (op === 'wingUndock') {
    route.interrupt()
    return send('undock')
  }
  if (
    !q ||
    +d.origin !== q.system + 1 ||
    +d.value !== q.to ||
    +d.item !== q.from ||
    +d.ref !== (q.ref || 0) ||
    d.note !== s.fleet.code ||
    (d.mode === 'fire' && +d.slot !== q.edition)
  )
    return toast('同行航段或人员已变更，请重新确认')
  if (d.mode === 'offer' || d.mode === 'join') route.interrupt()
  send('wing', {
    mode: d.mode,
    note: d.note,
    ref: +d.ref,
    origin: +d.origin,
    item: +d.item,
    value: +d.value,
    slot: +d.slot,
  })
}
