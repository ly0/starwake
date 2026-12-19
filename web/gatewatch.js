import { arrivalTime } from './ui.js'
import { receivingWindow } from './receiving.js'
import { berthScope, berthScopeHTML } from './berthscope.js'
import { range3 as range } from './spatial.js'
import { flightDistance } from './course.js'
import { pairedOrbit } from './twinorbit.js'
import {
  stars,
  gateDest,
  pigments,
  numerals,
  gateSite,
  gateType,
  passages,
  gateWay,
  edgeLength,
} from './galaxy.js'
import { linkAxis, formatAxis } from './gateaxis.js'
import { separation, manifest, travelTo, needsCharge, KM_AU } from './astrometry.js'
import { gateReceipt } from './gatebook.js'
import { gateSymbol, icon, escapeHTML as esc } from './icons.js'
import { serverTick, secs, shipCode } from './timetable.js'
import { jumpRange, reception } from './fastest.js'
import { crossings, linkHere, nextGateCall, watchAxis } from './gateevents.js'

const logLimit = 12
const pulseLimit = 32
const side = (arriving) => (arriving ? '抵达' : '离开')
const tone = (arriving) => (arriving ? 'inbound' : 'outbound')
const clock = (millis) => {
  const d = new Date(millis)
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((i) => String(i).padStart(2, '0'))
    .join(':')
}

const kilometres = (km) => Math.round(km).toLocaleString('en-US') + ' km'
function orbitInset(star, i, pair) {
  const planet = star.ways[i][2]
  if (!planet) return ''
  const look =
    `<button type="button" data-gw-primary title="从门区观察本行星 [\\]">` +
    icon('planet', 13) +
    numerals[planet] +
    ' 行星</button>'
  if (!pair)
    return (
      `<div class="gw-orbit-row">` +
      look +
      `<button type="button" data-gw-chart title="展开星门与行星的参考轨道">` +
      icon('orbit', 13) +
      '查看轨道</button></div>'
    )
  const { km, radius, foot, miss, to, clearance } = pair
  const destination = stars[gateDest(star, to)].name + '门'
  // One inset in the plane of the two gates and their primary. Its top
  // edge is the line of flight; the whole planet must fit below it.
  const lo = Math.min(0, foot - radius),
    hi = Math.max(km, foot + radius)
  const k = Math.min(82 / (hi - lo), 43 / (miss + radius))
  const x = 50 - ((hi + lo) * k) / 2,
    y = 11
  const ex = x + km * k,
    cx = x + foot * k,
    cy = y + miss * k,
    r = radius * k
  const color = pigments[star.ways[i][4]]
  return (
    `<div class="gw-pair" data-other="` +
    to +
    `">
    <button type="button" class="gw-inset" data-gw-chart title="以本门为测距起点，查看两门与行星的实际位置">
      <svg viewBox="0 0 100 58" role="img" aria-label="双门等比剖面，本门在左">
        <defs><radialGradient id="gw-planet" cx="28%" cy="13%" r="77%"><stop stop-color="` +
    color +
    `" /><stop offset=".76" stop-color="` +
    color +
    `" stop-opacity=".42"/><stop offset="1" stop-color="#081827"/></radialGradient></defs>
        <path d="M` +
    x +
    ' ' +
    y +
    'L' +
    cx +
    ' ' +
    cy +
    ' ' +
    ex +
    ' ' +
    y +
    `" stroke="#7596a47d" stroke-width=".8" fill="none"/>
        <path d="M` +
    cx +
    ' ' +
    y +
    'V' +
    (cy - r) +
    `" stroke="#a3d0d677" stroke-width=".8" stroke-dasharray="2,2"/>
        <circle cx="` +
    cx +
    '" cy="' +
    cy +
    '" r="' +
    r +
    `" fill="url(#gw-planet)" stroke="` +
    color +
    `" stroke-width=".6"/>
        <path d="M` +
    x +
    ' ' +
    y +
    'H' +
    ex +
    `" stroke="#70c9dd"/>
        <path d="M` +
    x +
    ' ' +
    y +
    `m0 -4l4 4 -4 4 -4 -4Z" fill="#efb772"/>
        <path d="M` +
    ex +
    ' ' +
    y +
    `m0 -4l4 4 -4 4 -4 -4Z" fill="#78e9e0"/>
        <path class="gw-pin" data-x="` +
    x +
    '" data-width="' +
    km * k +
    `" d="M-3 1H3L0 6Z" fill="white"/>
      </svg>
      <span>同绕 ` +
    pair.code +
    ' · ' +
    destination +
    '<b>' +
    kilometres(km) +
    '</b><small>最低高度 ' +
    kilometres(clearance) +
    '</small></span></button>' +
    `<div class="gw-orbit-row">` +
    look +
    '<button type="button" data-gw-transfer title="留在本星系，折航到' +
    destination +
    '前方，不通过星门">只到门前</button></div></div>'
  )
}
function paintPair(root, pair, s, f = manifest(s)) {
  const pending = f?.to === pair.to
  const fraction = pending ? Math.min(1, f.at / f.au) : 0
  const pin = root.querySelector('.gw-pin')
  pin.setAttribute(
    'transform',
    'translate(' + (+pin.dataset.x + fraction * pin.dataset.width) + ' 0)',
  )
  const transfer = root.querySelector('[data-gw-transfer]')
  const waiting = needsCharge(s, pair.to)
  transfer.disabled = s.self.action !== 'idle' || waiting
  if (pending)
    transfer.textContent = f.aligning ? '正在校准' : '余 ' + flightDistance(f.left * KM_AU)
  else transfer.textContent = waiting ? '等待电容' : '只到门前'
}

