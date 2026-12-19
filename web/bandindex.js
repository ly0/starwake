// Use occupied addresses, including ports appended after the last gate.
// The search does not need full planetary and satellite ephemerides.
import { stars, gateDest, bodyCode, stationName, starNumber, groups, regions } from './galaxy.js'
import { waypoint, delta } from './orbitalframe.js'
import { bandOrbit } from './bandorbit.js'
let table
function collect() {
  const rows = []
  for (const s of stars) {
    for (const [i, w] of s.ways.entries()) {
      if (!w[2] || w[3]) continue
      const gate = gateDest(s, i)
      if (!w[5] && gate == null) continue
      const host = w[2] - 1
      const b = bandOrbit(s, { host, a: delta(waypoint(w), s.bodies[host]) })
      if (!b) continue
      const code = bodyCode(w)
      const name = w[5] ? stationName(s.id, i).split(' · ').at(-1) : stars[gate].name + '门'
      const site = code + ' · ' + name
      const tags = [
        s.name,
        groups[s.group].name,
        regions[s.region].name,
        '#' + starNumber(s.id),
        site,
        w[5] ? '空间站 港口' : '星门',
      ]
        .join(' ')
        .toUpperCase()
      rows.push({
        id: s.id,
        way: i,
        label: '环距',
        survey: 'band',
        site,
        tags,
        gate: gate != null,
        km: b.gap,
      })
    }
  }
  return rows.sort((a, b) => a.km - b.km || a.id - b.id || a.way - b.way)
}
export function bandSearch(value, limit = 18) {
  // An unqualified substring may actually be part of a system name.
  const term = value.match(/环距/) || value.match(/(?:^|\s)(?:星门|空间站)?星环(?=\s|$)/)
  if (!term) return null
  const terms = value
    .replace(term[0], term[0].replace(/环距|星环/, ' '))
    .toUpperCase()
    .trim()
    .split(/\s+/)
  table ??= collect()
  const picked = []
  for (const r of table) {
    if (
      !terms.every((t) =>
        t === '星门'
          ? r.gate
          : t === '空间站'
            ? !r.gate
            : t.startsWith('#')
              ? r.id === Number(t.slice(1))
              : r.tags.includes(t),
      )
    )
      continue
    picked.push(r)
    if (picked.length === limit) break
  }
  return picked
}
