import { skyTags, lightRows, earlierRows, gateRows } from './dayatlas.js'
import {
  skyDigest,
  stars,
  edgeLength,
  gateDest,
  stationName,
  bodyCode,
  groups,
  regions,
} from './galaxy.js'
import { stellarRadius } from './parallax.js'
import { daylightAt } from './daybook.js'

// Never assume that a client update and a server update are simultaneous.
// Unrecognised charts and all independent Node checks integrate from scratch.
const release = skyTags.indexOf(skyDigest)
const epoch = release >= 4 ? 0 : release
export const precomputed = epoch >= 0
const corrections = epoch === 1 ? gateRows : epoch > 1 ? earlierRows : null
const data = new Map()
const veils = new Map()
const filters = []
// Test the angular cones of the stellar disk and a circumscribed sphere
// before constructing the full sky. Above the sheet, a pilot may be
// inside this bounding sphere, with the planet behind them.
function inFront(s, w) {
  const [x, y, , , , , z] = w
  const d = x * x + y * y + z * z,
    r = stellarRadius[s.star]
  for (let j = 0; j < s.bodies.length; j++) {
    const t = s.ways[j + 5]
    if (t[3] || (t[4] !== 1 && t[4] !== 6)) continue
    const [bx, by, bz, size] = s.bodies[j]
    const u = x - bx,
      v = y - by,
      m = z - bz,
      k = 2.21 * size
    const distance = u * u + v * v + m * m
    if (distance <= k * k) return true
    if (x * u + y * v + z * m <= 0) continue
    const a = y * m - z * v,
      b = z * u - x * m,
      c = x * v - y * u
    if (a * a + b * b + c * c <= 2 * (k * k * d + r * r * distance)) return true
  }
  return false
}
function recordVeil(s, i, gate, { fraction, factor }) {
  if (factor == null) return
  const entry = {
    id: s.id,
    way: i,
    site: gate != null ? stars[gate].name + '门' : stationName(s.id, i),
    type: gate != null ? '星门' : '空间站',
    label: '环影',
    kind: 'veil',
    fraction,
    factor,
    normal: true,
  }
  if (!veils.has(s.id)) veils.set(s.id, [])
  veils.get(s.id).push(entry)
  filters.push(entry)
}
export function lightmarks(id) {
  const marks = sunmarks(id)
  return veils.has(id) ? [...veils.get(id), ...marks] : marks
}
const index = []
let nextStar = 0,
  work = false
