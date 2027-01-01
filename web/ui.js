import { contactHull } from './fleetmarks.js'
import { operationModel } from './sortietags.js'
import { shipModel } from './shipkeys.js'
import { ruinNumber } from './berthspec.js'
import { moonType, moonIcon } from './moonore.js'
import { icon, gateSymbol, color, escapeHTML as esc, num } from './icons.js'
import { portRating, sector, portName, stars, gateType, plateColor } from './galaxy.js'
import { rowAddress, receiver } from './mailroute.js'
import { warrant } from './mandate.js'
import { vesselPortrait, wovenKey, vesselID } from './vessels.js'
import { ledger, totalPoints } from './skillpoints.js'

export const $ = (q, el = document) => el.querySelector(q)
export const $$ = (q, el = document) => [...el.querySelectorAll(q)]
export const roman = '0 I II III IV V VI VII VIII IX X'.split(' ')
export const pads = (n) => String(n).padStart(2, '0')
export const loc = (id) => sector(id)?.name || portName(id)
export const price = (n) => num(n) + ' <small>CR</small>'
export const clock = (n) =>
  new Date(n * 1000).toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  })
export const day = (n) => new Date(n * 1000).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
export const fraction = (x, y) => Math.min(1, Math.max(0, x / Math.max(1, y)))
export const bar = (x, y, style = '') =>
  `<span class="strip ${style}"><i style="width:${fraction(x, y) * 100}%"></i></span>`
export const seconds = (n) => {
  n = Math.max(0, Math.ceil(n))
  return (
    (n >= 3600 ? Math.floor(n / 3600) + 'h ' : '') +
    (n >= 60 ? pads(Math.floor(n / 60) % 60) + 'm ' : '') +
    pads(n % 60) +
    's'
  )
}
export const timer = (end, text = '就绪') => `<time data-end="${end}" data-ready="${text}"></time>`
export const grade = (i) => `<span class="rating ${i < 0.5 ? 'low' : ''}">${i.toFixed(1)}</span>`
export const at = (id) => grade(portRating(id)) + ' ' + loc(id)
export const items = (m) => m.cargo + (m.freight || 0)
export const own = (a, i) =>
  (i === 0 && !a.noStarter) ||
  (i > 0 && (i < 8 ? !!(a.owned & (1 << i)) : !!(a.fleet?.[(i - 8) >>> 5] & (1 << ((i - 8) & 31)))))
export const has = (a, i) => i === 0 || !!(a.devices & (1 << i))
export const capacity = (m) => num(items(m)) + ' / ' + num(m.capacity)
export const shipImg = (id, cl = '') => modelImage(shipModel(id), cl)
export const modelImage = (id, cl = '') => `<img class="vessel ${cl}" alt="" src="${vesselPortrait(id)}">`
export const skillLabel = (n, limit = 5) =>
  `<span class="piprow">${Array.from({ length: limit }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`
function tile(image, cols, rows, id, label, cl) {
  return `<span class="pict ${cl}" style="background-image:url(media/${image}.webp);background-size:${cols * 100}% ${rows * 100}%;background-position:${((id % cols) / Math.max(1, cols - 1)) * 100}% ${(Math.floor(id / cols) / Math.max(1, rows - 1)) * 100}%" role="img" aria-label="${esc(label)}"></span>`
}
export const portrait = (i, label = '联络人') => tile('agents', 3, 3, i, label, 'face')
export const good = (id, label = '货品') => tile('freight', 6, 3, id, label, 'goods')
export const device = (id, label = '设备') =>
  id
    ? id >= 17 && id <= 20
      ? tile('drive/' + id, 1, 1, 0, label, 'fitting')
      : tile('equipment', 4, 4, id - 1, label, 'fitting')
    : `<span class="pict vacant">${icon('plus')}</span>`
