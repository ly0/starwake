// A fleet code is public. Send a single offer to a single current member.
// Nothing on this page can change the flight plan or move either ship.
import { icon, escapeHTML as esc } from './icons.js'
import { loc, grade } from './ui.js'
import { button, go, pick, tab } from './controls.js'
import {
  stars,
  groups,
  high,
  gateWay,
  portAt,
  gateSite,
  edgeLength,
  stationName,
  gateName,
} from './galaxy.js'
import { route } from './graph.js'
import { markFields, markWay } from './mooring.js'
import { mountTravelPlate } from './travelplate.js'
import { bearingName, leg, separation } from './astrometry.js'
import { mountPin, pinGraphic } from './pinboard.js'

const pins = (s) => s.brief?.career.markers || []
const members = (s) =>
  s.fleet.members.filter((q) => q.id !== s.id).sort((a, b) => a.name.localeCompare(b.name))
const member = (s, id) => s.fleet.members.find((q) => q.id === id)
const paths = new Map()
function journey(s, id) {
  const from = s.scene.sector.id
  if (from === id) return { label: '同一星系', path: [] }
  const key = from * 4096 + id
  if (!paths.has(key)) {
    if (paths.size >= 128) paths.clear()
    const path = route(from, id)
    const risk = path?.filter((i) => !high(i)).length
    const label = path
      ? '最少 ' +
        path.length +
        ' 跳' +
        (risk ? ' · <em>途经 ' + risk + ' 处低安</em>' : ' · 全程高安')
      : '无固定航路'
    paths.set(key, { label, path })
  }
  return paths.get(key)
}
const jumps = (s, id) => journey(s, id).label
function messages(s) {
  const now = performance.now()
  return (s.fleet.meet || []).filter((q) => q.until > now && member(s, q.other))
}
function sent(s, partner) {
  return messages(s).some((q) => q.sent && q.other === partner)
}
export function meetingCount(s) {
  return messages(s).filter((q) => !q.sent).length
}
let badgeTimer
export function meetingReady(s, roster) {
  const t = performance.now()
  if (roster.code !== s.fleet.code) s.lastMeeting = null
  for (const q of roster.meet || []) q.until = t + q.left
  clearTimeout(badgeTimer)
  const rail = document.querySelector('nav [data-page=fleet]')
  if (!rail) return
  function badge() {
    const now = performance.now()
    const active = (roster.meet || []).filter((q) => !q.sent && q.until > now)
    if (!active.length) {
      delete rail.dataset.offers
      return
    }
    rail.dataset.offers = String(active.length)
    badgeTimer = setTimeout(badge, Math.min(...active.map((q) => q.until)) - now + 10)
  }
  badge()
}
export function meetingEvent(s, m, toast, line) {
  if (!s.fleet.code || m.code !== s.fleet.code) return
  const other = member(s, m.other)?.name || '队友'
  const label = '「' + m.title + '」'
  const text = {
    offered: other + ' 邀请你在 ' + loc(m.sector) + ' 会合 · F 查看',
    sent: '已把' + label + '的邀请发给 ' + other,
    withdrawn: '已撤回给 ' + other + ' 的邀请',
    cancelled: other + ' 已撤回' + label,
    ignored: '已谢绝 ' + other + ' 的会合邀请',
    declined: other + ' 已谢绝' + label,
    invalid: label + '已失效',
    saved: '已接收 ' + other + ' 的航标' + label + ' · 航线未变',
    existing: '已保存过' + label + ' · 航线未变',
    received: other + ' 已接收' + label,
  }[m.event]
  if (!text) return
  if (m.index >= 0) s.lastMeeting = { ...m, name: other }
  line('log', '舰队', text)
  toast(text, false)
}
const empty = (glyph, head, copy, action = '') =>
  `<div class="meet-empty">${icon(glyph, 31)}<b>${head}</b><small>${copy}</small>${action}</div>`
const here = (id) => loc(id) + '　' + grade(stars[id].security)
const peerLocation = (s, m) => {
  if (
    s.self?.action !== 'cross' &&
    s.scene.sector.id === m.sector &&
    s.entities.some((q) => q.id === m.id)
  )
    return '同一航区'
  if (m.moving || s.scene.entities?.some((e) => e.id === m.id && e.action === 'cross'))
    return loc(m.sector) + ' · 折航中'
  return loc(m.sector) + (m.orbit === -1 ? ' · 深空' : '')
}
const selected = (s, v) => (pins(s)[v.pin] ? v.pin : pins(s).length - 1)
const recipient = (crew, v) =>
  crew.find((m) => m.id === v.partner) || (!v.partner && crew.length === 1 ? crew[0] : null)
