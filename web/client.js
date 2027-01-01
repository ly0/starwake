import { coolingBerth, portWarning } from './berthwatch.js'
import { gunPost } from './gunpost.js'
import {dropStrip} from './dropstrip.js'
import { probeStrip } from './probes.js'
import { fieldStrip } from './fieldguard.js'
import { netPanel, diverted } from './interdiction.js'
import { flightControl } from './flightcontrol.js'
import { stationIssue, stationNote, stationBrief, canMeasurePort } from './stationpass.js'
import { capsuleActions, podFlight, transferStatus } from './lifepod.js'
import { pilotingPod } from './capspec.js'
import { portActivity, portSignal, portWorker } from './harborcraft.js'
import { readEntry, resetPort } from './portarrival.js'
import { receivePassage } from './portticket.js'
import { editionWatcher } from './edition.js'
import { battleDesk } from './battle.js'
import { casualtyDesk } from './casualties.js'
import { condition, layerSummary } from './plating.js'
import { berthDistance, shelter, shoreIndicator } from './tether.js'
import { publicMode, privateMode } from './capitalstate.js'
import { damageDesk } from './damagecontrol.js'
import { npcHull } from './shipkeys.js'
import { interference } from './riftbridge.js'
import { targetTag } from './sortietags.js'
import { orderInSpace, operationPulse } from './operationflight.js'
import { operationLayout, sectorCaution } from './missionrail.js'
import { scanFraction } from './scanclock.js'
import { siloDecision } from './silo.js'
import { claimIndicator, claimCourse } from './claimline.js'
import { combatSubject } from './contactcard.js'
import { combatLinks } from './crosslight.js'
import { fieldMenu } from './fieldmenu.js'
import { receiverStrip } from './receiverstrip.js'
import { oreCaption } from './moonore.js'
import { personalLabel } from './relations.js'
import { paintShading } from './watchcells.js'
import { lawDesk } from './lawdesk.js'
import {
  localStatus,
  paintWarrant,
  warrant,
  receiveNotices,
  attentionText,
  mineralRisk,
  patrolOn,
} from './mandate.js'
import { updateDOM } from './controls.js'
import * as charter from './charterdesk.js'
import { ruinNumber } from './berthspec.js'
import { showFrequency } from './radioboard.js'
import { focalPoint, nearVerb, jobFor, watchField, ticketOf } from './deepguide.js'
import { practicing, clinicDesk } from './clinicdesk.js'
import { citadel, dockIssue, dockLabel, installBerthMenu, warpIssue, measurable } from './citadel.js'
import {
  startAdmission,
  entryToken,
  occupiedPilot,
  admission,
  isCreating,
  activeSeat,
  admitted,
  admissionError,
  handleBirth,
  rememberPilot,
  enrollment,
} from './origins.js'
import { enterSea, seaAtlas, isolated, night, reachClass, reachKind, realmOf } from './reach.js'
import { quickCircuit, activeCore } from './resonators.js'
import { incomingFire } from './underfire.js'
import { missionGuns } from './designation.js'
import { isGateway, companionWay } from './orbitaddress.js'
import { encounter } from './relative.js'
import { trackedVessel, velocitySample } from './passcourse.js'
import { lensDesk } from './lensdesk.js'
import { rescueDesk } from './rescue.js'
import { airwaves } from './airwaves.js'
import { keelPanel } from './keelpanel.js'
import { passingDesk } from './passing.js'
import { assayDesk } from './assay.js'
import { workStrip, syncStrip, oreLink } from './orestrip.js'
import { castoffBar, syncCastoff } from './castoff.js'
import { berthBar, syncBerth } from './berthbar.js'
import { wakeSpeed } from './waketrack.js'
import { commandRose } from './commandrose.js'
import { gateReadout, serverBounds, ruinOrder, slipBlock, slipSpan } from './flightbounds.js'
import { liftDesk } from './liftdesk.js'
import { stowage } from './stowage.js'
import { quayDesk } from './quaydesk.js'
import { pilotage } from './pilotage.js'
import { foldWatch } from './foldwatch.js'
import { lightDesk } from './lightdesk.js'
import { nearbyRaid, waveSound } from './riftwatch.js'
import { flyHome } from './claimband.js'
import { turnOut } from './pulsecourse.js'
import { throttle, motionLabel, steeringLabel } from './throttle.js'
import { topSpeed, rangeLabel } from './propulsion.js'
import { coasting } from './airplot.js'
import { holdAt, standbyBanner, standbyData, standbySeconds, updateStandby, wingNote } from './standby.js'
import { wingInvite, wingStatus } from './wing.js'
import { wingShapes } from './wingpatterns.js'
import { meetingReady, meetingEvent } from './meeting.js'
import { fieldPick, fieldAt, oreDetail } from './minerals.js'
import { onMark } from './mooring.js'
import { longwave } from './longwave.js'
import { localDesk } from './localdesk.js'
import { sideName } from './approachplan.js'
import { soundings } from './sounding.js'
import { flightSection } from './elevation.js'
import { flightCommand, range3 } from './spatial.js'
import { stripCommand, turnStrip } from './flightstrip.js'
import { stars, regions, inDeep, gateKey, gateDest } from './galaxy.js'
import { gateWatch } from './gatewatch.js'
import { chatText } from './drawinglink.js'
import { fittedControls, reading as readRack } from './fitcontrols.js'
import { rackMeter } from './rackmeter.js'
import { key as outfitKey } from './outfit.js'
import { unpack as slotDrawing } from './fitdata.js'
import { decode as inspectDrawing } from './drawings.js'
import { gateReceipt, passageRow } from './gatebook.js'
import { passageCue } from './passagecue.js'
import { shipView } from './shipview.js'
import { finalRange } from './finalrange.js'
import { receivingSite, landingSite } from './receiver.js'
import { flightInstruments, approachText, manifest, coursePercent } from './passage.js'
import { watchlist } from './watchgrid.js'
import { paintReadings } from './watchcells.js'
import { overviewSections } from './scopes.js'
import { skyMenu } from './skymenu.js'
import { vicinity } from './vicinity.js'
import { wayGlass } from './wayglass.js'
import { driveCheck } from './drivecheck.js'
import { trialDesk } from './trialdesk.js'
import { systemDirectory } from './directory.js'
import { activity, arrivalPlan, arrivalRange, bearingName, orbitOf, population, nearest, travelTo, underway } from './astrometry.js'
import { registerPaints } from './enamel.js'
import { congratulations } from './honors.js'
import { directive } from './convoy.js'
import { recordID, vesselID, vesselInfo } from './vessels.js'
import { sceneDecoder } from './stream.js'
import { contactLink, linkTag } from './linkcard.js'
import { nearestGate } from './pier.js'
import { deck } from './deck.js'
import { lineAxis, lineState } from './racepath.js'
import { runAction } from './regatta.js'
import { datalink } from './datalink.js'
import { pressSignal } from './pressdata.js'
import {
  capacity,
  device,
  cargo,
  cargoIcon,
  contactStyle,
  bracketName,
  paintContactIcon,
  writeReading,
  slipAnchor,
  enemies,
  arrivalTime,
  hasTarget,
  syncTimes,
} from './ui.js'
import { ingest } from './plasma.js'
import { installWindows } from './windows.js'
import { fleetAid } from './aidwatch.js'
import { fleetCalls } from './fleetcalls.js'
import { takeMuster, canRecruit } from './muster.js'
import { contactFilter } from './overviewfilters.js'
import { overviewDesk } from './overviewdesk.js'
import { createAudio } from './score.js'
import { targeting } from './targeting.js'
import { autopilot } from './helm.js'
import { icon, kinds, actions, escapeHTML as esc, dist, num } from './icons.js'
import { finder } from './finder.js'
import { bodyMenu } from './bodymenu.js'
import { skywatch, courseReadout } from './skywatch.js'
import { exteriorView } from './vista.js'
import { observatory } from './observatory.js'
import { planetDesk } from './planetdesk.js'
import { landingDesk } from './landingdesk.js'
import { getPreload } from './flightcards.js'
import { flightRecorder } from './flightrecord.js'
import { dutyRoom } from './dutyroom.js'
import { startScene } from './scene.js'
import { panels, panelDirectory } from './panels.js'
import { panSearch } from './pansearch.js'

const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const set = (q, t) => {
  const el = $(q)
  if (el && el.textContent !== String(t)) el.textContent = t
}
const html = (q, t, owner) => {
  const el = $(q)
  if (el && (el._source !== t || el._owner !== owner)) {
    el.innerHTML = t
    el._source = t
    el._owner = owner
  }
}
// A shared patrol link is a read-only bookmark into the normal desktop.
 // Wait for authentication, ship and board data. Never initiate a flight.
let patrolBookmark = !practicing && new URLSearchParams(location.search).get('pve') === 'patrol'
const tiers = 'I II III IV V VI VII VIII IX X'.split(' ')
if (!practicing && new URLSearchParams(location.search).get('guest') === '1') {
  sessionStorage.swGuest = ''
  history.replaceState(null, '', location.pathname)
}
const state = {
  id: '',
  name: '',
  scene: null,
  entities: [],
  me: null,
  self: null,
  selected: '',
  fleet: { code: '', members: [] },
  channel: 'chat',
  online: 0,
  catalog: null,
  brief: null,
  social: null,
  exchange: null,
  atlas: null,
  filter: 'all',
  asc: true,
  roseDelay: ['0', '180', '320', '520', '750'].includes(localStorage.swRoseDelay)
    ? +localStorage.swRoseDelay
    : 320,
  orbit: Math.max(1, Math.min(24, Number(localStorage.swOrbit) || 5)),
  hold: Math.max(1, Math.min(24, Number(localStorage.swHold) || 8)),
  slipRange:
    Number.isInteger(+localStorage.swSlipRange) &&
    +localStorage.swSlipRange >= 2 &&
    +localStorage.swSlipRange <= 100
      ? +localStorage.swSlipRange
      : 0,
  sound: localStorage.swSound !== 'off',
  anchorView: localStorage.swAnchorView === 'true',
  trueSky: localStorage.swSkyScale === 'true',
  saver: localStorage.swSaver === 'true',
  crisp: localStorage.swSupersample === 'true' && localStorage.swSaver !== 'true',
  flightDust: localStorage.swFlightDust !== 'false',
  landPreload: getPreload(),
  portFilm: localStorage.swPortFilm !== 'false',
  minimal: localStorage.swMinimal === 'true',
  target() {
    return this.entities.find((e) => e.id === this.selected)
  },
}
const s = state
// Training seats retain their bootstrap and asset list until they exit.
// Load optional flight panels and their styles from the same revision.
for (const href of ['missionrail.css', 'rackmeter.css', 'contactcard.css', 'crosslight.css', 'fieldmenu.css']) {
  const sheet = document.createElement('link')
  sheet.rel = 'stylesheet'
  sheet.href = href
  document.head.append(sheet)
}
const battle = battleDesk(s)
s.skySensor = shipView(s)
const catalog = fetch('/catalog.json')
  .then((r) => {
    if (!r.ok) throw Error('航行资料缺失')
    return r.json()
  })
  .then((d) => {
    registerPaints(d)
    return (s.catalog = d)
  })
const checkEdition = editionWatcher(s, toast)
let socket,
  authenticated = false,
  userClosed = false,
  retry = 0,
  retrySeat = '',
  blocked = false
