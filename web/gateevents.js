import { range3 } from './spatial.js'
// The timetable predicts line traffic. Only the server can confirm a passage.
// A sequence gap can include more than one crossing because the transport
// can drop superseded snapshots.
import { stars, systemOf, gateDest, gateKey } from './galaxy.js'
import { shipCode, craft } from './timetable.js'
import { reception, jumpRange } from './fastest.js'

export function nextGateCall(line, here, tick) {
  const { a, b, epoch, duration, span } = line
  if (systemOf(a) === systemOf(b) || (systemOf(a) !== here && systemOf(b) !== here)) return null
  const forward = epoch + span[0] + span[1] + span[2] + span[3]
  const reverse = epoch + duration + span[0] + span[1] + span[5] + span[3]
  const after = (start) => start + 2 * duration * (1 + Math.floor((tick - start) / (2 * duration)))
  const x = after(forward),
    y = after(reverse)
  return {
    left: Math.min(x, y) - tick,
    arriving: systemOf(x < y ? b : a) === here,
    ship: shipCode(line),
    name: craft(line),
  }
}

export function linkHere(scene) {
  const { id, orbit } = scene.sector
  const other = gateDest(stars[id], orbit || 0)
  if (other == null) return null
  const key = gateKey(id, other)
  const gate = scene.entities.find(
    (e) => e.id === key && e.kind === 'gate' && e.variant === other + 1,
  )
  if (!gate) return null
  const line = scene.lines?.find(
    ({ a, b }) =>
      (systemOf(a) === id && systemOf(b) === other) ||
      (systemOf(b) === id && systemOf(a) === other),
  )
  return { id, orbit, other, key, gate, line }
}

export function crossings(prior, next, pilot, at) {
  if (
    !prior ||
    (!next?.pulses?.length && !next?.flashes?.length) ||
    !pilot ||
    prior.sector.id !== next.sector.id ||
    prior.sector.orbit !== next.sector.orbit ||
    prior.frame >= next.frame ||
    next.frame - prior.frame > 11
  )
    return []
  const site = linkHere(next)
  if (!site) return []
  const rows = [],
    seen = new Set()
  for (const p of next.pulses || []) {
    const key = p.frame + '-' + p.ship
    if (p.frame <= prior.frame || p.frame > next.frame || p.ship === pilot || seen.has(key))
      continue
    const km = p.km
    const plotted = range3(p, site.gate)
    if (!(
      Math.abs(km - plotted) < 0.016 && (p.arriving ? km === reception : km >= 0 && km <= jumpRange)
    ))
      continue
    seen.add(key)
    const actor = (p.arriving ? next : prior).entities.find((e) => e.id === p.ship)
    const lag = next.frame - p.frame
    const label =
      actor?.name || (site.line && shipCode(site.line) === p.ship ? craft(site.line) : '过门舰船')
    rows.push({
      ...p,
      key,
      label,
      km,
      launch: actor?.kind === 'trader' && actor.variant === 3,
      at: at - lag / 5,
      sampled: p.at,
    })
  }
  // A receiver fires at the gate. There is no outbound trail or position
  // until the other ship itself becomes a public scene entity.
  for (const f of next.flashes || []) {
    if (!Number.isSafeInteger(f.frame) || !Number.isSafeInteger(f.at) ||
        !Number.isInteger(f.count) || f.count < 1 || f.count > 128 ||
        f.frame <= prior.frame || f.frame > next.frame) continue
    const key = f.frame + ':gate'
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      key, frame: f.frame, sampled: f.at, arriving: true, hidden: true,
      count: f.count, label: f.count === 1 ? '接收信号' : '接收信号 × ' + f.count,
      at: at - (next.frame - f.frame) / 5,
    })
  }
  return rows.sort((a,b) => a.frame - b.frame)
}

// Pulse endpoints use the same 3-D position as the hull and the ruler.
export function transitHeight(q) {
  return q.z || 0
}

// The main port and its local gate define the intersystem liner axis.
// The default receiver camera follows a site axis. Actual arrivals can
// occupy any direction on the sphere and remain private until visible.
// World axes are X, altitude, chart Y. A packet's plotted straight
// lane points all the way from the gate to the system's main port.
export function watchAxis({ id, orbit, gate }, packet) {
  const ways = stars[id].ways
  const dx = packet ? ways[0][0] - ways[orbit][0] : -gate.x
  const dz = packet ? ways[0][1] - ways[orbit][1] : gate.y
  const dy = packet ? ways[0][6] - ways[orbit][6] : 0
  const r = Math.hypot(dx, dy, dz)
  const x = r ? dx / r : 1,
    y = r ? dy / r : 0,
    z = r ? dz / r : 0
  const phi = Math.atan2(z, x)
  // Choose the side with a clear view of the gate's mouth.
  const a = phi + 0.72,
    b = phi + Math.PI - 0.72
  const incidence = (v) => Math.abs(gate.x * Math.sin(v) + gate.y * Math.cos(v))
  return {
    x,
    y,
    z,
    yaw: incidence(a) + 1.42 >= incidence(b) ? a : b,
    mode: packet ? 'liner' : 'arrival',
  }
}

// Two independent buses allow simultaneous arrivals and departures.
// Only consume accepted local observations. A quiet or stale event never
// fires when switching back from the map or reducing motion.
export function relayPulse(t, blink, passage, events) {
  let outbound = -1,
    inbound = -1
  const age = (at) => (t >= at && t - at <= 1.04 ? (t - at) / 1.04 : -1)
  if (passage) inbound = age(passage.at)
  for (const item of events) {
    if (item.quiet) continue
    const p = age(item.at)
    if (p < 0) continue
    if (item.arriving) {
      if (inbound === -1 || p < inbound) inbound = p
    } else if (outbound === -1 || p < outbound) outbound = p
  }
  blink.set(outbound, inbound, 1)
  return (outbound >= 0 ? 1 : 0) + (inbound >= 0 ? 2 : 0)
}
