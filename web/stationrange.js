// An observation is one station to one *local* gate, in the epoch served
// by this process. Do not rank the star-to-star link or a ship in flight.
import {
  stars,
  gateType,
  gateWay,
  passages,
  gateSite,
  stationName,
  portList,
  bodyCode,
} from './galaxy.js'
import { leg, KM_AU, separation } from './astrometry.js'
import { chartCharge } from './drivepower.js'
import { icon, escapeHTML as esc, gateSymbol } from './icons.js'

const scale = [
  [5, '#56f7de', '< 5'],
  [10, '#73c9ff', '5–10'],
  [20, '#bdabff', '10–20'],
  [40, '#ffc577', '20–40'],
  [Infinity, '#ff806b', '≥ 40'],
]
const palette = scale.map(([limit, color, name], i) => ({
  limit,
  color,
  name,
  title: i
    ? Number.isFinite(limit)
      ? `${scale[i - 1][0]} ≤ 航程 < ${limit}`
      : '航程 ≥ 40'
    : '航程 < 5',
}))
const label = (far) => (far ? '最长' : '最短')
const thousands = (n) => n.toLocaleString('en-US')
const compare = (a, b) => a.au - b.au || a.gate - b.gate || a.port - b.port
const keyFor = (au) => palette.findIndex((b) => au < b.limit)
export const rangeColor = (au) => palette[keyFor(au)].color
// A rounded reading must stay inside the bin selected by the pilot.
export function rangeDistance(au) {
  const value = separation(au)
  if (keyFor(parseFloat(value)) === keyFor(au)) return value
  return '< ' + palette[keyFor(au)].limit + ' AU'
}
let stations
function meridians() {
  if (stations) return stations
  stations = stars.map((s) => {
    const id = s.id,
      ports = portList(id)
    return s.gates.map((gate, j) => {
      const peer = s.links[j],
        tier = gateType(s, stars[peer])
      return ports
        .map((port) => {
          const { au } = leg(id, port, gate)
          return { id, peer, gate, port, tier, au, bin: keyFor(au) }
        })
        .sort(compare)
    })
  })
  return stations
}
const tables = new Map()
export function stationSurvey(tier = null, far = false) {
  const key = (tier ?? 3) * 2 + Number(far)
  if (tables.has(key)) return tables.get(key)
  const counts = palette.map(() => 0)
  const sites = meridians().map((gates) => {
    let mark = null
    for (const cluster of gates) {
      const point = far ? cluster.at(-1) : cluster[0]
      if (tier != null && point.tier !== tier) continue
      if (!mark || (far ? compare(point, mark) > 0 : compare(point, mark) < 0)) mark = point
    }
    if (mark) counts[mark.bin]++
    return mark
  })
  const ordered = sites.filter(Boolean).sort(compare)
  if (far) ordered.reverse()
  const r = { sites, ordered, counts }
  tables.set(key, r)
  return r
}
export function rangeSelection(v = {}) {
  const bin = Number.isInteger(v?.bin) && palette[v.bin] ? v.bin : null
  const id = v?.id,
    port = v?.port
  return {
    far: v?.far === true,
    bin,
    id: Number.isInteger(id) && Number.isInteger(port) && stars[id]?.ways[port]?.[5] ? id : null,
    port,
  }
}
export function rangeMap(tier, choice) {
  const { far, bin } = choice
  const { sites, counts, ordered } = stationSurvey(tier, far)
  const picks = bin === null ? ordered : ordered.filter((p) => p.bin === bin)
  return {
    tier,
    far,
    bin,
    sites,
    counts,
    picks,
    ordered,
    legend: `${tier == null ? '全部星门' : passages[tier]} · 每星系${label(far)}站门航程 · ${bin == null ? 'AU' : palette[bin].title + ' AU'}`,
    tone: sites.map((point) =>
      !point || (bin != null && point.bin !== bin) ? null : palette[point.bin].color,
    ),
  }
}
// The local select only changes the source of the detail rows. Keeping
// that out of the map statistic makes all systems comparable.
export function rangeRows(s, view, choice) {
  const port = choice.id === s.id ? choice.port : null
  const list = []
  for (const cluster of meridians()[s.id]) {
    if (view.tier != null && cluster[0].tier !== view.tier) continue
    const p =
      port != null ? cluster.find((q) => q.port === port) : view.far ? cluster.at(-1) : cluster[0]
    if (p) list.push(p)
  }
  list.sort(compare)
  return view.far ? list.reverse() : list
}
export function rangePair(p) {
  const entry = gateWay(p.peer, p.id)
  const received = meridians()[p.peer].find((g) => g[0].gate === entry)
  return [p.id, p.peer, p.port, received[0].port]
}
const portCaption = (p) =>
  bodyCode(stars[p.id].ways[p.port]) + ' · ' + stationName(p.id, p.port).split(' · ').at(-1)
