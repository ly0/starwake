import { coolingBerth, portWarning } from './berthwatch.js'
// A single tug appointment. A source, launch ticket and destination must
// all match before asking the server to move the ship. Rendering and camera
// changes never imply agreement to jump, dock, or take another leg.
import {
  stars,
  gateDest,
  gateType,
  gateWay,
  gateSite,
  passages,
  groups,
  stationName,
  bodyCode,
  edgeLength,
} from './galaxy.js'
import { leg, separation, orbitOf, needsCharge, foldCost } from './astrometry.js'
import { gateSpanLY } from './lightyear.js'
import { stripChoices } from './flightstrip.js'
import { escapeHTML as esc, gateSymbol, icon } from './icons.js'
import { portrait } from './ui.js'
import { courseFrame } from './course.js'
import { chartLayer, needle } from './transect.js'
import { range3 } from './spatial.js'
import { isLaunch } from './vessels.js'

const hubAt = (a, w) => !!a?.ways?.[w] && (!!a.ways[w][5] || gateDest(a, w) != null)
const sep = (v) => (v < 1 ? Math.round(v * 1000) + ' m' : v.toFixed(v < 10 ? 2 : 1) + ' km')
const seconds = (n) => (n / 5).toFixed(1) + ' s'
const station = (a, i) =>
  stationName(a.id, i)
    .split(' · ')
    .at(-1)
    .replace(/空间站$/, '')
function portOf(a, i) {
  const other = stars[gateDest(a, i)]
  const code = other ? gateSite(a, i) : bodyCode(a.ways[i])
  const glyph = other ? gateSymbol(gateType(a, other)) : 'station'
  const name = other ? other.name.replace(/星系$/, '') + '门' : station(a, i)
  return { name, code, other, glyph, full: code + ' ' + name }
}
function heading(s, detail) {
  const profile = s.catalog.agents[0]
  return `<div class="lt-title">${icon('fleet', 16)} <b>雁灯领航</b><small>${esc(detail)}</small><button data-lt="close" title="收起通讯 [Esc]" aria-label="收起通讯">${icon('close', 15)}</button></div>
 <div class="lt-person">${portrait(profile.portrait, profile.name)}
 <div><b>${esc(profile.name)}</b><em>${esc(profile.role)}</em><i aria-hidden="true"></i><p data-lt-text></p></div></div>`
}
function choice(a, d, selected) {
  const place = portOf(a, d.other)
  return `<button type="button" data-lt="choose" data-way="${d.other}" aria-pressed="${d.other === selected}" title="${esc(place.full)} · ${separation(d.au)}">
 ${icon(place.glyph, 16)}<b>${esc(place.name)}</b><span>${esc(place.code)}</span><strong>${separation(d.au)}</strong>${icon('right', 12)}</button>`
}
function rows(a, all, lane, selected) {
  return `<div class="lt-choices"><div class="lt-tabs" role="group" aria-label="领航目的地类别">${[
    ['gates', '星门'],
    ['ports', '空间站'],
  ]
    .map(
      ([key, label]) =>
        `<button data-lt="${key}" aria-pressed="${lane === key}">${label} <b>${all[key].length}</b></button>`,
    )
    .join('')}<small>从近到远</small></div>
 <div class="lt-list">${all[lane].map((d) => choice(a, d, selected)).join('')}</div></div>`
}
function bridge(a, way) {
  const here = portOf(a, way),
    outer = here.other
  if (!outer) return ''
  const paired = gateWay(outer.id, a.id)
  const fly = gateSpanLY(a.id, way, outer.id, paired)
  const kind = passages[gateType(a, outer)]
  return `<div class="lt-link">
 <div>${icon(here.glyph, 16)}<b>${esc(a.name)} ${here.code}</b><i>${kind}</i><b>${esc(outer.name)} ${gateSite(outer, paired)}</b></div>
 <div><span>门心间距</span><b>${fly.toFixed(6)} 光年</b></div>
 <div><span>两颗主星</span><b>${edgeLength(a, outer).toFixed(6)} 光年</b></div>
 <div><span>${esc(groups[outer.group].name)} · ${esc(outer.name)}</span><b class="${outer.security < 0.5 ? 'lt-risk' : ''}">${outer.security < 0.5 ? '低安 · ' : ''}安全等级 ${outer.security.toFixed(1)}</b></div>
 </div>`
}
function sketch(canvas, id, from, to) {
  const frame = courseFrame(stars[id], from, to)
  if (!frame) return
  function draw() {
    if (!canvas.isConnected || !canvas.clientWidth || !canvas.clientHeight) return
    const layer = chartLayer(
      frame,
      canvas.clientWidth,
      canvas.clientHeight,
      2,
      false,
      () => requestAnimationFrame(draw),
      true,
    )
    canvas.width = layer.chart.width
    canvas.height = layer.chart.height
    needle(canvas.getContext('2d'), layer, 0)
  }
  draw()
}
const action = (op, name, glyph = 'send', primary = false) =>
  `<button type="button" class="${primary ? 'lt-commit' : ''}" data-lt="${op}">${icon(glyph, 15)}<span>${name}</span></button>`
