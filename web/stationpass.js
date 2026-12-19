import { escapeHTML as esc } from './icons.js'
import { stationFit, bayClearance, baySize, metres } from './stationfit.js'
import { hasDock } from './berthspec.js'
import { capsuleClass, capsuleHull } from './capspec.js'
import { structure } from './dimensions.js'
import { portAt, atShelter, portRating } from './galaxy.js'

// The starter class is 0 and is omitted from JSON snapshots.
const hullOf = (s) => s.self ? s.catalog?.hulls?.[s.self.class ?? 0] : undefined

// Only an explicit NPC destination goes through this check. A generic
// return order can ask the server to choose an eligible corporate berth.
export function stationIssue(s, way = s.scene?.sector?.orbit || 0) {
  const hull = hullOf(s)
  if (!hull) return ''
  const fit = stationFit(hull, s.self.class ?? 0)
  if (!hull.capital) return fit.fits ? '' : bayClearance(fit)
  const port = portAt(s.scene.sector.id, way)
  if (atShelter(port)) return '该站没有旗舰泊位'
  if (portRating(port) >= 0.5) return '高安星系不接纳作战或工业旗舰'
  if (hull.capital === 2) return '本舰仅可停靠获准的 XL 城塞'
  return fit.fits ? '' : bayClearance(fit)
}

// Only retain the stations of the currently displayed system. A newer
// hull, pilot catalogue, or system drops the entire set at once.
const comparisons = new WeakMap()
export function stationBrief(s, way = s.scene?.sector?.orbit || 0) {
  const id = s.scene?.sector?.id
  const hull = s.self?.class === capsuleClass ? capsuleHull : hullOf(s)
  if (id == null || !s.catalog?.sectors?.length || !hull?.length ||
      !Number.isInteger(way) || way < 0 || way >= 48) return
  let batch = comparisons.get(s.catalog)
  if (batch?.id !== id || batch.hull !== hull) {
    batch = { id, hull, stations: new Map() }
    comparisons.set(s.catalog, batch)
  }
  if (batch.stations.has(way)) return batch.stations.get(way)
  const station = structure(id, way, s.catalog)
  if (!station || station.gate) return
  const span = station.span * 1000
  const multiple = (span / hull.length).toFixed(2)
  const comparison = '站体跨度 ' + metres(span) + '，约为舰长的 ' + multiple + ' 倍'
  const fit = stationFit(hull, s.self.class ?? 0)
  const { design, key, host, hostLabel, note, text } = station
  const image = '<img class="st-portrait" src="media/wharves/' + key + '.webp" alt="">'
  const size = station.span.toFixed(1) + ' km'
  const reading = {
    id, way, hull, span, multiple, comparison, fit,
    design, size, image, text, location: host + ' · ' + hostLabel + ' ' + note,
  }
  batch.stations.set(way, reading)
  return reading
}

export function stationNote(s, way = s.scene?.sector?.orbit || 0) {
  const reading = stationBrief(s, way)
  if (!reading) return stationIssue(s, way)
  const { hull, fit, comparison } = reading
  return [
    reading.design + ' · ' + comparison,
    (hull.family || hull.name) + ' · 全长 ' + metres(hull.length),
    stationIssue(s, way) || (hull.capital ? '本站设有旗舰泊位' : '泊位匹配'),
    baySize,
    fit.fits ? bayClearance(fit) : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function stationReadout(s, way = s.scene?.sector?.orbit || 0) {
  const reading = stationBrief(s, way)
  if (!reading) return ''
  const { hull, span, multiple, comparison, fit } = reading
  const issue = stationIssue(s, way)
  const greatest = Math.max(span, hull.length)
  const line = (title, length, secondary) => `
    <span class="st-measure${secondary ? ' st-ship' : ''}">
      <span>${esc(title)}</span><b>${metres(length)}</b>
      <i aria-hidden="true"><i style="width:${(100 * length) / greatest}%"></i></i>
    </span>`
  const clearance =
    issue || (hull.capital ? '旗舰泊位' : '泊位匹配') + ' · 居中后单侧余量 ' + metres(Math.floor(fit.side))
  return `<span class="st-reading" title="${esc(comparison)}">
    <span class="st-detail" title="${esc(reading.text)}">
      ${reading.image}<span><b>${esc(reading.design)}</b><span>${esc(reading.location)}</span></span>
    </span>
    ${line('站体跨度 · ' + multiple + ' 倍舰长', span, false)}
    ${line((hull.family || hull.name) + ' · 全长', hull.length, true)}
    <span class="st-open">坞口直径 ${metres(fit.bore)}　回转直径 ${metres(fit.span)}</span>
    <span class="${issue ? 'st-denied' : 'st-allowed'}">${esc(clearance)}</span>
  </span>`
}

export function canMeasurePort(s, e) {
  const valid =
    (e?.kind === 'station' && (s.scene?.sector?.orbit || 0) < 48) ||
    (e?.kind === 'habitat' && hasDock(e.variant))
  return (
    valid &&
    !!s.scene?.sector &&
    !!s.brief?.career &&
    (s.self?.class === capsuleClass || !!hullOf(s)) &&
    !s.tactical
  )
}
