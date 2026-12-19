import {
  stars,
  groups,
  regions,
  systemCount,
  sector,
  high,
  edgeLength,
  gateWay,
  gateType,
  stationName,
  portList,
} from './galaxy.js'
import { leg } from './astrometry.js'
import { inSpace, arrivalWay, validArrival } from './destination.js'

// Minimise gate count first, then exposure on that same breadth layer.
// A pilot may leave low security in strict mode but never enter it.
export function route(from, to, safe = false, avoid = null) {
  if (!sector(from) || !sector(to)) return null
  if (from === to) return []
  if ((safe && !high(to)) || avoid?.has(to)) return null
  const queue = new Uint16Array(systemCount),
    distance = new Int16Array(systemCount).fill(-1)
  const previous = new Uint16Array(systemCount),
    risks = new Uint16Array(systemCount)
  distance[from] = 0
  queue[0] = from
  let end = 1
  for (let i = 0; i < end; i++) {
    const here = queue[i]
    if (here === to) {
      const path = []
      for (let at = to; at !== from; at = previous[at]) path.push(at)
      return path.reverse()
    }
    for (const next of stars[here].links) {
      if ((safe && !high(next)) || avoid?.has(next)) continue
      const risk = risks[here] + Number(!high(next))
      if (distance[next] === -1) {
        distance[next] = distance[here] + 1
        queue[end++] = next
      } else if (distance[next] !== distance[here] + 1 || risks[next] <= risk) continue
      previous[next] = here
      risks[next] = risk
    }
  }
  return null
}
export function via(from, stops, safe = false, avoid = null) {
  const out = []
  for (const id of stops) {
    const leg = route(from, id, safe, avoid)
    if (!leg) return null
    out.push(...leg)
    from = id
  }
  return out
}
export function courseReport(from, way, path, hull = 0, arrival = null) {
  let length = 0,
    legs = [],
    warps = 0,
    au = 0,
    delay = 0
  for (const id of path) {
    const gate = gateWay(from, id),
      back = gateWay(id, from)
    if (gate === undefined || back === undefined) return null
    const a = stars[from],
      b = stars[id],
      d = edgeLength(a, b)
    const travel = leg(from, way, gate, hull)
    legs.push({ from, id, origin: way, gate, back, type: gateType(a, b), d, ...travel })
    length += d
    warps += Number(way !== gate)
    au += travel.au
    delay += travel.time
    from = id
    way = back
  }
  if (!validArrival(from, arrival)) return null
  const terminal = arrivalWay(arrival)
  const landing =
    terminal == null
      ? null
      : {
          ...leg(from, way, terminal, hull),
          id: from,
          origin: way,
          way: terminal,
          ...(inSpace(arrival)
            ? {
                stop: true,
                ...(arrival.fix
                  ? {
                      pin: true,
                      localKm:
                        way === terminal
                          ? (path.length ? arrival.entryKm : arrival.localKm) || 0
                          : 0,
                    }
                  : {}),
                // An inbound jump already leaves us in this gate's grid.
                // A custom warp drop applies only to a real last transfer.
                rangeKm: way === terminal ? 0 : arrival.rangeKm || 0,
              }
            : {}),
        }
  if (landing?.time) {
    delay += landing.time
    au += landing.au
    warps++
  }
  return { length, au, legs, warps, delay, landing }
}

// The old survey codes remain searchable so pre-atlas cargo manifests
// and bookmarks can be found after the renaming.
const legacy =
  '雨帆 紫衍 苍冕 珊潮 云陛 余光 无垠 暗丘 朔望 鎏金 青岚 霜火 寒绸 归帆 弦月 双影'.split(' ')
