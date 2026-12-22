// The instrument has one physical scale. A change of scale never modifies
// a contact's position, order distance, sensor channel or targeting state.
import { altitude, range3 } from './spatial.js'
import { coursePlane } from './coursehalo.js'
import { normalFor } from './wingpace.js'
import { jumpRange } from './flightbounds.js'
import { contactPressure } from './mandate.js'

export const tilt = 0.49
const up = Math.sqrt(1 - tilt * tilt)

export function scopeIdentity(s) {
  const grid = s.scene?.sector
  // A sector snapshot can identify our hull before the first pilot
  // state supplies its class and activity. Wait for both sides so a
  // partial key cannot expose controls or start a stale scope session.
  if (!grid || !s.me || !s.self || s.self.docked || s.self.action === 'cross') return
  return [s.id, s.self.class, grid.id, grid.orbit || 0].join('/')
}
export const radius = 184
const stops = [
  0.5, 1, 2, 3, 5, 8, 12, 16, 20, 24, 30, 45, 60, 90, 120, 150, 180, 240, 300, 450, 600, 900, 1200, 1800,
]
const fits = (size) => stops.find((r) => r >= size) || 30 * Math.ceil(size / 30)
export const stepScale = (km, out) =>
  out ? stops.find((r) => r > km) || km : stops.findLast((r) => r < km) || stops[0]

// East is right. North is up, and an object above our plane appears
// above its foot. Keep the foot, the tip and the *3D* centre in bounds.
export function projected(dx, dy, dz) {
  const north = dy === 0 ? 0 : -dy * tilt
  const elevated = north - dz * up
  return {
    north,
    elevated,
    span: Math.max(Math.hypot(dx, dy, dz), Math.hypot(dx, elevated / tilt)),
  }
}

export function positionContacts(plan, km) {
  const px = radius / km
  let outside = 0
  for (const p of plan.contacts) {
    p.x = p.dx * px
    p.base = p.north * px
    p.y = p.elevated * px
    p.outside = p.span > km + 1e-8
    if (p.outside) outside++
  }
  plan.extent = km
  plan.px = px
  plan.outside = outside
  return plan
}

function proposalSize(me, point, proposal, s) {
  const form = coursePlane(me, point.e, proposal.km, normalFor(s, point.e, proposal.km))
  const project = (p) => projected(p.x - me.x, p.y - me.y, altitude(p, me)).span
  if (proposal.op === 'hold') return project(form.stop)
  // The furthest sample is at most half a segment away. Bound the chord
  // in the flattened diagram, including circles that pass over the poles.
  let edge = 0
  const n = 96
  for (let i = 0; i < n; i++) edge = Math.max(edge, project(form.at((i * 2 * Math.PI) / n)))
  return edge + (form.radius * Math.PI) / (n * tilt)
}

export function localProjection(s, me = s.me, prior = 0, mode = 'auto', points) {
  const contacts = []
  const proposal = s.commandRose?.preview()
  const task = s.scene?.rift?.objective
  const roles = new Map(!task?.outcome && task?.marks ? task.marks.map((m) => [m.id, m.role]) : [])
  let focus,
    hub,
    full = 0,
    close = 0,
    following = false
  // World markers and this plot share the interpolated flight path.
  // Numeric ranges still come from the last authoritative fix.
  for (const item of points || s.entities) {
    const e = points ? item.e : item
    if (e.id === s.id || e.docked || e.remote || e.action === 'cross' || s.self?.action === 'cross') continue
    const at = points ? item.plot : e
    const dx = at.x - me.x,
      dy = at.y - me.y,
      dz = altitude(at, me)
    const service = e.kind === 'gate' ? jumpRange : e.kind === 'station' ? 1 : 0
    const range = e.distance ?? range3(e, s.me || me)
    const ref = proposal ? e.id === proposal.id : e.id === s.selected || e.id === s.self?.target
    const role = roles.get(e.id)
    const lock = s.sensorTrack?.(e.id)
    const pressure = contactPressure(s, e)
    const active = !!(role || lock || pressure || e.id === s.self?.fire || e.id === s.self?.sensors?.fire)
    const p = { e, range, dx, dy, dz, service, ref, role, lock, pressure, active, ...projected(dx, dy, dz) }
    if (service && (!hub || range < hub.range)) hub = p
    if (ref && (!focus || e.id === s.selected)) focus = p
    full = Math.max(full, p.span)
    if (active || ref) close = Math.max(close, p.span)
    following ||= active
    if (proposal && ref && (proposal.op === 'orbit' || proposal.op === 'hold')) {
      const size = proposalSize(s.me || me, p, proposal, s)
      full = Math.max(full, size)
      close = Math.max(close, size)
    }
    contacts.push(p)
  }

  const all = fits(Math.max(30, full))
  // Allow a manoeuvre margin and a dead band on downward changes. A
  // distant decorative beacon must not squeeze an entire fight into a dot.
  const near = following ? Math.min(all, fits(Math.max(3, close * 1.12))) : all
  const manual = typeof mode === 'number' && mode > 0
  const useNear = mode === 'auto' && near < all
  let extent = manual ? mode : useNear ? near : all
  const need = useNear ? close * 1.12 : full
  if (!manual && prior > extent && prior <= extent * 1.55 && need > extent * 0.85) extent = prior
  if (proposal) extent = Math.max(extent, fits(Math.max(0.5, close)))
  return positionContacts(
    {
      contacts,
      focus: focus || (following ? null : hub),
      k: tilt,
      radius,
      all,
      near,
      following,
      proposal,
    },
    extent,
  )
}

