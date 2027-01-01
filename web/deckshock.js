import { condition } from './plating.js'
import { capsuleClass } from './capspec.js'

// All distances on the watch floor are in metres. These angles are
// the pilot's inertial head movement, independent of ship steering.
const { abs, exp, sin, min, max, sqrt, PI } = Math
const limit = (x, size) => min(size, max(-size, x))
const outside = new Set(['link', 'supply', 'miss', 'immune', 'limit', 'shatter'])
const clamp = (x) => max(0, min(1, x))
const peak = [0.0068, 0.035, 0.064]
const ring = [8.2, 7.4, 5.6]
const fall = [10.2, 7.3, 5.45]
const period = [Infinity, 2.82, 1.73]

function plateState(s, flag) {
  // The borrowed bridge broadcasts aggregate HP. It never gets the
  // private plating split or repair information from the pilot's ship.
  if (flag) {
    const bare = !flag.shield && flag.hp > 0 && flag.hp < flag.maxHp
    return { left: [flag.shield || 0, flag.hp, 0], max: [0, flag.maxHp, 0], stage: bare ? 1 : 0 }
  }
  const m = s.self
  if (!m || !(m.maxHull > 0) || m.docked || m.optics?.device || s.scene?.reception?.[s.id]) return
  const b = condition(s)
  const [shield, plate, frame] = b.left
  const intact = !b.max[0] && m.hull >= m.maxHull
  b.stage = shield > 0 || !(frame > 0) || intact || m.class === capsuleClass ? 0 : plate > 0 ? 1 : 2
  return b
}

function contact(fx, id) {
  return (
    fx.victim === id &&
    !fx.detached &&
    !outside.has(fx.effect) &&
    (fx.parts?.[0] > 0 || fx.parts?.[1] > 0 || fx.parts?.[2] > 0)
  )
}