// Fixed-epoch broad phase. Cross product divided by both lengths gives
// sin(separation). Reject distant disks without building a telescope or
// subtracting almost equal cosines. Only overlapping sites need exact arcs.
function alignment(star, w) {
  const [x, y, , , , , z] = w,
    d2 = x * x + y * y + z * z
  const r = stellarRadius[star.star],
    d = Math.sqrt(d2 - r * r)
  let partial = false
  for (const [bx, by, bz, s] of star.bodies) {
    const u = x - bx,
      v = y - by,
      t = z - bz
    const b = u * u + v * v + t * t
    if (b >= d2 || x * u + y * v + z * t <= 0) continue
    const h = y * t - z * v,
      k = z * u - x * t,
      m = x * v - y * u
    const c2 = h * h + k * k + m * m
    if (c2 > 2 * (s * s * d2 + r * r * b)) continue
    const a = s * d,
      e = r * Math.sqrt(Math.max(0, b - s * s))
    if (a >= e && c2 < (a - e) ** 2) return 'hidden'
    if (c2 <= (a + e) ** 2) partial = true
  }
  return partial ? 'limb' : 'clear'
}
function addBatch(limit) {
  const end = Math.min(stars.length, nextStar + limit)
  while (nextStar < end) {
    const s = stars[nextStar++]
    if (s.star === 5) continue
    if (precomputed) {
      const batch = corrections?.[s.id] || lightRows[s.id]
      for (const [i, kind, fraction, factor] of batch) {
        // The oldest supported release lacks the appended berths.
        if (!s.ways[i]) continue
        const gate = gateDest(s, i)
        if (kind === 'veil') recordVeil(s, i, gate, { fraction, factor })
        else recordEclipse(s, i, gate, kind, fraction)
      }
      continue
    }
    for (let i = 0; i < s.ways.length; i++) {
      const w = s.ways[i],
        gate = gateDest(s, i),
        port = !!w[5],
        normal = gate != null || port
      const side = alignment(s, w)
      if (normal && side !== 'hidden' && inFront(s, w)) recordVeil(s, i, gate, daylightAt(s.id, i))
      if (side === 'clear' || (side === 'hidden' && !normal)) continue
      const { kind, fraction } =
        side === 'hidden' ? { kind: 'hidden', fraction: 0 } : daylightAt(s.id, i)
      if ((!normal && kind !== 'transit' && kind !== 'partial') || kind === 'clear') continue
      recordEclipse(s, i, gate, kind, fraction)
    }
  }
  return index
}
function recordEclipse(s, i, gate, kind, fraction) {
  const w = s.ways[i],
    port = !!w[5],
    normal = gate != null || port
  const type = port ? '空间站' : gate != null ? '星门' : '观测点'
  const name = port
    ? stationName(s.id, i)
    : gate != null
      ? stars[gate].name + '门'
      : i < 5
        ? '测绘点 ' + i
        : bodyCode(w) + ' 巡天台'
  const title = kind === 'hidden' ? '全食' : kind === 'partial' ? '偏食' : '凌日'
  const entry = { id: s.id, way: i, site: name, type, label: title, kind, fraction, normal }
  if (!data.has(s.id)) data.set(s.id, [])
  data.get(s.id).push(entry)
  index.push(entry)
}

export function indexDaylight() {
  if (nextStar < stars.length) addBatch(stars.length)
  return index
}
// Idle work is optional. A direct query completes the remaining catalogue.
export function prepareDaylight() {
  if (work || typeof requestIdleCallback === 'undefined') return
  work = true
  const step = (budget) => {
    while (nextStar < stars.length && budget.timeRemaining() > 3) addBatch(20)
    if (nextStar < stars.length) requestIdleCallback(step)
  }
  requestIdleCallback(step)
}
export function sunmarks(id) {
  indexDaylight()
  return data.get(id) || []
}
export function signature(id) {
  let type = 'clear'
  for (const entry of sunmarks(id)) {
    if (entry.kind === 'transit') return 'transit'
    if (entry.kind === 'partial' && entry.normal) type = 'partial'
    else if (entry.kind === 'hidden' && type === 'clear') type = 'hidden'
  }
  return type !== 'partial' && veils.has(id) ? 'veil' : type
}
export const pigments = {
  hidden: '#7489b2',
  clear: '#465873',
  veil: '#d8aeff',
  partial: '#ffb961',
  transit: '#82ffdd',
}
export const skyTerm = /日食|偏食|全食|全遮|凌日|日照|天象|环影/
export function sunSearch(query, home = 0, limit = 18) {
  const term = query.replace(/\s+/g, '')
  const event = term.match(skyTerm)?.[0]
  if (!event) return null
  const fragment = term.replace(event, '').replace(/门区/, '星门')
  const hide = event === '全食' || event === '全遮'
  const baseEvents = indexDaylight()
  const picks = (event === '环影' ? filters : baseEvents).filter((e) => {
    if ((e.kind === 'hidden') !== hide) return false
    if ((event === '偏食' || event === '凌日') && e.label !== event) return false
    const a = stars[e.id]
    return (
      !fragment ||
      [a.name, e.type, e.site, regions[a.region].name, groups[a.group].name, '#' + e.id].some((k) =>
        k.replace(/\s+/g, '').includes(fragment),
      )
    )
  })
  const base = stars[home]
  const rank = (e) => (e.kind === 'transit' ? (e.fraction < 0.9999 ? 0 : 1) : e.normal ? 0 : 1)
  picks.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      edgeLength(base, stars[a.id]) - edgeLength(base, stars[b.id]) ||
      a.way - b.way,
  )
  return picks.slice(0, limit)
}