function sendPane(s, v) {
  const log = pins(s),
    i = selected(s, v),
    point = log[i]
  const crew = members(s),
    other = recipient(crew, v)
  const header = `<header class="meet-head">${icon('flag', 16)}选择会合点 <span>${log.length} / 32</span>${go('map', '个人航标', { tab: 'bookmarks', pin: i }, 'text small')}</header>`
  if (!point)
    return (
      header +
      empty(
        'location',
        '尚无保存的位置',
        '按 Shift+B 保存当前船位，也可在折航途中记录。',
        go('map', '打开个人航标', { tab: 'bookmarks', pin: -1 }, 'primary'),
      )
    )
  const star = stars[point.id]
  const location = bearingName(s, markWay(point), point.id)
  const disabled = !crew.length
    ? '队友加入后可发送'
    : !other
      ? '请选择队友'
      : sent(s, other.id)
        ? '这名队友已有一份待处理的邀请'
        : ''
  const preview = `<div class="meet-source">
 <select id="meetPoint" aria-label="选择个人航标" data-key="mark-${i}">${log.map((p, j) => `<option value="${j}" ${i === j ? 'selected' : ''}>${String(j + 1).padStart(2, '0')}　${esc(p.name)}</option>`).join('')}</select>
 <div><b>${here(point.id)}</b><small>${esc(groups[star.group].name)}　/　${esc(location)}</small></div></div>`
  const listing = crew
    .map(
      (m) =>
        `<option value="${esc(m.id)}" ${m === other ? 'selected' : ''}>${esc(m.name)}　·　${esc(peerLocation(s, m))}</option>`,
    )
    .join('')
  return `${header}${preview}${pinGraphic()}<div class="meet-send">
 <label>发给 <select id="meetPilot" aria-label="选择接收队友" data-key="peer-${esc(other?.id || '')}" ${crew.length ? '' : 'disabled'}><option value="" disabled ${other ? '' : 'selected'}>${crew.length ? '选择一名队友' : '等待队友加入'}</option>${listing}</select></label>
 ${button('meetOffer', icon('send', 15) + (other && sent(s, other.id) ? '等待接收' : '发送邀请'), { peer: other?.id, index: i }, 'primary', disabled)}
 </div>
 <small class="meet-note">只发给所选队友。对方接收后保留一份独立航标，可再次分享。</small>`
}

