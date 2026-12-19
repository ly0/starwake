import { maxArrivalKM } from './flightbounds.js'
import { validPin, markFields } from './mooring.js'
// A number keeps the existing dock-at-this-port contract. A waypoint
// object asks the helm to stop in space at a particular orbit. null
// still means leave the pilot at whichever gate the path enters by.
import {
  inDeep,
  wayAt,
  stars,
  sector,
  gateDest,
  gateKey,
  orbitalCode,
  bodyCode,
  surfaces,
} from './galaxy.js'
import { fieldMark, mineralQuery } from './minerals.js'
import { bearingName } from './astrometry.js'

export function stopAt(orbit, rangeKm = 0) {
  return rangeKm ? { orbit, rangeKm } : { orbit }
}
export const inSpace = (value) => value != null && typeof value === 'object'
export const arrivalWay = (value) => (inSpace(value) ? value.orbit : value)
export function rangeLimit(id, way) {
  const a = sector(id)
  if (!Number.isInteger(way) || !wayAt(a, way)) return 0
  return wayAt(a, way)[5] ? 1 : gateDest(a, way) != null ? 2 : 0
}
export function validArrival(id, value) {
  if (value == null) return true
  const way = arrivalWay(value)
  const w = wayAt(sector(id), way)
  if (!Number.isInteger(way) || !w) return false
  if (!inSpace(value)) return !!w[5]
  if (Array.isArray(value)) return false
  if (value.fix != null || value.bookmark != null) return validPin(id, value)
  if (inDeep(way)) return false
  if (value.rangeKm === undefined || value.rangeKm === 0) return true
  const min = rangeLimit(id, way)
  return (
    min > 0 &&
    Number.isInteger(value.rangeKm) &&
    value.rangeKm >= min &&
    value.rangeKm <= maxArrivalKM
  )
}
export function arrivalType(id, value) {
  if (!inSpace(value)) return value == null ? '入境' : '停靠'
  if (value.fix) return '航标'
  const way = value.orbit,
    a = stars[id]
  if (wayAt(a, way)[5]) return '站外'
  if (gateDest(a, way) != null) return '门前'
  if (fieldMark(a, way)) return '矿带'
  return way < 5 ? '作业点' : '巡天台'
}
export function arrivalName(id, value, catalog, full = false) {
  const a = stars[id]
  if (value == null) return a.name
  const i = arrivalWay(value),
    w = wayAt(a, i)
  const name = bearingName({ catalog }, i, id)
  if (!inSpace(value)) return name
  if (value.fix) return (full ? a.name + ' › ' : '') + '航标 · ' + value.fix.name
  let text = w[5]
    ? name + ' · 站外'
    : gateDest(a, i) != null
      ? name
      : i < 5
        ? name
        : name + ' ' + (fieldMark(a, i)?.name ?? '巡天台')
  if (full && !text.startsWith(a.name)) text = a.name + ' › ' + text
  return text
}
export function arrivalKey(id, value) {
  if (value == null) return ''
  const i = arrivalWay(value),
    to = gateDest(stars[id], i)
  if (to != null) return gateKey(id, to)
  return wayAt(stars[id], i)[5] ? (i ? 'o' + i + '-' : '') + 'port' : 'way-' + i
}
export function orbitCommand(id, from, value) {
  if (value.fix) return ['returnMark', markFields(value.fix, value.bookmark, from)]
  const { orbit: way, rangeKm } = value
  const cmd = { origin: id + 1, item: from, value: way }
  return rangeKm ? ['arrivalOrbit', { ...cmd, rangeKm }] : ['transferOrbit', cmd]
}

// Addresses are resolved from the host first. A local gate name alone
// is not unique, so never pick a host based on a partial system match.
const systemNames = new Map(stars.map((a) => [a.name, a]))
systemNames.set('曙光', stars[0])
export function orbitalSearch(value, limit = 16) {
  const q = String(value).normalize('NFKC').toUpperCase().trim()
  if (!q || systemNames.has(q)) return null
  const cut = q.match(/^(.+?)(?:\s*(?:→|->|›|·|／|\/)\s*|\s+)(.+)$/)
  if (!cut) return null
  const host = /^#\d+$/.test(cut[1]) ? sector(+cut[1].slice(1)) : systemNames.get(cut[1])
  if (!host) return null
  const term = cut[2].replace(/[\s·]/g, '')
  const list = []
  const row = (i, name, meta, kind) => ({
    kind,
    id: host.id,
    name: host.name + ' · ' + name,
    meta,
    way: stopAt(i),
  })
  if (term === '星门' || term.endsWith('门') || term.startsWith('星门') || /[→›]|->/.test(q)) {
    for (const [j, id] of host.links.entries()) {
      const to = stars[id],
        name = to.name,
        way = host.gates[j]
      const label = term.startsWith('星门') ? term.slice(2) : term
      if (
        label &&
        ![name + '门', name, name.replace(/星系$/, '') + '门', '#' + to.id].includes(label)
      )
        continue
      list.push(row(way, name + '门', orbitalCode(host, way), 'gate'))
    }
    if (list.length) return list
  }
  // Keep a belt as an in-space arrival. A high-security system cannot
  // advertise an iridium field even when another system has one.
  const vein = mineralQuery(term)
  if (vein) {
    for (const [i, ore] of host.belts || []) {
      const mark = fieldMark(host, i, ore)
      const resource = ['星砂矿', '钛辉石', '蓝冰', '夜铱'][ore]
      if (vein[1] && bodyCode(wayAt(host, i)) !== vein[1]) continue
      if (!['矿带', '矿区', mark.name, resource, resource.replace(/矿$/, '')].includes(vein[2]))
        continue
      list.push(
        row(
          i,
          mark.addr,
          resource + ' · ' + surfaces[wayAt(host, i)[4]] + (wayAt(host, i)[3] ? '卫星' : '行星'),
          'waypoint',
        ),
      )
    }
    return list.slice(0, limit)
  }
  const code = term.replace(/巡天台$/, '')
  if (!/^[IVX]+(?:-\d+)?$/.test(code) && term !== '巡天台') return null
  for (let j = 0; j < host.bodies.length; j++) {
    const i = j + 5,
      w = wayAt(host, i)
    if (bodyCode(w) !== code && term !== '巡天台') continue
    if (w[5]) continue
    list.push(
      row(i, bodyCode(w) + ' 巡天台', surfaces[w[4]] + (w[3] ? '卫星' : '行星'), 'waypoint'),
    )
    if (list.length >= limit) break
  }
  return list.length ? list : null
}