export const cargo = (s, i) => (i === 0 ? s.self.cargo : s.brief?.career.items[i] || 0)
export const materialsAboard = (s, i) => available(s, i) + (s.self?.oreBay?.ore?.[i] || 0)
export const extractionRoom = (m, i) =>
  i >= 0 && i < 4 && m.oreBay ? m.oreBay.capacity - Math.ceil(m.oreBay.litres / 1000) : m.capacity - items(m)
export const available = (s, i) => Math.max(0, cargo(s, i) - (i === 0 ? s.me?.units || 0 : 0))
export const controls = (actions) => actions.join('')
export function fill(q, markup) {
  const el = typeof q === 'string' ? $(q) : q
  if (el && el._html !== markup) {
    el.innerHTML = markup
    el._html = markup
  }
}
// Frequent numeric updates can keep their text node. Replacing it on
// every snapshot invalidates ancestor layout rules across all the HUDs.
export function writeReading(el, value) {
  const node = el.firstChild
  if (value && node?.nodeType === 3 && !node.nextSibling) {
    if (node.data === value) return false
    node.data = value
  } else {
    if (el.textContent === value) return false
    el.textContent = value
  }
  return true
}
export function text(q, v) {
  const el = typeof q === 'string' ? $(q) : q
  if (el && el.textContent !== String(v)) el.textContent = v
}
export function syncTimes(s, root = document) {
  if (!s.now) return
  const now = s.now()
  for (const el of $$('[data-end]', root)) {
    const remaining = Number(el.dataset.end) - now
    text(el, remaining <= 0 ? el.dataset.ready : seconds(remaining))
    el.classList.toggle('ready', remaining <= 0)
  }
  if (s.brief?.career && s.catalog?.skills && root.querySelector('[data-skill-sp]')) {
    for (const el of $$('[data-skill-sp]', root)) {
      const raw = el.dataset.skillSp
      text(el, num(raw === 'all' ? totalPoints(s, now) : ledger(s, +raw, now).score))
    }
    for (const el of $$('[data-skill-fill]', root)) {
      el.style.width = 100 * ledger(s, +el.dataset.skillFill, now).portion + '%'
    }
  }
  for (const el of $$('[data-fill]', root)) {
    const end = Number(el.dataset.fill),
      start = Number(el.dataset.start)
    el.style.width = 100 * fraction(now - start, end - start) + '%'
  }
}
export function timeBar(start, end) {
  return `<span class="strip"><i data-start="${start}" data-fill="${end}"></i></span>`
}
export const enemies = ['pirate', 'raider', 'warden']
export const signals = [
  'echo',
  'breach',
  'wreck',
  'flotsam',
  'hole',
  'rail',
  'quarry',
  'archive',
  'cloud',
  'coffer',
  'remnant',
  'pylon',
  'signalNode',
  'silo',
  'billow',
]
const anchors = [
  'gate',
  'habitat',
  'station',
  'ferry',
  'beacon',
  'signalNode',
  'silo',
  'landmark',
  'siphon',
  'asteroid',
  'echo',
  'breach',
]
export const slipAnchor = e => anchors.includes(e?.kind) || !!ruinNumber(e)
export const taskNames = {
  mine: '星砂供应',
  kill: '巡防悬赏',
  deliver: '港际快递',
  recover: '星图搜集',
  surge: '裂隙增援',
}
export function arrivalTime(s, e) {
  const ticks = s.scene?.reception?.[e?.id]
  return ticks > 0 ? Math.ceil(ticks / 5) : 0
}
export function hasTarget(s, e) {
  if (s.features?.justice) {
    const w = warrant(s, e)
    return !!w && !w.blocked
  }
  return (
    !!e &&
    (enemies.includes(e.kind) ||
      (e.kind === 'player' &&
        !arrivalTime(s, e) &&
        s.scene.sector.security < 0.5 &&
        !e.docked &&
        e.action !== 'cross'))
  )
}
export function missionHint(a) {
  return a.event === 'deliver'
    ? '送往 ' + rowAddress(a)
    : { mine: '采集矿物', kill: '击退敌舰', recover: '回收星图', surge: '关闭裂隙' }[a.event]
}
export function deadline(a) {
  return a.until ? timer(a.until, '已到期') : ''
}
export function progressFor(a, s) {
  const p = a.event === 'deliver' ? Number(receiver(a, s)) : a.count
  return [p, a.required, p >= a.required]
}
// Keep the entity kind stable for commands. A marker or overview
// icon can identify the three gate classes before a jump is made.
export function contactStyle(s, e, legal = warrant(s, e)) {
  if (e?.id && e.id === s.scene?.rescue?.id) return { glyph: 'rescue', tone: '#ffca77' }
  if (e?.kind === 'gate') {
    const a = stars[s.scene?.sector.id],
      b = e.remote?.to || stars[e.variant - 1]
    if (a && b) {
      const tier = gateType(a, b)
      return { glyph: gateSymbol(tier), tone: plateColor[tier] }
    }
  }
  if ((e?.kind === 'wreck' || e?.kind === 'flotsam') && e.livery & 4) {
    const access = s.survey?.recovery?.entries?.find((x) => x.target === e.id)?.access
    const tone = !(e.livery & 1)
      ? '#8b9dad'
      : e.livery & 2
        ? '#65c5fc'
        : e.principal === s.id || ['company', 'fleet', 'legal'].includes(access)
          ? '#eefaff'
          : '#f6cb80'
    return { glyph: e.kind, tone }
  }
  const vessel = contactHull(s,e)
  const glyph = vessel && e.kind === 'vacant' ? 'v:' + vessel.role : vessel?.glyph || e?.kind
  return { glyph, tone: e?.remote?.tone || legal?.tone || color[e?.kind], vessel }
}

