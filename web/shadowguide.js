import { inFront, surfaceHit } from './groundtrack.js'
import { stars, groups, regions, bodyCode, gateDest, stationName, edgeLength } from './galaxy.js'
import { fieldAt, angles, maxCone, minCone } from './parallax.js'
import { dot, distance, unit, sum, scale } from './orbitalframe.js'
import { footprints, systemShadows, sunlightOn, surfaceProbes } from './penumbra.js'

export const kindOf = (e) =>
  e.way < stars[e.id].planets + 5 ? '月影' : e.by < stars[e.id].planets + 5 ? '行星影' : '卫星互食'
export const codeOf = (e) =>
  bodyCode(stars[e.id].ways[e.by]) + ' → ' + bodyCode(stars[e.id].ways[e.way])
export const footprintsIn = (id) => Array.from(systemShadows(id).values()).flat()
export function shadowClass(id) {
  const table = systemShadows(id)
  if (!table.size) return 'none'
  for (const [i] of table) if (i < stars[id].planets + 5) return 'lunar'
  return 'satellite'
}

let catalogue
export const shadowTerm = /行星影|卫星互食|互食|月影|投影/
export function shadowSearch(query, home = 0, limit = 18) {
  const term = query.replace(/\s+/g, '')
  const type = term.match(shadowTerm)?.[0]
  if (!type) return null
  if (!catalogue)
    catalogue = stars.flatMap((a) =>
      footprintsIn(a.id).map((e) => ({
        id: a.id,
        way: e.way,
        label: kindOf(e),
        by: e.by,
        site: codeOf(e),
        weight:
          Math.min(e.r / e.radius, 0.65) * Math.min(1, (e.r * e.h) / (e.u * e.radius * e.source)),
      })),
    )
  const text = term.replace(type, '')
  const list = catalogue.filter((e) => {
    if (type !== '投影' && !e.label.includes(type)) return false
    const a = stars[e.id]
    return (
      !text ||
      [a.name, regions[a.region].name, groups[a.group].name, '#' + a.id, e.site].some((n) =>
        n.replace(/\s/g, '').includes(text),
      )
    )
  })
  const rank = (e) => (e.id === home ? -1 : Math.round(Math.log2(1 / e.weight)))
  list.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      edgeLength(stars[home], stars[a.id]) - edgeLength(stars[home], stars[b.id]),
  )
  return list.slice(0, limit)
}

// Evaluate the camera ray before putting a sight on a surface point.
export function shadowAt(field, q, direction) {
  const e = footprints(field.id, q.way)[0]
  const hit = e && surfaceHit(field, q, direction)
  if (!hit) return null
  return { ...hit, ...sunlightOn(e, hit.normal) }
}

// Pick a real line of sight, favouring umbrae that are both on the
// near side and high above the day-night terminator. A separate ranking
// per facility type keeps a tiny distant target accessible in the scope.
const samples = new WeakMap(),
  picks = new WeakMap(),
  recommendations = new WeakMap()
function ground(e) {
  if (!samples.has(e)) {
    const list = []
    for (const n of surfaceProbes(e, 520)) {
      const light = sunlightOn(e, n)
      if (light.cosine > 0 && light.fraction < 1 - 1e-10) list.push({ n, ...light })
    }
    samples.set(e, list)
  }
  return samples.get(e)
}
export function targetSpot(field, q) {
  if (!q || !['moon', 'planet'].includes(q.type)) return null
  if (picks.has(q)) return picks.get(q)
  const e = footprints(field.id, q.way)[0]
  if (!e || q.shadow?.full) return null
  let best = null,
    axis = null
  const core = distance(e.impact) < 1 ? ground(e)[0] : null
  // Include the sub-observer point, even when it falls between samples
  // for a station a few km above the surface.
  const nadir = scale(q.n, -1)
  for (const point of [...ground(e), { n: nadir, ...sunlightOn(e, nadir) }]) {
    if (point.cosine <= 0 || point.fraction >= 1 - 1e-10) continue
    const n = point.n
    const projected = -dot(n, q.n) - q.radius / q.distance
    if (projected <= 0) continue
    const score = point.cosine * (1 - point.fraction) * projected
    if (best && best.score >= score) continue
    const v = sum(scale(q.n, q.distance), scale(n, q.radius)),
      ray = unit(v),
      range = distance(v)
    if (inFront(field, q, ray, range)) continue
    best = { ...point, ray, range, score }
    if (point === core) axis = best
  }
  // A ray through both centres reaches the middle of the shadow, even
  // if the irradiance deficit peaks off-axis near the terminator.
  if (axis && axis.score >= 0.2 * best.score) best = { ...axis, score: best.score, central: true }
  picks.set(q, best)
  return best
}
export function bestSites(e) {
  if (recommendations.has(e)) return recommendations.get(e)
  const a = stars[e.id],
    best = {}
  for (let i = 0; i < a.ways.length; i++) {
    const f = fieldAt(e.id, i),
      q = f.byKey.get('b' + e.way)
    const spot = targetSpot(f, q)
    if (!spot) continue
    const gate = gateDest(a, i),
      w = a.ways[i]
    const type = gate != null ? '星门' : w[5] ? '空间站' : '航标'
    const name =
      gate != null
        ? stars[gate].name + '门'
        : w[5]
          ? stationName(a.id, i)
          : i < 5
            ? '测绘点 ' + i
            : bodyCode(w) + ' 巡天台'
    const score = spot.score * Math.pow(q.radius / q.distance, 0.13)
    if (!best[type] || best[type].score < score)
      best[type] = { way: i, name, type, score, range: q.distance }
  }
  const sites = Object.values(best).sort((a, b) => b.score - a.score)
  recommendations.set(e, sites)
  return sites
}
export function trackShadow(field, q) {
  const spot = targetSpot(field, q)
  if (!spot) return null
  const e = footprints(field.id, q.way)[0]
  const width = Math.min(e.radius * 0.85, Math.max(e.r, (spot.height * e.source) / e.h))
  return {
    ...angles(spot.ray),
    cone: Math.max(minCone, Math.min(maxCone, 2 * Math.atan((2.95 * width) / spot.range))),
  }
}