const gateCaption = (p) => stars[p.peer].name + '门'
const yardage = (p) => thousands(Math.round(p.au * KM_AU)) + ' km'
export function rangeHint(view, id) {
  const p = view.sites[id]
  if (!p) return `<small>无${passages[view.tier]}星门</small>`
  return `<small style="color:${palette[p.bin].color}">${view.tone[id] ? '' : '区间外 · '}${label(view.far)} ${rangeDistance(p.au)}　${yardage(p)}</small><small>${esc(portCaption(p))} → ${esc(gateCaption(p))} · ${gateSite(stars[id], p.gate)}</small>`
}
export function rangeStep(view, id, dir) {
  const n = view.picks.length
  if (!n) return null
  const current = view.picks.findIndex((p) => p.id === id)
  return view.picks[current < 0 ? (dir < 0 ? n - 1 : 0) : (current + dir + n) % n]
}

export function rangePanel(s, view, choice, ship, here) {
  const { hull, drives } = ship
  const { far, bin, counts, picks, tier, sites, tone } = view
  const mark = sites[s.id]
  const bars = palette
    .map(({ name, color, title }, i) => {
      const total = counts[i],
        height = total ? Math.max(1, Math.round((20 * total) / Math.max(...counts))) : 0
      const msg = title + ' AU · ' + thousands(total) + ' 星系'
      return `<button type="button" data-nav="rangeBin" data-id="${i}" aria-pressed="${bin === i}" title="${msg} · 再次选择可还原" aria-label="${msg}" style="--tone:${color};--rise:${height}px">
   <i>${thousands(total)}</i><b></b><span>${name}</span></button>`
    })
    .join('')
  const index = picks.indexOf(mark)
  const total = thousands(picks.length)
  const step = (dir, name) =>
    `<button type="button" data-nav="rangeStep" data-id="${dir}" title="${name}匹配的星系 · 预览航道两端" aria-label="${name}匹配的星系" ${picks.length ? '' : 'disabled'}>${icon(dir === -1 ? 'left' : 'right', 14)}</button>`
  const caption = tier == null ? '全部星门' : passages[tier] + '门'
  const scope = `<div class="range-pick"><span>${caption}　·　${total} 星系</span>
 ${step(-1, '上一个')}<button type="button" data-nav="rangeExtreme" title="查看所选区间内${label(far)}的航程" ${picks.length ? '' : 'disabled'}>${picks.length ? rangeDistance(picks[0].au) : '无匹配'}</button>${step(1, '下一个')}</div>`
  const summary = mark
    ? `<div class="range-note" style="--tone:${palette[mark.bin].color}"><b>${esc(s.name)} · ${label(far)} ${rangeDistance(mark.au)}</b><span>${tone[s.id] ? yardage(mark) : '区间外'}</span></div>`
    : `<div class="range-note">${esc(s.name)}没有${passages[tier]}星门</div>`
  const manual = choice.id === s.id
  const rows = rangeRows(s, view, choice)
  const ports = rows.length
    ? `<label class="range-source">出发港<select aria-label="比较站门距离的空间站"><option value="">各门${far ? '最远' : '最近'}港</option>${portList(
        s.id,
      )
        .map(
          (port) =>
            `<option value="${port}" ${manual && choice.port === port ? 'selected' : ''}>${esc(portCaption({ id: s.id, port }))}${port === here ? ' · 本舰所在航区' : ''}</option>`,
        )
        .join('')}</select></label>`
    : ''
  const max = rows.reduce((v, p) => Math.max(v, p.au), 0)
  const table = rows
    .map((p, i) => {
      const { au, port, gate } = p
      const title = `${portCaption(p)} → ${gateCaption(p)} · ${yardage(p)}`
      const time = leg(s.id, port, gate, hull).time.toFixed(1)
      const draw = chartCharge(drives, s.id, port, gate, hull)
      return `<div class="range-lane" data-cost="${draw}" data-gate="${gate}" data-port="${port}" style="--tone:${palette[p.bin].color};--length:${((100 * au) / max).toFixed(4)}%">
   <button type="button" data-nav="rangeShow" data-id="${i}" title="${esc(title)} · 查看航道两端" aria-label="${esc(title)}，查看两端">
    ${icon(gateSymbol(p.tier), 16)}
    <span><b>${esc(gateCaption(p))} <em>${gateSite(s, gate)}</em></b><small>${esc(portCaption(p))}</small></span>
    <span><b>${rangeDistance(au)}</b><small title="本舰船型的站门折航时长和电容消耗">${time} s　${icon('energy', 11)}${draw}</small></span>
   </button>
   <button type="button" data-nav="rangeOrbit" data-id="${i}" title="${esc(title)} · 在轨道图量距" aria-label="在轨道图查看${esc(title)}">${icon('orbit', 16)}</button>
   </div>`
    })
    .join('')
  return `<section class="range-panel" aria-label="站门航程" data-system="${s.id}" data-position="${index}">
 <div class="range-stat"><b>站门航程 · AU</b>${['最短', '最长'].map((text, i) => `<button type="button" data-nav="rangeStat" data-id="${i}" aria-pressed="${far === !!i}" title="按每个星系内全部港口到所选星门的${text}距离着色">${text}</button>`).join('')}</div>
 <div class="range-bins" aria-label="按站门航程筛选星系">${bars}</div>
 ${scope}${summary}${ports}${table}
 <div class="range-key">${mark ? '横线按本表最长航程等比显示 · 接收门默认配最近港' : '下方选择航道类型，再点一次恢复全部'}</div>
 </section>`
}