function preview(s, v) {
  // Selection of an invitation must never load an unrevealed waypoint.
  const inTray = messages(s).filter((q) => !q.sent)
  const selected = inTray.find((q) => q.ref === v.preview)
  return selected || (!pins(s).length && v.preview !== 0 && inTray[0]) || null
}
function destination(s, v, q) {
  const from = s.scene.sector.id
  const { path, label } = journey(s, q.sector)
  const n = path?.length || 0
  const j = v.preview === q.ref && v.hop >= 0 && v.hop < n ? v.hop : 0
  const i = j ? path[j - 1] : from,
    target = n ? path[j] : i
  const a = stars[i],
    b = stars[target]
  const start = n ? gateWay(i, target) : 0
  const end = n
    ? gateWay(target, i)
    : a.gates.reduce((u, t) => (leg(i, 0, t).au < leg(i, 0, u).au ? t : u))
  const pair = `${portAt(i, start)}-${portAt(target, end)}`
  const caption = n
    ? `${gateSite(a, start)}　→　${gateSite(b, end)}　·　${edgeLength(a, b).toFixed(6)} ly`
    : `${stationName(i)}　→　${gateName(a, end)}　·　${separation(leg(i, 0, end).au)}`
  const steps =
    n > 1
      ? `<select id="meetHop" aria-label="选择星门航段" data-ref="${q.ref}" data-key="${pair}">${path.map((id, k) => `<option value="${k}" ${k === j ? 'selected' : ''}>${k + 1} / ${n}　${stars[k ? path[k - 1] : from].name} → ${stars[id].name}　${stars[id].security.toFixed(1)}</option>`).join('')}</select>`
      : ''
  return `<header class="meet-head">${icon('map', 17)}会合星系 <span>${esc(groups[stars[q.sector].group].name)}</span>${button('meetSwitch', '发出邀请', { ref: 0 }, 'small text')}</header>
 <div class="meet-source public"><b>${here(q.sector)}</b><small>${label}</small>${steps}</div>
 <div class="meet-chart" data-key="traj-${pair}" data-pair="${pair}" data-persist></div>
 <div class="meet-legend"><small>${n ? '星门所处轨道与主星间距' : '本地参照 · 中心港到最近星门'}</small><b>${caption}</b></div>
 <small class="meet-note">仅显示公开星图。接收后可查看航标坐标，另行规划完整航程。</small>`
}
function invitation(s, q, active) {
  const peer = member(s, q.other)
  const n = Math.max(0, Math.ceil((q.until - performance.now()) / 1000))
  const ttl = Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
  const act = (mode, label, cls = '') =>
    button('meetReply', label, { peer: q.other, ref: q.ref, mode }, cls)
  return `<article class="meet-offer ${q.sent ? 'out' : 'in'}" data-key="inv-${q.ref}">
 <div class="meet-who">${icon(q.sent ? 'send' : 'fleet', 15)}<b>${q.sent ? '发给 ' : ''}${esc(peer.name)}</b><time>${ttl}</time></div>
 <strong>${esc(q.title)}</strong>
 <div class="meet-destination">${here(q.sector)}<small>${jumps(s, q.sector)}</small>${q.sent ? '' : button('meetSwitch', icon('map', 13) + (active ? ' 预览中' : ' 预览'), { ref: q.ref }, 'small text preview' + (active ? ' active' : ''))}</div>
 ${q.wing ? `<small class="meet-offset">${icon('fleet', 13)} 可选编队 ${String(q.wing).padStart(2, '0')} 号位　·　距原位 ${Number(q.wingM || 2000) / 1000} km</small>` : ''}
 <footer>${
   q.sent
     ? act('cancel', '撤回邀请', 'small')
     : act('decline', '谢绝', 'small text') +
       (q.wing
         ? act('accept', '接收原位', 'small') + act('wing', '接收编队位', 'primary small')
         : act('accept', icon('check', 14) + '接收航标', 'primary small'))
 }</footer></article>`
}
function last(s) {
  const receipt = s.lastMeeting
  if (!receipt) return ''
  const { index, title, name, sector } = receipt
  const q = pins(s)[index]
  if (!q || q.id !== sector || q.name !== title) return ''
  if (!receipt.point) receipt.point = JSON.stringify(q)
  if (receipt.point !== JSON.stringify(q)) return ''
  return `<article class="meet-offer saved" data-key="receipt-${receipt.ref}">
 <div class="meet-who">${icon('check', 15)}<b>已保存 · ${esc(name)}</b></div>
 <strong>${esc(title)}</strong>
 <div class="meet-destination">${here(sector)}<small>${jumps(s, sector)}</small></div>
 <footer>${go('map', '查看航标 ' + icon('right', 14), { tab: 'bookmarks', pin: index }, 'small primary')}</footer>
 </article>`
}
function collection(s, focus) {
  const all = messages(s),
    sent = all.filter((q) => q.sent),
    received = all.filter((q) => !q.sent)
  const recently = last(s)
  return `<header class="meet-head">${icon('fleet', 17)}会合邀请<span>${received.length} 待接收</span>${button('roster', '刷新', {}, 'small text')}</header>
 <div class="meet-queue">${received.map((q) => invitation(s, q, focus === q)).join('')}${recently}${sent.map((q) => invitation(s, q)).join('')}
 ${!all.length && !recently ? empty('radar', '没有待处理的邀请', '队友发来的会合邀请会显示在这里。') : ''}</div>
 <small class="meet-note">邀请保留 5 分钟。离队或掉线后失效。接收只保存位置，出发时间由你决定。</small>`
}
export function meetingPanel(s, v) {
  if (!s.fleet.code)
    return empty(
      'fleet',
      '加入舰队后可以交换航标',
      '与队友输入相同的舰队代号。',
      tab('roster', '舰队编组', 'primary'),
    )
  const focus = preview(s, v)
  return `<div class="meet-room">
 <section class="meet-book">${focus ? destination(s, v, focus) : sendPane(s, v)}</section>
 <section class="meet-inbox">${collection(s, focus)}</section>
 </div>`
}
export function mountMeeting(ctx) {
  const host = document.querySelector('#content .meet-chart')
  if (host) {
    const [from, to] = host.dataset.pair.split('-').map(Number)
    return mountTravelPlate(host, { from, to })
  }
  if (ctx.s.fleet.code && pins(ctx.s).length)
    mountPin({ ...ctx, v: { ...ctx.v, pin: selected(ctx.s, ctx.v) } })
}

export function meetingAction(op, d, { s, v, commit, toast, confirm, update }) {
  if (op === 'meetSwitch') return update({ preview: +d.ref, hop: 0 })
  if (op === 'meetOffer') {
    const i = selected(s, v),
      pin = pins(s)[i],
      target = recipient(members(s), v)
    if (!pin || !target || +d.index !== i || d.peer !== target.id || sent(s, d.peer))
      return toast('会合点或队友已变更')
    const fields = markFields(pin, i, 0)
    return confirm(
      '发送会合邀请',
      '把「' +
        pin.name +
        '」发给 ' +
        target.name +
        '？接收后，对方可永久保存和转发这个位置。撤回只对尚未接收的邀请有效。',
      () => {
        if (!member(s, d.peer)) return toast('队友已离队')
        commit({ op: 'meet', mode: 'offer', target: d.peer, ...fields })
      },
      '发给 ' + target.name,
    )
  }
  if (op === 'meetReply') {
    const q = messages(s).find((t) => t.ref === +d.ref && t.other === d.peer)
    if (!q) return toast('邀请已失效')
    if (q.sent !== (d.mode === 'cancel')) return
    return commit({ op: 'meet', mode: d.mode, target: d.peer, ref: q.ref })
  }
}
export function meetingInput(node, { update }, type) {
  if (type !== 'change') return
  if (node.id === 'meetPoint') update({ pin: +node.value })
  if (node.id === 'meetHop') update({ preview: +node.dataset.ref, hop: +node.value })
  if (node.id === 'meetPilot') update({ partner: node.value })
}