// In a narrow overview, truncating a call sign at the right can make a
// wreck look like a living enemy. Keep the canonical name in the tooltip.
export function bracketName(e) {
  if (!(e.livery & 4) || (e.kind !== 'wreck' && e.kind !== 'flotsam')) return e.name
  const parts = e.name.split(' · ')
  const type = e.kind === 'wreck' ? '残骸' : '货柜'
  if (parts.length < 2 || parts.at(-1) !== type) return e.name
  return type + ' · ' + parts.at(-2)
}

// Hull, crew and identity can change without an entity ID change. Keep
// pointer capture, channel numbers and incoming-fire pins on the same host.
export function paintContactIcon(host, mark, size) {
  if (host._symbolKey !== mark.glyph) {
    const svg = host.firstElementChild
    if (svg?.matches('svg.icon')) svg.remove()
    host.insertAdjacentHTML('afterbegin',icon(mark.glyph,size))
    host._symbolKey = mark.glyph
  }
  if (host._model !== mark.vessel?.model) {
    host._model = mark.vessel?.model
    if (mark.vessel) host.dataset.model = mark.vessel.model
    else delete host.dataset.model
  }
  if (host._symbolTone !== mark.tone && !host.classList.contains('symbol')) {
    host.style.color = mark.tone || ''
    host._symbolTone = mark.tone
  }
}
export function cargoIcon(e, mark) {
  if (!e) return icon('target')
  const installation = operationModel(e)
  if (installation === 9181 || installation === 9180 || installation === 9170 || (installation >= 9101 && installation <= 9109))
    return '<img class="vessel" alt="" draggable="false" src="media/tracks/' + installation + '.webp">'
  if (e.kind === 'drone') return '<img class="vessel" alt="" src="media/resonance/4.webp">'
  if (moonType(e)) return moonIcon(moonType(e))
  if (e.kind === 'asteroid' && e.id?.includes('-prism-'))
    return '<img class="goods" alt="虹析岩" src="/art/mill/7135.webp">'
  if (e.kind === 'asteroid') return good(e.variant || 0)
  const model = wovenKey(e) || vesselID(e)
  if (model >= 0) return modelImage(model)
  if (e.kind === 'echo') return good(5)
  if (e.kind === 'wreck') return good(4)
  if (e.kind === 'relay') return good(17)
  if (e.kind === 'breach') return good(16)
  return icon(mark || e.kind, 32)
}