// A receiver belongs to one visit to the seat. Resolve an entire volley
// together, then add the damped response of successive waves. No velocity
// integration, random camera offsets or timers survive a cut or reconnect.
export function deckShock() {
  let last = -Infinity,
    frame,
    id,
    hull,
    sector,
    before,
    lastEvent,
    pending
  let onset = 0,
    cleared = 0,
    nextAlarm = 0,
    lastAlarm = -Infinity
  let serial = 0,
    sign = 1,
    received
  const kicks = []
  const out = {
    sample,
    pitch: 0,
    yaw: 0,
    roll: 0,
    stage: 0,
    lamp: 0,
    age: 0,
    at: -Infinity,
    strike: 0,
    arcAt: -Infinity,
    arc: 0,
    seed: 0,
    side: 0,
    alarm: 0,
    breach: 0,
    impact: 0,
    quiet: false,
  }
  function knock(t, band, force, side, seq) {
    if (out.quiet) return
    const seed = (Math.imul(seq + 1, 2654435761) >>> 0) / 4294967296
    const bearing = abs(side) > 0.09 ? limit(side, 1) : (sign *= -1) * (0.28 + seed * 0.39)
    const power = peak[band] * (0.69 + 0.31 * clamp(sqrt(force * 13)))
    if (kicks.length === 7) kicks.shift()
    kicks.push({ t, band, power, bearing, seed })
    out.at = t
    out.strike = band
    // A small short every fifth shield volley. Do not continually
    // restart the leading edge of an arc under rapid automatic fire.
    const spark = band > 0 || (serial % 5 === 2 && t - out.arcAt > 2.8)
    if (spark && (t - out.arcAt > 0.21 || band > out.arc)) {
      out.arcAt = t
      out.arc = band
      out.seed = seed
      out.side = Math.sign(bearing)
    }
    serial++
  }
  function sample(s, flag, t, quiet, sideOf) {
    const target = flag ? flag.id : s.id
    const here = s.scene?.sector?.id
    const tick = s.scene?.frame
    const model = flag ? flag.variant : s.self?.class
    const data = plateState(s, flag)
    const reset =
      !before ||
      !data ||
      target !== id ||
      hull !== model ||
      sector !== here ||
      tick < frame ||
      t < last ||
      t - last > 0.85 ||
      quiet !== out.quiet ||
      data.max.some((n, i) => n !== before.max[i])
    out.quiet = quiet
    out.pitch = out.yaw = out.roll = out.impact = 0
    const step = reset ? 1 : t - last
    id = target
    frame = tick
    sector = here
    hull = model
    last = t
    if (reset) {
      if (out.stage && !data?.stage && !flag) s.damageDesk?.general?.(0)
      kicks.length = 0
      serial = 0
      pending = undefined
      out.at = out.arcAt = lastEvent = -Infinity
      out.stage = data?.stage || 0
      out.alarm = out.stage ? 1 : 0
      out.breach = out.stage === 2 ? 1 : 0
      nextAlarm = onset = t
      cleared = 0
      // Outstanding shots from a previous visit must not land again.
      received = new WeakSet(s.impacts || [])
    }
    if (!reset) {
      const desired = data.stage
      if (desired >= out.stage) cleared = 0
      else cleared += step
      // Promote on the first exposed sample. Ignore a brief recharge
      // between salvos, but let a substantial repair clear the alarm now.
      const gain = data.left[desired] / max(1, data.max[desired])
      if (desired > out.stage || (desired < out.stage && (cleared >= 0.75 || gain >= 0.08))) {
        onset = nextAlarm = t
        out.stage = desired
        cleared = 0
      }
      if (!quiet) {
        let band = -1,
          total = 0,
          major = 0,
          strongest
        for (const fx of s.impacts || []) {
          if (!contact(fx, target) || received.has(fx)) continue
          const age = t - fx.start - (fx.bloom || 0)
          if (age < 0) {
            if (age > -0.35) pending = null
            continue
          }
          received.add(fx)
          if (!(age <= 0.32)) continue
          const k = fx.parts[2] ? (flag ? 1 : 2) : fx.parts[1] ? 1 : 0
          const amount = fx.parts[0] + fx.parts[1] + fx.parts[2]
          total += amount
          if (amount > major || k > band) {
            major = amount
            strongest = fx
          }
          band = max(band, k)
        }
        if (strongest) {
          lastEvent = t
          pending = undefined
          knock(t, band, total / max(1, data.max[band]), sideOf?.(strongest) || 0, strongest.seq || serial)
        } else {
          // Some environmental damage arrives only in the self report.
          // A clipped public combat feed must not suppress a real hit.
          const paid = before.left.findLastIndex((n, k) => n > data.left[k])
          if (paid >= 0 && t - lastEvent > 0.11 && pending !== null) {
            const cost = (before.left[paid] - data.left[paid]) / max(1, data.max[paid])
            pending = { at: t + 0.046, band: paid, cost }
          }
          if (pending && t >= pending.at) {
            knock(t, pending.band, pending.cost, 0, serial)
            pending = undefined
          }
          if (pending === null) pending = undefined
        }
      }
    }
    before = data
    const stage = out.stage
    const rise = quiet ? 1 : 1 - exp(-step * 13)
    out.alarm += ((stage ? 1 : 0) - out.alarm) * rise
    out.breach += ((stage === 2 ? 1 : 0) - out.breach) * rise
    if (out.alarm < 0.001) out.alarm = 0
    if (out.breach < 0.001) out.breach = 0
    out.age = t - onset
    const cycle = stage ? (out.age % period[stage]) / period[stage] : 0
    const pulse = (c) => exp(-130 * (cycle - c) ** 2)
    out.lamp = out.alarm * (quiet ? 0.77 : 0.21 + 0.79 * (pulse(0.12) + pulse(0.43)))
    if (!flag && !stage && lastAlarm > -Infinity) {
      s.damageDesk?.general?.(0)
      lastAlarm = -Infinity
    }
    if (stage && !flag && t >= nextAlarm && t - lastAlarm >= 0.72) {
      s.damageDesk?.general?.(stage)
      nextAlarm = onset + (Math.floor(out.age / period[stage]) + 1) * period[stage]
      lastAlarm = t
    }
    for (let i = kicks.length - 1; i >= 0; i--) {
      const { t: start, band, power, bearing, seed } = kicks[i]
      const age = t - start
      if (age > (band === 2 ? 1.16 : 0.81)) {
        kicks.splice(i, 1)
        continue
      }
      const phase = 2 * PI * ring[band] * age
      // Short yielding displacement behind a shield. Steel couples a
      // hard onset, followed by a slower torsional mode and recoil.
      const attack = band ? 1 : 1 - exp(-age * 96)
      const strength = power * exp(-fall[band] * age) * attack
      const jolt = sin(phase + (band ? 1.19 : 0))
      out.pitch += strength * ((0.84 + 0.28 * seed) * jolt + 0.16 * sin(phase * 2.7))
      out.yaw += strength * bearing * (0.83 * sin(phase * 0.82 + 1) + 0.26 * sin(phase * 1.97))
      out.roll += strength * (bearing < 0 ? -1 : 1) * sin(phase * 0.52 + 0.25) * (band ? 0.81 : 0.35)
      out.impact = max(out.impact, (strength / peak[band]) * (0.3 + 0.35 * band))
    }
    out.pitch = limit(out.pitch, 0.068)
    out.yaw = limit(out.yaw, 0.051)
    out.roll = limit(out.roll, 0.061)
    return out
  }
  return out
}