function instrument(site) {
  const { id, other, orbit, line } = site
  const a = stars[id],
    b = stars[other],
    tier = gateType(a, b)
  const report = gateReceipt({
    source: id,
    dest: other,
    exit: orbit,
    entry: gateWay(other, id),
    tier,
    ly: edgeLength(a, b),
  })
  const [p] = report.endpoints
  const axis = linkAxis(id, orbit)
  const ticks = Array.from(
    { length: 41 },
    (_, i) => `<path d="M${i * 5} 17v${i % 10 === 0 ? 9 : i % 2 === 0 ? 5 : 2}" />`,
  ).join('')
  return `<div class="gw-heading">${icon(gateSymbol(tier), 16)}<strong>星门动态</strong><button type="button" class="gw-grace" hidden data-veil="show" aria-haspopup="dialog" aria-controls="shade-panel" title="查看离门隐匿。航行、发起锁定或启用设备后解除。"></button><span>${passages[tier]} · ${gateSite(a, orbit)}</span><button data-gw-look aria-label="观测接收端" title="在天体观测中比较接收门和主星">${icon('optical', 15)}</button><button data-gw-fold aria-label="切换精简星门动态" title="精简或展开" aria-expanded="true">${icon('up', 14)}</button><button data-act="gateWatch" aria-label="关闭星门动态" title="收起 [Alt+G]">${icon('close', 14)}</button></div>
    <button class="gw-axis" data-gw-subject="${site.key}" title="${esc(report.measure)}。门轴指向接收门，方位以北为 0°，向东递增。仰角以星图水平面为零。点击沿门轴观察"><b>${a.name}</b><i>⇄</i><b>${b.name}</b><span>${report.gap.toFixed(5)} 光年</span>${icon('focus', 13)}
      <small class="gw-axis-info">门轴 <b>${formatAxis(axis)}</b><output>沿轴观察</output></small></button>
    <svg class="gw-gauge" viewBox="-9 0 218 48" role="img" aria-label="距星门零至二十公里，以星门为原点">
      <path d="M0 9H200V18H0Z" fill="#83ccff10"/><path d="M0 9H25V18H0Z" fill="#ffc67439"/>
      <g fill="none" stroke="#bdd4ef65"><path d="M0 17H200"/>${ticks}</g>
      <g fill="#8ca9c1" font-size="10" text-anchor="middle"><text x="0" y="38">0</text><text x="25" y="38" fill="#f2be82">${jumpRange}</text><text x="120" y="38" fill="#7ce4de">${reception}</text><text x="201" y="38" text-anchor="end">20 km</text></g>
      <path stroke="#efb875" d="M25 9V26"/><path stroke="#74e4d8" d="M120 9V26"/>
      <g class="gw-blips"></g>
    </svg>
    <div class="gw-range"></div>
    <div class="gw-angles"><button data-gw-angle="arrival" title="侧看玩家舰船 12 km 接收区">${icon('focus', 13)}接收区</button><button type="button" data-gw-angle="berths" aria-pressed="false" title="查看距门 12 km 的来船与最近舰距">来船<em></em></button><button data-gw-angle="liner" title="侧看往返中心港的班轮航道">${icon('ship', 13)}班轮航道</button>${line ? `<button data-gw-path="${line.code}" title="在空间标尺中观察班轮航迹">航迹</button>` : ''}</div>
    ${berthScopeHTML()}
    ${orbitInset(a, orbit, site.pair)}
    ${
      line
        ? `<div class="gw-sailing">
      <button class="gw-timing" data-gw-line="${line.code}" title="按班轮时刻表预报 · 查看本线全程">
        ${icon('tasks', 14)}<span>班轮预报</span><b class="gw-packet"></b><strong></strong>
      </button>
      <button class="gw-follow" data-gw-subject="${shipCode(line)}" title="查看门区内的班轮"></button>
    </div>`
        : ''
    }
    <div class="gw-strip">现场记录<span></span></div>
    <div class="gw-records"></div>
    <button class="gw-near" data-gate-log="${p.system}" data-way="${p.way}" data-anchor="${p.anchor}" title="从星门到${esc(p.name)} · 查看轨道"><span>最近港</span><b>${p.name}</b><strong>${separation(p.au)}</strong>${icon('right', 12)}</button>`
}
function blips(s, gate) {
  let dots = '',
    own = ''
  for (const e of s.entities) {
    if (e.kind !== 'player' && (e.kind !== 'trader' || (!e.id.startsWith('pc') && e.variant !== 3)))
      continue
    const km = range(e, gate),
      x = Math.min(km, 20) * 10
    const tip = `<title>${esc(e.name)} · ${km.toFixed(2)} km</title>`
    if (e.id === s.id) own = `<path d="M${x - 4} 2h8l-4 7Z" fill="white">${tip}</path>`
    else if (km <= 20)
      dots += `<path d="M${x} 9l4 4 -4 4 -4 -4Z" fill="${e.action === 'jump' ? '#ffc782' : '#70e4df'}" stroke="#0b1526">${tip}</path>`
  }
  return dots + own
}
function paint(root, site, s, events) {
  const find = (selector) => root.querySelector('.gw-' + selector)
  const { gate, line } = site
  const grace = arrivalTime(s, s.self)
  const timer = find('grace')
  if (timer.hidden !== !grace) timer.hidden = !grace
  if (grace) {
    const next = '保护 ' + grace + ' s'
    if (timer.textContent !== next) {
      timer.textContent = next
      timer.setAttribute('aria-label', '本舰离门保护剩余' + grace + '秒。航行或启用设备后解除。')
    }
  }
  // The departure grid retains its last local snapshot during a fold.
  // Retire the local ruler before it can report a spurious nearby gate.
  root.classList.toggle('gw-in-flight', s.self?.action === 'cross' || s.self?.action === 'slip')
  if (site.pair && s.self) paintPair(root, site.pair, s)
  find('blips').innerHTML = blips(s, gate)
  const me = s.entities.find((e) => e.id === s.id)
  if (me)
    find('range').innerHTML =
      `<span>▼ 本舰距门</span><b>${range(me, gate).toFixed(2)} km</b><span>◆ 在场舰船</span>`
  if (line) {
    const next = nextGateCall(line, site.id, serverTick(s)),
      here = s.entities.find((e) => e.id === next.ship)
    find('timing').className = 'gw-timing ' + tone(next.arriving)
    find('packet').textContent = line.code + ' ' + side(next.arriving)
    find('timing strong').textContent = secs(next.left)
    const follow = find('follow')
    follow.disabled = !here
    follow.innerHTML = here
      ? `${icon('focus', 13)}${esc(here.name)}<b>${here.action === 'jump' ? '进门' : here.action === 'align' ? '校准' : '出门'} · ${range(here, gate).toFixed(1)} km</b>`
      : '班轮仍在门区外'
  }
  find('strip span').textContent = events.length ? '最近 ' + events.length + ' 次' : '仅本门区'
  const rows = find('records')
  if (rows.latest === events[0] && rows.childElementCount) return
  rows.latest = events[0]
  rows.innerHTML = events.length
    ? events
        .map(
          (q) =>
            q.hidden
              ? `<div class="gw-event inbound gw-echo" data-frame="${q.frame}" data-kind="pilot" title="接收门已启动。信号不含舰船身份、船型或实际落点。"><time>${clock(q.sampled)}</time><b>抵达</b><span>${q.label}</span><strong>未定位</strong></div>`
              : `<div class="gw-event ${tone(q.arriving)}" data-frame="${q.frame}" data-kind="${q.packet ? 'packet' : 'pilot'}" title="${esc(q.label)} · ${side(q.arriving)}时距门 ${q.km.toFixed(2)} km"><time>${clock(q.sampled)}</time><b>${side(q.arriving)}</b><span>${esc(q.label)}</span><strong>${q.km.toFixed(2)} km</strong></div>`,
        )
        .join('')
    : '<p>等待其他舰船通过</p>'
  rows.scrollTop = 0
}

