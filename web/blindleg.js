// The public chart identifies the two transmitters. A private return
// point is eligible only when it belongs to their actual transfer path.
import { stars, portList, midRoute } from './galaxy.js'
import { leg, KM_AU, orbitOf, manifest, underway } from './astrometry.js'
import { markWay } from './mooring.js'
const archive = new Map()
export const relayKey = (id, port, gate) => (id * 64 + port) * 64 + gate
export const relayPay = (au) => 900 + 20 * Math.floor(au)
export function relayWindow(au) {
  const start = Math.max(12, au - 24)
  return { start, end: au - start, gap: au - 24 }
}

export function jobsAt(id) {
  if (archive.has(id)) return archive.get(id)
  const rows = []
  for (const port of portList(id)) {
    for (const gate of stars[id].gates) {
      const { au } = leg(id, port, gate)
      if (au >= 30 && au <= 42)
        rows.push({ system: id, port, gate, au, key: relayKey(id, port, gate) })
    }
  }
  // Shorter transfers first for each commissioning station.
  rows.sort((a, b) => a.port - b.port || a.au - b.au || a.gate - b.gate)
  archive.set(id, rows)
  return rows
}

// Prefer the current port, then the nearest local one. When the local
// system has been surveyed, search through gates, never a projected map.
export function nearbyJobs(id, way, paid) {
  const skip = new Set(paid)
  let next = [id]
  const seen = new Set(next)
  for (let hops = 0; next.length; hops++) {
    const found = next.flatMap((k) => jobsAt(k)).filter((q) => !skip.has(q.key))
    if (found.length) {
      if (hops === 0) found.sort((a, b) => leg(id, way, a.port).au - leg(id, way, b.port).au)
      return { jobs: found, hops }
    }
    const tail = []
    for (const i of next)
      for (const to of stars[i].links) {
        if (!seen.has(to)) {
          seen.add(to)
          tail.push(to)
        }
      }
    next = tail
  }
  return { jobs: [], hops: 0 }
}
export function relayMarker(m, offer) {
  if (m.id !== offer.system) return false
  const site = markWay(m)
  const chord = midRoute(stars[m.id], site)
  if (chord?.a !== Math.min(offer.port, offer.gate) || chord.b !== Math.max(offer.port, offer.gate))
    return false
  return [offer.port, offer.gate].every((i) => {
    const d = leg(m.id, site, i).au * KM_AU
    return d > 12 * KM_AU + 400 && d <= Math.round(24 * KM_AU) - 400
  })
}
export function currentSite(s) {
  const r = s.brief?.career?.relay
  return r?.site &&
    s.features?.relaySurvey &&
    r.system === s.scene.sector.id &&
    orbitOf(s) === r.site &&
    !underway(s) &&
    s.self.action !== 'spool' &&
    !s.self.docked
    ? r
    : null
}
export function relayState(s, v) {
  const id = s.scene.sector.id,
    way = orbitOf(s)
  const { relay: q, relays = [], markers = [] } = s.brief.career
  const receipt = !q && v.filed && relays.includes(v.filed.key) ? v.filed : null
  const order = q || receipt
  const { jobs, hops } = order ? { jobs: [], hops: 0 } : nearbyJobs(id, way, relays)
  const offer = order
    ? jobsAt(order.system).find((r) => r.port === order.port && r.gate === order.gate)
    : jobs.find((r) => r.key === v.job) || jobs[0]
  if (!offer) return null
  const { system, port, gate, au } = offer
  const local = id === system,
    home = local && way === port,
    remote = local && way === gate
  const marker = markers.findIndex((m) =>
    order ? m.id === system && markWay(m) === order.site : relayMarker(m, offer),
  )
  const site = order?.site || (marker >= 0 ? markWay(markers[marker]) : 0)
  const flight = manifest(s)
  const cross = flight && !flight.aligning
  const moving = !!flight || underway(s)
  const outbound = home && flight?.to === gate
  const inbound = remote && flight?.to === port
  const along = !!(outbound || inbound)
  const { start, end, gap } = relayWindow(au)
  const sample = site ? leg(system, port, site).au : null
  const at = along
    ? outbound
      ? flight.at
      : au - flight.at
    : !moving && home
      ? 0
      : !moving && remote
        ? au
        : currentSite(s)
          ? sample
          : null
  const clear = cross && along && at > start + 0.00001 && at < end - 0.00001
  const complete = !!(order?.toPort && order?.toGate)
  return {
    offer,
    order,
    receipt,
    relays,
    jobs,
    hops,
    marker,
    site,
    full: markers.length >= 32 && marker < 0,
    local,
    home,
    remote,
    moving,
    flight,
    along,
    start,
    end,
    gap,
    at,
    sample,
    clear,
    complete,
    here: !!currentSite(s),
  }
}
