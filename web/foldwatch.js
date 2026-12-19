// Time-local evidence for nearby pilots. Ship disappearance alone (logout,
// docking, rescue, loss of view, a gate jump) must never create a wake.
import { faceAngles, range3 } from './spatial.js'
import { dist } from './icons.js'
const life = 1.54
const bounded = (n) => Number.isFinite(n) && Math.abs(n) <= 50
const finitePoint = (q) => !!q && bounded(q.x) && bounded(q.y) && bounded(q.z ?? 0)
const pose = (q) =>
  finitePoint(q) &&
  typeof q.ship === 'string' &&
  q.ship.length > 0 &&
  typeof (q.arriving ?? false) === 'boolean' &&
  Number.isSafeInteger(q.hull ?? 0) &&
  (q.hull ?? 0) >= 0 &&
  Array.isArray(q.face) &&
  q.face.length === 2 &&
  q.face.every(Number.isInteger) &&
  q.face[0] >= 1 &&
  q.face[0] <= 36000 &&
  Math.abs(q.face[1]) <= 9000

export function handoffs(prior, next, pilot, t) {
  if (
    !prior ||
    !Array.isArray(next?.lights) ||
    !next.lights.length ||
    !Number.isFinite(t) ||
    !prior.sector ||
    !next.sector ||
    !Array.isArray(prior.entities) ||
    !Array.isArray(next.entities) ||
    !pilot ||
    next.sector.id !== prior.sector.id ||
    next.sector.orbit !== prior.sector.orbit ||
    !Number.isSafeInteger(next.frame) ||
    !Number.isSafeInteger(prior.frame) ||
    next.frame <= prior.frame ||
    next.frame - prior.frame > 9
  )
    return []
  const people = new Map(
    next.entities
      .filter((e) => e?.kind === 'player' || (e?.kind === 'trader' && e.variant === 3))
      .map((e) => [e.id, e]),
  )
  const me = people.get(pilot)
  if (!finitePoint(me) || me.action === 'cross' || me.docked) return []
  const old = new Map(
    prior.entities
      .filter((e) => e?.kind === 'player' || (e?.kind === 'trader' && e.variant === 3))
      .map((e) => [e.id, e]),
  )
  const seen = new Set(),
    list = []
  for (const q of next.lights) {
    if (
      !pose(q) ||
      q.ship === pilot ||
      !Number.isSafeInteger(q.frame) ||
      q.frame <= prior.frame ||
      q.frame > next.frame ||
      seen.has(q.ship)
    )
      continue
    const current = people.get(q.ship)
    const entry = !!q.arriving
    if (
      !finitePoint(current) ||
      entry === (current.action === 'cross') ||
      current.docked ||
      (!entry && (!old.has(q.ship) || old.get(q.ship).action === 'cross'))
    )
      continue
    if ((q.hull || 0) !== (current.class || 0)) continue
    const turns = next.frame - q.frame,
      age = turns / 5
    // At a departure, the last local beacon is frozen. An arrival may
    // already be under conventional propulsion when this snapshot arrives.
    if (age >= life || range3(q, current) > (entry ? 0.02 + 3.45 * (turns + 1) : 0.018)) continue
    const a = faceAngles(q.face),
      c = Math.cos(a.pitch)
    const k = entry ? -1 : 1
    const axis = [k * c * Math.sin(a.bearing), k * Math.sin(a.pitch), -k * c * Math.cos(a.bearing)]
    seen.add(q.ship)
    list.push({
      ship: q.ship,
      key: q.ship + '/' + q.frame,
      at: t - age,
      until: t - age + life,
      arriving: entry,
      anchor: [q.x, q.z ?? 0, -q.y],
      axis,
      hull: q.hull || 0,
      km: range3(q, me),
      name: current.name,
    })
  }
  return list
}

export function foldWatch(s, audio, line) {
  let events = [],
    lastCue = -10
  const clear = () => {
    events = []
    lastCue = -10
  }
  const quiet = () => {
    for (const e of events) e.quiet = true
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function observe(prev, scene, t) {
    if (
      !prev ||
      prev.sector.id !== scene.sector.id ||
      prev.sector.orbit !== scene.sector.orbit ||
      scene.frame < prev.frame ||
      s.self?.action === 'cross' ||
      s.self?.docked
    ) {
      clear()
      return
    }
    events = events.filter((e) => t >= e.at && t < e.until)
    const rows = handoffs(prev, scene, s.id, t)
    if (!rows.length) return
    const still = s.saver || s.tactical || reduced.matches || document.hidden
    const watched = rows.find((q) => q.ship === s.selected)
    if (watched)
      line(
        'log',
        '航行',
        watched.name + (watched.arriving ? '　折航抵达' : '　折航离场') + ' · ' + dist(watched.km),
      )
    const audible = watched || rows.filter((q) => q.km <= 6).sort((a, b) => a.km - b.km)[0]
    if (audible && t - lastCue > 1.35 && !still && t - audible.at < 0.78) {
      lastCue = t
      audio.cue(audible.arriving ? 'foldIn' : 'foldOut')
    }
    for (const q of rows) q.quiet = still
    events = rows.concat(events).slice(0, 32)
  }
  return { clear, quiet, observe, events: () => events }
}
