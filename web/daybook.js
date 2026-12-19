import { fieldAt, angle } from './parallax.js'
import { incidentLight, fluxLabel } from './solarflux.js'
import { solarExposure } from './daylight.js'
import {
  wayAt,
  stars,
  gateDest,
  portList,
  bodyCode,
  stationName,
  gateSite,
  bodyName,
} from './galaxy.js'
import { leg, separation } from './astrometry.js'
import { escapeHTML as esc, icon } from './icons.js'

const names = { clear: '全照', partial: '偏食', hidden: '全遮', transit: '凌日', dark: '黑洞' }
const tint = {
  clear: '#ffda92',
  partial: '#ffa774',
  hidden: '#8dbdf4',
  transit: '#aaf9df',
  dark: '#cfb6f7',
}
const veil = '#d8aeff'
const dayName = (kind, screen) => (screen && kind === 'clear' ? '环影' : names[kind])
const shadeTitle = (factor) => (factor == null ? '' : ` · 星环透过 ${sunPercent(factor)}`)
const records = new Map()
export function daylightAt(id, way, historical = false) {
  const key = id + '/' + way + (historical ? '/' + historical : '')
  if (!records.has(key)) {
    if (records.size >= 512) records.delete(records.keys().next().value)
    const field = fieldAt(id, way, undefined, historical)
    const { kind, fraction, list } = solarExposure(field)
    const light = incidentLight(field)
    records.set(key, {
      kind,
      fraction,
      range: light?.range,
      direct: light?.direct,
      factor: light?.screen?.factor,
      filter: light?.screen?.plane.body.way,
      masks: list.map((p) => p.body.way),
    })
  }
  return records.get(key)
}
export const sunPercent = (f) =>
  f <= 0
    ? '0%'
    : f >= 1
      ? '100%'
      : f < 0.00005
        ? '<0.005%'
        : f > 0.99995
          ? '>99.995%'
          : (100 * f).toFixed(2) + '%'
export function sunlightButton(id, i) {
  const { kind, fraction, masks, factor, filter } = daylightAt(id, i)
  const caption = dayName(kind, filter)
  const status =
    kind === 'dark'
      ? '查看引力阴影'
      : `${caption} · 日面可见 ${sunPercent(fraction)}${shadeTitle(factor)}`
  const foreground = masks.length ? ' · 前景 ' + masks.map((j) => bodyName(id, j)).join('、') : ''
  const title = `从所选航标看主星 · ${status}${foreground}${filter ? ` · ${bodyName(id, filter)} 星环` : ''}`
  return `<button data-sunview="${id}" data-station="${i}" class="site-sun" style="--day:${filter ? veil : tint[kind]}" aria-label="${esc(title)}" title="${esc(title)}">${icon('siphon', 14)}${caption}</button>`
}
export function sunLabel(id, i) {
  const { kind, filter } = daylightAt(id, i)
  return `<i class="day-lamp" style="--day:${filter ? veil : tint[kind]}">${dayName(kind, filter)}</i>`
}

export function alternatives(id, i) {
  const a = stars[id]
  const seen = new Set([i, ...portList(id), ...a.gates])
  for (let j = 0; j < a.ways.length; j++) {
    if (seen.has(j)) continue
    const { kind } = daylightAt(id, j)
    if (kind === 'transit' || kind === 'partial') seen.add(j)
  }
  return [...seen]
    .map((way) => {
      const w = wayAt(a, way),
        d = gateDest(a, way)
      const label =
        d != null
          ? stars[d].name + '门 · ' + gateSite(a, way)
          : w[5]
            ? stationName(id, way)
            : way < 5
              ? '测绘点 ' + way
              : '巡天台 · ' + bodyCode(w)
      const short = label.replace(a.name + ' · ', '').replace(a.name + ' ', '')
      return { way, name: short, au: leg(id, i, way).au, ...daylightAt(id, way) }
    })
    .sort((a, b) => a.au - b.au)
}