function closeIn(s, hub) {
  return !!s.self.docked || !!(hub && s.me && range3(s.me, hub) <= 14.01)
}
function clearance(s, hub, d) {
  const m = s.self
  if (s.brief?.trial) return '请先结束计时航程'
  if (!s.me || !hub) return '等待航区数据'
  if (m.docked && coolingBerth(s)) return portWarning(s)
  if (m.docked && s.brief?.career?.transferUntil > s.now()) return '切换载具中'
  if (!m.docked && m.action !== 'idle') return '请先停船'
  if (!closeIn(s, hub)) return '距设施 14 km 内可呼叫'
  if (needsCharge(s, d.other)) return '等待电容恢复至 ' + foldCost(s, d.other)
  return ''
}

export function pilotage(s, { send, act, view, select, route, toast }) {
  const root = document.querySelector('#launch-window')
  const button = document.querySelector('#call-launch')
  const query = (sel) => root.querySelector(sel)
  let key = '',
    ticket = '',
    expanded = false,
    hiddenByPilot = false,
    selection = null,
    lastPhase = '',
    lastGrid = ''
  let film = false,
    follow = view.available && !matchMedia('(prefers-reduced-motion: reduce)').matches
  function close(manual = false) {
    expanded = false
    if (manual) hiddenByPilot = true
    root.hidden = true
    button.setAttribute('aria-expanded', 'false')
    key = ''
  }
  function home() {
    if (!s.features?.pilotage || !s.scene || !s.self || !s.catalog) return null
    const a = stars[s.scene.sector.id],
      way = orbitOf(s)
    return hubAt(a, way)
      ? {
          a,
          way,
          all: stripChoices(a.id, way),
          here: portOf(a, way),
          hub: s.scene.entities.find((x) => x.kind === 'gate' || x.kind === 'station'),
        }
      : null
  }
  function choose(h, way) {
    const lane = h.all.gates.some((q) => q.other === way)
      ? 'gates'
      : h.all.ports.some((q) => q.other === way)
        ? 'ports'
        : h.all.first
    const d = h.all[lane].find((q) => q.other === way) ?? h.all[lane][0]
    selection = { origin: h.all.key, lane, way: d.other }
  }
  function toggle(prefer) {
    if (!s.features?.pilotage) return toast('本服暂未开放领航艇接引', false)
    if (expanded && prefer == null && !document.body.classList.contains('cinema')) {
      close(true)
      return
    }
    const h = home()
    if (!h) return toast('领航艇只在空间站和星门附近接引', false)
    if (s.self.action === 'cross') return toast('领航艇已同行，抵达后再联络', false)
    if (document.body.classList.contains('cinema')) act('hide')
    hiddenByPilot = false
    expanded = true
    choose(h, prefer)
    show()
  }
  function leaveFilm() {
    if (film && view.reel?.active() && document.body.classList.contains('cinema')) act('hide')
    film = false
  }
  function notify(q) {
    if (film && (!view.reel?.active() || !document.body.classList.contains('cinema'))) {
      // Keep a manual return to the cockpit for subsequent approaches.
      film = follow = false
      key = ''
    }
    const phase = q?.phase || ''
    const state = phase === 'lead' && !q.ticks ? 'ready' : phase
    if (lastPhase === state) return
    const was = lastPhase
    lastPhase = state
    if (
      ['rally', 'jump', 'dock'].includes(state) &&
      follow &&
      view.available &&
      !document.body.classList.contains('cinema')
    ) {
      act('flightStrip')
      act('reel')
      film = !!view.reel?.active()
    }
    if (film && state === 'entry') {
      // Keep the receiving ring onscreen through the flash, then return
      // the controls. Nothing in this callback can command a ship.
      const id = q.boat
      setTimeout(() => {
        const a = s.self?.pilotage
        if (a?.boat === id && a.phase === 'entry') {
          leaveFilm()
          key = ''
          show()
        }
      }, 2100)
    } else if (film && (state === 'ready' || !phase)) leaveFilm()
    if (!phase) {
      if (was) close()
      hiddenByPilot = false
      selection = null
    } else if (state === 'cross') close()
    else if (!hiddenByPilot) expanded = true
  }
  function sync() {
    const h = home()
    button.hidden = !h
    if (!h) {
      if (!s.self?.pilotage) notify(null)
      close()
      return
    }
    const receipt = s.self.pilotage
    if (h.all.key !== lastGrid) {
      if (lastGrid && !receipt) close()
      lastGrid = h.all.key
      selection = null
    }
    notify(receipt)
    button.classList.toggle('lt-on', !!receipt)
    const text = receipt ? '同行' : '领航'
    if (button.lastChild.textContent !== text) button.lastChild.textContent = text
    if (expanded) show()
  }
  function set(sel, str) {
    const el = query(sel)
    if (el && el.textContent !== str) el.textContent = str
  }
  function place() {
    if (root.hidden) return
    const width = innerWidth,
      height = innerHeight
    const loc = button.closest('.location').getBoundingClientRect()
    const left = Math.min(Math.max(6, loc.left), Math.max(6, width - root.offsetWidth - 6))
    const top = height < 535 ? 6 : Math.max(6, Math.min(height - 374, loc.bottom + 9))
    root.style.left = left + 'px'
    root.style.top = top + 'px'
    root.style.maxHeight = height - top - 8 + 'px'
  }
  function fill(html, stamp, h, plan) {
    if (stamp === key) return false
    key = stamp
    const before = query('.lt-list')?.scrollTop
    root.innerHTML = html
    root.hidden = false
    button.setAttribute('aria-expanded', 'true')
    place()
    if (plan) {
      const chosen = query('[data-lt=choose][aria-pressed=true]'),
        list = query('.lt-list')
      if (list && chosen) {
        list.scrollTop = before || 0
        const y = chosen.offsetTop
        if (y < list.scrollTop || y + chosen.offsetHeight > list.scrollTop + list.clientHeight)
          list.scrollTop = Math.max(0, y - (list.clientHeight - chosen.offsetHeight) * 0.5)
      }
      sketch(query('canvas'), h.a.id, h.way, selection.way)
    }
    return true
  }
  function offer(h, q, stamp) {
    const { a, way, here, hub, all } = h
    if (!selection || selection.origin !== all.key) choose(h)
    const { lane, way: target } = selection
    const d = all[lane].find((v) => v.other === target)
    const goal = portOf(a, target)
    const denial = clearance(s, hub, d)
    const km = separation(d.au)
    const cost = target === 0 ? '无消耗' : foldCost(s, target) + ' 电容'
    const elapsed = leg(a.id, way, target, s.self.class).time - 2.6
    const launch = s.self.docked ? '离港并跟飞' : q ? '继续跟飞' : '呼叫并跟飞'
    const title = q?.phase === 'entry' ? '对侧接收' : q ? '重新选点' : here.full
    stamp += '/' + target + '/' + denial + '/' + s.self.docked
    const wait =
      denial === '请先停船' && !['cross', 'slip'].includes(s.self.action) && !s.fleet?.wing
    const line = denial
      ? denial === '距设施 14 km 内可呼叫'
        ? action('near', here.other ? '接近星门' : '接近空间站', 'send', true)
        : wait
          ? action('stop', '停止当前操作', 'stop', true)
          : `<button class="lt-commit" disabled>${denial}</button>`
      : action('go', launch, 'fleet', true)
    if (
      fill(
        heading(s, title) +
          `
   <div class="lt-course">
    <div class="lt-name"><span>${esc(here.full)}</span>${icon('right', 13)}<strong>${esc(goal.full)}</strong></div>
    <canvas aria-label="轨道剖面"></canvas>
    <div class="lt-data"><b>${km}</b><i>折航 ${elapsed.toFixed(1)} s</i><span>${cost}</span></div>
   </div>
   ${rows(a, all, lane, target)}
   <div class="lt-foot">
    <div class="lt-footnote">${s.self.docked ? '确认后离港' : q?.phase === 'entry' ? '出发解除离门保护' : '确认后接替导航'} · ${goal.other ? '过门' : '停靠'}需另行确认</div>
    <div>${view.available ? `<label><input type="checkbox" data-lt="film" ${follow ? 'checked' : ''}>跟拍</label>` : ''}${q ? action('release', '结束', 'stop') : ''}${line}</div>
   </div>`,
        stamp,
        h,
        true,
      )
    ) {
      ticket = stamp
    }
    const shield =
      q?.phase === 'entry' ? `已抵达${a.name}。距接收门 ${sep(range3(s.me, hub))}。` : ''
    const quote =
      (denial === '距设施 14 km 内可呼叫' ? '先接近到 14 km 内，停船后呼叫。' : '') +
      shield +
      (goal.other
        ? `去${goal.name}要飞 ${km}，我会在门外等你确认。`
        : `跟我飞到${goal.name}。退出折航时，离停靠信标还有 7.8 km。`)
    set('[data-lt-text]', quote)
  }

  function show() {
    if (!expanded) return
    const h = home()
    if (!h) return close()
    const { a, here, hub } = h
    const q = s.self.pilotage
    const ready = q?.phase === 'lead' && !q.ticks
    const stamp = [h.all.key, q?.boat || '', q?.phase || '', ready].join('/')
    if (!q || q.phase === 'entry' || (ready && selection?.redirect)) return offer(h, q, stamp)
    if (q.phase === 'cross') return close()
    if (!hub || !s.me) return
    const boat = s.scene.entities.find((x) => isLaunch(x) && x.id === q.boat)
    const gate = !!here.other
    const title = ready
      ? '等待确认'
      : { rally: '会合中', lead: '先导进场', dock: '正在靠泊', jump: '进门中' }[q.phase]
    const ref = portOf(a, q.phase === 'rally' ? q.to : h.way)
    const metric = range3(s.me, hub)
    const service = gate ? '星门' : '停靠信标'
    const km = q.phase === 'rally' ? separation(leg(a.id, h.way, q.to).au) : sep(metric)
    const final = ready
      ? gate
        ? action('jump', '接近并过门', 'gate', true)
        : action('dock', '接近并停靠', 'dock', true)
      : action('release', '停止领航', 'stop')
    const detail = gate
      ? bridge(a, h.way)
      : `<div class="lt-pier">${icon('dock', 16)}${esc(stationName(a.id, h.way))}<i>停靠范围 1 km</i></div>`
    const actions =
      (ready ? action('release', '结束', 'stop') + action('change', '改道', 'orbit') : '') + final
    fill(
      heading(s, title) +
        `
     <div class="lt-live"><span>${icon(ref.glyph, 18)}<b>${esc(ref.full)}</b></span><strong data-lt-km></strong></div>
     <div class="lt-pair"><i>${icon('ship', 16)} <span data-lt-me></span></i><i>${icon('fleet', 16)} <span data-lt-npc></span></i></div>
     ${ready ? detail : ''}
     <div class="lt-foot"><div>${boat ? action('eye', '跟拍', 'focus') : ''}${actions}</div></div>`,
      stamp + String(!!boat),
      h,
      false,
    )
    set('[data-lt-km]', km)
    const meet = q.phase === 'rally'
    set('[data-lt-me]', meet ? '出发倒计时 ' + seconds(q.ticks) : '本舰 ' + sep(metric))
    set(
      '[data-lt-npc]',
      boat ? (meet ? '艇距 ' : '领航艇 ') + sep(range3(boat, meet ? s.me : hub)) : '正在接收信号',
    )
    const speech = meet
      ? '正在接近你的舰船。两舰完成定向后出发，按空格可以停船。'
      : ready
        ? gate
          ? `已到${here.name}。确认后接近至 2.5 km，穿过门环前往${here.other.name}。`
          : '我在停靠区外等你。进站后就能在这里换装或提货了。'
        : q.phase === 'lead'
          ? `请保持船位。我先到${service}旁边，稍后再带你接近。`
          : q.phase === 'jump'
            ? '正在靠近门环。通过后会出现在对侧门外 12 km。'
            : '已获得靠泊许可，距信标 1 km 时进站。'
    set('[data-lt-text]', speech)
  }
  function sendOrder(h, mode, value = 0) {
    const q = s.self.pilotage
    route.interrupt()
    send('pilotage', { origin: h.a.id + 1, item: h.way, mode, value, target: q?.boat || '' })
  }
  function handle(ev) {
    const el = ev.target.closest('[data-lt]')
    if (!el || el.disabled || !root.contains(el)) return
    const cmd = el.dataset.lt,
      q = s.self.pilotage,
      h = home()
    if (!h || h.all.key !== lastGrid) return close()
    if (cmd === 'close') {
      close(true)
      button.focus({ preventScroll: true })
      return
    }
    if (cmd === 'film') {
      follow = el.checked
      return
    }
    if (cmd === 'stop') return act('stop')
    if (cmd === 'eye') {
      if (q && s.entities.some((x) => x.id === q.boat)) {
        select(q.boat)
        act('focusTarget')
      }
      return
    }
    if (cmd === 'near' && !q && h.hub && s.self.action === 'idle') {
      select(h.hub.id)
      act('approach')
      return
    }
    if (cmd === 'release' && q) return sendOrder(h, 'release')
    if (cmd === 'dock' && q?.phase === 'lead' && !q.ticks && !h.here.other)
      return sendOrder(h, 'dock', h.way)
    if (cmd === 'jump' && q?.phase === 'lead' && !q.ticks && h.here.other)
      return sendOrder(h, 'jump', h.here.other.id)
    if (cmd === 'go') {
      if (!selection || selection.origin !== h.all.key || key !== ticket) return
      const d = h.all[selection.lane].find((d) => d.other === selection.way)
      if (!d || clearance(s, h.hub, d)) return show()
      selection.redirect = false
      sendOrder(h, s.self.docked ? 'undock' : 'launch', d.other)
      return
    }
    if (cmd === 'choose') choose(h, Number(el.dataset.way))
    else if (cmd === 'change') choose(h)
    else if (cmd === 'ports' || cmd === 'gates') choose(h, h.all[cmd][0]?.other)
    else return
    if (q?.phase === 'lead') selection.redirect = true
    show()
  }
  root.addEventListener('click', handle)
  button.addEventListener('click', () => toggle())
  addEventListener('resize', () => {
    if (!expanded) return
    place()
    const h = home(),
      canvas = query('canvas')
    if (h && canvas && selection) sketch(canvas, h.a.id, h.way, selection.way)
  })
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (expanded && !s.self?.pilotage && !root.contains(e.target) && !button.contains(e.target))
        close(true)
    },
    true,
  )
  return {
    toggle,
    sync,
    close,
    escape: () => {
      if (!expanded || document.body.classList.contains('cinema')) return false
      close(true)
      return true
    },
  }
}