const aliases = stars.map(
  (s) => legacy[s.region] + String(Math.floor(s.id / 16) + 1).padStart(3, '0'),
)
export const surveyName = (id) => aliases[id]
const normal = (q) => String(q).normalize('NFKC').trim()
export function searchSectors(query) {
  const term = normal(query)
  if (!term || term.startsWith('-')) return []
  if (/^#?\s*\d+$/.test(term)) {
    const s = sector(Number(term.replace(/^#/, '')))
    return s ? [s] : []
  }
  const value = term.replace(/[\s-]/g, '')
  if (!value) return []
  const named = stars.filter((s) => s.name.includes(value))
  const old = stars.filter((s) => aliases[s.id].includes(value) && !s.name.includes(value))
  return named.concat(old)
}

const searchable = (name) =>
  normal(name)
    .toLowerCase()
    .replace(/[\s·\u2013-]/g, '')
let docks
function matchPorts(term, limit) {
  const needle = searchable(term)
  if (needle.length < 2 || /^[#\d]+$/.test(needle)) return []
  docks ??= stars.flatMap((s) =>
    portList(s.id).map((way) => {
      const name = stationName(s.id, way)
      return { tag: searchable(name), name, kind: 'station', id: s.id, way }
    }),
  )
  const exact = docks.find((p) => p.tag === needle)
  if (exact) return [exact]
  const list = []
  for (const p of docks) {
    if (!p.tag.includes(needle)) continue
    list.push(p)
    if (list.length >= limit) break
  }
  return list
}
export function lookup(query, limit = 9) {
  const term = normal(query)
  if (!term) return []
  const results = [
    ...searchSectors(term)
      .slice(0, limit)
      .map((a) => ({ kind: 'system', name: a.name, id: a.id })),
    ...groups
      .filter((g) => g.name.includes(term))
      .slice(0, limit)
      .map((g) => ({ kind: 'group', name: g.name, id: g.members[0] })),
    ...regions
      .filter((r) => r.name.includes(term))
      .map((r) => ({ kind: 'region', name: r.name, id: r.capital })),
    ...matchPorts(term, limit),
  ]
  const rank = (r) =>
    r.name === term
      ? 0
      : r.kind === 'station'
        ? 4
        : r.name.startsWith(term)
          ? 1
          : r.name.includes(term)
            ? 2
            : 3
  return results.sort((a, b) => rank(a) - rank(b)).slice(0, limit)
}

// With at most twelve intermediate stops there are only 49,152
// (visited set, last stop) states. Keep both endpoints fixed. Individual
// segments are real gate paths, respecting the same filters as manual edits.
export const maxStops = 12
export function optimize(from, stops, to, safe = false, avoid = null) {
  const n = stops.length
  if (n > maxStops || !sector(from) || !sector(to) || stops.some((x) => !sector(x))) return null
  if (!n) return route(from, to, safe, avoid) ? [] : null
  const points = [...stops, from, to]
  // The highest possible risk total is less than the cost of one jump.
  const jumpWeight = (n + 1) * systemCount
  const edges = points.slice(0, n + 1).map((a) =>
    points.map((b) => {
      const path = route(a, b, safe, avoid)
      return path ? path.length * jumpWeight + path.filter((x) => !high(x)).length : Infinity
    }),
  )
  const extent = 1 << n,
    cost = new Float64Array(extent * n).fill(Infinity),
    back = new Int8Array(extent * n).fill(-1)
  for (let j = 0; j < n; j++) cost[(1 << j) * n + j] = edges[n][j]
  for (let mask = 1; mask < extent; mask++) {
    for (let j = 0; j < n; j++) {
      const value = cost[mask * n + j]
      if (!Number.isFinite(value)) continue
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue
        const idx = (mask | (1 << next)) * n + next,
          offer = value + edges[j][next]
        if (offer < cost[idx]) {
          cost[idx] = offer
          back[idx] = j
        }
      }
    }
  }
  let best = Infinity,
    last = -1,
    mask = extent - 1
  for (let j = 0; j < n; j++) {
    const all = cost[mask * n + j] + edges[j][n + 1]
    if (all < best) {
      best = all
      last = j
    }
  }
  if (last === -1) return null
  const ordered = []
  while (last >= 0) {
    ordered.push(stops[last])
    const prev = back[mask * n + last]
    mask ^= 1 << last
    last = prev
  }
  return ordered.reverse()
}

// Only preferences are durable. Reopening the client must never start
// the engines, even if it crashed in the middle of a plotted passage.
export function preferences(id, storage) {
  const key = 'swAtlas@' + id
  let saved
  try {
    saved = JSON.parse(storage?.getItem(key) || 'null')
  } catch {}
  const read = (name, table) =>
    new Set(
      Array.isArray(saved?.[name])
        ? saved[name].filter((i) => Number.isInteger(i) && table[i])
        : [],
    )
  const systems = read('systems', stars),
    constellations = read('groups', groups),
    areas = read('regions', regions)
  return {
    systems,
    constellations,
    areas,
    stops: [],
    safe: saved?.safe === true,
    fast: saved?.fast === true,
    avoid() {
      const set = new Set(systems)
      if (constellations.size || areas.size)
        for (const s of stars) if (constellations.has(s.group) || areas.has(s.region)) set.add(s.id)
      return set
    },
    save() {
      try {
        storage?.setItem(
          key,
          JSON.stringify({
            safe: this.safe,
            fast: this.fast,
            systems: [...systems],
            groups: [...constellations],
            regions: [...areas],
          }),
        )
      } catch {}
    },
  }
}
