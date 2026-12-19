import { courseSpeed } from './course.js'
import { icon, num } from './icons.js'
import { available, price, good, items } from './ui.js'
import { button, go, amount, field, fly, empty } from './controls.js'
import {
  stars,
  gateDest,
  systemOf,
  gridOf,
  herePort,
  portName,
  portAt,
  orbitalCode,
} from './galaxy.js'
import { orbitOf, separation } from './astrometry.js'
import {
  craft,
  departure,
  path,
  peers,
  secs,
  serverTick,
  shipCode,
  tariff,
  tickText,
  tracing,
  otherEnd,
} from './timetable.js'

const list = (s) => s.brief.career.packets || []
const clock = (t) => new Date(t * 200).toTimeString().slice(0, 8)
const isHere = (s, n) => portAt(s.scene.sector.id, orbitOf(s)) === n
const mapTo = (id, label = '规划航线') =>
  go('map', label, { tab: 'planner', item: id, berth: true }, 'small')
const caption = (n) =>
  gridOf(n) ? portName(n).replace(stars[systemOf(n)].name + ' ', '') : stars[systemOf(n)].name
const choice = (l, id, port) =>
  l.a === port || l.b === port ? port : systemOf(l.b) === id && peers(l.a, l.b) ? l.b : l.a
const keyLabel = (from, to) => (peers(from, to) ? '星际班轮' : '站间接驳')
function station(s, v) {
  const zone = s.scene.sector
  const schedule = s.scene.lines || []
  const where = herePort(s),
    exit = gateDest(stars[zone.id], orbitOf(s))
  const focus = exit == null ? where : exit
  const selected =
    schedule.find((l) => v.line === l.code) ||
    schedule.find((l) => list(s).some((r) => r.code === l.code)) ||
    schedule.find((l) => l.a === focus || l.b === focus) ||
    schedule[0]
  const sorted = schedule
    .slice()
    .sort(
      (a, b) =>
        Number(b.a === where || b.b === where) - Number(a.a === where || a.b === where) ||
        Number(peers(b.a, b.b)) - Number(peers(a.a, a.b)) ||
        a.code.localeCompare(b.code),
    )
  return { where, zone, selected, sorted, tick: serverTick(s) }
}

function listBoard(s, m) {
  const { where, zone, selected, sorted, tick } = m
  return `<div class="packet-board">
   <div class="packet-bar"><b>${icon('tasks', 15)} 班轮时刻表</b><time>${clock(tick)}</time></div>
   <div class="packet-headers"><span>${zone.name} · ${sorted.length} 线</span><span>离港倒计时</span></div>
   <div class="packet-manifest">${sorted
     .map((l) => {
       const from = choice(l, zone.id, where),
         to = otherEnd(l, from)
       const t = departure(l, from, tick) - tick
       const nearby = s.entities.some((e) => e.id === shipCode(l))
       const present = peers(l.a, l.b) ? '跨星系' : '站间'
       return `<button data-do="line" data-line="${l.code}" aria-pressed="${selected === l}" title="${portName(from)} → ${portName(to)}"><span>${icon(peers(l.a, l.b) ? 'gate' : 'station', 17)}</span>
       <span><b>${caption(to)}</b><small>${l.code}　${present}</small></span>
       <span class="${t < 75 ? 'packet-soon' : ''}"><time>${tickText(t)}</time>${nearby ? '<em>近场</em>' : from === where ? '' : '<em>中心港</em>'}</span></button>`
     })
     .join('')}</div>
   <div class="packet-boardfoot">当地时间　·　班次发船前 1 秒截载</div>
 </div>`
}