export function gateWatch(s, { select, act, panel, toast, view, audio, send, route }) {
  const root = document.getElementById('gateWatch')
  const berths = berthScope(s, root, view)
  const hud = document.querySelector('.vitals')
  const overview = document.querySelector('#overview')
  const radio = document.querySelector('#radio')
  let layout
  function opening(w, h, at, traffic = false) {
    // Measure the reserved cockpit strips only when the scope is in use.
    if (layout?.w === w && layout.h === h && layout.traffic === traffic && at - layout.at < 0.25)
      return layout
    const watch = root.getBoundingClientRect(),
      side = overview.getBoundingClientRect()
    const base = hud.getBoundingClientRect(),
      chat = radio?.getBoundingClientRect()
    if (traffic) {
      const other = [
        ...document.querySelectorAll(
          'nav,.location,.stats,#equipment,.radar,#launch-window,#itinerary',
        ),
      ].map((q) => q.getBoundingClientRect())
      layout = { w, h, at, traffic, ...receivingWindow(w, h, [watch, side, base, chat, ...other]) }
      return layout
    }
    const portrait = w < 900 && h >= w
    const left = portrait ? 0 : watch.right
    const right = w >= 900 && side.left > w * 0.6 ? side.left : w
    const top = portrait ? watch.bottom : Math.min(h * 0.16, 64)
    const bottom = Math.min(
      base.top > h * 0.5 ? base.top : h * 0.81,
      portrait && chat?.top > h * 0.5 ? chat.top : h,
    )
    const margin = Math.min(18, Math.max(8, 0.013 * h))
    const clear = Math.max(32, Math.min(right - left, bottom - top) * 0.5 - margin)
    const clamp = (q, a, b) => Math.max(a, Math.min(q, b))
    layout = {
      x: clamp(w * (w < 900 ? 0.5 : 0.463), left + margin + clear, right - margin - clear),
      y: clamp(h * 0.5, top + margin + clear, bottom - margin - clear),
      clear,
      traffic,
      w,
      h,
      at,
    }
    return layout
  }
  let lastSound = -10
  let readout,
    lastReading = -1
  function measure(at, radians) {
    if (!readout || root.hidden || at - lastReading < 0.08) return
    lastReading = at
    const d = (radians * 180) / Math.PI
    const label = d < 0.05 ? '已对准' : '偏差 ' + d.toFixed(1) + '°'
    if (readout.textContent !== label) readout.textContent = label
  }
  let site = null,
    events = []
  function clear() {
    berths.close()
    layout = null
    site = null
    readout = null
    events = []
    root.hidden = true
    root.classList.remove('gw-compact')
    root.replaceChildren()
  }
  function render() {
    if (root.hidden || !site) return
    if (!root.childElementCount) {
      root.innerHTML = instrument(site)
      readout = root.querySelector('.gw-axis-info output')
    }
    paint(root, site, s, events.slice(0, logLimit))
    berths.paint(site.gate)
  }
  function observe(prior, next, at) {
    if (
      !prior ||
      prior.sector.id !== next.sector.id ||
      prior.sector.orbit !== next.sector.orbit ||
      prior.frame > next.frame
    ) {
      const visible = !root.hidden
      clear()
      site = linkHere(next)
      if (site) site.pair = pairedOrbit(stars[site.id], site.orbit)
      if (site && visible) root.hidden = false
      return
    }
    if (!site || (!next.pulses?.length && !next.flashes?.length) || s.self?.action === 'cross') return
    const fresh = crossings(prior, next, s.id, at)
    if (fresh.length) {
      if (s.tactical || s.saver || matchMedia('(prefers-reduced-motion: reduce)').matches)
        for (const q of fresh) q.quiet = true
      events = fresh.reverse().concat(events).slice(0, pulseLimit)
      if ((!root.hidden || events[0].hidden) && at - lastSound > 1.18 && at - events[0].at < 0.75) {
        lastSound = at
        audio.cue(events[0].arriving ? 'contactIn' : 'contactOut')
      }
    }
  }
  function toggle() {
    if (!site) {
      if (!s.scene) return
      toast('折航到任意星门后，可在当地接收通行记录', false)
      return act('bay-nearest')
    }
    root.hidden = !root.hidden
    if (root.hidden) berths.close()
    render()
  }
  root.addEventListener('click', (ev) => {
    const d = ev.target.closest('button')?.dataset
    if (!d || !site || root.hidden) return
    if (
      berths.click(d, site, () => {
        layout = null
        s.finder.close()
        select(site.key)
        const close = berths.focus(),
          span = berths.ruler()
        view.focus(site.key, {
          mode: 'berths',
          yaw: span
            ? Math.atan2(-span.y, span.x)
            : Math.atan2(site.gate.x, site.gate.y) + (close ? 0.78 : 0),
          pitch: close && !span ? 0.22 : 0,
        })
      })
    )
      return
    if (d.gwPrimary != null) return s.watch.look('b' + (stars[site.id].ways[site.orbit][2] + 4))
    if (d.gwChart != null)
      return panel.open('map', {
        tab: 'orbits',
        system: site.id,
        anchor: site.pair ? site.orbit : stars[site.id].ways[site.orbit][2] + 4,
        way: site.pair?.to ?? site.orbit,
        sheet: 'gates',
      })
    if (d.gwTransfer != null && site.pair && s.self.action === 'idle')
      return travelTo(s, send, route, toast, site.pair.to)
    if (d.gwLook != null) return s.scope.receiver(site.id, site.orbit, site.other)
    if (d.gwFold != null) {
      const compact = root.classList.toggle('gw-compact')
      root.querySelector('[data-gw-fold]').setAttribute('aria-expanded', String(!compact))
      return
    }
    if (d.gwPath) return s.soundings.trace(d.gwPath)
    if (d.gwAngle && view.available) {
      s.finder.close()
      select(site.key)
      view.focus(site.key, watchAxis(site, d.gwAngle === 'liner'))
      return
    }
    if (d.gwLine) return panel.open('cargo', { tab: 'packets', line: d.gwLine })
    if (d.gwSubject && s.entities.some((e) => e.id === d.gwSubject)) {
      select(d.gwSubject)
      if (!s.tactical && d.gwSubject === site.key) {
        s.finder.close()
        view.focus(site.key, { mode: 'mouth', x: 0, z: 0 })
      } else if (!s.tactical) act('focusTarget')
    }
  })
  function quiet() {
    for (const q of events) q.quiet = true
  }
  return {
    clear,
    observe,
    render,
    toggle,
    measure,
    berths,
    opening,
    pulse(f) {
      if (
        !root.hidden &&
        site?.pair &&
        site.id === f.a.id &&
        site.orbit === f.from &&
        site.pair.to === f.to
      )
        paintPair(root, site.pair, s, f)
    },
    events: () => events,
    quiet,
    open: () => !root.hidden,
  }
}
