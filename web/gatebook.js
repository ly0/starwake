// A jump log compares two different inertial distances. The next local
// leg always starts at the actual gate, including after changing systems.
import { stars, stationName, portList, gateSite, passages } from './galaxy.js'
import { leg, KM_LY, separation } from './astrometry.js'
import { location, relativeTo } from './lightyear.js'
import { escapeHTML as esc } from './icons.js'

export function closestBerth(id, gate) {
  let au = Infinity,
    way = -1
  for (const i of portList(id)) {
    const d = leg(id, gate, i).au
    if (d < au) {
      au = d
      way = i
    }
  }
  return { system: id, anchor: gate, way, au, name: stationName(id, way) }
}
export function gateReceipt(q) {
  const a = closestBerth(q.source, q.exit),
    b = closestBerth(q.dest, q.entry)
  const baseline = relativeTo(location(q.source, q.exit), location(q.dest, q.entry))
  const gap = Math.hypot(...baseline) / KM_LY
  const place = (p) => stars[p.system].name + ' ' + gateSite(stars[p.system], p.anchor)
  const title = place(a) + ' → ' + place(b)
  return {
    endpoints: [a, b],
    gap,
    title,
    measure:
      passages[q.tier] +
      '过门 · 主星间 ' +
      q.ly.toFixed(6) +
      ' 光年 · 门址间 ' +
      gap.toFixed(6) +
      ' 光年',
  }
}
export function passageRow(record) {
  const end = (p, i) => {
    const title = (i ? '接收门' : '出发门') + ' → ' + p.name + ' · 查看门到最近港的轨道距离'
    return `<button class="log-replay" data-gate-log="${p.system}" data-way="${p.way}" data-anchor="${p.anchor}" title="${esc(title)}" aria-label="${esc(title)}">${i ? '抵达' : '出发'}端 ${separation(p.au)}</button>`
  }
  return `<span class="jump-receipt"><span>${esc(record.measure)}</span><span>最近港 ${record.endpoints.map(end).join(' ')}</span></span>`
}
