// Detect a real change between the two ends of one paired gate. The
// arrival mark can survive a reload, so it is insufficient by itself.
// Snapshot coordinates are quantised on both the ship and the beacon.
import { stars, gateKey, gateDest, gateType, edgeLength } from './galaxy.js'

import { reception } from './fastest.js'

export const echoSeconds = 2.18
export function passageCue(prior, next, pilot, at) {
  if (!prior || !next || !pilot || !next.reception?.[pilot]) return null
  const source = prior.sector.id,
    dest = next.sector.id
  const exit = prior.sector.orbit || 0,
    entry = next.sector.orbit || 0
  if (
    source === dest ||
    gateDest(stars[source], exit) !== dest ||
    gateDest(stars[dest], entry) !== source
  )
    return null
  const gate = gateKey(dest, source)
  const hub = next.entities.find((q) => q.id === gate && q.kind === 'gate')
  const ship = next.entities.find((q) => q.id === pilot && q.kind === 'player')
  if (!hub || !ship || ship.docked || hub.variant !== source + 1)
    return null
  const x = ship.x - hub.x,
    y = ship.y - hub.y
  const radius = Math.hypot(x, y, (ship.z || 0) - (hub.z || 0))
  const km=radius-(hub.rimM||0)/1000
  if (!(Math.abs(km - reception) < 0.016)) return null
  return {
    at,
    pilot,
    gate,
    source,
    exit,
    dest,
    entry,
    km,
    ...(hub.rimM ? {radius} : {}),
    x: ship.x,
    y: ship.y,
    ...(ship.z ? { z: ship.z } : {}),
    tier: gateType(stars[source], stars[dest]),
    ly: edgeLength(stars[source], stars[dest]),
  }
}

// The visible tail ends at the position returned by the server. It
// never follows a manoeuvring ship or modifies its flight path.
export function activePassage(s, t) {
  const q = s.passage
  if (
    !q ||
    s.saver ||
    s.tactical ||
    s.self?.docked ||
    s.id !== q.pilot ||
    s.self?.action === 'cross' ||
    s.scene?.sector.id !== q.dest ||
    s.scene.sector.orbit !== q.entry ||
    t - q.at >= echoSeconds
  )
    return null
  return q
}