const audio = createAudio()
s.levels = audio.levels
s.soundtrack = audio.soundtrack
s.breakSound = (sample) => audio.cue('rupture', sample)
s.fieldSound = (sample) => audio.cue('barrage', sample)
const channels = { chat: [], log: [], team: [], union: [], coalition: [] }
const mods = [
  ['attack', '攻击', '自动接近至当前主回路射程'],
  ['mine', '采矿', '定位远处的矿带，或接近本地矿脉并持续采集'],
  ['boost', '加速', '推进器增压 6 秒，消耗 30 能量'],
  ['repair', '维修', '恢复 35 舰体与 20 护盾，消耗 40 能量'],
  ['dock', '停靠', '自动返回空间站并完成整备'],
  ['scanPulse', '探测', '发射探针，消耗 18 点电容'],
]
const objectives = {
  星砂采集: '开采星砂矿',
  肃清掠袭者: '击败掠袭者',
  穿越星门: '折航至星门，过门抵达相邻星系',
  星港供货: '出售星砂矿给空间站',
}
function install() {
  $$('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
  updateSound()
  const circle = (r, opts) => '<circle cx="80" cy="80" r="' + r + '" fill="none" ' + opts + '/>'
  let svg =
    circle(76, 'stroke="#79afce52"') +
    circle(66, 'stroke="#50819760" stroke-width="6" stroke-dasharray="326 120" transform="rotate(129 80 80)"')
  svg += circle(
    66,
    'stroke="#72e8ff" stroke-width="5" stroke-dasharray="0 420" id="arc" transform="rotate(129 80 80)"',
  )
  // Concentric arcs show live reserves, even when the speed scale is
  // replaced with progress during a slip. The innermost band is the capacitor.
  for (const [key, r, tint] of [
    ['shield', 59, '#85e0fc'],
    ['armor', 54, '#e4eaf4'],
    ['hull', 49, '#ff9469'],
    ['energy', 43, '#f9bc60'],
  ]) {
    const total = Math.PI * 2 * r * 0.724
    const silhouette = 'transform="rotate(140 80 80)" stroke-width="' + (key === 'energy' ? 5.2 : 3.4) + '"'
    svg += circle(r, silhouette + ' stroke="#32424e" stroke-dasharray="' + total + ' 500"')
    svg += circle(r, silhouette + ' stroke="' + tint + '" id="ring-' + key + '" data-length="' + total + '"')
  }
  for (let i = 0; i <= 35; i++) {
    svg +=
      '<path d="M80 34v6" stroke="#101925" stroke-width="1.6" transform="rotate(' +
      (230 + (i * 260) / 35) +
      ' 80 80)"/>'
  }
  for (let i = 0; i <= 60; i++) {
    const a = 130 + (i * 280) / 60
    svg +=
      '<path d="M80 6v' +
      (i % 5 === 0 ? 7 : 3) +
      '" stroke="' +
      (i % 5 === 0 ? '#c9ecff' : '#6ea3b8') +
      '" stroke-width="' +
      (i % 5 === 0 ? 1.6 : 0.8) +
      '" transform="rotate(' +
      (a + 90) +
      ' 80 80)"/>'
  }
  svg +=
    '<path d="M76 0h8l-4 6Z M76 158h8l-4-6Z" fill="#79eaff"/><path d="M73 53l7-5 7 5-7-2Z" fill="#91eafa"/>'
  $('#gauge').innerHTML = svg
  // Keep each desktop panel's folded state across phone rotations or
  // split-screen resizing. Never open an overlay over the narrow HUD.
  const wide = matchMedia('(min-width: 900px)')
  let states = [false, false, false]
  const parts = ['List', 'Chat', 'Mission']
  function size() {
    tacticalReturn = null
    if (!wide.matches) states = parts.map((k) => tray(k).classList.contains('collapsed'))
    // Keep a manually opened guide visible across a rotation. Normal
    // objective, list and chat drawers retain the compact behaviour.
    parts.forEach((k, i) => fold(k, wide.matches || (k === 'Mission' && s.air?.active()) ? states[i] : true))
    placeReadouts()
  }
  if (!wide.matches) size()
  wide.addEventListener('change', size)
}
// Keep status text in flow when the narrow overview fills the screen.
// Reuse the live region so messages, countdowns and stop controls survive
// a tray toggle or rotation. A docked, hidden overview cannot host them.
function placeReadouts() {
  const list = $('#overview'),
    banner = $('#banner'),
    notices = $('#toasts')
  const inside =
    innerWidth < 900 &&
    !list.classList.contains('collapsed') &&
    !list.matches('body.moored:not(.exterior):has(#services:not(:empty)) #overview:not(.is-system)')
  const locks = $('#locks')
  if (inside && locks.parentElement !== list) list.querySelector('.selection').after(locks)
  else if (!inside && locks.parentElement === list) $('#rendezvous').after(locks)
  const rule = $('#jurisdiction')
  if (inside && rule.parentElement !== list) locks.before(rule)
  else if (!inside && rule.parentElement === list) $('#mission').before(rule)
  if (inside === (banner.parentElement === list)) return
  if (inside) list.append(banner, notices)
  else $('#disconnected').before(banner, notices)
}
function tray(k) {
  return $({ List: '#overview', Chat: '#radio', Mission: '#mission' }[k])
}
function fold(k, closed) {
  const el = tray(k)
  if (!el || el.classList.contains('collapsed') === closed) return
  el.classList.toggle('collapsed', closed)
  if (k !== 'Mission') html('[data-act=collapse' + k + ']', icon(closed ? 'plus' : 'minus'))
  if (k === 'List') placeReadouts()
  if (k === 'Chat' && !closed) renderLines()
  if (k === 'Mission') s.operationLayout?.invalidate()
}
let tacticalReturn
function tacticalSpace(on) {
  const panels = ['List', 'Chat', 'Mission']
  const previous = tacticalReturn
  tacticalReturn = null
  if (innerWidth >= 900) return
  const active = panels.find((k) => !tray(k).classList.contains('collapsed'))
  if (on && active) {
    tacticalReturn = active
    fold(active, true)
  } else if (!on && previous && !active) fold(previous, false)
}
function makeSpace() {
  tacticalReturn = null
  if (innerWidth < 900) for (const k of ['List', 'Chat', 'Mission']) fold(k, true)
}
function updateSound() {
  audio.setEnabled(s.sound)
  s.damageDesk?.updateSound()
  html('#sound', icon(s.sound ? 'sound' : 'mute'))
  $('#sound').title = s.sound ? '关闭音效' : '开启音效'
}
function toast(msg, log = true, brief = false) {
  const node = document.createElement('div')
  node.textContent = msg
  if (brief) node.dataset.combatNotice = ''
  const area =
    $('#dialog').open && !$('#dialog').classList.contains('folded') ? $('#panelNotice') : $('#toasts')
  if (area) {
    // Repeat events still enter the log. Keep a single transient card
    // for the same notification so rapid operations leave space to see.
    for (const old of area.children)
      if (old.textContent === msg) {
        old.remove()
        break
      }
    area.append(node)
    while (area.children.length > (area.id === 'panelNotice' ? 1 : 3)) area.firstChild.remove()
    setTimeout(() => node.remove(), 3400)
  }
  if (log) line('log', '系统', msg)
}
let overviewSequence = 0
function line(ch, name, text, npc = false, trip, pilot, attachment) {
  const link = attachment ? { id:++overviewSequence, code:attachment } : null
  channels[ch].push({ name, text, npc, trip, pilot, link, time: new Date().toTimeString().slice(0, 5) })
  if (channels[ch].length > 120) channels[ch].shift()
  if (s.channel === ch) renderLines()
  else document.querySelector('[data-channel=' + ch + ']').classList.add('unread')
}
// Chat badges refer to the speaker's *current* public status in this
// system. Keep the log text when a pilot leaves, but drop the badge.
let localBadges = new Map()
let speakers = []
function rememberSpeaker(m) {
  const site = orbitOf(s)
  if (
    !s.scene ||
    !night(site) ||
    reachKind(site) === 11 ||
    m.realm !== realmOf(s.scene.sector.id, site) ||
    speakers.some((x) => x.id === m.id)
  )
    return
  speakers = [...speakers, { id: m.id, name: m.name }]
  s.scene.local = speakers
  local.sync()
  set('#locals', speakers.length)
}
function syncLocalBadges(list) {
  const next = new Map()
  for (const row of list || []) {
    const flag = localStatus(row)
    if (flag) next.set(row.id, flag)
  }
  const prior = localBadges
  localBadges = next
  if (
    s.channel === 'chat' &&
    channels.chat.some((m) => m.pilot && prior.get(m.pilot)?.tag !== next.get(m.pilot)?.tag)
  )
    renderLines(true)
}
function chatBadge(id) {
  const flag = localBadges.get(id)
  return flag
    ? `<span class="local-offence" data-offence="${flag.tag}" style="color:${flag.tone}" title="当前本地标记 · ${flag.short}">${flag.short}</span>`
    : ''
}
function renderLines(keepPlace = false) {
  const ch = s.channel
  const messages = $('#messages')
  const top =
    keepPlace && messages.scrollHeight - messages.clientHeight - messages.scrollTop > 4
      ? messages.scrollTop
      : null
  $$('[data-channel]').forEach((b) => {
    b.classList.toggle('active', b.dataset.channel === ch)
    if (b.dataset.channel === ch) b.classList.remove('unread')
  })
  $('#messages').innerHTML = channels[ch]
    .map(
      (m) =>
        '<div><time>' +
        m.time +
        '</time><b class="' +
        (m.npc ? 'npc' : '') +
        '">' +
        (ch === 'chat' ? chatBadge(m.pilot) : '') +
        personalLabel(s, m.pilot) +
        esc(m.name) +
        '</b>' +
        (m.link
          ? `<button type="button" class="overview-link" data-overview-link="${m.link.id}" title="预览总览设置，选择需要添加的方案">${icon('watchWindows',14)}${esc(m.text)}</button>`
          : ch !== 'log' && !m.npc ? chatText(s, m.text) : esc(m.text)) +
        (ch === 'log' && m.trip?.endpoints
          ? passageRow(m.trip)
          : ch === 'log' && m.trip
            ? ` <button data-replay="${m.trip.key}" class="log-replay">回看航程</button>` +
              (m.trip.arrival
                ? ` <button data-arrival-log="${m.trip.key}" class="log-replay" title="${esc(m.trip.arrival.label)}">抵达视野</button>`
                : '')
            : '') +
        '</div>',
    )
    .join('')
  messages.scrollTop = top ?? messages.scrollHeight
  $('#say input').placeholder = {
    log: '航行日志由系统记录',
    chat: '发送到本地频道…',
    team: '发送到舰队频道…',
    union: '发送到军团频道…',
    coalition: '发送到联盟频道…',
  }[ch]
  $('#say input').disabled = ch === 'log'
  $('#say button').disabled = ch === 'log'
}
function online(n) {
  s.online = n
  set('#online', practicing ? '单人演练' : num(n) + ' 人在线')
}
function send(op, extra = {}) {
  return law.dispatch(op, extra, transmitOrder)
}
function transmitOrder(op, extra) {
  if (!authenticated || socket.readyState !== 1) {
    toast('尚未连接星域', false)
    return false
  }
  socket.send(JSON.stringify({ op, ...extra }))
  return true
}
function disconnected(reason, code) {
  blocked = true
  const el = $('#disconnected')
  el.hidden = false
  el.innerHTML =
    '<p>' +
    esc(reason) +
    '</p><button data-act="reconnect">重新连接</button><button data-act="guest">新建临时飞行员</button>' +
    (code === 'token' ? '<button data-act="newPilot">新建常驻飞行员</button>' : '')
}
function connect() {
  blocked = false
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + (practicing ? '/practice' : '/ws'))
  socket = ws
  ws.binaryType = 'arraybuffer'
  const decode = sceneDecoder({ privateFix: true })
  // The welcome packet authenticates a pilot, but the previous zone and
  // frame can still be on screen after a restart. A flight order uses
  // the new sector clock and the new owner sample together.
  let sceneReceived = false,
    ownerReceived = false
  function resumeCockpit(owner, scene) {
    if (ownerReceived && sceneReceived) return
    ownerReceived ||= owner
    sceneReceived ||= scene
    if (sceneReceived && ownerReceived && !blocked) $('#disconnected').hidden = true
  }
  s.commandRose?.close()
  let requestedSeat = ''
  ws.onopen = () => {
    if (ws !== socket) return
    if (practicing) {
      ws.send(JSON.stringify(s.clinic.hello()))
      return
    }
    requestedSeat = retrySeat || entryToken()
    ws.send(
      JSON.stringify({
        op: 'join',
        mode: 's3',
        clientBuild: Number(document.querySelector('meta[name=application-version]')?.content.split('.')[1]) || 0,
        token: requestedSeat,
        ...admission(),
      }),
    )
  }
  ws.onmessage = (ev) => {
    if (ws !== socket) return
    let m
    try {
      m = decode(ev.data)
    } catch (err) {
      console.error(err)
      ws.close(4002, 'Invalid snapshot')
      return
    }
    if (!m) return
    switch (m.type) {
      case 'casualties':
        s.reports.receive(m)
        break
      case 'battle':
        battle.receive(m)
        if (m.rows?.some(r=>r.way===1 && r.fire?.group && r.effect==='tide'))audio.cue('tideReturn')
        if (m.rows?.some(r=>r.way<=0 && r.effect==='link'))audio.cue('restored')
        break
      case 'lesson':
        s.clinic?.receive(m)
        break
      case 'welcome':
        if (!!m.practice !== practicing) {
          blocked = true
          ws.close(4002, 'Wrong session type')
          if (practicing) s.clinic.lost('请从演练机库进入')
          else disconnected('驾驶舱类型不匹配，请刷新')
          return
        }
        retrySeat = requestedSeat = ''
        if (!practicing) {
          if (sessionStorage.swPending !== undefined || isCreating()) {
            if (localStorage.swPilot && m.token !== localStorage.swPilot)
              localStorage.swPrevious = localStorage.swPilot
            localStorage.swPilot = m.token
            delete sessionStorage.swGuest
            delete sessionStorage.swPending
          } else if (sessionStorage.swGuest !== undefined) sessionStorage.swGuest = m.token
          else if (!activeSeat() || activeSeat() === localStorage.swPilot) localStorage.swPilot = m.token
          admitted(m)
        }
        s.ownerReady = false
        resetPort(s)
        s.portbook = null
        s.portRequested = 0
        s.name = m.name
        document.title = m.name + ' · 星潮'
        s.id = m.id
        battle.bind(s.id)
        s.damageDesk?.bind(s.id)
        s.reports.bind()
        s.contactNotices = null
        // Older ports can serve the new client while their pilots finish a voyage.
        s.features = m.features || {}
        s.registryCulture = 0
        charter.connect(s)
        if (s.features.enrollment)
          enrollment()
            .then((info) => {
              s.schools = info
              panel.refresh(true)
            })
            .catch(() => toast('暂时无法读取学区档案'))
        s.lift.clear()
        s.stow.connect(s.id)
        document.documentElement.dataset.targeting = s.features.targeting ? 'server' : 'legacy'
        document.documentElement.dataset.guidance = s.features.guidedDrive ? 'progressive' : 'legacy'
        s.keelPanel.reset()
        s.keelRadii = s.features.keel && Array.isArray(m.keelRadii) ? m.keelRadii : null
        s.responseGuide = Array.isArray(m.responseGuide) ? m.responseGuide : null
        s.drives = m.drives || null
        s.flightBounds = m.flightBounds
        serverBounds(s.features, s.flightBounds, s.scene?.sector)
        online(m.online)
        authenticated = true
        checkEdition()
        data.connect(true)
        if ($('#messages .private-seal')) renderLines(true)
        retry = 0
        send('ping', { ts: Date.now() })
        line('log', '系统', '已接入星潮网络 · ' + s.name)
        break
      case 'brief':
        s.assay.stock.sync(s.brief, m)
        if (pressSignal(s.brief, m)) audio.cue('pressReady')
        congratulations(s.brief, m, s, audio, line)
        data.receive(m)
        if (m.career?.registry?.culture && s.registryCulture !== m.career.registry.culture) {
          s.registryCulture = m.career.registry.culture
          if (!practicing) rememberPilot(s, m.career.registry)
        }
        s.rescue.sync()
        s.panSearch.receive('brief')
        break
      case 'aidCheck':
        law.safety.receive(m)
        break
      case 'echoes':
        if (m.cone) panel.message(m)
        else s.longwave.receive(m)
        break
      case 'stores':
        s.stow.receive(m)
        break
      case 'press': {
        const signal = pressSignal(s.press, m)
        if (signal) audio.cue(signal)
        data.receive(m)
        break
      }
      case 'portbook':
        if (s.features?.portbook) {
          s.portbook = m.book || { serial: 0, entries: [] }
          s.portRequested = 0
          panel.refresh()
        }
        break
      case 'shortList':
        s.shortList = m
        s.skyMenu?.sync()
        break
      case 'fireBands':
        s.rangeDial?.receive(m)
        s.fireControl.receive(m)
        s.rackMeter.receive(m)
        break
      case 'fleetServices':
      case 'systemReadings':
        s[m.type]=m
        panel.message(m)
        break
      case 'rally':
        s.rally = m
        panel.message(m)
        if (m.message && !$('#dialog')?.open) toast(m.message, false)
        break
      case 'operationStatus':
        if (m.id === s.scene?.rift?.objective?.id) {s.operationStatus = m;hud.redraw()}
        break
      case 'operations':
        s.operations = m
        if (m.local) s.operationStatus = { id:m.local.id, now:m.now, creator:m.local.owner, linkReady:m.linkReady, personal:m.personal, settled:m.settled, pending:m.pending, receipt:m.receipt }
        if (m.message && !$('#dialog')?.open) toast(m.message, false)
        panel.message(m)
        if (m.done && m.done !== 'list') s.request()
        if (s.scene?.rift?.objective) hud.redraw()
        break
      case 'descentChart':
      case 'fieldDirectory':
      case 'descentDenied':
        s.descent?.message(m)
        break
      case 'locations':
      case 'survey':
      case 'wingStatus':
      case 'workshop':
        s[m.type] = m
        if(m.type==='wingStatus')flights.receive(m)
        if (m.type === 'survey' && m.status && !$('#dialog')?.open) toast(m.status, false)
        panel.message(m)
        data.receive(m)
        break
      case 'campaign':
        s.war=m
        panel.message(m)
        break
      case 'regatta':
      case 'parcel':
      case 'parts':
      case 'exchange':
      case 'freight':
      case 'planet':
      case 'atlas':
      case 'inspect':
        data.receive(m)
        if (m.type === 'exchange') s.panSearch.receive(m.type)
        break
      case 'social': {
        const prior = s.social?.book?.marks
        const beforeAlliance = s.social?.guild?.alliance
        const afterAlliance = m.guild?.alliance
        data.receive(m)
        const allianceTab = $('#radio [data-channel=coalition]')
        allianceTab.hidden = !afterAlliance
        if (afterAlliance !== beforeAlliance) {
          channels.coalition.length = 0
          allianceTab.classList.remove('unread')
          if (s.channel === 'coalition') {
            s.channel = 'chat'
            renderLines()
          }
        }
        if (channels[s.channel]?.some((l) => l.pilot && prior?.[l.pilot] !== m.book?.marks?.[l.pilot]))
          renderLines(true)
        break
      }
      case 'pong':
        online(m.online)
        set('#latency', Math.max(1, Date.now() - m.ts) + ' ms')
        break
      case 'renamed':
        s.name = m.name
        document.title = m.name + ' · 星潮'
        if (!practicing) rememberPilot(s)
        panel.close()
        toast('呼号已更新为 ' + m.name)
        break
      case 'error':
        if (practicing && !authenticated) {
          s.clinic.lost(m.text)
          break
        }
        if (!authenticated && m.code === 'online' && requestedSeat) {
          blocked = true
          retrySeat = requestedSeat
          // Keep the pending switch until welcome or explicit cancellation.
          // A duplicate must never be retried as a different local pilot.
          occupiedPilot(requestedSeat, m.text, connect)
          break
        }
        if (!authenticated) retrySeat = requestedSeat = ''
        if (!authenticated && admissionError(m.text)) {
          blocked = true
          break
        }
        if (!authenticated && sessionStorage.swPending !== undefined) {
          delete sessionStorage.swPending
          disconnected(m.text + '。原有身份已保留，重新连接可返回。', 'restore')
        } else if (!authenticated) disconnected(m.text, m.code)
        else toast(m.text)
        break
      case 'scene':
        if (m.owner) receiveNotices(s, m.owner)
        receiveScene(m)
        resumeCockpit(!!m.owner, true)
        if (m.owner) receiveSelf(m.owner)
        else {
          s.passing.refresh()
          s.rescue.sync()
          local.sync()
        }
        s.duty.observe()
        s.gateWatch.render()
        break
      case 'self':
        resumeCockpit(true, false)
        receiveSelf(m)
        s.gateWatch.render()
        break
      case 'notice':
        s.lightDesk?.say(m.text)
        // Passengers already have a persistent berth card and a full log
        // entry. Avoid covering either on narrow screens with a second toast.
        if (
          s.passengerRecord &&
          /^已到达 .+ · (当前为太空舱，未登舰|已登上本港自有舰「.+」)$/.test(m.text)
        ) break
        if (
          /交战计时|刑事追缉期间|个人安等达到通缉线|出口航道繁忙|航道已满|没有直达|核对星门|折航已取消|折航需要|当前位置或航点已改变|请选择距星门|请选择距停靠信标|个人航标或出发地已变更|航标未就绪、权限或出发地已变更/.test(
            m.text,
          )
        )
          route.cancel()
        if (/^(领航艇已进门区|领航艇已就位|雁灯领航艇正从|与雁灯领航艇同行)/.test(m.text))
          line('log', '雁灯', m.text, true)
        else if (
          /^(正在定向|定向就绪|编队折航) · /.test(m.text) ||
          // The handoff banner tracks the live gate state. Keep the old
          // grid's transit acknowledgement in the log only.
          (s.features?.gateVeil && /^已进入( 2\.5 km )?通行区 · /.test(m.text)) ||
          /^折航 · .*落点避让 /.test(m.text) ||
          (s.self?.pilotage && /^已抵达 |^已离港$/.test(m.text))
        )
          line('log', '系统', m.text)
        else if (s.operationLayout?.notice(m.text, () => toast(m.text, false))) line('log', '系统', m.text)
        else if (!/^折航校准 · /.test(m.text)) toast(m.text, true, m.text.endsWith(' 正在攻击你的舰船'))
        if (/赏金|报酬已到账|制造成功|已升级/.test(m.text)) audio.cue('reward')
        break
      case 'chat':
      case 'team':
      case 'union':
      case 'coalition':
        if (m.type === 'chat') rememberSpeaker(m)
        line(m.type, m.name, m.text, false, undefined, m.id, m.overview)
        break
      case 'meeting':
        meetingEvent(s, m, toast, line)
        panel.refresh()
        break
      case 'wingEnd':
        if (s.fleet.code === m.code && s.fleet.wing?.ref === m.ref) {
          line('team', '同行', m.text)
          if (!m.launched) {
            toast(m.text, false)
            const q = $('#panelNotice div')
            if (q && q.textContent === m.text) q.dataset.wingEnd = m.ref
          }
        }
        break
      case 'muster':
        takeMuster(s, m, toast, line)
        panel.refresh()
        break
      case 'fleetCall':
        s.calls.receive(m)
        break
      case 'aidCall':
      case 'fleetVitals':
        s.aidWatch.receive(m)
        break
      case 'fleet':
        meetingReady(s, m)
        if (s.fleet.code !== m.code) {
          channels.team = []
          line('team', '舰队', m.code ? '已加入 ' + m.code : '已离开舰队')
        }
        wingInvite(s, m, toast, line)
        s.fleet = m
        s.aidWatch.join()
        s.calls.join()
        s.fleetFrame = s.scene?.frame ?? 0
        panel.refresh()
        break
      case 'focus': {
        const e = s.entities.find((e) => e.id === m.target)
        const here =
          e &&
          s.scene?.sector.id === m.sector &&
          (orbitOf(s) === (m.orbit || 0) || (m.orbit === -1 && s.entities.some((t) => t.id === m.id)))
        const msg =
          '集结目标 · ' +
          (here ? e.name : '星系 #' + m.sector + ' · ' + bearingName(s, m.orbit || 0, m.sector))
        line('team', m.name, msg)
        toast(m.name + '  ' + msg)
        // Legacy reports are informational. Selection belongs to the pilot.
        break
      }
    }
    if (patrolBookmark && authenticated && sceneReceived && ownerReceived && s.catalog && s.self && s.brief?.career) {
      patrolBookmark = false
      history.replaceState(null, '', location.pathname)
      if (s.features.operations)
        charter.access(panel, 'operations', s.scene?.rift?.objective ? {} :
          { opFamily: 'alert', opPlan: 1, opReading: true }, false)
      else toast('此航区暂时无法打开作战行动')
    }
  }
  ws.onclose = () => {
    if (ws === socket) {
      law.cancel()
      s.aidWatch?.reset()
      s.calls?.reset()
      s.gunPost?.disconnect()
      s.descent?.disconnect()
      s.combatStrip?.disconnect()
      s.incoming?.clear()
      s.rangeDial?.close(true)
      s.pointHelm?.cancel()
    }
    if (ws !== socket || userClosed || blocked) return
    authenticated = false
    if (practicing) {
      s.clinic.lost()
      return
    }
    s.damageDesk?.disconnect()
    s.ownerReady = false
    resetPort(s)
    s.portbook = null
    s.portRequested = 0
    data.connect(false)
    s.lift.clear()
    s.stow.disconnect()
    sampledAt = 0
    s.ruptures = []
    s.seq = 0
    s.impacts = []
    s.vents = []
    s.passage = null
    s.gateWatch.clear()
    s.foldWatch.clear()
    s.flightRecord.clear()
    s.duty.clear()
    local.close()
    s.vista.close()
    s.longwave.close(true)
    s.trialDesk.close()
    s.driveCheck.close()
    s.approachPlan.close()
    s.assay?.close()
    s.passing?.close()
    s.rescue?.close()
    s.panSearch?.close()
    s.lensDesk?.close()
    s.lightDesk?.reset()
    s.throttle?.reset()
    route.cancel()
    set('#online', '重连中')
    meetingReady(s, { code: '' })
    wingInvite(s, { code: '' }, toast, line)
    takeMuster(s, null)
    s.fleet = { code: '', members: [] }
    s.rally = s.operationStatus = s.operations = null
    $('#disconnected').hidden = false
    $('#disconnected').textContent = '连接中断，正在重新接入…'
    s.air?.reset()
    s.keelPanel.reset()
    setTimeout(connect, Math.min(8000, 900 * 2 ** retry++))
  }
}
// Estimate the relative velocity vector from consecutive position snapshots.
// Reset on discontinuities, including station snapping and stale connections.
let sampledAt = 0
function receiveScene(m) {
  enterSea(m.sector)
  const area = m.sector.orbit || 0
  const beyond = night(area),
    abyss = reachKind(area) === 11
  const systemChanged =
    !s.scene ||
    realmOf(s.scene.sector.id, orbitOf(s)) !== realmOf(m.sector.id, area) ||
    (reachKind(orbitOf(s)) === 11) !== abyss
  const changed = systemChanged || orbitOf(s) !== (m.sector.orbit || 0)
  const trip = changed && s.scene ? s.flightRecord.arrive(m.sector) : null
  if (systemChanged && s.scene) channels.chat = []
  const now = performance.now()
  const jump = systemChanged && sampledAt > 0 ? passageCue(s.scene, m, s.id, now / 1000) : null
  if (changed) {
    if (abyss) set('#zone', '深渊 · 第 ' + (1 + (area & 7)) + ' 层')
    document.documentElement.dataset.reach = abyss
      ? 'abyss'
      : beyond
        ? 'night'
        : reachKind(area)
          ? 'signal'
          : ''
    s.longwave.change(m.sector)
    s.passage = s.tactical || s.saver ? null : jump
    if (s.scene) audio.cue(jump ? 'receiver' : 'arrival')
  }
  const frames = m.frame - s.scene?.frame
  const elapsed = frames > 0 ? frames * 200 : now - sampledAt
  const comparable = !changed && sampledAt > 0 && elapsed >= 50 && elapsed < 2200
  const previous = comparable ? new Map(s.entities.map((e) => [e.id, e])) : null
  const before = s.me
  s.gateWatch.observe(sampledAt ? s.scene : null, m, now / 1000)
  s.foldWatch.observe(sampledAt ? s.scene : null, m, now / 1000)
  sampledAt = now
  s.received = now / 1000
  if (systemChanged) speakers = []
  if (beyond && !abyss) m.local = speakers
  const rosterChanged = systemChanged || s.scene?.local !== m.local
  ingest(s, m, changed, previous)
  if (rosterChanged) syncLocalBadges(m.local)
  s.keelPanel.receive(m, changed)
  const me = m.entities.find((e) => e.id === s.id)
  const cue = comparable && waveSound(s.scene, m, me)
  if (cue) audio.cue(cue)
  s.nearArray = nearbyRaid(m, me)
  s.scene = m
  s.gunPost?.warning(m)
  showFrequency(s,m)
  if (changed) s.combatStrip?.clear()
  serverBounds(s.features, s.flightBounds, m.sector)
  s.me = me
  if (!s.me) return
  // Until orbital handoff a crossing stays on the origin server. Its
  // last beacon is not a local contact, target, or range measurement.
  s.entities = m.entities.filter((e) => e.action !== 'cross' || e.id === s.id)
  paintShore()
  for (const e of s.entities) {
    const measured = range3(e, s.me)
    e.distance = e.kind === 'habitat' ? berthDistance(m.owner, s.me, e, measured) : measured
    const lastBody = previous?.get(e.id)
    // A capsule can immediately reuse the dead ship's pilot id. Retire
    // its selection and any open weapon orders with the original vessel.
    const replaced = e.kind === 'player' && lastBody?.kind === 'player' &&
      (lastBody.class || 0) !== (e.class || 0)
    if (replaced) {
      if (s.selected === e.id) {
        s.selected = ''
        law.safety.cancelReview()
      }
      const menu = $('#context')
      if (menu?.dataset.id === e.id) {
        menu.hidden = true
        delete menu.dataset.id
      }
    }
    const prior = replaced ? undefined : lastBody
    if (e.id !== s.id && trackedVessel(e))
      e.flightVector = velocitySample(e, prior, elapsed, s.features?.wakes)
    if (prior && before && !!before.docked === !!s.me.docked && !!prior.docked === !!e.docked) {
      e.vector = encounter(e, s.me, prior, before, elapsed, m.owner, s.features?.wakes)
      if (e.vector) e.relativeSpeed = Math.round(e.vector.speed)
      if (!e.wake && prior.action !== 'slip' && prior.action !== 'cross' && elapsed > 0)
        e.driveSpeed = prior.wake ? 0 : (range3(e, prior) * 1_000_000) / elapsed
    }
    if (e.wake) e.driveSpeed = wakeSpeed(e.wake)
    // Display the scalar rate of change over the actual simulation
    // interval. A turn at constant speed has no longitudinal acceleration.
    if (e.action === 'cross' || e.action === 'slip' || e.docked) delete e.driveSpeed
    else if (
      prior &&
      Number.isFinite(prior.driveSpeed) &&
      Number.isFinite(e.driveSpeed) &&
      frames > 0 &&
      (e.wake || prior.wake || (e.driveSpeed === 0 && prior.driveSpeed === 0))
    ) {
      e.speedChange = (1000 * (e.driveSpeed - prior.driveSpeed)) / elapsed
    }
  }
  if (changed) {
    s.assay?.close()
    s.passing?.close()
    if (
      !s.watchlist.current() &&
      (s.filter !== 'asteroid' || fieldAt(stars[s.scene.sector.id], orbitOf(s)) == null)
    )
      s.filter = 'all'
    directory.clear()
    const landed = trip?.rangeKm && s.entities.find((e) => e.kind === 'gate' || e.kind === 'station')
    s.selected = landed?.id || focalPoint(s)?.id || fieldPick(s)?.id || nearest(s)?.id || ''
    const receipt = s.approachPlan.land(trip, s.me, landed, m.owner?.emergence, m.frame)
    if (receipt) trip.arrival = receipt
    if (landed)
      trip.range +=
        ' · ' +
        (trip.lane ? sideName(trip.lane, landed.kind === 'gate') : '') +
        '落点 ' +
        trip.rangeKm +
        ' km · 首帧实测 ' +
        landed.distance.toFixed(2) +
        ' km'
    if (trip?.shiftM) trip.range += ' · 落点避让 ' + trip.shiftM.toLocaleString('en-US') + ' m'
    if (trip?.fix) {
      trip.range +=
        ' · ' +
        trip.fix.name +
        '　' +
        (onMark(trip.fix, s.me) ? '落点吻合' : '距预定落点 ' + dist(range3(trip.fix, s.me))) +
        ' · Z ' +
        (s.me.z || 0).toFixed(2) +
        ' km'
    }
    s.landing = systemChanged && (before || m.reception?.[s.id]) ? landingSite(m.sector.id, orbitOf(s)) : null
    targets.refresh(true)
    if (!systemChanged) {
      line(
        'log',
        '导航',
        m.sector.name + ' · ' + bearingName(s) + (trip ? '　' + trip.range : ''),
        false,
        trip,
      )
      if (s.fleet.code) send('roster')
    }
  }
  if (systemChanged) {
    if (isolated(area)) {
      route.interrupt()
      if (s.filter === 'system') s.filter = 'all'
    } else route.arrive(m.sector.id)
    if (route.active() && s.entities.some((e) => e.id === route.selected())) s.selected = route.selected()
    set('#system', m.sector.name)
    const sec = m.sector.security
    const lawButton = $('#security')
    const rules = s.features?.justice && s.features?.emitters
    const level = abyss
      ? '深渊空间'
      : beyond
        ? '虫洞星系'
        : sec >= 0.5
          ? '高安星系'
          : sec > 0
            ? '低安星系'
            : '零安星系'
    const overview = rules ? '查看交战规约 · ' + level + ' · ' + mineralRisk(sec).text : '打开星图 · ' + level
    set('#security', sec.toFixed(1))
    // The open portrait overview covers the normal location strip.
    // Keep both access points on the same sector and regulation page.
    set('#tray-security b', sec.toFixed(1) + ' ' + level.slice(0, 2))
    set('#tray-security span', m.sector.name)
    set('#tray-security small', rules ? (sec >= 0.5 ? '刑事事件由联防响应' : '无联防响应') : '星图')
    for (const button of [lawButton, $('#tray-security')]) {
      button.classList.toggle('danger', sec < 0.5)
      button.title = overview
      button.setAttribute('aria-label', m.sector.name + ' · 安等 ' + sec.toFixed(1) + ' · ' + overview)
      if (rules) {
        delete button.dataset.page
        button.dataset.act = 'law'
      } else {
        delete button.dataset.act
        button.dataset.page = 'map'
      }
    }
    set(
      '#zone',
      abyss
        ? '深渊 · 第 ' + (1 + (area & 7)) + ' 层'
        : beyond
          ? '无星门 · C' + reachClass(m.sector.id, area)
          : '航区 ' + String(m.sector.id).padStart(4, '0'),
    )
    set('#region', abyss ? '空间隔离' : beyond ? '未知星域' : regions[stars[m.sector.id].region].name)
    line('chat', '系统', '已进入' + m.sector.name + '本地频道' + (beyond ? ' · 仅显示在此发言的飞行员' : ''))
    const guard = s.entities.find((e) => e.kind === 'guard' && (!e.flag || e.flag === 'patrol'))
    const inBelt = s.entities.some((e) => e.kind === 'asteroid')
    const gateArea = s.entities.some((e) => e.kind === 'gate')
    if (guard)
      line(
        'chat',
        guard.name,
        inBelt
          ? m.sector.security >= 0.9
            ? '已抵达安静矿带。选择矿脉按 2，锁定并进入 2 km 后开始采集。'
            : m.sector.security >= 0.5
              ? '矿带作业可能引来掠袭舰。注意总览的「矿匪」标记，按 2 采集。'
              : '低安矿带有掠袭舰出没。请留意周边舰船和撤离航点。'
          : m.sector.security >= 0.5
            ? gateArea
              ? '高安门区有巡防。若发生刑事事件，联防将赶来处置。'
              : '高安巡防在岗。矿带位于独立轨道，按 2 查找。'
            : gateArea
              ? '低安门区没有联防响应。当地哨卫会还击，掠袭舰仍可能出现。'
              : '这里是低安星系。港区哨卫会还击，切勿擅自攻击中立目标。',
        true,
      )
    line('log', '导航', '抵达 ' + m.sector.name + ' · 安全等级 ' + m.sector.security.toFixed(1))
    if (jump) {
      const pass = gateReceipt(jump)
      line('log', '星门', pass.title, false, pass)
    }
    if (sec <= 0 && (abyss || beyond))
      toast(abyss ? '深渊计时已经开始 · 边界外会持续受损' : '虫洞空间 · 建议立即记录返程航标')
    else if (sec > 0 && sec < 0.5 && gateArea) toast('低安星系 · 门区设有哨卫')
    else if (sectorCaution(sec)) toast(sectorCaution(sec), true, true)
  }
  if (!s.target()) {
    // Carry only a pilot's existing selection to this exact port's wreck.
    // Never inherit its lock, firing orders, or a different pilot's target.
    const lost = !changed && ticketOf(previous?.get(s.selected))
    s.selected = lost ? s.entities.find((e) => ruinNumber(e) === lost)?.id || '' : ''
  }
  s.vertical.render()
  s.vicinity.render()
  set('#locals', abyss ? '—' : (s.scene?.local?.length ?? population(s)))
  overview()
  hud.redraw()
  data.sync()
}
function receiveSelf(m) {
  const old = s.self
  if (m.action !== 'idle' || m.docked || !m.speed || m.class !== old?.class) s.coast = null
  else if (old?.inbound && (old.action === 'cross' || old.action === 'slip')) {
    s.coast = { exit: old.inbound.exit, from: old.action, kind: old.inbound.kind }
  }
  if (old?.target === 'personal-mark' && m.target !== 'personal-mark') s.pinSlip = null
  if (old?.sectorScan && !m.sectorScan && !m.docked) {
    s.filter = 'signal'
    audio.cue('reward')
    overview()
  }
  if (old && !old.docked && !m.docked && old.class === m.class && old.maxHull === m.maxHull &&
      old.maxShield === m.maxShield && m.hull + m.shield < old.hull + old.shield) {
    const before = condition(s,old), after = condition(s,m)
    line('log', '受损', layerSummary(before.left.map((hp,i) => hp-after.left[i])))
    const through=before.left[2]>after.left[2], plate=before.left[1]>after.left[1]
    audio.cue(through?'keelHit':plate?'plateHit':'incoming')
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const hue=through?'#ed383b80':plate?'#e3824550':'#339adf39'
      document.body.animate([{ boxShadow: 'inset 0 0 70px '+hue }, { boxShadow: 'none' }], 400)
    }
  }
  const cut = m.mining
  if (s.scene) s.assay.sample(m)
  if (cut?.taken && (old?.mining?.run !== cut.run || cut.taken > old.mining.taken)) {
    const n = cut.taken - (old?.mining?.run === cut.run ? old.mining.taken : 0)
    const name = cut.lunar
      ? oreCaption(s, cut.lunar)
      : cut.stone
        ? '虹析岩'
        : s.catalog?.goods?.[cut.item]?.name || '矿物'
    line('log', '采矿', name + ' +' + n + ' · 舰内可用 ' + cut.held + ' 份 · 货舱 ' + capacity(m))
  } else if (!cut && old && m.cargo > old.cargo && m.action === 'mine')
    line('log', '采矿', '已采集 ' + m.cargo + ' / ' + m.capacity + ' 单位星砂矿')
  if (old?.action !== m.action)
    line('log', '舰船', m.action === 'mine' ? '准备采矿' : actions[m.action] || m.action)
  if (m.sensors?.extracting && !old?.sensors?.extracting) line('log', '采矿', '已进入作业范围，采矿器启动')
  if (old?.action !== m.action && (m.action === 'slip' || m.action === 'cross')) audio.cue('jump')
  if (old?.action === 'slip' && m.action === 'idle') audio.cue('arrival')
  if (m.action === 'castoff' && old?.docked) audio.cue('castoff')
  if (m.helm?.departure?.phase === 'brake' && old?.helm?.departure?.phase !== 'brake') audio.cue('outBrake')
  if (!old || old.docked !== m.docked) {
    s.exterior = false
    s.pierView = 'ship'
    s.bayCompact = false
    if (m.docked) {
      targets.refresh(true)
      if (directory.visible()) s.filter = 'all'
    }
  }
  readEntry(s, old, m, line)
  if (m.shuttle && !old?.shuttle) {
    for (const n of document.querySelectorAll('#toasts > div, #panelNotice > div'))
      if (n.textContent.startsWith('已取消行程，你和舰船仍在出发港')) n.remove()
  }
  receivePassage(s, old, m, line)
  s.ownerReady = true
  s.self = m
  s.gunPost?.sync()
  s.damageDesk?.sample()
  paintShore()
  law.draw()
  s.stow.tick()
  s.lift.sync()
  const noticesChanged = receiveNotices(s, m)
  if ((targets.sync(m) || noticesChanged) && s.scene) overview()
  s.incoming.refresh()
  s.combatStrip.refresh()
  s.keelPanel.sample(m)
  if (m.wing && !old?.wing && $('#dialog[open][data-page=fleet][data-tab=wing]')) panel.close()
  s.skyMenu?.sync()
  s.planetDesk?.sync()
  s.descent?.sync(m)
  s.vicinity.render()
  if (
    m.action === 'jump' &&
    (old?.action !== 'jump' || m.target !== old?.target) &&
    s.entities.some((e) => e.id === m.target && e.kind === 'gate')
  ) {
    s.landing = null
    s.selected = m.target
    overview()
  }
  document.body.classList.toggle('moored', !!m.docked)
  audio.update(s, circuits.plan())
  route.sync(m.docked)
  if (!s.scene) return
  set('#credits', num(m.credits))
  $('.wallet').title = '账户余额　' + num(m.credits) + ' CR'
  set('#tier', tiers[m.level - 1])
  const flight = flightInstruments(s)
  s.flightRecord.observe(flight)
  s.approachPlan.sync()
  s.driveCheck.sync()
  s.longwave.sync()
  s.scope.sync()
  s.lensDesk.sync()
  s.panSearch.receive('sector')
  s.pilotage.sync()
  s.rescue.sync()
  const traveling = flight && (!flight.aligning || !m.alignment)
  set('#speed', traveling ? flight.remaining.toFixed(1) : m.speed)
  set('#speed-unit', traveling ? '秒后退出' : 'm/s')
  const holding = m.action === 'standby'
  const preparation = holding && !m.pilotage ? standbyData(s) : null
  if (preparation) preparation.wing = wingStatus(s, preparation.to)
  const fixed = privateMode(s)
  const motion = $('#motion')
  if (fixed) {
    motion.dataset.fixed = ''
    motion.title = fixed.title
  } else if (motion.hasAttribute('data-fixed')) {
    delete motion.dataset.fixed
    motion.removeAttribute('title')
  }
  set(
    '#motion',
    fixed ? fixed.label : holding && m.pilotage
      ? '领航会合'
      : holding && m.phase >= 1
        ? '定向就绪'
        : motionLabel(m, actions[m.action] || m.action),
  )
  const changingOrbit = m.action === 'spool' || m.action === 'cross'
  const phasing = changingOrbit || m.action === 'align' || m.action === 'slip'
  const ratio = phasing || holding ? m.phase || 0 : m.speed / Math.max(1, topSpeed(s))
  const arcRatio = m.alignment ? m.speed / Math.max(1, m.alignment.limit) : ratio
  s.throttle.refresh()
  s.lightDesk.sync()
  s.assay.refresh()
  s.passing.refresh()
  $('#arc').setAttribute('stroke-dasharray', Math.min(322, 322 * arcRatio) + ' 450')
  updateModules()
  objective()
  flights.refresh()
  s.aidWatch?.refresh()
  s.calls?.refresh()
  s.clinic?.refresh()
  netPanel($('#field-contact'),s)
  fieldStrip($('#field-screen'),s)
  fieldStrip($('#core-stabilizer'),s,true)
  probeStrip($('#probe-bank'),$('#probe-wave'),s)
  dropStrip(s,$('#drop-bank'),$('#drop-alert'))
  watchField(s, updateDOM)
  interference(m, updateDOM)
  paintReceivers()
  data.sync()
  hud.redraw()
  commands()
  panel.refresh()
  let banner = ''
  const departure = approachText(s)
  if (phasing) {
    const deviation = m.inbound?.intercept
    const privatePoint = !deviation && m.target === 'personal-mark'
    const pin = privatePoint && s.pinSlip
    const glide = m.action === 'slip' && m.inbound?.kind === 'local' ? m.inbound : null
    const label = deviation
      ? '牵滞场边界'
      : privatePoint
      ? pin?.name || '个人航标'
      : changingOrbit
        ? (flight?.fix ? flight.name : bearingName(s, Number(m.target.slice(4))))
        : s.entities.find((e) => e.id === m.target)?.name || '目标航点'
    banner =
      (privatePoint
        ? m.action === 'align'
          ? '定点校准'
          : '定点滑跃'
        : flight?.group
          ? (wingShapes[m.wing?.formation?.shape] || '编队折航') + ' ×' + flight.group
          : actions[m.action]) +
      ' · ' +
      esc(label) +
      '　' +
      (flight && !flight.aligning
        ? '<span class="fold-piece">' + (flight.inbound ? '折航进度 ' : '航程 ') + '<span data-fold-progress>' +
          coursePercent(flight) +
          '</span>%</span>'
        : steeringLabel(m) || Math.round(100 * ratio) + '%') +
      (glide ? '　<span class="fold-piece">余时 ' + Math.max(.1, (1-ratio) * glide.ticks / 5).toFixed(1) +
        ' s · 退出 ' + Math.round(glide.exit) + ' m/s</span>' : '') +
      (pin && s.me ? '　距航标 ' + range3(s.me, pin).toFixed(2) + ' km' : '') +
      (deviation
        ? '　<span class="net-deviation">' + diverted(deviation) + ' · 后续指令已取消</span>'
        : arrivalPlan(flight) && !m.gateMode && !flight.group
        ? '　<span class="fold-piece">' + arrivalPlan(flight) + '</span> · <span class="fold-piece">落点距外缘 ' + arrivalRange(flight) + '</span>'
        : flight?.fix
        ? '　个人航标'
        : (m.action === 'slip' || m.action === 'align') && m.orbitKm
          ? '　<span class="fold-piece">预选落距 ' + m.orbitKm + ' km</span>'
          : flight?.rangeKm
            ? '　<span class="fold-piece">' +
              (flight.lane ? sideName(flight.lane, isGateway(flight.a, flight.to)) : '') +
              '落点 ' +
              flight.rangeKm +
              ' km</span>'
            : '') +
      (flight?.shiftM
        ? '<span class="fold-shift">避让 ' + flight.shiftM.toLocaleString('en-US') + ' m</span>'
        : '') +
      (m.action === 'align' || m.action === 'spool' ? '<button data-act="stop">取消校准</button>' : '')
    if (m.wing?.formation?.shape && flight?.group && view.available && !s.tactical && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      banner += '<button type="button" class="wp-signs" data-act="wingSigns" aria-pressed="' + !s.hideWingNumbers + '" title="巡航时显示各舰阵位编号与舰长名">' + (s.hideWingNumbers ? '显示阵号' : '隐藏阵号') + '</button>'
    }
    if (m.inbound?.screened || m.interdiction?.screened) {
      banner += ' <span class="screen-receipt" title="服务端已在下达起跳指令时确认保护。设备到期后仍保留本次落点。">免疫牵滞</span>'
    }
    if (flight?.inbound?.dock && flight.inbound.order && m.action === 'cross') {
      banner += '<button class="stay-outside" data-act="stayOutside" data-key="' + flight.inbound.order + '" title="保留当前航线、落点和速度，取消抵达后的自动停靠">留在站外</button>'
    }
    if (m.gateMode) {
      const line =
        m.gateMode === 'auto' ? '自动进门 · 10 → 2.5 km' : m.gateMode === 'manual' ? '贴门直通' : '落地后过门'
      banner += ' <span class="gate-intent">' + line + '</span>'
    } else if (flightGate() != null && !route.active()) {
      banner +=
        '<button data-act="queueGate" title="保留已选落点，抵达后接近星门并通过">追加过门 [D]</button>'
    }
  } else if (holding) {
    banner = m.pilotage
      ? '领航艇会合 · ' + (m.pilotage.ticks / 5).toFixed(1) + ' s <button data-act="stop">取消</button>'
      : standbyBanner(preparation)
  } else if (m.action === 'parallax') {
    const star = stars[Number(m.target.slice(5))]
    banner =
      '双点测距 · ' +
      esc(star?.name || '主星') +
      '　' +
      (m.speed > 0
        ? '减速中 · ' + num(m.speed) + ' m/s · 停稳后开始 <button data-act="stop">取消等候</button>'
        : Math.round((m.phase || 0) * 100) + '% <button data-act="stop">中断读数</button>')
  } else if (m.action === 'sample') {
    const spec = activity(s)
    banner =
      (spec?.task || '测绘') +
      '　' +
      (m.taskTime ? Math.round((100 * m.taskTime) / (spec?.ticks || 30)) + '%' : '接近设备中') +
      (s.scene.weather?.linked > 1 ? '　协同 ×2' : '') +
      '<button data-act="stop">取消</button>'
  } else if (m.mining && (m.action === 'mine' || (m.action === 'idle' && m.mining.result))) {
    banner = workStrip(m)
  } else if (m.action === 'mine') {
    const rock = s.entities.find((e) => e.id === m.target)
    const ore = rock?.variant || 0
    const fixing = targets.track(m.target)
    const oreName = s.catalog?.goods[ore]?.name || '矿脉'
    const work = fixing?.left
      ? targets.countdown(fixing)
      : rock?.distance > 2
        ? '接近 ' + dist(rock.distance) + ' / 2 km'
        : '等待采矿器'
    banner = m.sensors?.extracting
      ? oreName +
        '　' +
        cargo(s, ore) +
        '　·　货舱 ' +
        capacity(m) +
        '<button data-act="stop">停止采集</button>'
      : oreName + '　' + work + '<button data-act="stop">取消采矿</button>'
  } else if (m.action === 'castoff' && m.helm?.departure) {
    banner = castoffBar(view.available && !s.tactical)
  } else if (m.action === 'dock' && m.helm?.berth) {
    banner = berthBar(view.available && !s.tactical)
  } else if (departure) {
    banner = departure + '<button data-act="stop">中止</button>'
  } else if (m.action === 'jump' || (route.active() && (!route.manual() || route.going())))
    banner =
      (route.waiting()
        ? '等待电容 ' +
          m.energy +
          '/' +
          route.waitingCharge().cost +
          ' · ' +
          route.waitingCharge().wait.toFixed(1) +
          ' s'
        : !route.remaining()
          ? route.arrival()?.fix && route.destinationWay() === orbitOf(s)
            ? m.docked
              ? '正在离港'
              : '常规推进 · 距航标 ' + range3(s.me, route.arrival().fix).toFixed(2) + ' km'
            : route.stopsInSpace()
              ? '折航至终点'
              : '前往目的港'
          : route.manual()
            ? '前往下一座星门'
            : '自动导航 · 剩余 ' + route.remaining() + ' 跳') + '<button data-act="stop">停止</button>'
  else if (m.fire || m.sensors?.fire || m.action === 'attack') {
    const active = [...new Set(m.sensors?.runs?.filter(Boolean) || [])]
    const focus = active.includes(s.selected) ? s.selected : m.fire || m.sensors?.fire || m.target
    const e = s.entities.find((e) => e.id === focus)
    const current = targets.track(focus)
    if (e) {
      const circuit = active.length ? circuits.line(e) : (e.distance > m.reach ? '射程外' : '')
      const pending = current?.left || current?.waiting
      const status = current?.waiting ? '接近中' : pending ? '武器待发' :
        e.immortal ? '不可损坏' : circuit.includes('射程外') ? '射程外' : '交战中'
      const detail = current?.layers && e.flag !== 'police' ? current.layers.left
        .map((n,i)=>['护盾','装甲','结构'][i]+' '+n).join(' · ') :
        e.flag === 'police' ? '舰体受保护' : '护盾 ' + (e.shield || 0) + ' · 舰体 ' + (e.hp || 0)
      const title = [e.name, pending && targets.countdown(current), detail, circuit].filter(Boolean).join(' · ')
      banner = '<span class="fire-summary" data-pending="' + !!pending + '" title="' + esc(title) + '">' +
        icon('attack',14) + '<b>' + status + '</b><span>' +
        (active.length > 1 ? active.length + ' 个目标' : esc(e.name.split(' · ').at(-1))) +
        '</span></span>' +
        '<button data-act="cease">' +
        (active.length > 1 ? '全部停火' : !m.fire && m.sensors?.fire ? '取消攻击' : '停火') +
        '</button>'
    }
  }
  if (!banner && s.coast && m.action === 'idle' && m.speed > 0 && s.brief?.stats?.drive) {
    const rest = coasting(s).drift
    const outside = ['citadel', 'station'].includes(s.coast.kind)
    banner = '<span class="exit-coast" title="按当前速度、质量与惯性估算，启动推进或遇到障碍时会改变">' +
      '<b>' + (outside ? '站外减速' : '惯性减速') + '</b>　' +
      m.speed + ' m/s　预计滑行 ' + rangeLabel(rest.metres) + '</span>'
  }
  const grace = arrivalTime(s, m)
  $('#banner').toggleAttribute('data-flight', !!flight)
  $('#banner').toggleAttribute('data-receiving', !banner && grace > 0)
  banner = local.status(banner, grace)
  if (!banner && grace) banner = '离门保护 ' + grace + ' 秒　·　航行、锁定或启用设备后解除'
  if (s.trueSky && !s.tactical && flight && banner) banner += courseReadout(flight)
  const strip = $('#banner')
  // Preserve keyboard focus and a held pointer across simulation ticks.
  // A new order gets a different key and cannot inherit an old click.
  if (flight && !flight.aligning || banner.includes('data-act="cease"')) {
    strip._source = null
    updateDOM(strip, banner)
  } else {
    strip._template = null
    html('#banner', banner)
  }
  local.sync()
  if (m.mining) syncStrip($('#banner'), s, targets)
  if (m.helm?.departure) syncCastoff($('#banner'), s, view)
  if (m.helm?.berth) syncBerth($('#banner'), s, view)
  if (preparation) updateStandby($('#banner'), preparation)
  placeReadouts()
}
function objective() {
  const m = s.self
  if (!m) return
  if (!m.mission)
    return html('#objective', '<button data-act="mission"><strong>领取下一份委托　→</strong></button>')
  const done = m.progress >= m.goal
  html(
    '#objective',
    '<button data-act="' +
      (done ? 'claim' : 'objective') +
      '"><strong>' +
      esc(m.mission) +
      '</strong><div class="progress"><span>' +
      (done ? '已完成 · 领取报酬' : objectives[m.mission]) +
      '</span><b>' +
      m.progress +
      ' / ' +
      m.goal +
      '</b></div><div class="track"><div style="width:' +
      (100 * m.progress) / m.goal +
      '%"></div></div><div class="reward"><span>奖励</span>' +
      icon('wallet', 15) +
      num(m.reward) +
      ' CR<span class="grow"></span>' +
      icon('right', 15) +
      '</div></button>',
  )
}
function updateModules() {
  const m = s.self
  if (!m) return
  const root = $('#modules')
  s.rackMeter?.refresh()
  s.combatLinks?.refresh()
  if (pilotingPod(s)) {
    root.classList.remove('independent')
    updateDOM(root, podFlight(s))
    if (s.now) transferStatus(s)
    return
  }
  const slots = circuits.html()
  root.classList.toggle('independent', slots != null)
  if (slots != null) {
    if (root._template !== slots) {
      updateDOM(root, slots)
      s.rackMeter?.sweep()
    }
    return
  }
  // Individual controls stay mounted while lock and reload clocks tick.
  // A press begun on one snapshot must still be able to release on the next.
  updateDOM(
    $('#modules'),
    mods
      .map(([op, label, tip], i) => {
        if (op === 'dock' && !m.docked && s.catalog?.hulls?.[m.class]?.capital === 2) {
          op = 'returnXL'
          label = '返城塞'
          tip = '自动寻找可停靠的 XL 城塞，优先本航区或本星系自有、军团泊位'
        }
        if (op === 'dock' && m.docked) {
          op = 'undock'
          label = '离港'
          tip = '离开空间站'
        }
        if (op === 'boost' && s.brief?.stats?.drive) {
          const d = s.brief.stats.drive
          tip = `增压 6 秒，上限 ${d.peak} m/s，质量增加 ${((d.hotMass - d.mass) / 1000).toLocaleString('en-US')} t，消耗 ${d.cost} 能量`
        }
        if (op === 'attack') tip = '锁定并交战 · 射程 ' + (m.reach || 8) + ' km，再次点击可停火'
        if (op === 'repair') tip = '恢复 ' + (s.brief?.stats.repair || 35) + ' 舰体与 20 护盾，消耗 40 能量'
        const core = op === 'attack' && activeCore(s)
        if (core) tip = quickCircuit(s, core, true)
        const pending =
          (op === 'attack' && m.sensors?.fire) ||
          (op === 'mine' && m.action === 'mine' && !m.sensors?.extracting && s.features.targeting
            ? m.target
            : '')
        const track = pending && targets.track(pending)
        if (track?.left) label = track.waiting ? '接近中' : (track.left / 5).toFixed(1) + ' s'
        else if (pending && op === 'mine') label = '接近中'
        const on =
          (m.action === op && (op !== 'mine' || m.sensors?.extracting) && op !== 'attack') ||
          (op === 'boost' && m.boost > 0) ||
          (op === 'attack' && !!m.fire) ||
          (op === 'scanPulse' && m.sectorScan)
        const suggest =
          !m.docked &&
          m.action === 'idle' &&
          ((op === 'mine' && s.target()?.kind === 'asteroid') ||
            (op === 'attack' && hasTarget(s, s.target()) && !warrant(s, s.target())?.risk))
        return (
          '<button class="module ' +
          (op === 'attack' && s.fireControl?.primed(-1) ? 'primed ' : '') +
          (on ? 'on' : pending ? 'scanning' : suggest ? 'suggest' : '') +
          '" data-act="' +
          op +
          '" aria-label="' +
          label +
          '" title="' +
          tip +
          ' [' +
          (i + 1) +
          ' / F' +
          (i + 1) +
          ']"><span class="disc">' +
          (core
            ? quickCircuit(s, core, false)
            : op === 'dock' || op === 'returnXL' || op === 'undock'
              ? icon(op, 25)
              : device([6, 2, 3, 10, 0, 8][i], label)) +
          '</span><kbd>' +
          (i + 1) +
          '</kbd>' +
          (op === 'boost' && on ? m.boost + ' 秒' : label) +
          '</button>'
        )
      })
      .join(''),
  )
}
function overview() {
  law.draw()
  s.passing?.observe()
  const plan = s.watchlist.render()
  $$('[data-filter]').forEach((b) => b.classList.toggle('active', b.dataset.filter === s.filter))
  const addresses = directory.render()
  // A contact can appear on several panels, even during a held sort.
  // Reuse public readings for one synchronous paint only. A new scene
  // or a change of target always gets fresh data and legal state.
  const cards = new Map()
  s.overviewDesk?.render(cards)
  if (addresses === null) sections.clearOrder()
  else {
    $('#overview .columns .icon').style.transform = s.asc ? '' : 'rotate(180deg)'
    paintContacts($('#rows'), sections, s.filter, plan, addresses, s.asc, cards)
  }
  commands()
  updateModules()
  targets.refresh()
}
function contactCard(e, plotted) {
  const legal = warrant(s, e)
  const mark = contactStyle(s, e, legal)
  const name = bracketName(e)
  const title =
    (plotted === e.id ? '航线指引 · ' : '') +
    (name === e.name ? '' : e.name + ' · ') +
    (targetTag(e) || (e.kind === 'beacon'
      ? '港区货运接驳，星门距离见选中对象'
      : e.kind === 'ferry'
        ? '归港指引'
        : kinds[e.kind])) +
    (mark.vessel ? ' · ' + mark.vessel.label : '') +
    (e.hp ? ' · ' + (e.kind === 'asteroid' ? '储量 ' : '舰体 ') + e.hp + '/' + e.maxHp : '') +
    (portWorker(e) ? ' · ' + portSignal(e, s.entities) : oreDetail(s, e)) +
    (legal?.note ? ' · ' + legal.note : '')
  const cover = shelter(s,e.id)
  const shown = (cover ? (cover === '城塞系留' ? '[系留] ' : '[保护] ') : '') + (e.badge && !portWorker(e) ? '[' + e.badge + '] ' : '') + name
  const grace = arrivalTime(s, e)
  const d = e.docked ? '已停靠' : grace ? '保护 ' + grace + 's' : dist(e.distance)
  return { legal, mark, title, shown, d }
}
function paintContacts(rows, sections, filter, plan, addresses, asc, cards) {
  const allow = contactFilter(s,filter,plan)
  const mask = s.overviewDesk?.mask(rows,filter,plan)
  const local = s.entities.filter(e=>allow(e) && (!mask || mask(e)))
  const list = sections.split(local,addresses,filter,plan,asc)
  const schema = plan?.fields.join(',') || ''
  const plotted = s.route?.selected()
  if (!list.length) {
    if (!rows.firstElementChild?.classList.contains('empty')) rows.innerHTML = '<div class="empty">当前区域没有此类目标</div>'
  } else {
    const cache = new Map(
      [...rows.children].map((n) => [
        n.dataset.lost ||
          (n.dataset.scope
            ? 'scope-' + n.dataset.scope
            : n.dataset.hop
              ? 'far-' + n.dataset.hop
              : n.dataset.select),
        n,
      ]),
    )
    const order = []
    for (const e of list) {
      let n = cache.get(e.id)
      if (e.lost) {
        if (!n?.dataset.lost) {
          const lost = document.createElement('button')
          lost.className = 'row lost'
          lost.disabled = true
          lost.dataset.lost = e.id
          lost.title = '此目标已离开监测范围，松开按键后清除'
          lost.innerHTML = icon('minus', 15) + '<span class="name"></span><small>已离开</small>'
          lost.children[1].textContent = e.name || '航点'
          n?.replaceWith(lost)
          n = lost
        }
        order.push(n)
        cache.delete(e.id)
        continue
      }
      if (n?.dataset.lost || (n && !e.group && !e.remote && (n.dataset.schema || '') !== schema)) {
        n.remove()
        n = null
      }
      if (e.group) {
        n ??= document.createElement('button')
        sections.draw(n, e)
        order.push(n)
        cache.delete(e.id)
        continue
      }
      if (!n) {
        n = document.createElement('button')
        if (e.remote) n.dataset.hop = e.code
        else {
          n.dataset.select = e.id
          if (schema) n.dataset.schema = schema
        }
        n.innerHTML =
          '<i></i><span class="name"></span><span class="range"></span>' +
          (plan && !e.remote
            ? '<span class="readings"></span>'
            : '<span class="velocity" title="相对速度 · 按相邻快照估算（m/s）"></span>')
      }
      if (e.remote) {
        if (n.dataset.navRef !== rows.dataset.navRef) n.dataset.navRef = rows.dataset.navRef
        const cls = 'row outbound ' + e.kind + (directory.focused() === e.code ? ' active' : '') +
          (plotted === e.code ? ' plotted' : '')
        if (n.className !== cls) n.className = cls
        if (n._destination !== e.remote) {
          n._destination = e.remote
          paintContactIcon(n.children[0], contactStyle(s, e), 17)
          n.title = e.name + ' · ' + e.remote.tooltip + ' · ' + e.remote.route + ' · 双击出发'
          n.children[1].textContent = e.kind === 'station' ? e.remote.rowLabel : e.name
          n.children[2].textContent = e.remote.distance
          n.children[3].title = '预计折航时长，含校准'
        }
        const estimate = standbySeconds(s, e.remote.i, e.remote.seconds).toFixed(1) + ' s'
        writeReading(n.children[3], estimate)
        order.push(n)
        cache.delete(e.id)
        continue
      }
      const cls =
        'row ' +
        e.kind +
        (s.selected === e.id ? ' active' : '') +
        (e.joined ? ' joined' : '') +
        (targets.has(e.id) ? ' pinned' : targets.acquiring(e.id) ? ' acquiring' : '') +
        (plan ? ' watch-grid' : '') +
        (plotted === e.id ? ' plotted' : '')
      if (n.className !== cls) n.className = cls
      const track = targets.track(e.id)
      n.toggleAttribute('data-aimed', !!track && e.id === s.fireControl?.directed())
      if (track) {
        if (n.dataset.sensor !== String(track.channel)) {
          n.dataset.sensor = track.channel
          n.children[1].dataset.track = track.channel
        }
        if (targets.acquiring(e.id)) n.style.setProperty('--scan-end', String(scanFraction(track)))
      } else if (n.dataset.sensor) {
        delete n.dataset.sensor
        delete n.children[1].dataset.track
        n.style.removeProperty('--scan-end')
      }
      let card = cards.get(e.id)
      if (!card) {
        card = contactCard(e, plotted)
        cards.set(e.id, card)
      }
      const { legal, mark, title, shown, d } = card
      paintWarrant(n, legal)
      paintShading(n, plan, s, e, legal)
      paintContactIcon(n.children[0], mark, 17)
      if (n.title !== title) n.title = title
      const name = n.children[1],
        range = n.children[2]
      if (name.textContent !== shown) name.textContent = shown
      writeReading(range, d)
      if (plan) paintReadings(n.children[3], plan, s, e)
      else {
        const mineral = filter === 'asteroid'
        const velocity = String(mineral ? e.hp : sections.column.value(e))
        const note = mineral ? '剩余储量' : sections.column.note()
        if (n.children[3].title !== note) n.children[3].title = note
        writeReading(n.children[3], velocity)
      }
      order.push(n)
      cache.delete(e.id)
    }
    // Drop departed rows first. Otherwise one ship leaving near the top
    // detaches and reattaches every row below it, including a focused row.
    for (const n of cache.values()) n.remove()
    for (let i = 0; i < order.length; i++) {
      const node = order[i]
      const before = rows.children[i] || null
      if (before === node) continue
      if (node.parentElement === rows && rows.moveBefore) rows.moveBefore(node, before)
      else rows.insertBefore(node, before)
    }
  }
}
function commands() {
  const far = directory.show()
  const e = s.target()
  claimIndicator(s,far?null:e)
  const canFollow = !far && view.available && canFollowSight(e)
  const chase = $('#sight-follow')
  if (chase.hidden === !!canFollow) chase.hidden = !canFollow
  if (!canFollow && view.isFollowing()) view.followSight(false)
  if (far) {
    s.contactCard?.clear()
    return law.safety.readout()
  }
  const grace = arrivalTime(s, e)
  const officerHull = (e?.kind === 'guard' || portWorker(e)) && s.features?.safety ? vesselInfo(vesselID(e), s.catalog) : null
  const label =
    e?.kind === 'asteroid' && s.filter === 'asteroid'
      ? dist(e.distance) + ' · ' + e.hp + '/' + e.maxHp + ' 份'
      : e
        ? (grace
            ? '抵达保护 ' + grace + 's'
            : officerHull
              ? esc(officerHull.name) + '级'
              : vesselID(e) === 18
                ? '求救信号'
                : vesselID(e) === 16
                  ? '采掘驳'
                  : targetTag(e) ? targetTag(e) : e.kind === 'beacon'
                    ? '港区补给'
                    : e.kind === 'ferry'
                      ? '归港指引'
                      : wingNote(e, s.scene.sector.id, s) || kinds[e.kind]) +
          ' · ' +
          (e.docked ? '已停靠' : dist(e.distance)) +
          (e.kind === 'trader' && !portWorker(e) && !targetTag(e) ? oreDetail(s, e) : '')
        : '选择总览中的目标'
  const legal = warrant(s, e)
  law.safety.readout(e, legal)
  const mark = contactStyle(s, e)
  const mode = publicMode(s, e)
  const pairPlayer = e?.kind === 'player' && e.id !== s.id && !s.self?.docked && !e.docked
  const localBody = view.available && (pairPlayer || e?.kind === 'gate' || e?.kind === 'station')
  const localStation = e?.kind === 'station' && !s.self?.docked
  const wharf = localStation && stationBrief(s)
  const glyph = localBody
    ? `<button type="button" data-act="pair" class="subjectThumb" aria-label="${pairPlayer ? '双舰同框' : '查看本地天体与设施'}" title="${pairPlayer ? '与本舰同框' : '与本地天体同框'} [Shift+V]" style="color:` +
      (mark.tone || 'var(--aqua)') +
      '">' +
      (wharf?.image || icon(pairPlayer ? 'fleet' : 'planet', 19)) +
      '<em>同框</em></button>'
    : officerHull
      ? '<button type="button" class="subjectThumb watch-hull" data-act="inspect" aria-label="查看' +
        esc(officerHull.name) +
        '级档案" title="' +
        esc(officerHull.family) +
        ' · ' +
        officerHull.length +
        ' m · 查看舰型档案 [P]"><img alt="" src="media/hulls/' +
        vesselID(e) +
        '.webp"></button>'
      : '<span class="subjectThumb" style="color:' +
        (mark.tone || 'var(--aqua)') +
        '">' +
        cargoIcon(e, mark.glyph) +
        '</span>'
  // A changing distance must keep the pressed control and keyboard focus.
  // A different contact must get fresh controls, even for identical actions.
  const sector = s.scene?.sector
  const owner = [sector?.id, sector?.orbit || 0, e?.id].join(':')
  html(
    '#subject',
    glyph +
      '<div><b>' +
      (mode ? '<span class="capital-mode">' + mode[0] + '</span>' : '') +
      personalLabel(s, legal?.owner) +
      esc(e?.name || s.name) +
      '</b><small></small></div>' +
      (e?.kind === 'asteroid' && s.features?.mining && !s.self?.docked
        ? oreLink()
        : trackedVessel(e) && !s.self?.docked
          ? '<button type="button" class="meet-link" data-act="parallel" title="并航仪 · 预报间距，匹配速度 [Alt+R]">' +
            icon('ruler', 15) +
            '并航仪</button>'
          : linkTag(contactLink(s, e))),
    owner,
  )
  const officer = patrolOn(s, e)
  const underWatch = officer?.flag === 'marshal' && !legal?.open
  const cover = shelter(s,e?.id)
  const identity = cover ? ' · '+cover : underWatch
    ? ' · 被巡缉'
    : legal?.short && (legal.player || legal.hostile || ['police', 'marshal', 'sentry'].includes(legal.tag))
      ? ' · ' + legal.short
      : ''
  const activity = portActivity(e) || attentionText[legal?.pressure]
  const salvage = ruinOrder(s.self, e)
  const gateInfo = gateReadout(e, coolingBerth(s))
  const denied = localStation && stationIssue(s)
  const rangeLine = salvage ? '外缘 ' + dist(e.distance) + ' · ' +
    (salvage.seconds ? salvage.label + ' ' + salvage.seconds + 's' : salvage.op === 'open' ? '可拾取' :
      e.badge === '已拾空' ? '已拾空' : '拾取 ≤ 2.5 km')
    : wharf
    ? '距引航标 ' + dist(e.distance) + ' · ' +
      (denied ? '不可停靠' : wharf.hull.capital ? '旗舰泊位' : '跨 ' + wharf.size)
    : portWorker(e) ? dist(e.distance) : gateInfo
    ? gateInfo.line
        .split(' · ')
        .map((part) => '<span>' + esc(part) + '</span>')
        .join(' ')
    : label
  html('#subject > div > small', rangeLine + identity + (activity ? ' · ' + activity : ''))
  $('#subject').title = [
    mode && mode[1],
    localStation && stationNote(s),
    localStation && canMeasurePort(s, e) && !s.self?.docked && '右键空间站选「近看系泊臂」，V 换镜头，R 返回本舰',
    localStation && (s.me?.rimM
      ? '站距从本舰回转范围外缘量至引航标，点击「同尺」查看坞口'
      : '站距从本舰中心量至引航标，点击「同尺」查看坞口'),
    e?.kind === 'beacon' && e.variant === 9182 && 'A 穿越三道货运环，V 切换七处镜头，点「栈桥」近看勤务车，R 返回本舰',
    salvage?.why || salvage?.detail,
    portSignal(e, s.entities),
    gateInfo?.detail,
    legal?.note,
    underWatch && '巡缉不授予旁观者交战许可',
    legal && '点击左上角安等查看规约',
  ]
    .filter(Boolean)
    .join(' · ')
  const field = s.contactCard?.present(e)
  const options = []
  if (s.self?.docked) {
    options.push(['market', '市场', 'B'], ['ship', '整备', 'I'], ['undock', '离港', 'D'])
    if (e) options.push(['focusTarget', '查看', 'V', 'focus'])
  } else if (e) {
    options.push(['lock', '', 'L', 'target'], ['focusTarget', '查看', 'V', 'focus'])
    if (!e.docked) {
      options.push(['approach', '接近', 'Q'], ['orbit', '环绕', 'W'])
      if (field) options.push(['hold', '保持', 'E'])
      if (slipAnchor(e)) options.push(['slip', '滑跃', 'S'])
      if (nearVerb(e)) {
        const berth = e.kind === 'habitat' && citadel(s, ticketOf(e))
        options.push([jobFor(e), berth ? '设施' : nearVerb(e), 'A', e.kind])
        if (berth) options.push(['citadelDock', dockLabel(s, berth, e), 'D', 'dock'])
        if (canMeasurePort(s, e)) options.push(['portScale', '同尺', '', 'ruler'])
        if (['depot', 'habitat'].includes(e.kind) && hasTarget(s, e))
          options.push(['attack', legal?.risk ? '交战…' : '攻击', circuits.plan() ? '1' : 'F1'])
      } else if (e.kind === 'asteroid') options.push(['mine', '采矿', circuits.plan() ? '2' : 'F2'])
      else if (e.kind === 'flotsam' || (e.kind === 'wreck' && e.livery & 4))
        options.push(['salvage', e.kind === 'wreck' ? '查看残骸' : '打开货柜', 'A'])
      else if (salvage) options.push(['salvage', salvage.label, 'A', 'cargo', salvage.why])
      else if (e.kind === 'wreck') options.push(['salvage', '打捞', 'A'])
      else if (e.kind === 'echo') options.push(['recover', '解码', 'A', 'echo'])
      else if (e.kind === 'breach') options.push(['scan', '裂隙', 'X', 'breach'])
      else if (e.kind === 'ferry') options.push(['returnHome', '归港', 'A', 'dock'])
      else if (e.kind === 'siphon' || (e.kind === 'landmark' && e.variant === 1))
        options.push(['sample', e.kind === 'siphon' ? '集能' : '校准', 'A'])
      else if (e.kind === 'landmark') options.push(['orbits', '航图', 'A', 'planet'])
      else if (e.kind === 'relay') options.push(['guild', '领地', 'G'])
      else if (e.kind === 'station') {
        options.push([denied ? 'stationDock' : 'dock', denied ? '拒泊' : '停靠', 'D', 'dock', denied])
        if (canMeasurePort(s, e)) options.push(['portScale', '同尺', '', 'ruler'])
      }
      else if (e.kind === 'gate')
        options.push(['gateWatch', '动态', 'Alt+G', 'radar'], ['useGate', '过门', 'D', 'gate'])
      else if (e.id === s.scene.rescue?.id) options.push(['rescueDesk', '搜救', 'Alt+K', 'rescue'])
      else if (e.id === s.scene.convoy?.id) options.push(['escort', '跟随', 'A', 'orbit'])
      else if (legal?.protection || hasTarget(s, e))
        options.push(['attack', legal?.risk ? '交战…' : '攻击', circuits.plan() ? '1' : 'F1'])
      else if (e.kind !== 'player' && e.kind !== 'drone') options.push(['fleet', '舰队', 'F'])
    }
  }
  if (e?.kind === 'beacon' && e.variant === 9182 && !s.self?.docked) {
    const i = options.findIndex(([op]) => op === 'fleet')
    if (i >= 0) options.splice(i, 1)
    const lens = options.find(q => q[0] === 'focusTarget')
    if (lens) lens[1] = '观港'
    const platform = view.watchingBay() ? ['bayReturn', '回舰', 'R', 'ship'] : ['bayLookout', '栈桥', '', 'focus']
    options.splice(2, 0, ['skyway', '穿越', 'A', 'approach'], platform)
  }
  if (s.scene?.rift?.objective && targetTag(e)) {
    const replace=options.findIndex(x=>x[0]==='fleet')
    if(replace>=0)options.splice(replace,1)
    // Keep attack available on hostile vessels. Flight instruments open the
    // local task view for logistics hulls, relays and cargo.
    if (options.length<(field?7:6) || !['raider','warden'].includes(e.kind))
      options.push(['opWatch','行动','A','battle'])
  }
  if (e?.kind === 'trader' && e.id.startsWith('pc')) {
    const i = options.findIndex((x) => x[0] === 'fleet')
    if (i >= 0) options.splice(i, 1)
    options.push(['packets', '班次', 'Alt+L', 'tasks'])
  }
  if (e?.kind === 'player') options.push(['inspect', '档案', 'P', 'player'])
  if (npcHull(vesselID(e))) options.push(['inspect', '档案', 'P', 'ship'])
  if (pilotingPod(s)) {
    for(let i=options.length-1;i>=0;i--){
      if (options[i][0] === 'salvage' && (e.kind === 'flotsam' || (e.kind === 'wreck' && e.livery & 4))) continue
      if (['lock','attack','mine','assist','salvage','recover','sample','escort','rescueDesk','scan'].includes(options[i][0])) options.splice(i,1)
    }
    if (!s.self.docked && e?.kind==='vacant') options.unshift(['takeShip','登舰','','ship'])
  }
  html(
    '#commands',
    options
      .map(([op, text, key, shape, blocked]) => {
        const name = text || '锁定目标'
        const title = op === 'salvage' && salvage ? (salvage.why || salvage.detail) + ' [A]' :
          op === 'bayLookout' ? '近看值班栈桥 · 滚轮或双指缩放，拖动平移' :
          blocked || (op === 'portScale' ? (e.kind === 'habitat' ? '本舰与设施' : '本舰与空间站') + '同尺对照 · 正交投影' : name + (key ? ' [' + key + ']' : ' · 距舰体 6,500 m 内') + (op === 'slip' ? ' · 距离至少 150 km，消耗 35 能量' : ''))
        return (
          '<button ' + (blocked ? 'disabled ' : '') + 'data-act="' +
          op +
          '" class="' +
          (op === 'attack' ? (legal?.risk ? 'restricted' : 'hostile') : '') +
          '" title="' +
          esc(title) +
          '" aria-label="' +
          esc(blocked || name) +
          '">' +
          icon(shape || op, 16) +
          text +
          '</button>'
        )
      })
      .join(''),
    owner,
  )
  // The receiver can finish a scan between pointerdown and pointerup on
  // another command. Only the lock button's presentation changes here.
  const engage = $('#commands [data-act="attack"]')
  if (engage && e) {
    const main = circuits.primaryTarget()
    const issued = main === e.id
    const status = issued ? (targets.acquiring(e.id) ? '取消攻击' : '停火') :
      legal?.risk ? '交战…' : main ? '转火' : '攻击'
    const verb = issued ? status : '主组' + status
    const tip = verb + ' [' + (field || circuits.plan() ? '1' : 'F1') + ']' + (legal?.note ? ' · ' + legal.note : '')
    const protectedMark = !issued && !!field?.shielded
    const label = protectedMark ? '防护' : issued ? (targets.acquiring(e.id) ? '撤回' : '停火') : status
    const detail = protectedMark ? (legal?.blocked || '目标受保护 · 先完成当前行动步骤') : tip
    const action = protectedMark ? '目标受保护' : status
    if (engage.disabled!==protectedMark) engage.disabled=protectedMark
    if (engage.lastChild?.nodeValue !== label) engage.lastChild.nodeValue = label
    if (engage.title !== detail) engage.title = detail
    if (engage.getAttribute('aria-label') !== action) engage.setAttribute('aria-label',action)
    engage.toggleAttribute('data-issued',issued)
  }
  const jump = gateInfo && $('#commands [data-act="useGate"]')
  if (jump) {
    const tip = '过门 [D] · ' + gateInfo.detail
    if (jump.dataset.clearance !== gateInfo.state) jump.dataset.clearance = gateInfo.state
    if (jump.title !== tip) {
      jump.title = tip
      jump.setAttribute('aria-label', tip)
    }
  }
  const slip = $('#commands [data-act="slip"]')
  if (slip && e) {
    const why = s.self ? slipBlock(e, s.self.energy, orbitOf(s)) : '正在同步航行数据'
    const title =
      why ||
      '滑跃 [S] · 距离至少 150 km，消耗 35 能量 · 落距 ' +
        ((s.features?.rangeSlip && s.slipRange) || 2) +
        ' km'
    if (slip.title !== title) {
      slip.title = title
      slip.setAttribute('aria-label', why ? '滑跃 · ' + why : '滑跃')
    }
    if (slip.disabled !== !!why) slip.disabled = !!why
  }
  const lock = $('#commands [data-act="lock"]')
  if (lock && e) {
    if(e.kind==='defender'){lock.disabled=true;lock.title='防卫导弹不可锁定';return}
    if (lock.disabled!==!!cover) lock.disabled=!!cover
    const state = cover ? 'sheltered' : targets.has(e.id) ? 'pinned' : targets.acquiring(e.id) ? 'acquiring' : ''
    const title = targets.hint(e.id) + ' [L]'
    const name = cover ? cover + ' · 目标不可锁定' : targets.label(e.id)
    if (lock.className !== state) lock.className = state
    if (lock.title !== title) lock.title = title
    if (lock.getAttribute('aria-label') !== name) lock.setAttribute('aria-label', name)
  }
  if (field) s.contactCard.update(e)
}
function select(id, retainFilter = false) {
  law.safety.cancelReview()
  if (!s.entities.some((e) => e.id === id) || id === s.id) return
  directory.clear()
  s.landing = null
  s.selected = id
  s.fireControl?.choose(id)
  audio.cue('select')
  if (!retainFilter) sections.reveal(s.entities.find(e => e.id === id))
  if (!retainFilter && !s.watchlist.current() && !$('#rows [data-select="' + id + '"]')) s.filter = 'all'
  overview()
  if (s.scene?.rift?.objective && s.me && s.self && s.brief && s.catalog) hud.refreshContacts()
  s.vertical.render()
  if (!retainFilter) $('#rows .active')?.scrollIntoView({ block: 'nearest' })
}
let pairInDock = false
function closePair() {
  if (!view.leaveWorld()) return false
  if (pairInDock && s.self?.docked) {
    s.exterior = false
    hud.redraw()
  }
  pairInDock = false
  return true
}
function canFollowSight(e) {
  return (
    e &&
    !e.docked &&
    e.action !== 'cross' &&
    e.id !== s.id &&
    s.self &&
    !s.self.docked &&
    !['align', 'spool', 'slip', 'cross', 'jump', 'dock'].includes(s.self.action)
  )
}
// A pilot can append one transit to an already committed gate flight.
// The original landing, including a selected stand-off, stays untouched.
function flightGate() {
  const m = s.self
  if (!s.features?.gateFlight || !s.scene || !m || m.fix || m.inbound?.intercept || m.wing || m.pilotage || m.gateMode) return null
  if (m.action === 'cross' && m.target?.startsWith('way-'))
    return gateDest(stars[s.scene.sector.id], Number(m.target.slice(4)))
  if (m.action === 'slip') {
    const e = s.entities.find((q) => q.id === m.target && q.kind === 'gate')
    if (e && e.variant > 0) return e.variant - 1
  }
  return null
}
// Select a surveyed address. Do not pass a belt ID to a lock, an approach,
// or the extraction controller. Real deposits arrive in the next snapshot.
function findBelt(item = 0, travel = false) {
  if (!s.scene || !s.self || underway(s)) return toast('抵达航区后可选择矿带')
  const a = stars[s.scene.sector.id]
  const prior = directory.focused()
  const other = a.belts.filter(([i]) => i !== orbitOf(s))
  const [way] =
    (!travel && s.filter === 'asteroid' && other.find(([i]) => prior === 'way-' + i)) ||
    other.find(([, material]) => material === item) ||
    other[0] ||
    []
  if (way == null) return toast('本星系没有其他矿带')
  // The campaign orders a voyage, not an overview change. On narrow
  // bridges expanding the overview would hide the next tutorial step.
  if (travel) return travelTo(s, send, route, toast, way)
  s.assay?.close()
  s.passing?.close()
  s.watchlist.builtin()
  sections.clearOrder()
  directory.clear()
  s.filter = 'asteroid'
  s.selected = ''
  makeSpace()
  fold('List', false)
  overview()
  directory.process({ hop: 'way-' + way })
  $('#rows [data-hop="way-' + way + '"]')?.scrollIntoView({ block: 'nearest' })
  toast('已定位矿带 · S 折航 · 抵达后 2 采矿', false)
}
function act(op, subject, offsetKM = 0) {
  if (op === 'bayReturn') {
    if (!view.watchingBay()) return
    if (innerWidth < 900) fold('List', true)
    op = 'reset'
  }
  const arms = op === 'armLookout'
  const bay = op === 'bayLookout'
  if (bay) {
    const lift = s.target()
    if (s.self?.docked || lift?.kind !== 'beacon' || lift.variant !== 9182) return
    op = 'focusTarget'
  }
  if (arms) {
    if (s.self?.docked || s.target()?.kind !== 'station' || !canMeasurePort(s, s.target())) return
    op = 'focusTarget'
  }
  if (op === 'crewInvite') {
    const q = s.entities.find((e) => e.id === subject && e.kind === 'player')
    if (!q || !canRecruit(s, q.id)) return toast('无法邀请这名飞行员', false)
    return panel.open('fleet', { tab: 'muster', candidate: q.id, who: q.name, msPage: 'invite' })
  }
  if (op === 'wingSigns') {
    s.hideWingNumbers = !s.hideWingNumbers
    return
  }
  if (op === 'gunPost') return s.gunPost.open()
  if (practicing && ['guest','newPilot','reconnect'].includes(op)) return
  if (coolingBerth(s) && ['undock','castoff','lightDesk','leaveShip','returnShip','takeShip','eject'].includes(op)) return toast(portWarning(s),false)
  if (s.self?.shuttle && ['undock', 'castoff', 'lightDesk', 'leaveShip', 'returnShip'].includes(op))
    return toast('客运途中，请等候抵达或取消行程', false)
  law.safety.cancelReview()
  if (op === 'casualties') return s.reports.open(subject)
  if (op === 'markWreck') {
    const e = s.target()
    if (!e || (e.kind !== 'flotsam' && !(e.kind === 'wreck' && e.livery & 4)) || s.self.docked)
      return toast('请先选中本航区的残骸或货柜', false)
    return charter.access(panel,'directory',{bookPane:'new',importIndex:-2,
      wreckMark:{target:e.id,origin:s.scene.sector.id+1,item:orbitOf(s),name:e.name}})
  }
  if (op === 'siloGuide' || op === 'siloLink') {
    const id = subject || s.target()?.id
    const guide = (port) => charter.access(panel, 'stead', { focusPost: port || 0, yardTab: 'schedules' })
    if (op === 'siloGuide') return guide(s.entities.find((e) => e.id === id)?.silo?.port)
    return siloDecision(s, id, send, toast, guide)
  }
  if (op === 'campaign') return panel.open('guild', { tab: 'campaign', warSite: Number(subject) || null })
  if(op==='dropShot'||op==='dropLoad')return circuits.release($('#drop-bank').dataset.binding,op==='dropLoad')
  if(op==='dropLens'){
    if(!view.available||s.tactical)return toast('请先返回三维视图')
    view.trajectory()
    dropStrip(s,$('#drop-bank'),$('#drop-alert'))
    return
  }
  if(op==='dropTarget'){
    const id=$('#drop-alert').dataset.shell
    if(s.entities.some(e=>e.id===id&&e.kind==='bomb'))select(id)
    return
  }
  if (op === 'probeShot' || op === 'probeLoad') return circuits.probe($('#probe-bank').dataset.binding,op === 'probeLoad')
  if (op === 'probeSignal') {
    const source=$('#probe-wave').dataset.source
    if (s.scene?.fields?.some(f=>f.ship===source&&f.kind==='stasisWave'))select(source)
    return
  }
  if (op === 'warpCore') return circuits.screen($('#core-stabilizer').dataset.binding,true)
  if (op === 'fieldScreen') return circuits.screen($('#field-screen').dataset.binding)
  if (op === 'fieldSource') {
    if (s.self?.interdiction?.source) select(s.self.interdiction.source)
    return
  }
  if (op === 'leaveField') {
    const reading=s.self?.interdiction
    if (!reading?.depth || reading.immune || !s.scene || s.self.docked) return
    if (send('move',flightCommand(s.scene.sector,{mode:'leaveField',value:s.self.class || 0}))) route.interrupt()
    return
  }
  if (op === 'claimCourse') {
    if (!s.entities.some(e => e.id === subject && e.chain)) return
    if (s.selected !== subject) select(subject)
    return panel.open('ship', claimCourse(s), true)
  }
  if (op === 'shipSystems') return charter.access(panel,'systems')
  if (op === 'fleetBoard') return charter.access(panel,'systems',{sysTab:'team'})
  if (op === 'podWard') return charter.access(panel, 'clinic', { clinicTab: 'ward' })
  if (['leaveShip','eject','takeShip','podHangar','returnShip','collectBerth','starter','locateShip','dismissEscape','podDestruct','cancelDestruct'].includes(op)) return lifeSupport(op,subject)
  if (op === 'cancelShuttle') return send('shuttle',{mode:'cancel'})
  if (op === 'citadelScale') {
    const site = citadel(s, Number(subject))
    if (!measurable(s, site)) return toast('本星系已找不到这座设施')
    return import('./portscale.js').then(({ comparePort }) => {
      const current = citadel(s, site.id)
      if (measurable(s, current) && current.variant === site.variant && current.port === site.port)
        comparePort(s, s.self.class || 0, 'c' + site.id)
    }).catch(() => toast('无法打开同尺对照，请检查三维显示'))
  }
  if (op === 'navChannel') return charter.access(panel,'stead',{yardTab:'radio',focusPost:s.scene?.navigation?.jammer||0})
  if (op === 'postIntel') return charter.access(panel, 'survey', { signalPane: 'intel', intelID: Number(subject) })
  if (op === 'citadelVisit' || op === 'citadelRename') {
    const ref = Number(subject) || s.self.citadel
    const edit = op === 'citadelRename'
    if (edit && !citadel(s, ref)?.owner) return toast('需要城塞管理权限')
    return charter.access(panel, 'stead', { focusPost: ref, yardTab: edit ? 'policy' : 'home', editTitle: edit })
  }
  if (op === 'citadelWarp' || op === 'citadelPlot') {
    const site = citadel(s, Number(subject))
    const issue = warpIssue(s, site)
    if (issue) return toast(issue)
    if (op === 'citadelPlot') return s.approachPlan.citadel(site)
    route.interrupt()
    return send('explore', flightCommand(s.scene.sector, { mode: 'yard', ref: site.id, rangeKm: offsetKM }))
  }
  if (op === 'citadelDock' || op === 'dock' && ticketOf(s.target()) && s.target().kind === 'habitat') {
    const ref = Number(subject) || ticketOf(s.target())
    const issue = dockIssue(s, citadel(s, ref))
    if (issue) {
      s.request()
      return toast(issue)
    }
    route.interrupt()
    return send('dock', flightCommand(s.scene.sector, {mode:'citadel',ref}))
  }
  if (op==='stationSection' && s.self?.docked && !s.self.citadel && !s.self.shuttle && s.scene) {
    const sector=s.scene.sector.id,way=orbitOf(s)
    return import('./portscale.js').then(({comparePort})=>{
       if(s.self?.docked&&!s.self.citadel&&s.scene?.sector?.id===sector&&orbitOf(s)===way)
         comparePort(s,s.self.class||0,'p'+way,true)
    }).catch(()=>toast('无法打开坞口剖面，请检查三维显示'))
  }
  if (op === 'portScale') {
    const station = s.target()
    if (!canMeasurePort(s, station)) return
    const sector = s.scene.sector.id, way = orbitOf(s)
    return import('./portscale.js').then(({ portScale }) => {
      if (s.scene?.sector?.id === sector && orbitOf(s) === way && s.target()?.id === station.id)
        portScale(s, station)
    }).catch(() => toast('无法打开同尺对照，请检查三维显示'))
  }
  if (op === 'returnXL') {
    if (s.self.docked || s.catalog?.hulls?.[s.self.class]?.capital !== 2) return
    route.interrupt()
    return send('dock')
  }
  if (op === 'stationDock' || (op === 'dock' && s.target()?.kind === 'station')) {
    if (s.self.docked || s.target()?.kind !== 'station') return
    const issue = stationIssue(s)
    if (issue) return toast(issue, false)
    route.interrupt()
    return send('dock', flightCommand(s.scene.sector, { mode: 'port', value: orbitOf(s) }))
  }
  if (op === 'activePost')
    return charter.access(panel, 'stead', { focusPost: s.self?.antenna?.id, yardTab: 'home' })
  if (op === 'battery' || op === 'law') return panel.open('ship', { tab: 'battery', records: op === 'law' })
  if (op === 'offerDuel') return law.duel('offer')
  if (op === 'acceptDuel') return law.duel('accept')
  if (op === 'declineDuel') return law.duel('decline')
  if (op === 'findBelt' || op === 'oreTrip') return findBelt(subject, op === 'oreTrip')
  if (op === 'stayOutside') {
    const f = manifest(s)
    if (!f?.inbound?.dock || !f.inbound.order || subject !== f.inbound.order || f.aligning) return
    const ok = send(op, flightCommand(s.scene.sector, { value: f.to, ref: f.inbound.order }))
    if (ok) route.interrupt()
    return ok
  }
  if (op === 'queueGate') {
    const value = flightGate()
    if (value == null) return
    const id = s.scene.sector.id
    route.interrupt()
    return send('jump', { value, origin: id + 1, target: gateKey(id, value) })
  }
  if (op === 'assay') return s.assay.toggle(subject === 'job')
  if (op === 'castoff') {
    const station = s.entities.find((e) => e.kind === 'station')
    if (!s.features?.castoff || !s.self?.docked || !station) return
    route.interrupt()
    return send(op, flightCommand(s.scene.sector, { target: station.id }))
  }
  if (op === 'castoffCamera') {
    if (s.self?.action === 'castoff' && s.self.helm?.departure && view.available && !s.tactical) {
      view.castoffCamera(true)
      syncCastoff($('#banner'), s, view)
    }
    return
  }
  if (op === 'berthCamera') {
    if (s.self?.action === 'dock' && s.self.helm?.berth && view.available && !s.tactical) {
      view.berthCamera(s.self.target)
      syncBerth($('#banner'), s, view)
    }
    return
  }
  if (op === 'miningPower') return s.assay.power()
  if (op === 'oreBlueprint') return s.assay.design()
  if (op === 'parallel' || op === 'directory' || op === 'rangeDial') s.assay.close()
  if (op === 'rangeDial') {
    if (s.rangeDial.close()) return
    if (!view.available || s.tactical) return toast('请先返回三维视图')
    if (!s.rangeDial.available()) return toast('请在本地航区飞行时使用航迹盘')
    closePair()
    if (s.wayGlass.active()) s.wayGlass.toggle()
    s.finder.close(false)
    s.vertical.close()
    s.soundings.close()
    s.passing.close()
    if (document.body.classList.contains('cinema')) act('hide')
    makeSpace()
    s.rangeDial.open()
    return
  }
  if (op === 'helmSeat') {
    if (!view.available || s.tactical) return toast('请先返回三维视图')
    if (!view.helmSeat()) toast('请在本地航区自由飞行时进入第一人称')
    return
  }
  if (op === 'followSight') {
    if (!view.available || s.tactical) return toast('请先返回三维视图')
    if (view.isFollowing()) {
      view.followSight(false)
      return
    }
    if (directory.distant() || !canFollowSight(s.target())) return toast('请在本地航区选择在航目标')
    closePair()
    s.finder.close()
    s.vertical.free()
    s.soundings.close()
    s.rangeDial.close(true)
    view.followSight(true)
    return
  }
  if (op === 'turnOut') return turnOut(s, toast)
  if (op === 'lightDesk') return s.lightDesk.open()
  if (op === 'opArchive') return charter.access(panel,'operations',{opFamily:'journal'})
  if (op === 'opRecovery') return charter.access(panel,'survey',{signalPane:'recovery'})
  if (op === 'opWatch') {
    const field=s.scene?.rift?.objective
    if (!field) return toast('现场已关闭',false)
    return panel.open('tasks',{tab:'operations',opPlan:field.plan,opFamily:field.family,opReading:true})
  }
  if (op === 'rescueDesk') return s.rescue.toggle(true)
  if (op === 'rescue') return s.rescue.toggle()
  if (op === 'parallel') return s.passing.toggle()
  if (op === 'quay') return s.quay.open(s.selected)
  if (op === 'commitFold') {
    const dest = holdAt(s)
    if (wingStatus(s, dest)) return panel.open('fleet', { tab: 'wing' })
    if (dest < 0) return toast('定向已取消', false)
    return travelTo(s, send, route, toast, dest)
  }
  if (op === 'recordPass') {
    const m = s.self
    if (m?.action !== 'cross') return toast('请在折航途中记录位置', false)
    const item = orbitOf(s),
      value = Number(m.target.slice(4))
    if (inDeep(item) || inDeep(value)) return toast('请在两个固定航点之间记录途中位置', false)
    if ((s.brief?.career?.markers?.length || 0) >= 32) return toast('航标已满，请先整理个人航标', false)
    return send('bookmark', { mode: 'pass', item, value, origin: s.scene.sector.id + 1 })
  }
  if ((op === 'inspectPort' || op === 'compareSites') && s.scene) {
    const id = s.scene.sector.id, start = orbitOf(s)
    const along = op === 'compareSites'
    const way = along && Number.isInteger(subject) ? subject : start
    if (along && !stationBrief(s, way)) return
    return import('./yardview.js').then(({ openStudy }) => {
      if (s.scene?.sector?.id === id && start === orbitOf(s))
        openStudy(s, id, way, (opts) => panel.open('map', { tab: 'orbits', ...opts }), along)
    }).catch(() => toast('无法打开设施检视，请检查显示设置'))
  }
  if (op === 'longwave' && s.features?.workshop && isolated(orbitOf(s)))
    return panel.open('scan', { tab: 'direction' })
  if (op === 'longwave')
    return !manifest(s) && directory.distant() ? directory.action('longwave') : s.longwave.show()
  if (op === 'soundings') return s.soundings.toggle()
  if (op === 'reset' && s.soundings.current()) return s.soundings.horizon()
  if (
    [
      'elevation',
      'gateWatch',
      'hide',
      'flightStrip',
      'focusTarget',
      'pair',
      'tactical',
      'sight',
      'optical',
      'skyScale',
      'exterior',
    ].includes(op)
  )
    s.soundings.close()
  if (op === 'elevation') return s.vertical.toggle()
  if (['focusTarget', 'pair', 'gateWatch', 'reset', 'tactical'].includes(op)) s.vertical.free()
  if (['sight', 'flightStrip', 'hide', 'optical', 'skyScale'].includes(op)) s.vertical.close()
  if (op === 'gateWatch') return s.gateWatch.toggle()
  if (op === 'packets') {
    const course = s.scene?.lines?.find((l) => 'pc' + l.code === s.selected)
    return panel.open('cargo', { tab: 'packets', line: course?.code })
  }
  if (op === 'wayGlass') return s.wayGlass.toggle()
  if (op === 'landingDesk') return s.descent.open()
  if (op === 'planetDesk') return s.planetDesk.show()
  if (op === 'skyScale') return s.watch.toggle()
  if (op === 'skyPref') return s.watch.set(!s.trueSky, false)
  if (op === 'optical') {
    if (s.finder.active()) return s.finder.glass()
    if (!s.wayGlass.observe()) return s.watch.glass()
    return
  }
  if (op === 'sight') return s.finder.look(subject)
  if (['hide', 'flightStrip', 'reset', 'focusTarget', 'pair', 'exterior'].includes(op)) s.finder.close()
  if (op === 'newPilot') {
    delete sessionStorage.swGuest
    location.assign('/?enroll=1')
    return
  }
  if (op === 'reconnect' || op === 'guest') {
    if (op === 'guest') sessionStorage.swGuest = ''
    connect()
    return
  }
  if (op === 'sound') {
    s.sound = !s.sound
    localStorage.swSound = s.sound ? 'on' : 'off'
    updateSound()
    audio.cue('click')
    return
  }
  if (op === 'pilotage') return s.pilotage.toggle()
  if (op === 'localRoute' && s.scene) {
    const link = contactLink(s, s.target())
    if (link) return panel.open('map', link.chart)
    return toast('本地航区已改变，请重新选择设施', false)
  }
  if (op === 'bay-adjacent' && s.scene) {
    const system = s.scene.sector.id,
      anchor = orbitOf(s)
    const way = companionWay(stars[system], anchor)
    if (!s.self.docked || way == null) return toast('当前港口已变更', false)
    return panel.open('map', { tab: 'orbits', sheet: 'ports', system, way, anchor })
  }
  if (op === 'bay-nearest' && s.scene) {
    const system = s.scene.sector.id
    const { way, exit } = nearestGate(system, orbitOf(s))
    return panel.open('map', {
      tab: 'orbits',
      sheet: 'gates',
      system,
      exit,
      way,
      anchor: orbitOf(s),
    })
  }
  if (op === 'bay-probe') return s.portMeter.center()
  if (op === 'bay-services') {
    if (!s.self?.docked || !s.entryRecord) return
    s.entryRecord.full = true
    s.bayCompact = false
    hud.redraw()
    return
  }
  if (op === 'port-book' && s.features?.portbook) return panel.open('map', { tab: 'travel', portBook: true })
  if (op === 'bay-memo') {
    if (!s.self?.docked || !s.entryRecord) return
    s.showEntry = !s.showEntry
    hud.redraw()
    return
  }
  if (op === 'bay-replay') {
    const r = s.entryRecord
    if (!r || !s.self?.docked || r.id !== (s.self.class || 0) || s.self.shuttle) return
    if (!view.available || s.tactical || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    act('bay-ship')
    s.entryShot = { id: r.id, frame: r.q.frame, since: performance.now(), replay: true }
    return
  }
  if (op === 'bay-collapse') {
    s.bayCompact = !s.bayCompact
    hud.redraw()
    return
  }
  if (['bay-ship', 'bay-works', 'bay-porthole', 'bay-lift'].includes(op)) {
    if (!s.self?.docked) return
    if (!view.available) return toast('机库视角需要 WebGL')
    if (op === 'bay-lift' && !s.lift.can()) return
    s.finder.close()
    s.exterior = false
    const gallery = s.pierView === 'lift' || op === 'bay-lift'
    s.entryShot = null
    s.pierView = op.substring(4)
    if (!gallery && matchMedia('(max-width:740px)').matches) s.bayCompact = true
    s.pierSeq = (s.pierSeq || 0) + 1
    view.mode(false)
    if (op === 'bay-lift') s.lift.open()
    else s.lift.sync()
    hud.redraw()
    return
  }
  if (op === 'exterior') {
    s.entryShot = null
    s.exterior = !s.exterior
    view.reset()
    if (!s.exterior) view.mode(false)
    s.lift.sync()
    hud.redraw()
    return
  }
  if (op === 'reset') {
    s.pierView = 'ship'
    if (s.self?.docked && view.available) view.mode(false)
    s.lift.sync()
    s.exterior = false
    hud.redraw()
    view.reset()
    return
  }
  if (op === 'tactical') {
    s.entryShot = null
    view.mode(!s.tactical)
    s.lift.sync()
    if (!view.available) toast('此设备无法启用 WebGL，已切换至战术视图')
    return
  }
  if (op === 'reel') {
    if (!view.available) return toast('航行镜头需要 WebGL')
    if (view.reel.active()) {
      if (view.reel.set(false)) act('hide')
      return
    }
    const full = !document.body.classList.contains('cinema')
    if (full) act('hide')
    closePair()
    s.finder.close()
    s.vertical.close()
    s.soundings.close()
    view.reset()
    view.reel.set(true, full)
    return
  }
  if (op === 'hide' || op === 'flightStrip') {
    if (op === 'hide') view.reel?.set(false)
    const strip = $('#flightStrip')
    const before = document.body.classList.contains('cinema')
    const caption = op === 'flightStrip' && (!before || strip.hidden)
    strip.hidden = !caption
    if (!caption) s.stripPick = null
    $('[data-act=flightStrip]').setAttribute('aria-pressed', String(caption))
    document.body.classList.toggle('cinema', op === 'hide' ? !before : true)
    s.combatStrip?.refresh()
    document.body.classList.toggle('clean-view', op === 'hide' && !before && subject === 'clean')
    return
  }
  if (op === 'sort') {
    if (s.watchlist.sort('distance')) return
    s.asc = !s.asc
    overview()
    return
  }
  if (op.startsWith('collapse')) {
    const k = op.slice('collapse'.length)
    const closed = !tray(k)?.classList.contains('collapsed')
    if (!closed) makeSpace()
    fold(k, closed)
    return
  }
  if (!s.self) return
  if (op === 'directory') {
    if (isolated(orbitOf(s))) return panel.open('map', { tab: 'shoals' })
    makeSpace()
    fold('List', false)
    directory.clear()
    s.watchlist.builtin()
    s.filter = directory.visible() ? 'all' : 'system'
    if (directory.visible()) s.selected = ''
    overview()
    return
  }
  if (op === 'landingChart') {
    const view = s.landing
    if (!view || view.id !== s.scene.sector.id || view.back !== orbitOf(s)) return toast('已离开接收门')
    return panel.open('map', {
      tab: 'orbits',
      system: view.id,
      way: 0,
      anchor: view.back,
      sheet: 'ports',
    })
  }
  if (op === 'receiverChart') {
    const view = receivingSite(s.scene.sector.id, orbitOf(s))
    if (!view) return toast('已离开星门航区')
    return panel.open('map', {
      tab: 'orbits',
      system: view.id,
      way: 0,
      anchor: view.back,
      sheet: 'ports',
    })
  }
  if (op === 'scopeCourse') return s.flightRecord.open()
  if (op === 'approachChart') {
    const flight = manifest(s)
    if (flight)
      return panel.open('map', {
        tab: 'orbits',
        way: flight.to,
        anchor: flight.from,
        exit: flight.exit?.id,
        sheet: flight.exit ? 'gates' : 'sights',
      })
  }
  if (op === 'seeSun') {
    const focus = seaAtlas(s.scene.sector.id, orbitOf(s))?.luminary
    if (!focus || reachKind(orbitOf(s)) === 11) return toast('本星系没有已知的特殊天象')
    panel.close()
    if (s.trueSky) s.watch.set(false)
    s.finder.close()
    s.vertical.free()
    if (s.tactical) act('tactical')
    view.reset()
    return view.sight(focus)
  }
  if (op === 'viewLine') {
    const q = lineState(s)
    if (!q) return toast('请先抵达计时点')
    if (s.trueSky) s.watch.set(false)
    return view.focus(q.id, lineAxis(q, s.me))
  }
  if (op === 'runNext' || op === 'runDismiss')
    return runAction(s, op, { select, act, open: panel.open, route, send })
  if (op === 'nextGate') return route.advance()
  if (op === 'followPlan') return route.advance(true)
  if (op === 'clearPlan') {
    if (route.going() && !s.self.docked && !underway(s)) send('stop')
    route.cancel()
    return hud.redraw()
  }
  if (op === 'seePlan')
    return panel.open('map', {
      tab: 'planner',
      item: route.end(),
      arrival: route.arrival(),
      inRoute: true,
    })
  if (op === 'focusTarget' && directory.distant()) return directory.action('locateSky')
  if (op === 'depart') return directory.action('depart')
  if (op === 'slip' && (directory.local() || directory.selected())) return directory.action('nearGate')
  if (op === 'orbits' && directory.local()) return directory.action('ephemeris')
  if (op === 'orbits') return panel.open('map', { tab: 'orbits' })
  if (op === 'chartdesk') return panel.open('map', { tab: 'orbits', way: 0 })
  if (op === 'returnHome') return travelTo(s, send, route, toast, 0, true)
  if (op === 'useGate') {
    const e = s.target()
    const id = (e?.variant ?? 0) - 1
    if (e?.kind !== 'gate' || !s.scene.neighbors.some((n) => n.id === id)) return toast('请选择有航线的星门')
    return route.useGate(id)
  }
  if (op === 'cover') {
    const safe = s.entities
      .filter((e) => ['landmark', 'ferry'].includes(e.kind))
      .sort(
        (a, b) =>
          a.distance - (a.kind === 'landmark' ? 5 : 3) - (b.distance - (b.kind === 'landmark' ? 5 : 3)),
      )[0]
    if (safe) {
      select(safe.id)
      return act(
        safe.distance >= slipSpan && !slipBlock(safe, s.self.energy, orbitOf(s)) ? 'slip' : 'approach',
      )
    }
    return
  }
  if (op === 'doSurvey') {
    const target = nearest(s)
    if (!target || target.kind !== s.catalog?.orbits?.[orbitOf(s)]?.subject)
      return toast('正在等待下一个测绘目标')
    select(target.id)
    return act('interact')
  }
  if (op === 'medals') return panel.open('profile', { tab: 'medals', item: s.brief?.career?.title ?? 0 })
  if (op === 'accord') return panel.open('tasks', { tab: 'accord' })
  if (['convoy', 'intercept', 'escort', 'shieldConvoy'].includes(op))
    return directive(s, op, { send, select, route, open: panel.open, toast })
  if (op === 'pair') {
    if (!view.available) return toast('此设备只支持战术视图', false)
    if (s.passing.active()) return s.passing.framePair()
    if (closePair()) return
    if (!s.scene || !s.self || underway(s) || ['jump', 'slip', 'align'].includes(s.self.action))
      return toast('抵达航区后再取景', false)
    const peer = s.target()
    const wing = peer?.kind === 'player' && peer.id !== s.id && !s.self.docked && !peer.docked
    const local = wing ? peer : s.entities.find((e) => e.kind === 'gate' || e.kind === 'station')
    if (!local) return toast('选择附近的飞行员，或在港区和星门附近取景', false)
    pairInDock = s.self.docked && !s.exterior
    s.exterior = true
    makeSpace()
    view.pair(s.scene.sector.id, orbitOf(s), local.id)
    hud.redraw()
    return
  }
  if (op === 'lunarFrame') {
    const m = s.self?.selene
    if (!view.available || !m?.ray || s.selected !== 'yard-' + m.id.toString(16))
      return toast('请在牵引现场查看')
    s.soundings.close()
    s.vertical.free()
    s.landing = null
    s.exterior = true
    const [x, y, z] = m.ray,
      l = Math.hypot(x, y, z) || 1
    view.focus(s.selected, { mode: 'haul', x: x / l, y: z / l, z: -y / l })
    return
  }
  if (op === 'focusTarget') {
    s.landing = null
    if (!s.target()) return toast('请先选择目标')
    if (view.available) {
      s.exterior = true
      const camera = view.focus(s.selected, bay ? { mode: 'bay' } : arms ? { mode: 'arm' } : undefined)
      const platform = view.watchingBay()
      if (platform && innerWidth < 900) fold('List', true)
      if (camera && !document.body.classList.contains('cinema')) {
        const hint = platform
          ? innerWidth < 900 ? '双指缩放 · 拖动平移 · 展开总览点「回舰」' : '滚轮或双指缩放 · 拖动平移 · V 或 R 回舰'
          : 'V 下一处 · R 返回本舰'
        toast(camera + ' · ' + hint)
      }
    } else toast('此设备只支持战术视图', false)
    return
  }
  if (op === 'inspect' && s.target()?.kind !== 'player') {
    const model = recordID(s.target())
    return panel.open('scan', { tab: 'signals', target: s.selected, item: model >= 8 ? model : 9 })
  }
  if (
    [
      'ship',
      'map',
      'market',
      'fleet',
      'cargo',
      'skills',
      'guild',
      'mail',
      'industry',
      'scan',
      'tasks',
      'distance',
      'wallet',
      'inspect',
      'settings',
      'profile',
    ].includes(op)
  ) {
    panel.open(op, {
      target: s.selected,
      ...(op === 'scan' && s.target()?.kind === 'breach' ? { tab: 'rift' } : {}),
    })
    return
  }
  if (op === 'objective') {
    if (s.self.mission === '穿越星门') return panel.open('map')
    if (s.self.mission === '星港供货') return panel.open('market')
    op = s.self.mission === '星砂采集' ? 'mine' : 'attack'
    if (op === 'attack' && !enemies.includes(s.target()?.kind)) {
      const nearest = s.entities
        .filter((e) => enemies.includes(e.kind))
        .sort((a, b) => a.distance - b.distance)[0]
      if (!nearest) return panel.open('scan', { tab: 'rift' })
      select(nearest.id)
    }
  }
  if (s.self.action === 'cross') return toast('正在折航，抵达后可操作舰船', false)
  if (op === 'sample') {
    if (!s.target()) return toast('请选择天梯或集能浮标')
    route.interrupt()
    return send('sample', { origin: s.scene.sector.id + 1, item: orbitOf(s), target: s.selected })
  }
  if (op === 'scanPulse') op = 'scan'
  if (op === 'attack') {
    if (circuits.mainToggle(subject === 'module')) return
    const activeTarget = !circuits.plan() && (s.self.fire || s.self.sensors?.fire)
    // F1 toggles its own active cycle even when the pilot is inspecting a
    // different contact. A chosen contact's action menu may retarget.
    if (activeTarget && (subject === 'module' || activeTarget === s.selected)) return send('cease')
    if (subject === 'module' && !circuits.plan() && s.fireControl?.activate(-1)) return
  }
  if (op === 'module-3' && s.features?.safety && s.target()?.kind === 'player')
    return law.safety.review(s.target())
  if (op.startsWith('module-'))
    return send('activate', { item: Number(op.split('-')[1]), target: s.selected })
  if (op.startsWith('supply-')) return send('consume', { item: Number(op.split('-')[1]) })
  if ((op === 'attack' || op === 'cycle') && s.features?.justice) {
    if (s.self.docked) return act('battery')
    if (directory.selected() || s.landing) return toast('请先选择本地航区的目标', false)
    if (!s.target()) {
      if (s.scene.rift?.objective) return toast('先选择行动目标，再下达攻击指令', false)
      const closest = s.entities
        .filter((e) => enemies.includes(e.kind))
        .sort((a, b) => a.distance - b.distance)[0]
      if (!closest) return toast('没有敌对目标 · 可在信号分析中寻找裂隙')
      select(closest.id)
    }
    return law.fire(s.self.action === 'escort' ? 'cycle' : op, s.target())
  }
  if (op === 'attack' && s.self.action === 'escort' && hasTarget(s, s.target()))
    return send('cycle', { target: s.selected })
  if (op === 'salvage') {
    const e = s.target()
    const ruin = ruinNumber(e)
    if (ruin) {
      const order = ruinOrder(s.self, e)
      if (order.why) return toast(order.why, false)
      if (order.op === 'slip') return act('slip', null, 2)
      if (order.op === 'approach') return act('approach')
      if (document.body.classList.contains('cinema')) act('hide')
      return charter.access(panel, 'stead', { yardTab: 'safety', ruin, focusPost: 0 })
    }
    if (e?.kind === 'flotsam' || (e?.kind === 'wreck' && e.livery & 4)) {
      if (document.body.classList.contains('cinema')) act('hide')
      return charter.access(panel, 'survey', { signalPane: 'recovery', chosenWreck: e.id })
    }
  }
  if (op === 'barterVisit') return charter.access(panel, 'consulate')
  if (op === 'seaDocks') return charter.access(panel, 'soundchart', { chartMode: 'harbor' })
  if (
    op === 'dock' &&
    !s.self.docked &&
    realmOf(s.scene.sector.id, orbitOf(s)) === 6694 &&
    ![11, 21].includes(reachKind(orbitOf(s)))
  )
    return charter.access(panel, 'soundchart', { chartMode: 'harbor' })
  if (op === 'fieldVisit' || op === 'listenSea' || op === 'portVisit' || op === 'passages') {
    if (document.body.classList.contains('cinema')) act('hide')
    if (op === 'portVisit')
      return charter.access(panel, 'stead', {
        focusPost: ticketOf(s.target()) || ticketOf(focalPoint(s)),
        yardTab: 'home',
      })
    if (op === 'passages') return charter.access(panel, 'soundchart')
    return charter.access(panel, 'survey', {
      signalPane: op === 'fieldVisit' ? 'local' : 'scan',
      seekCode: op === 'listenSea' && s.self?.prismBeacon?.code,
    })
  }
  if (op === 'skyway' || op === 'interact' && s.target()?.variant === 9182) {
    if (s.target()?.kind !== 'beacon' || s.target()?.variant !== 9182 || s.self?.docked) return
    if (underway(s)) return toast('抵达后再改变航向', false)
    const ok = send('move', flightCommand(s.scene.sector, { mode:'skyway', value:s.self.class||0, target:s.selected }))
    if (ok) route.interrupt()
    return ok
  }
  if (op === 'interact') {
    if (targetTag(s.target()) && s.scene?.rift?.objective) return act('opWatch')
    if (nearVerb(s.target())) return act(jobFor(s.target()))
    if (s.scene.rescue && s.target()?.id === s.scene.rescue.id) return act('rescueDesk')
    if (s.scene.convoy && s.target()?.id === s.scene.convoy.id) return act('escort')
    const action = {
      ferry: 'returnHome',
      landmark: orbitOf(s) === 1 ? 'sample' : 'orbits',
      siphon: 'sample',
      echo: 'recover',
      wreck: 'salvage',
      flotsam: 'salvage',
      breach: 'scan',
      station: 'dock',
      asteroid: 'mine',
      gate: 'useGate',
      relay: 'guild',
      player: 'inspect',
    }[s.target()?.kind]
    return action ? act(action) : toast('请先选中可交互的目标')
  }
  if (['attack', 'mine'].includes(op)) {
    const target = s.target(),
      kind = op === 'mine' ? 'asteroid' : 'pirate'
    if (op === 'attack' && arrivalTime(s, target)) return toast('目标仍在离门保护中')
    if (!target || (target.kind !== kind && !(op === 'attack' && hasTarget(s, target)))) {
      const candidate = s.entities
        .filter((e) => (kind === 'pirate' ? enemies.includes(e.kind) : e.kind === kind && e.hp))
        .sort((a, b) => a.distance - b.distance)[0]
      if (!candidate) return op === 'mine' ? findBelt() : toast('没有敌对目标 · 可在信号分析中寻找裂隙')
      select(candidate.id)
    }
  }
  if (op === 'lock') {
    targets.pin(s.selected, true)
    return
  }
  if (op === 'stop' && s.self.docked) return
  if (['slip', 'orbit', 'hold', 'recover', 'salvage', 'approach'].includes(op) && !s.target())
    return toast('请先选择目标')
  if (s.self.action === 'slip' && !['repair', 'claim', 'mission'].includes(op))
    return toast('滑跃已经启动，抵达后才可改变航向', false)
  if (op === 'slip' && !slipAnchor(s.target()))
    return toast('请选择空间站、星门、遗迹、裂隙或矿脉', false)
  if (op === 'slip') {
    const why = slipBlock(s.target(), s.self.energy, orbitOf(s))
    if (why) return toast(why, false)
  }
  if (
    ['attack', 'mine', 'hold', 'recover', 'salvage', 'orbit', 'stop', 'dock', 'approach', 'slip'].includes(op)
  )
    route.interrupt()
  if (op === 'slip' && s.features?.rangeSlip && (offsetKM || s.slipRange))
    return send(op, flightCommand(s.scene.sector, { target: s.selected, rangeKm: offsetKM || s.slipRange }))
  if ((op === 'orbit' || op === 'hold') && offsetKM)
    return send(op, flightCommand(s.scene.sector, { target: s.selected, value: offsetKM }))
  return send(op, { target: s.selected, ...(op === 'orbit' || op === 'hold' ? { value: s[op] } : {}) })
}
function processAction(ev) {
  if (handleBirth(ev)) return
  const gate = ev.target.closest?.('button[data-harbor]')
  if (gate && s.features?.workshop) {
    charter.access(panel, gate.dataset.harbor)
    return
  }
  const el = ev.target.closest('button')
  if (!el || el.disabled || el.closest('dialog')) return
  const d = el.dataset
  if (!d.select && !d.entity && !d.riftContact) audio.cue('click')
  if (d.opAction) return orderInSpace(d, {s, send, act, select, toast, open:panel.open, refresh: () => hud.redraw()})
  if (d.overviewLink) {
    const message = channels[s.channel]?.find(m=>m.link?.id === +d.overviewLink)
    if (message) s.overviewDesk.share.receive(message.link.code, message.name)
    return
  }
  if (d.veil && el.isConnected) return local.choose(d.veil, el)
  if (d.act === 'assay' && el.closest('.work-strip')) return act('assay', 'job')
  if (d.drawing && s.catalog && s.brief && (inspectDrawing(s, d.drawing) || slotDrawing(s, d.drawing))) {
    if (!$('#checkAction').hidden) return
    return panel.open(
      'ship',
      { tab: d.drawing.startsWith('SW2-') ? 'outfit' : 'bluefit', pattern: d.drawing },
      true,
    )
  }
  if (d.chartAt && s.scene) {
    const item = s.scene.sector.id
    if (d.chartAt === 'site') return panel.open('map', { tab: 'orbits', system: item, way: orbitOf(s) })
    return panel.open('map', { tab: 'planner', item, scope: d.chartAt })
  }
  if (d.strip) return stripCommand(s, { op: d.strip, ...d }, { route, send, toast })
  if (d.gateLog != null)
    return panel.open('map', {
      tab: 'orbits',
      system: +d.gateLog,
      way: +d.way,
      anchor: +d.anchor,
      sheet: 'ports',
    })
  if (d.replay) return s.flightRecord.replay(+d.replay)
  if (d.arrivalLog) return s.approachPlan.inspect(+d.arrivalLog)
  if (d.scope) {
    sections.toggle(d.scope)
    overview()
    return
  }
  if (directory.process(d)) return
  if (d.page === 'cargo' && !d.tab && ev.shiftKey && s.features?.stores) return s.stow.toggle()
  if (d.page) return panel.open(d.page, { ...d, ...(d.item != null ? { item: +d.item } : {}) })
  if (d.act === 'campaign' || d.act === 'claimCourse' || d.act === 'siloLink' || d.act === 'siloGuide') return act(d.act, d.id)
  if (d.act === 'stayOutside') return act(d.act, Number(d.key))
  if (d.act === 'casualties') {
    if (d.record) act('dismissEscape')
    return act(d.act, d.record)
  }
  if (d.act) return act(d.act, d.act === 'collectBerth' ? d.receipt : d.act === 'returnShip' ? d.hull : d.act === 'takeShip' ? d.empty : d.act === 'attack' && el.closest('#modules') ? 'module' : undefined)
  if (d.homeSite) return flyHome(s, d, { route, send, toast })
  if (d.riftContact) {
    select(d.riftContact, true)
    hud.redraw()
    return
  }
  if (d.select) return select(d.select, !!el.closest('.aux-rows,#local-scope,#contact-stack'))
  if (d.channel) {
    if (d.channel === 'union' && !s.social?.guild) return panel.open('guild')
    if (d.channel === 'coalition' && !s.social?.guild?.alliance) return panel.open('guild',{tab:'alliance'})
    if (d.channel === 'team' && !s.fleet.code) {
      panel.open('fleet')
      return
    }
    s.channel = d.channel
    renderLines()
    if ($('#radio').classList.contains('collapsed')) act('collapseChat')
  }
  if (d.filter) {
    if (d.filter === 'system' && isolated(orbitOf(s))) return panel.open('map', { tab: 'shoals' })
    directory.clear()
    s.watchlist.builtin()
    if (d.filter === 'system') s.selected = ''
    s.filter = d.filter
    overview()
    const first = $('#rows [data-select]')
    if (first && !$('#rows .active')) select(first.dataset.select)
    else if (!first && s.filter === 'asteroid' && !directory.selected()) {
      const ore = stars[s.scene.sector.id].belts.find(([, material]) => material === 0)
      const hop = (ore && $('#rows [data-hop="way-' + ore[0] + '"]')) || $('#rows [data-hop]')
      if (hop) directory.process({ hop: hop.dataset.hop })
    }
  }
}
install()
const density = $('[data-display=density]')
function compact(on) {
  document.body.classList.toggle('dense', on)
  density.setAttribute('aria-pressed', String(on))
  density.title = on ? '切换标准视图' : '切换紧凑视图'
}
compact(localStorage.swDense === 'true')
density.addEventListener('click', () => {
  const on = !document.body.classList.contains('dense')
  localStorage.swDense = String(on)
  compact(on)
})
const windows = installWindows()
const targets = targeting(s, { act, select, send, cue: audio.cue, toast,
  focusFree: () => !s.selected && !s.landing && !directory.selected() && !$('#dialog').open,
  groupsFor: e => circuits.ordersFor(e), stopGroup: (...args) => circuits.stopGroup(...args) })
s.primaryTarget = () => circuits.primaryTarget()
s.contactPortrait = cargoIcon
s.releaseLock = targets.release
s.hitTrack = targets.hit
s.incoming = incomingFire(s)
const paintShore = shoreIndicator(s, select, line)
const paintReceivers=receiverStrip(s,select)
s.pinned = targets.has
s.acquiring = targets.acquiring
s.sensorTrack = targets.track
s.alignScans = targets.alignScans
const route = autopilot(s, send, toast)
s.route = route
s.readBands = packet => authenticated && socket?.readyState === 1 && transmitOrder('fireBands',packet)
const view = startScene(
  s,
  select,
  (x, y, z) => {
    if (s.self && underway(s)) return toast('抵达后再改变航向', false)
    route.interrupt()
    const point = z == null ? { mode:'level',x,y } : { mode:'offset',value:s.self.class||0,x,y,z }
    send('move', flightCommand(s.scene.sector, point))
  },
  tacticalSpace,
  targets,
)
const panel = panels(s, { readShip:transmitOrder, send, toast, act, select, cue: audio.cue, route, view, compact, audio })
const industryDesk = $('#dialog')
s.productionOpen = () => industryDesk.open && !panel.folded() && industryDesk.dataset.page === 'industry'
const flights = (s.flights = flightControl(s, { panel, send, select, act, toast }))
s.damageDesk = damageDesk(s, { audio, battle, line, panel, toast })
s.calls = fleetCalls(s, { windows, toast, select, targets, transmit: transmitOrder, line })
s.aidWatch = fleetAid(s, { windows, targets, select, send, read: transmitOrder, panel, toast, line, view, makeSpace })
installBerthMenu(s, { act, panel, toast })
const law = lawDesk(s, { send, toast, select, route })
const local = localDesk(s, { send, toast, select, panel })
const circuits = fittedControls(s, {
  panel,
  act,
  law,
  send,
  toast,
  invalidTarget: () => directory.selected() || s.landing,
  render: updateModules,
  cue: audio.cue,
})
s.rackMeter = rackMeter(s, $('#modules'), {
  plan: circuits.plan, reading: readRack, busy: circuits.interacting,
})
s.fireControl = missionGuns(s, {
  gun: circuits.gun, start: circuits.startGun, select, cue: audio.cue,
  redraw: () => { updateModules(); hud.redraw() },
  local: () => !directory.selected() && !s.landing && !targets.movingKey(),
})
s.contactCard = combatSubject(s, { targets, act, select, toast })
s.combatLinks = combatLinks(s)
s.fieldMenu = fieldMenu(s, { targets, select, toast })
s.reports = casualtyDesk(s, { send, select, act, toast })
const lifeSupport = capsuleActions(s,{send,toast,panel,route,select})
$('#services').addEventListener('contextmenu', (ev) => {
  if(s.features?.capsule && ev.target.closest('.slipShip') && !pilotingPod(s)){
    ev.preventDefault()
    act('leaveShip')
  }
})
$('#modules').addEventListener('contextmenu', (ev) => {
  if (ev.defaultPrevented || !s.features?.emitters || !ev.target.closest('[data-act=attack]')) return
  ev.preventDefault()
  ev.stopPropagation()
  act('battery')
})
s.panSearch = panSearch(s, { directory: panelDirectory, panel, toast })
const sections = overviewSections(s, $('#rows'), overview)
const directory = systemDirectory(s, {
  send,
  toast,
  route,
  open: panel.open,
  select,
  act,
  html,
  refresh: overview,
})
s.watchlist = watchlist(s, {
  refresh: overview,
  toast,
  use: (filter) => {
    sections.clearOrder()
    directory.clear()
    s.assay?.close()
    s.passing?.close()
    s.filter = filter
    makeSpace()
    fold('List', false)
    $('#rows').scrollTop = 0
    overview()
    const first = $('#rows [data-select]')
    if (first && !$('#rows .active')) select(first.dataset.select)
    else if (!first && s.filter === 'asteroid' && !directory.selected()) {
      const ore = stars[s.scene.sector.id].belts.find(([, material]) => material === 0)
      const hop = (ore && $('#rows [data-hop="way-' + ore[0] + '"]')) || $('#rows [data-hop]')
      if (hop) directory.process({ hop: hop.dataset.hop })
    }
  },
})
s.overviewDesk = overviewDesk(s, { windows, directory, paintContacts, refresh: overview, toast, send })
const hud = deck(s, { route, send })
s.gunPost = gunPost(s, { view, send, toast, hud, panel, catalog: charter.catalog })
s.operationLayout = operationLayout(s, hud.redraw)
s.keelPanel = keelPanel(s, line)
s.air = airwaves(s, { panel, act, send, select, audio, toast, fold, makeSpace })
s.throttle = throttle(s, { send, act, toast, route })
s.passing = passingDesk(s, { view, makeSpace, toast, act, fold })
s.assay = assayDesk(s, {
  view,
  select,
  route,
  act,
  send,
  makeSpace,
  toast,
  fold,
  panel,
  redraw: () => hud.redraw(),
})
s.descent = landingDesk(s, {
  send, toast, route, audio,
  flyLift(id) {
    select(id)
    if (s.selected !== id || !act('skyway')) return
    if (view.available && !s.tactical) view.boardLift(id)
  },
})
s.planetDesk = planetDesk(s, {send, toast, route})
s.bodyMenu = bodyMenu(s, { send, toast, route, select, act, open: panel.open, view })
s.foldWatch = foldWatch(s, audio, line)
s.stow = stowage(s, { panel, send, act, toast, cue: audio.cue, line })
s.lift = liftDesk(s, { view, act, cue: audio.cue })
s.quay = quayDesk(s, { panel, toast })
s.gateWatch = gateWatch(s, { select, act, panel, toast, view, audio, send, route })
s.watch = skywatch(s, view, panel, { redraw: () => hud.redraw(), toast, makeSpace })
s.scope = observatory(s, panel)
s.vista = exteriorView(s, view, panel)
s.flightRecord = flightRecorder(s, panel, toast)
s.duty = dutyRoom(s, view)
s.trialDesk = trialDesk(s)
s.driveCheck = driveCheck(s, { route, toast, open: panel.open })
s.approachPlan = finalRange(s, { send, route, toast, act })
s.longwave = longwave(s, { send, route, toast, panel, cue: audio.cue })
s.finder = finder(s, view, { toast, open: panel.open, redraw: () => hud.redraw() })
s.vertical = flightSection(s, { send, route, toast, view, makeSpace, act, select })
s.soundings = soundings(s, { view, route, send, toast, makeSpace, act, select, panel })
s.skyMenu = skyMenu(s, { directory, panel, toast, act, send })
s.wayGlass = wayGlass(s, { directory, view, panel, toast, makeSpace, act })
s.vicinity = vicinity(s, panel)
s.pilotage = pilotage(s, { send, act, view, select, route, toast })
s.lensDesk = lensDesk(s, { panel, audio })
s.lightDesk = lightDesk(s, { view, act, send, toast, panel, route, audio })
s.rescue = rescueDesk(s, { view, send, select, act, toast, route, makeSpace, audio, panel })
s.commandRose = commandRose(s, { primaryGroup: circuits.primaryGroup, targets, directory, view, select, act, send, route, toast, cue: audio.cue })
const data = datalink(s, send, (source) => {
  if (
    source === 'brief' &&
    s.brief?.trial &&
    (!s.regatta || (s.brief.trial.stage === 'finished' && s.regatta.lastStart !== s.brief.trial.start))
  ) {
    if (s.regatta) s.regatta.lastStart = s.brief.trial.start
    s.request('regatta')
  }
  if (source === 'regatta')
    s.regatta.lastStart = s.brief?.trial?.stage === 'finished' ? s.brief.trial.start : null
  hud.redraw()
  panel.refresh()
})
catalog
  .then(() => {
    hud.redraw()
    panel.refresh()
  })
  .catch((e) => {
    console.error(e)
    toast('航行资料载入失败，请刷新')
  })
setInterval(() => {
  data.sync()
  syncTimes(s)
  if (s.now) transferStatus(s)
  panel.poll?.()
  operationPulse(s, send)
  s.stow.poll()
}, 500)
document.addEventListener('click', processAction)
$('#say').onsubmit = (ev) => {
  ev.preventDefault()
  const input = $('#say input'),
    text = input.value.trim()
  if (text && s.channel !== 'log' && send(s.channel, { text })) input.value = ''
}
window.addEventListener('keydown', (ev) => {
  if (document.getElementById('port-ticket')?.open || document.getElementById('capsule-confirm')?.open || document.getElementById('casualties')?.open) return
  if ((ev.code === 'Enter' || ev.code === 'Space') &&
      ev.target.closest?.('#overview-add, .overview-link:focus-visible, .aux-overview button:focus-visible, #local-scope button:focus-visible')) return
  if (circuits.menuKey(ev)) return
  if (
    !ev.repeat &&
    !ev.isComposing &&
    !ev.altKey &&
    !ev.metaKey &&
    !ev.ctrlKey &&
    !ev.shiftKey &&
    /^[123]$/.test(ev.key) &&
    !ev.target?.closest?.('input,textarea,select,[contenteditable]') &&
    !document.querySelector('dialog[open]:not(#dialog),.ct-veil')
  ) {
    const tool = document.querySelectorAll('#dialog[open][data-tab="signal"] .ct-belt .ct-tool')[+ev.key - 1]
    if (tool) {
      ev.preventDefault()
      tool.click()
      return
    }
  }
  if (ev.key === 'Escape') {
    const clock = document.querySelector('#mooring-detail:popover-open')
    if (clock) {
      ev.preventDefault()
      clock.hidePopover()
      return
    }
  }
  if (ev.target.closest?.('#mooring-seal, #mooring-detail button')) {
    if (ev.code === 'Space' && (ev.ctrlKey || ev.shiftKey) && !ev.altKey && !ev.metaKey) {
      ev.preventDefault()
      return act('stop')
    }
    if (!ev.altKey && !ev.metaKey && !ev.shiftKey && !ev.ctrlKey && (ev.key === 'Enter' || ev.code === 'Space')) return
  }
  if (local.keydown(ev) || s.duty.active()) return
  if (ev.key === 'Escape') law.safety.cancelReview()
  if (document.getElementById('silo-consent')?.open || document.getElementById('holdConfirm')?.open || $('#consequences').open || $('#safety-settings').open)
    return
  if (s.lightDesk?.key(ev)) return
  if (s.panSearch?.active() || s.lensDesk?.active() || s.vista.active() || s.quay?.key(ev)) return
  if (battle.key(ev) || s.damageDesk.key(ev)) return
  if (
    ev.code === 'Space' &&
    !ev.isComposing &&
    !ev.repeat &&
    !ev.altKey &&
    !ev.metaKey &&
    !ev.shiftKey &&
    s.fleet?.wing?.countdown &&
    s.self?.action === 'standby' &&
    wingStatus(s, holdAt(s)) &&
    !ev.target.matches('input,textarea,select,[contenteditable]')
  ) {
    ev.preventDefault()
    return act('stop')
  }
  if (
    s.longwave.active() ||
    s.scope.active() ||
    s.flightRecord.active() ||
    s.approachPlan.active() ||
    s.trialDesk.active() ||
    s.driveCheck.active()
  )
    return
  if (s.stow.key(ev)) return
  if (charter.keys(ev, panel, s)) return
  if (
    s.features?.equipment &&
    !ev.isComposing &&
    !ev.repeat &&
    !ev.target?.closest?.('input,textarea,select,[contenteditable]') &&
    !document.querySelector('dialog[open]:not(#dialog)')
  ) {
    if (
      ev.shiftKey &&
      ev.code === 'KeyU' &&
      !ev.metaKey &&
      !ev.ctrlKey &&
      !ev.altKey &&
      s.features.industryPrints
    ) {
      ev.preventDefault()
      if (!$('#checkAction').hidden) return
      if ($('#dialog').open && $('#dialog').dataset.tab === 'press' && !panel.folded()) return panel.close()
      return panel.open('industry', { tab: 'press' }, true)
    }
    if (
      ev.altKey &&
      ev.code === 'KeyW' &&
      !ev.metaKey &&
      !ev.ctrlKey &&
      !ev.shiftKey &&
      s.features.equipmentMarket
    ) {
      ev.preventDefault()
      if (!$('#checkAction').hidden) return
      if ($('#dialog').open && $('#dialog').dataset.tab === 'loyalty' && !panel.folded()) return panel.close()
      return panel.open('wallet', { tab: 'loyalty' }, true)
    }
    if (ev.altKey && !ev.ctrlKey && !ev.shiftKey && !ev.metaKey && ev.code === 'KeyF') {
      ev.preventDefault()
      if (!$('#checkAction').hidden) return
      if ($('#dialog').open && $('#dialog').dataset.tab === 'outfit' && !panel.folded()) return panel.close()
      return panel.open('ship', { tab: 'outfit' }, true)
    }
    if ($('#dialog').open && outfitKey(ev)) return
  }
  if (ev.key === 'Escape') {
    if ($('#dialog').open) {
      ev.preventDefault()
      panel.dismiss()
      return
    }
    if (s.assay.close() || s.passing.close()) return
    if (s.calls.escape() || s.aidWatch.escape()) return
    if (s.throttle.close()) return
    if (s.pilotage.escape()) return
    if (s.rescue.close()) return
    if (s.finder.active()) return s.finder.close()
    if (s.soundings.escape()) return
    if (s.vertical.shown()) return s.vertical.close()
    if (s.wayGlass.escape()) return
    if (s.rangeDial.close()) return
    if (s.lift.active() && !document.body.classList.contains('cinema')) return act('bay-ship')
    if (!document.body.classList.contains('cinema') && s.portMeter.reset()) return
    if (closePair()) return
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    else if (!$('#dialog').open) {
      if (document.body.classList.contains('cinema')) act('hide')
      view.mode(false)
    }
    return
  }
  if (s.passing.key(ev)) return
  // Let native activation win over chat and the stop hotkey only while
  // this command has keyboard focus. Preserve modified helm shortcuts.
  if (ev.target.matches?.('#banner .stay-outside') && (ev.key === 'Enter' || ev.code === 'Space') &&
      !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.shiftKey) return
  if (ev.target.matches?.('[data-act=helmSeat]') && ev.key === 'Enter') return
  if (ev.target.closest?.('.berth-bar') && ev.target.matches('button') && ev.key === 'Enter') return
  if (
    ev.target.closest?.('#assay,#assay-back,.ore-link,.work-strip') &&
    ev.target.matches('button') &&
    (ev.key === 'Enter' || ev.code === 'Space')
  ) {
    // A previous pointer tap can leave the scanner or power switch focused.
    // Space must still stop an active run. Enter activates the focused key.
    if (
      ['mine', 'dock', 'castoff'].includes(s.self?.action) &&
      ev.code === 'Space' &&
      !ev.isComposing &&
      !ev.altKey &&
      !ev.metaKey &&
      !$('#dialog').open
    ) {
      ev.preventDefault()
      if (!ev.repeat) act('stop')
    }
    return
  }
  if (
    ev.isComposing ||
    ev.repeat ||
    ($('#dialog').open && !panel.folded()) ||
    (ev.target.matches('input,textarea,select,[contenteditable]') &&
      !(ev.code === 'KeyT' && ev.shiftKey && ev.target.matches('#soundings input[type=range]')))
  )
    return
  if (s.features?.gateVeil && ev.altKey && ev.code === 'KeyI' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return local.open()
  }
  if (ev.target.matches('#aidwatch button,#open-aid,#fleet-bar button,#fleet-calls button') && (ev.key === 'Enter' || ev.code === 'Space')) return
  if (ev.target.matches('#range-console button,#range-toggle,#flight-grid') && ev.key === 'Enter') return
  if (ev.target.matches('#veil-open,#local-open,#battle-open,.gw-grace,#mooring-seal,#mooring-detail button') && (ev.code === 'Space' || ev.key === 'Enter'))
    return
  if (circuits.key(ev)) return
  if (s.features?.safety && ev.altKey && ev.code === 'F1' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return law.safety.open()
  }
  if (s.features?.emitters && ev.shiftKey && ev.code === 'F1' && !ev.metaKey && !ev.altKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('battery')
  }
  if (ev.altKey && ev.code === 'KeyX' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return s.air.show()
  }
  if (
    ev.target.closest?.('#air-call,#air-live') &&
    ev.target.matches('button') &&
    (ev.key === 'Enter' || ev.code === 'Space')
  )
    return
  if (ev.altKey && ev.code === 'KeyU' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return s.lightDesk.open()
  }
  if (ev.altKey && ev.code === 'KeyB' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return s.lensDesk.open()
  }
  if (ev.altKey && ev.code === 'KeyK' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    if (!ev.repeat) s.rescue.toggle()
    return
  }
  if (ev.target.closest?.('#rescue,#call-rescue') && (ev.key === 'Enter' || ev.code === 'Space')) return
  if (ev.altKey && ev.code === 'KeyR' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return act('parallel')
  }
  if (ev.target.closest?.('.meet-link,#passing,#pass-back') && (ev.key === 'Enter' || ev.code === 'Space'))
    return
  if (ev.shiftKey && ev.code === 'KeyZ' && !ev.altKey && !ev.metaKey && !ev.ctrlKey && s.features?.fleetCalls) {
    ev.preventDefault()
    return s.calls.post(s.selected)
  }
  if (ev.shiftKey && ev.code === 'KeyJ' && !ev.altKey && !ev.metaKey && !ev.ctrlKey && s.features?.fleetAid) {
    ev.preventDefault()
    if (!ev.repeat) s.aidWatch.toggle()
    return
  }
  if (s.watchlist.keyboard(ev)) return
  if (ev.altKey && ev.code === 'KeyA' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return s.throttle.toggle()
  }
  if (ev.altKey && ev.code === 'KeyP' && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
    ev.preventDefault()
    return s.pilotage.toggle()
  }
  if (ev.altKey && ev.code === 'KeyN' && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('wayGlass')
  }
  if (s.wayGlass.keyboard(ev)) return
  if (ev.shiftKey && ev.code === 'KeyW' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    if (directory.distant()) return directory.action('standby')
    return toast('先在总览的「星系」里选择一处远方航点', false)
  }
  if (ev.shiftKey && ev.code === 'KeyV' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('pair')
  }
  if (ev.shiftKey && ev.code === 'KeyB' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    if (s.self?.action === 'cross') return act('recordPass')
    return panel.open('map', { tab: 'bookmarks' })
  }
  if (
    ev.shiftKey &&
    ev.code === 'KeyE' &&
    !ev.altKey &&
    !ev.metaKey &&
    !ev.ctrlKey &&
    s.features?.castoff &&
    (s.self?.docked || s.self?.action === 'castoff')
  ) {
    ev.preventDefault()
    return act(s.self.docked ? 'castoff' : 'castoffCamera')
  }
  if (ev.shiftKey && ev.code === 'KeyD' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('longwave')
  }
  if (ev.shiftKey && /^Digit\d$/.test(ev.code) && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return targets.recall(Number(ev.code.slice(-1)) || 10)
  }
  if (ev.shiftKey && ['BracketLeft','BracketRight'].includes(ev.code) && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    if(!ev.repeat) targets.cycle(ev.code==='BracketRight'?1:-1)
    return
  }
  if (ev.shiftKey && ev.code === 'KeyM' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('assay')
  }
  if (!ev.altKey && !ev.metaKey &&
      ((ev.shiftKey && ev.code === 'KeyG' && !ev.ctrlKey) ||
       (ev.ctrlKey && ev.code === 'KeyD' && !ev.shiftKey && view.available && !s.self?.docked))) {
    ev.preventDefault()
    if (!ev.repeat) act('rangeDial')
    return
  }
  if (ev.shiftKey && ev.code === 'KeyC' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('followSight')
  }
  if (ev.shiftKey && ev.code === 'KeyT' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('soundings')
  }
  if (ev.altKey && ev.code === 'KeyH' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('reel')
  }
  if (ev.shiftKey && ev.code === 'KeyH' && !ev.altKey && !ev.metaKey && !ev.ctrlKey) {
    ev.preventDefault()
    return act('flightStrip')
  }
  if (
    ev.key.startsWith('Arrow') &&
    !ev.ctrlKey &&
    !ev.metaKey &&
    !ev.altKey &&
    !ev.shiftKey &&
    !s.finder.active() &&
    !$('#flightStrip').hidden
  ) {
    const op = { ArrowLeft: 'prev', ArrowRight: 'more', ArrowUp: 'gates', ArrowDown: 'ports' }[ev.key]
    if (op && turnStrip(s, op)) {
      ev.preventDefault()
      return
    }
  }
  if (ev.ctrlKey && ev.code === 'F9') {
    ev.preventDefault()
    if (!ev.repeat) act('hide', 'clean')
    return
  }
  if ((ev.ctrlKey || ev.shiftKey) && ev.code === 'Space' && !ev.altKey && !ev.metaKey) {
    ev.preventDefault()
    act('stop')
    return
  }
  if (ev.altKey && ev.code === 'KeyZ' && !ev.ctrlKey && !ev.metaKey) {
    ev.preventDefault()
    return act('elevation')
  }
  if (
    !ev.altKey &&
    !ev.ctrlKey &&
    !ev.shiftKey &&
    !ev.metaKey &&
    !s.finder.active() &&
    !document.body.classList.contains('cinema') &&
    (ev.key === 'PageUp' || ev.key === 'PageDown')
  ) {
    ev.preventDefault()
    s.soundings.close()
    return s.vertical.command(ev.key === 'PageUp' ? 'up' : 'down')
  }
  if (ev.altKey && ev.code === 'KeyM') {
    ev.preventDefault()
    return panel.open('map', { tab: 'travel' })
  }
  if (ev.altKey && ev.code === 'KeyY') {
    ev.preventDefault()
    return panel.open('map', { tab: 'regatta' })
  }
  if (ev.altKey && ev.code === 'KeyT') {
    ev.preventDefault()
    panel.open('map', { tab: 'parallax' })
    return
  }
  if (ev.altKey && ev.code === 'KeyV') {
    ev.preventDefault()
    if (!ev.repeat) return act('quay')
    return
  }
  if (ev.altKey && ev.code === 'KeyJ') {
    ev.preventDefault()
    return s.flightRecord.open()
  }
  if (ev.altKey && ev.code === 'KeyG') {
    ev.preventDefault()
    return act('gateWatch')
  }
  if (ev.altKey && ev.code === 'KeyL') {
    ev.preventDefault()
    return act('packets')
  }
  if (ev.altKey && ev.code === 'KeyC') {
    ev.preventDefault()
    panel.open('cargo')
    return
  }
  if (ev.ctrlKey || ev.altKey || ev.metaKey) return
  if (!ev.defaultPrevented && !ev.shiftKey) {
    if (ev.code === 'Digit0' || ev.code === 'Numpad0') {
      ev.preventDefault()
      return act('helmSeat')
    }
    if (ev.code === 'Home' && view.centerSeat()) {
      ev.preventDefault()
      return
    }
  }
  if (!ev.defaultPrevented && !s.finder.active() && !s.soundings.current() && !s.vertical.shown()) {
    const step = { Equal: 10, NumpadAdd: 10, Minus: -10, NumpadSubtract: -10 }[ev.code]
    if (step && s.throttle.nudge(step)) {
      ev.preventDefault()
      return
    }
  }
  const key = ev.key.toLowerCase().replace(/^f([1-9]|10|11)$/, '$1')
  if (s.finder.active() && ['arrowup', 'arrowdown'].includes(key)) {
    ev.preventDefault()
    return s.finder.ray(key === 'arrowdown')
  }
  if (s.finder.active() && ['arrowleft', 'arrowright'].includes(key)) {
    ev.preventDefault()
    return s.finder.cycle(key === 'arrowleft' ? -1 : 1)
  }
  if (key === 'enter') {
    // Tab to any of the helm's chart controls, then use native button
    // activation. Away from this group Enter still opens communications.
    if (ev.target.matches('[data-chart-at],#near-route,#sky-index')) return
    if ($('#radio').classList.contains('collapsed')) act('collapseChat')
    if (s.channel === 'log') {
      s.channel = 'chat'
      renderLines()
    }
    $('#say input').focus()
    ev.preventDefault()
    return
  }
  const op = {
    l: 'lock',
    v: 'focusTarget',
    '\\': 'skyScale',
    '/': 'optical',
    '、': 'optical',
    ',': 'sight',
    '，': 'sight',
    ';': 'directory',
    '；': 'directory',
    d:
      flightGate() != null && !route.active()
        ? 'queueGate'
        : directory.local() || directory.selected()
          ? 'depart'
          : s.self?.docked
            ? 'undock'
            : s.target()?.kind === 'gate'
              ? 'useGate'
              : 'dock',
    1: 'attack',
    2: 'mine',
    3: 'boost',
    4: 'repair',
    5: s.self?.docked ? 'undock' : s.catalog?.hulls?.[s.self?.class]?.capital === 2 ? 'returnXL' : 'dock',
    6: 'scanPulse',
    7: 'module-1',
    8: 'module-2',
    9: 'module-3',
    10: 'supply-14',
    11: 'supply-15',
    g: 'guild',
    k: 'skills',
    x: 'scan',
    u: 'industry',
    n: 'mail',
    j: 'tasks',
    o: 'convoy',
    '[': 'accord',
    ']': 'medals',
    z: s.scene?.convoy ? 'intercept' : null,
    c: s.scene?.convoy ? 'shieldConvoy' : null,
    a: 'interact',
    p: 'inspect',
    y: 'wallet',
    ' ': 'stop',
    r: 'reset',
    t: 'tactical',
    m: 'map',
    '.': 'orbits',
    '。': 'orbits',
    h: 'hide',
    b: 'market',
    f: 'fleet',
    i: 'ship',
  }[key]
  if (op) {
    ev.preventDefault()
    // On a mission contact 1 belongs to the selected object, like the
    // action bar. F1 remains attached to the fitted slot and its own cycle.
    const pilotOrder = op === 'attack' && s.fieldMenu?.handles(s.selected)
    act(op, op === 'attack' && !pilotOrder ? 'module' : undefined)
    audio.cue('click')
  }
})
window.addEventListener('pagehide', () => {
  userClosed = true
  socket?.close()
})
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) location.reload()
})
setInterval(() => {
  if (authenticated) send('ping', { ts: Date.now() })
}, 4500)
if (practicing) {
  s.clinic = clinicDesk(s, connect, () => socket?.close(1000, 'Course finished'),
    () => charter.access(panel, 'systems', { sysTab: 'industry' }, false),
    () => panel.open('fleet', {tab: 'wing'}))
  catalog.then(s.clinic.begin).catch(() => s.clinic.lost('无法读取演练机库，请刷新'))
} else startAdmission(catalog, connect)