export function sunCard(field) {
  const { kind, fraction, list } = solarExposure(field)
  if (kind === 'dark') return ''
  const s = field.light
  const light = incidentLight(field)
  const screen = light.screen
  const title = `将主星视作均匀光球。直射光比例按正对主星的受光平面计算。多颗前景天体的重叠只扣除一次。`
  const cover = list.map((p) => p.body.name).join('、')
  const cut = list[0]
  const contact = cut ? cut.delta - cut.half : null
  const limb = cut
    ? `星心${contact < 0 ? '在轮廓内' : '距轮廓'} ${angle(contact)}`
    : screen
      ? '无固体遮挡'
      : '日面无遮挡'
  return `<section class="sun-card" style="--day:${screen ? veil : tint[kind]}" aria-label="日照">
 <div title="${title}"><span>${icon('siphon', 15)}${dayName(kind, screen)}</span><strong>日面可见 <b data-sunlit="${fraction}">${esc(sunPercent(fraction))}</b></strong></div>
 <i><i style="width:${100 * fraction}%"></i></i>
 <small title="${cover || '主星视半径 ' + angle(s.half)}">${limb}　·　视半径 ${angle(s.half)}</small>
 ${
   screen
     ? `<button type="button" data-filter-body="${screen.plane.body.key}" class="sun-strata" title="查看行星与星环的实际方位、环面剖面和轨道尺度">
  <span>${icon('orbit', 14)}${esc(bodyCode(wayAt(stars[field.id], screen.plane.body.way)))} 星环</span>
  <strong>透过 <b data-through="${screen.factor}">${esc(sunPercent(screen.factor))}</b></strong>${icon('right', 11)}
 </button>`
     : ''
 }
 <div class="sun-flux" title="以距同一颗主星 1 AU 的无遮挡直射光为 1。按距离平方反比、日面可见比例和星环透光率计算。">
 <small>${screen ? '环后直射光' : '直射光'}　相对 1 AU</small><strong data-radiance="${light.direct}">${fluxLabel(light.direct)} 倍</strong></div>
 </section>`
}
export function observerLink(field) {
  const a = stars[field.id],
    w = wayAt(a, field.way),
    to = gateDest(a, field.way)
  const text = to != null ? '定位星门' : w[5] ? '定位空间站' : '定位视点'
  return `<button data-opt="observerOrbit" type="button" title="在轨道图上查看到此观测点的航程">${icon('location', 12)}${text}</button>`
}
const sunSort = [
  ['au', '距航标', '从当前观测点到该航标，近的在前'],
  ['range', '距主星', '从该航标到主星中心，近的在前'],
  ['direct', '直射光', '入射强度，以 1 AU 的无遮挡值为 1，亮的在前'],
]
export function sunSites(field, order = 'au') {
  if (field.light.spectral === 5) return ''
  const alternativesList = alternatives(field.id, field.way).filter((q) => q.way !== field.way)
  if (order === 'range') alternativesList.sort((a, b) => a.range - b.range)
  if (order === 'direct') alternativesList.sort((a, b) => b.direct - a.direct)
  const heading = sunSort
    .map(
      ([k, label, title]) =>
        `<button type="button" data-sun-order="${k}" aria-pressed="${k === order}" title="${title}">${label}${k === order ? (k === 'direct' ? ' ↓' : ' ↑') : ''}</button>`,
    )
    .join('')
  return `<div class="sun-sites" data-order="${order}"><p>${observerLink(field)} <span>直射光以 1 AU 为 1</span></p>
    <div class="sun-sort">${heading}</div>${alternativesList
      .map((q) => {
        const title = `从${q.name}看主星 · ${dayName(q.kind, q.filter)} · 日面可见 ${sunPercent(q.fraction)}${shadeTitle(q.factor)} · 距当前航标 ${separation(q.au)} · 距主星 ${separation(q.range)} · 直射光 ${fluxLabel(q.direct)} 倍`
        return `<button type="button" data-switch-sun="${q.way}" style="--day:${q.filter ? veil : tint[q.kind]}" title="${esc(title)}" aria-label="${esc(title)}">
   <span>${dayName(q.kind, q.filter)}</span><b>${esc(q.name)}</b>
   <em>${separation(q.au)}</em><em>${separation(q.range)}</em><em>${fluxLabel(q.direct)} 倍</em></button>`
      })
      .join('')}</div>`
}

export function sunPrompt(field) {
  const { kind, fraction } = solarExposure(field)
  if (kind === 'dark') return ''
  const screen = incidentLight(field)?.screen
  return `<span class="sun-meter" style="--day:${screen ? veil : tint[kind]}">${dayName(kind, screen)}　日面 ${esc(sunPercent(fraction))}${screen ? `　透过 ${esc(sunPercent(screen.factor))}` : ''}</span>`
}
