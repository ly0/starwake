import { measured, pilotCurve, plotPilot, echoCurve } from './pilotmotion.js'
import { publicSpeed, advanceEcho } from './waketrack.js'
import { tau } from './propulsion.js'
import { liftOf, position3, altitude } from './spatial.js'
// Snapshot reconstruction in km and milliseconds. This buffer belongs to
// the renderer. Ranges, abilities and navigation always use server positions.
const bounded = (n, a, b) => Math.min(Math.max(n, a), b)
const smooth = (u) => u * u * (3 - 2 * u)

// Monotone Hermite ramps preserve turns without rolling past a stop.
function ramp(delta, entry, exit, duration, u) {
  if (!delta) return 0
  const start = bounded((entry * duration) / delta, 0, 2)
  const end = bounded((exit * duration) / delta, 0, 2)
  const back = 1 - u
  return delta * (smooth(u) + u * back * (back * start - u * end))
}

function plot(slot, ms) {
  if (slot.curve) return plotPilot(slot, ms)
  const { point, entity, sx, sy, fromX, fromY, vx, vy, start, delay, coast } = slot
  const age = Math.max(0, ms - start)
  let z
  if (age < delay) {
    point.x = sx + ramp(entity.x - sx, fromX, vx, delay, age / delay)
    point.y = sy + ramp(entity.y - sy, fromY, vy, delay, age / delay)
    z = slot.sz + ramp(liftOf(entity) - slot.sz, slot.fromZ, slot.vz, delay, age / delay)
  } else {
    // Coast at the measured velocity until the next expected update.
    // Ease out over a small jitter budget. Stale tracks converge on the
    // latest known point instead of flying indefinitely through the map.
    const t = age - delay
    const tail = bounded((t - coast) / 95, 0, 1)
    const factor = 1 - smooth(bounded((age - 1350) / 450, 0, 1))
    const lead = Math.min(t, coast) + 95 * tail * (1 - 0.5 * tail)
    const extra = (slot.decay ? -slot.decay * Math.expm1(-lead / slot.decay) : lead) * factor
    point.x = entity.x + vx * extra
    point.y = entity.y + vy * extra
    z = liftOf(entity) + slot.vz * extra
  }
  if (z) point.z = z
  else if (point.z !== undefined) delete point.z
  return point
}

export function flightPaths() {
  let tracks = new Map(),
    last,
    arrival
  function receive(scene, ms, latestOwner = null, drive = null) {
    if (!scene || scene === last) return
    // The compact scene can already carry the owner's state even when a
    // legacy server has no inertial helm. Use one sample for identity,
    // current speed and steering, also when the standalone state is late.
    const owner = scene.owner ?? latestOwner
    const period = (scene.frame - last?.frame) * 200
    const gap = ms - arrival
    const continuous =
      scene.sector.id === last?.sector.id &&
      scene.sector.orbit === last?.sector.orbit &&
      period > 0 &&
      period <= 1600 &&
      gap < 1800
    const next = new Map()
    for (const e of scene.entities) {
      const prior = continuous && tracks.get(e.id)
      const a = prior?.entity
      if (!e.action && e.kind !== 'player' && !e.wake && !a?.wake && !prior?.echo) continue
      const local = !!owner && owner.id === e.id
      const remote =
        !local &&
        !e.docked &&
        e.action !== 'slip' &&
        e.action !== 'cross' &&
        (e.wake || (continuous && (a?.wake || (prior?.echo && a.x === e.x && a.y === e.y && a.z === e.z))))
      const velocity = remote ? publicSpeed(e, a) || [0, 0, 0] : measured(e, owner)
      const dx = e.x - a?.x,
        dy = e.y - a?.y,
        dz = a ? altitude(e, a) : 0
      const slip = e.action === 'slip' || a?.action === 'slip'
      // Hot drives and deflections can exceed 17 km/s. Widen continuity
      // only for measured motion. A handoff has no connecting chord.
      const touched = !!(e.wake?.[3] & 65536) || (local && owner?.helm?.keel)
      const speedBound = touched
        ? 0.04
        : Math.min(
            0.04,
            Math.max(
              0.017,
              velocity ? Math.hypot(...velocity) : 0,
              prior?.measured ? Math.hypot(...prior.measured) : 0,
            ),
          )
      const interpolate =
        a &&
        a.kind === e.kind &&
        a.class === e.class &&
        !!a.docked === !!e.docked &&
        (slip ||
          (a.action !== 'cross' && e.action !== 'cross' && Math.hypot(dx, dy, dz) <= speedBound * period + 0.25))
      if (!interpolate) {
        next.set(e.id, {
          entity: e,
          point: position3(e.x, e.y, e.z),
          measured: velocity,
          start: ms,
          delay: 0,
          coast: 0,
          vx: 0,
          vy: 0,
          vz: 0,
        })
        continue
      }
      const p = plot(prior, ms)
      // A stop command idles the drive, not the hull. On an inertial
      // server an owner receives its instantaneous speed. Observers can
      // derive motion from successive positions without private fit data.
      const length = Math.hypot(dx, dy, dz)
      const drifting = owner && (local ? owner.speed > 0 : length > 0 && !slip)
      const stopped = e.docked || e.action === 'docked' || (!drifting && ['idle', 'align'].includes(e.action))
      const ballast = local && owner.helm?.ballast
      const decay =
        local && drive && !stopped && e.action === 'idle'
          ? 1000 * (ballast?.ticks ? tau(ballast) : tau(drive, !!owner.boost))
          : 0
      const span = bounded(gap, period * 0.82, period * 1.28)
      // A rounded position delta can point backwards during a fast
      // reversal at 1 Hz. Prefer the owner's measured end velocity in
      // mm/s, converting to km/ms. Preserve old hosts and observers.
      const current = local && owner.helm && !slip && !stopped && owner.action === e.action
      const motion = current ? owner.helm.motion || [0, 0, 0] : null
      const scale = stopped
        ? 0
        : local && length > 0 && !slip && owner.speed > 0
          ? Math.min(1.35 / span, owner.speed / (length * 1e6))
          : 1 / span
      const delay = stopped ? Math.min(155, span * 0.7) : Math.min(610, span * 0.72)
      const slot = {
        entity: e,
        point: p,
        measured: velocity,
        start: ms,
        delay,
        coast: slip ? 0 : Math.min(430, span - delay),
        sx: p.x,
        sy: p.y,
        sz: liftOf(p),
        fromX: prior.vx,
        fromY: prior.vy,
        fromZ: prior.vz,
        decay,
        vx: motion ? motion[0] * 1e-9 : dx * scale,
        vy: motion ? motion[1] * 1e-9 : dy * scale,
        vz: motion ? motion[2] * 1e-9 : dz * scale,
      }
      if (!slip && remote && velocity) {
        const touch = advanceEcho(prior, slot, period)
        slot.curve = echoCurve(prior, slot, ms, period, touch)
      } else if (!slip && velocity) slot.curve = pilotCurve(prior, slot, ms, period, owner, drive)
      next.set(e.id, slot)
    }
    tracks = next
    last = scene
    arrival = ms
  }
  function at(entity, ms) {
    const track = tracks.get(entity.id)
    return track ? plot(track, ms) : entity
  }
  return { receive, at }
}