function pathNode(n, k, nodes, current, line) {
  const isGate = n.icon === 'gate',
    a = stars[n.id]
  const details = {
    tab: 'orbits',
    system: n.id,
    way: n.way,
    exit: gateDest(a, n.way),
    line: line.code,
    sheet: isGate ? 'gates' : 'ports',
    anchor: nodes[k % 2 ? k - 1 : k + 1].way,
  }
  return go(
    'map',
    `<i>${icon(n.icon, 18)}</i><b>${n.name}</b><small>${a.name} · ${orbitalCode(a, n.way)}</small>`,
    details,
    'packet-node' + (isHere(current, portAt(n.id, n.way)) ? ' is-here' : ''),
  )
}
function vessel(s, l, tick) {
  const t = tracing(l, tick)
  const contact = s.entities.find((e) => e.id === shipCode(l))
  const summary =
    t.stage === 2 || t.stage === 5 ? '剩余 ' + t.range + '　' + courseSpeed(t.speed) : t.range
  const info =
    contact && !s.self.docked
      ? fly('focusTarget', icon('focus', 14) + ' 跟随镜头', contact.id, 'small primary')
      : ''
  const traffic =
    !s.self.docked && t.nodes.some((n) => isHere(s, portAt(n.id, n.way)))
      ? button('plotLiner', '本地航迹', { line: l.code }, 'small')
      : ''
  const d = 100 / (t.nodes.length - 1)
  const leg = t.stage < 4 || !t.cross ? 0 : 2
  const node = t.nodes[leg + 1]
  const follow = go(
    'map',
    '航段跟踪',
    {
      tab: 'orbits',
      system: node.id,
      way: node.way,
      anchor: t.nodes[leg].way,
      sheet: node.icon === 'station' ? 'ports' : 'gates',
      line: l.code,
    },
    'small',
  )
  return `<section class="packet-cruise" data-phase="${t.stage}">
    <header>
       <div class="packet-craft">
        <div data-persist data-model="10" class="model-holder" style="--portrait:url('media/hulls/10.webp')" role="img" aria-label="旋转检视班轮"></div>
       </div>
       <div class="packet-state"><small>${icon('echo', 14)} 实时位置　/　${keyLabel(l.a, l.b)}</small>
        <h3>${craft(l)}</h3>
        <div><strong>${t.status}</strong><span>${summary}</span></div>
        <div class="packet-tools">${info}${traffic}${follow}${go('map', '船位', { tab: 'planner', watch: { key: l.code } }, 'small')}${go('scan', '舰影档案', { tab: 'signals', item: 10, target: shipCode(l) }, 'small')}</div>
       </div>
    </header>
    <div class="packet-track" style="--stops:${t.nodes.length};--pc:${(t.progress * 100).toFixed(3)}%">
      <div class="packet-line">
       ${t.legs.map((leg, i) => `<div class="packet-length ${leg.ly ? 'inter' : ''}" style="left:${d * i}%;width:${d}%"><span>${leg.label}</span></div>`).join('')}
       <div class="packet-run"></div><div class="packet-pin">${icon('ship', 17)}</div>
      </div>
      ${t.nodes.map((n, i) => pathNode(n, i, t.nodes, s, l)).join('')}
    </div>
    <footer><span>${tickText(l.duration - t.elapsed)} 后抵达 ${portName(t.to)}</span><small>示意图 · 点航点测距</small></footer>
 </section>`
}
function quote(s, v, m) {
  const l = m.selected,
    from = choice(l, m.zone.id, m.where),
    to = otherEnd(l, from)
  const depart = departure(l, from, m.tick)
  const due = depart + l.duration - l.span[0]
  const goods = s.catalog.goods.flatMap((g, id) =>
    g.tradable && available(s, id) > 0 ? [{ id, g, stock: available(s, id) }] : [],
  )
  const pick = goods.find((e) => e.id === v.shipment) || goods[0]
  const n = v.quantity ?? 1
  const fee = pick && Number.isInteger(n) && n > 0 && n <= 12 ? tariff(l, pick.g.base, n) : 0
  const why =
    !isHere(s, from) || !s.self.docked
      ? '在出发港停靠后寄件'
      : list(s).length >= 3
        ? '先取走或撤回一件货物'
        : !pick
          ? '货舱内没有可寄物品'
          : !fee || n > pick.stock
            ? '请核对数量和库存'
            : s.self.credits < fee
              ? '余额不足'
              : ''
  return { l, from, to, depart, due, goods, pick, n, fee, why }
}
function booking(s, v, m) {
  const { l, from, to, depart, due, goods, pick, n, fee, why } = quote(s, v, m)
  const segment = path(from, to)
  const au = segment.legs.reduce((sum, e) => sum + (e.au || 0), 0)
  const risk = stars[systemOf(to)].security < 0.5 || stars[systemOf(from)].security < 0.5
  const canSend = isHere(s, from) && s.self.docked
  const plan =
    isHere(s, from) && !s.self.docked
      ? fly('dock', '停靠寄件港', null, 'small')
      : from !== m.where || !isHere(s, from)
        ? mapTo(from, '前往出发港')
        : ''
  return `<section class="packet-book">
 <div class="packet-bar"><b>${icon('cargo', 15)} 下一班 · ${l.code}</b><span>${secs(due - depart)}　${separation(au)}${segment.cross ? ' + 1 跳' : ''}</span></div>
 <div class="packet-ticket">
    <div><small>离港　<time>${clock(depart)}</time></small><b>${portName(from)}</b></div>
    ${icon('send', 20)}
    <div><small>到港　<time>${clock(due)}</time></small><b>${portName(to)}</b></div>
    ${mapTo(to)}
 </div>
 ${risk ? '<div class="packet-alert">途经低安星系，取件时请留意航行风险。</div>' : ''}
 ${
   canSend && pick
     ? `<div class="packet-control">
   ${field('货舱物品', `<select id="packet-goods" aria-label="选择托运物品">${goods.map((g) => `<option value="${g.id}" ${g === pick ? 'selected' : ''}>${g.g.name} × ${g.stock}</option>`).join('')}</select>`)}
   ${field('数量', amount('packet-units', n, Math.min(pick.stock, 12)))}
   <span><small>运费</small><strong>${price(fee)}</strong></span>
   ${button('post', '确认寄件', { line: l.code, depart }, 'primary', why)}
 </div>`
     : ''
 }
 <div class="packet-hint">${why || '从随舰货舱寄出，收件人是你自己。每件限 12 份，可保留 3 件。'}${plan}
 ${canSend && !pick ? go('market', '购买物资', {}, 'small') : ''}</div>
 </section>`
}
function receipts(s, tick) {
  return `<section class="packet-tickets${list(s).length ? ' posted' : ''}"><div class="packet-bar"><b>${icon('tasks', 15)} 我的寄件　${list(s).length} / 3</b>${go('tasks', '玩家货运', { tab: 'freight' }, 'text')}</div>
 ${
   list(s)
     .map((r) => {
       const before = tick < r.depart,
         ready = tick >= r.due
       const port = before ? r.origin : r.port
       const state = before
         ? tickText(r.depart - tick) + ' 后离港'
         : ready
           ? '可提货'
           : tickText(r.due - tick) + ' 后到港'
       const why =
         !s.self.docked || !isHere(s, port)
           ? '请在对应站点停靠'
           : s.self.capacity - items(s.self) < r.units
             ? '货舱空间不足'
             : ''
       return `<article data-note="${r.id}">${good(r.item)}<div><b>${s.catalog.goods[r.item].name} × ${r.units}　/　${r.code}</b><small>${portName(r.origin)} → ${portName(r.port)}</small></div>
   ${
     s.scene.lines?.some((l) => l.code === r.code)
       ? go(
           'map',
           icon('location', 13) + ' 追踪 · ' + state,
           { tab: 'planner', watch: { key: r.code, note: r.id } },
           'small packet-locate',
         )
       : `<strong>${state}</strong>`
   }
   <div class="packet-collect">${mapTo(r.port, '航线')}${before || ready ? button(before ? 'recallPacket' : 'takePacket', before ? '撤回' : '取件', { id: r.id }, 'small' + (ready ? ' primary' : ''), why) : ''}</div></article>`
     })
     .join('') || '<p>可在离港前撤回。到达后在目的站停靠，在这里取回物品。</p>'
 }</section>`
}
export function render(s, v) {
  const m = station(s, v)
  if (!m.selected) return empty('等待班轮时刻表')
  return `<div class="packet-desk" data-focused="${m.selected.code}">${listBoard(s, m)}
 <section>${vessel(s, m.selected, m.tick)}${booking(s, v, m)}${receipts(s, m.tick)}</section></div>`
}
export function after({ v }) {
  const seat = document.querySelector('.packet-manifest button[aria-pressed=true]')
  if (!seat || v._lastLine === seat.dataset.line) return
  v._lastLine = seat.dataset.line
  const holder = seat.parentElement
  const top = seat.getBoundingClientRect().top - holder.getBoundingClientRect().top
  if (top < 0 || top + seat.offsetHeight > holder.clientHeight)
    holder.scrollTop += top - Math.max(0, (holder.clientHeight - seat.offsetHeight) / 2)
}
export function input(el, { update }, type) {
  if (el.id === 'packet-goods' && type === 'change') update({ shipment: +el.value, quantity: 1 })
  if (el.id === 'packet-units' && type === 'input') update({ quantity: Number(el.value) })
}
export function action(op, d, { s, v, update, commit, confirm, toast, close }) {
  if (op === 'plotLiner') {
    const line = s.scene?.lines?.find((l) => l.code === d.line)
    if (
      s.self.docked ||
      !line ||
      !path(line.a, line.b).nodes.some((n) => isHere(s, portAt(n.id, n.way)))
    )
      return toast('这条班轮航线没有经过本地航区')
    close()
    return s.soundings.trace(line.code)
  }
  if (op === 'line') return update({ line: d.line })
  if (op === 'post') {
    const q = quote(s, v, station(s, v))
    if (q.why || q.l.code !== d.line || q.depart !== +d.depart)
      return toast(q.why || '班次已更新，请重新选择')
    const packet = {
      op: 'postPacket',
      origin: q.from,
      slot: q.to,
      item: q.pick.id,
      value: q.n,
      price: q.fee,
      ref: s.brief.career.serial + 1,
      target: String(q.depart),
    }
    return confirm(
      '寄件至' + portName(q.to),
      `${q.l.code}　${clock(q.depart)} 离港，${clock(q.due)} 到港。寄出 ${q.n} 份${q.pick.g.name}，扣除 ${num(q.fee)} CR。开船前可撤回。`,
      () => commit(packet),
      '寄出',
    )
  }
  if (op === 'recallPacket' || op === 'takePacket') {
    const record = list(s).find((x) => x.id === +d.id)
    if (!record) return
    const send = () => commit({ op, ref: record.id })
    if (op === 'recallPacket')
      return confirm('撤回寄件', `货物退回随舰货舱，返还 ${num(record.paid)} CR。`, send, '撤回')
    return send()
  }
}
