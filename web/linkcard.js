// The kilometre reading in Selected Object is from the ship. The small
// chart link next to it is a different measurement, between the two named
// chart anchors. Its only action is to open that measurement.
import { gateDest, stationName, stars, gateSite, bodyCode } from './galaxy.js'
import { orbitOf, separation } from './astrometry.js'
import { counterpart } from './flightstrip.js'
import { escapeHTML as esc, icon } from './icons.js'

export function localLink(id, way, kind) {
  const a = stars[id]
  if (!a || !a.ways[way]) return null
  const isStation = !!a.ways[way][5]
  const here = gateDest(a, way)
  if (here != null ? kind !== 'gate' : !isStation || !['station', 'beacon', 'ferry'].includes(kind))
    return null
  const row = counterpart(id, way)
  if (!row) return null
  const exit = gateDest(a, row.other)
  const from = isStation ? stationName(id, way) : stars[here].name + '门'
  const name = row.gate ? stars[exit].name + '门' : stationName(id, row.other)
  const face = row.gate ? gateSite(a, row.other) : bodyCode(a.ways[row.other])
  const label = row.gate ? '最近星门' : '最近空间站'
  const len = separation(row.au)
  const note =
    (kind === 'beacon'
      ? '引航标供港区货船接驳。'
      : kind === 'ferry'
        ? '归港信标提供返航指引。'
        : '') + `从${from}到${label} ${name}（${face}）相距 ${len}。点此在轨道图测距。`
  return {
    row,
    note,
    label,
    name,
    face,
    len,
    chart: {
      tab: 'orbits',
      system: id,
      anchor: way,
      way: row.other,
      sheet: row.gate ? 'gates' : 'ports',
      ...(row.gate ? { exit } : {}),
    },
  }
}

export function contactLink(s, e) {
  return s.scene && e && s.self?.action !== 'cross'
    ? localLink(s.scene.sector.id, orbitOf(s), e.kind)
    : null
}
export function linkTag(item) {
  if (!item) return ''
  const { row, note, label, len } = item
  return `<button type="button" class="local-route" data-act="localRoute" data-destination="${row.other}" aria-label="${esc(note)}" title="${esc(note)}"><span>${icon(row.gate ? 'gate' : 'station', 12)}<i>${label}</i></span><strong>${len}</strong></button>`
}