// An arrow outside the rim gives a direction only. Do not clamp an
// out-of-range vessel to a fictitious point on the range ring.
export function outsideBearing(p) {
  if (!p.outside || !(p.pressure || p.ref || p.lock)) return
  const z = p.elevated / tilt
  if (Math.abs(p.dx) + Math.abs(z) < 1e-7) return Math.atan2(p.north, p.dx)
  return Math.atan2(z, p.dx)
}

export function bearingText(p) {
  if (Math.hypot(p.dx, p.dy) < 1e-7) return p.dz ? (p.dz > 0 ? '正上' : '正下') : '同位'
  return String((Math.round((Math.atan2(p.dx, p.dy) * 180) / Math.PI) + 360) % 360).padStart(3, '0') + '°'
}

// Interpolate the scale, never individual blips. A contact does not move
// ahead of a starship just because a second ship entered the picture.
export function scopeZoom() {
  let from, start, target, shown
  function step(km, now, instant = false) {
    if (target !== km) {
      start = now
      target = km
      from = shown || km
    }
    const t = instant ? 1 : Math.min(1, Math.max(0, (now - start) / 320))
    if (t === 1 || from === target) return (shown = from = target)
    const f = t * t * (3 - 2 * t)
    return (shown = from * (target / from) ** f)
  }
  return { step, goal: () => target, moving: () => shown !== target }
}

// Only move a caption, never the contact itself. Preserve useful previous
// offsets while ships cross one another. Compact plots are not lists:
// when full, remaining contacts stay as true dots and in the expanded list.
const offsets = [[0, 0]]
for (const r of [1, 1.8, 2.6]) {
  const n = r === 1 ? 8 : 16
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    offsets.push([r * Math.cos(a), r * Math.sin(a)])
  }
}
// On the smallest desktop plots both poles can lie under the readouts.
// A second set of shallow diagonals makes room beside a dense centre.
for (const x of [-2.85, -1.85, 1.85, 2.85]) {
  for (const y of [-0.64, 0.64]) offsets.push([x, y])
}
const wideOffsets = offsets.slice()
for (const r of [3.5, 4.5]) {
  for (let i = 0; i < 24; i++) {
    const a = (2 * Math.PI * i) / 24
    wideOffsets.push([r * Math.cos(a), r * Math.sin(a)])
  }
}
export function placeChannels(plan, width, large, previous, current) {
  const size = large ? 23 : width >= 170 ? 18 : 16
  const gap = size + 2
  const scale = width / 480
  const edgeX = width / 2 - gap / 2
  const edgeY = 150 * scale - gap / 2 - (large ? 29 : 18)
  const occupied = []
  const slots = new Map()
  const entries = plan.contacts.filter(
    (p) => !p.outside && (p.active || p.ref || p.service || p.e.id === current),
  )
  // Hover cannot pull a different button under the pointer. Give urgent
  // contacts precedence when the available area cannot fit everything.
  const rank = (p) =>
    (p.lock ? 16 : 0) +
    (p.pressure ? 8 : 0) +
    (p.ref ? 4 : 0) +
    (p.role ? 2 : 0) +
    (previous.has(p.e.id) ? 1 : 0)
  entries.sort(
    (a, b) =>
      rank(b) - rank(a) || (a.lock?.channel || 0) - (b.lock?.channel || 0) || (a.e.id < b.e.id ? -1 : 1),
  )
  for (const p of entries) {
    if (slots.size >= (large ? 24 : 14)) break
    const px = p.x * scale,
      py = p.y * scale
    const near = (x, y, clearance) =>
      occupied.some((pt) => (x - pt.x) ** 2 + (y - pt.y) ** 2 < clearance * clearance - 1e-6)
    const old = previous.get(p.e.id)?.offset
    const choices = large && (p.lock || p.ref || p.pressure) ? wideOffsets : offsets
    let slot,
      best = Infinity
    for (let i = 0; i < choices.length; i++) {
      const x = px + choices[i][0] * gap
      const y = py + choices[i][1] * gap
      if (
        Math.abs(x) > edgeX ||
        Math.abs(y) > edgeY ||
        Math.hypot(x, y) < size * 0.55 + width * 0.031 + (i === old ? 0 : 1) ||
        near(x, y, !i && old ? gap + 1.5 : gap)
      )
        continue
      const cost = Math.hypot(...choices[i]) + (i === old ? -0.65 : 0)
      if (cost < best) {
        slot = { x, y, size, offset: i }
        best = cost
        if (!i) break
      }
    }
    if (slot) {
      occupied.push(slot)
      slots.set(p.e.id, slot)
    }
  }
  return slots
}
