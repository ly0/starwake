// Orbital height is distance to the parent surface. No deep-space
// reference planet can appear as the parent in this index.
import {
  stars,
  gateDest,
  bodyCode,
  stationName,
  starNumber,
  groups,
  regions,
  surveyChart,
} from './galaxy.js'
import { orbitalAltitude } from './astrometry.js'
import { referencePlanet } from './installation.js'
import { hostWay } from './orbitaddress.js'
import { KM_AU } from './foldspeed.js'
let list
function build() {
  const rows = []
  for (const s of stars) {
    for (const [way, w] of s.ways.entries()) {
      const dest = gateDest(s, way)
      if (!w[2] || (!w[5] && dest == null)) continue
      const gate = dest != null
      const { altitude, radius } = orbitalAltitude(s, way)
      const site =
        bodyCode(w) +
        ' · ' +
        (gate ? stars[dest].name + '门' : stationName(s.id, way).split(' · ').at(-1))
      const tags = [
        s.name,
        groups[s.group].name,
        regions[s.region].name,
        '#' + starNumber(s.id),
        site,
        gate ? '星门' : '空间站 港口',
      ]
        .join(' ')
        .toUpperCase()
      const ratio = altitude / radius
      rows.push({
        id: s.id,
        way,
        gate,
        site,
        ratio,
        survey: 'height',
        km: altitude,
        label: w[3] ? '卫星' : gate ? '星门' : way === 0 ? '中心港' : '行星',
        tags,
        moon: !!w[3],
      })
    }
  }
  return rows.sort((a, b) => a.km - b.km || a.id - b.id || a.way - b.way)
}
export function altitudeSearch(value, limit = 18) {
  const token = value.match(
    /中心港高度|低轨港|高轨港|卫星港高度|行星港高度|空间站高度|星门高度|新旧港址|新旧门址|星门换轨|迁门|原门址|轨道高度/,
  )
  if (!token) return null
  const terms = value.replace(token[0], ' ').trim().toUpperCase().split(/\s+/)
  list ??= build()
  const hits = []
  for (const r of list) {
    if (!terms.every((t) => (t.startsWith('#') ? r.id === Number(t.slice(1)) : r.tags.includes(t))))
      continue
    const task = token[0]
    if (
      (['新旧门址', '星门换轨', '原门址', '迁门'].includes(task) &&
        !stars[r.id].feederSurvey?.includes(r.way)) ||
      (task === '新旧港址' && (r.way !== 0 || !stars[r.id].formerHub)) ||
      (task === '中心港高度' && r.way !== 0) ||
      (task === '卫星港高度' && (!r.moon || r.gate)) ||
      (task === '行星港高度' && (r.moon || r.gate)) ||
      (task === '低轨港' && (r.moon || r.gate || r.ratio >= 1)) ||
      (task === '高轨港' && (r.moon || r.gate || r.ratio < 1)) ||
      (task === '空间站高度' && r.gate) ||
      (task === '星门高度' && !r.gate)
    )
      continue
    hits.push(r)
  }
  // Prefer an exact system or its prefix over a longer regional label.
  const rank = (r) =>
    terms.reduce((n, t) => {
      const name = stars[r.id].name.toUpperCase()
      return n + (name === t ? 3 : name.startsWith(t) ? 2 : name.includes(t) ? 1 : 0)
    }, 0)
  if (terms[0]) hits.sort((a, b) => rank(b) - rank(a))
  return hits.slice(0, limit)
}
// Hold one endpoint fixed when comparing a pair, even if both were
// recharted in separate surveys. Only this instrument sees the old epoch.
export function previousSite(a, way) {
  if (way === 0 && a.formerHub) return 'port'
  return a.feederSurvey?.includes(way) ? 'feeder' : false
}
export function sightline(id, way, old = false, partner = null) {
  const a = stars[id],
    w = a?.ways?.[way]
  if (!w) return null
  const dest = gateDest(a, way)
  if (dest == null && !w[5]) return null
  const own = previousSite(a, way)
  const pair = partner != null ? previousSite(a, partner) : false
  const epoch =
    old === true
      ? own || pair || (dest != null && a.formerHub ? 'port' : false)
      : old && (old === own || old === pair)
        ? old
        : false
  const datum = surveyChart(id, epoch)
  const pos = datum.ways[way]
  const parent = pos[2] ? hostWay(datum, way) : null
  const near = parent == null ? referencePlanet(datum, way) : null
  const other = []
  for (const [i, v] of datum.ways.entries()) {
    if (dest == null ? gateDest(a, i) == null : !v[5]) continue
    const km = Math.hypot(pos[0] - v[0], pos[1] - v[1], pos[6] - v[6])
    other.push({ way: i, km, au: km / KM_AU })
  }
  other.sort((a, b) => a.km - b.km || a.way - b.way)
  return {
    id,
    way,
    old: !!epoch,
    epoch,
    parent,
    near,
    other,
    alt: parent != null ? orbitalAltitude(datum, way) : null,
  }
}
