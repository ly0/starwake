// Bridge estimate for the final leg from a stationary dropout. Live
// manoeuvres (including boost and detours) are timed by the server.
import { step, tau } from './propulsion.js'

const profiles = new Map()

// Integrate two unit commands separately. Each table row gives their
// displacement and residual velocity at the end of a candidate burn.
// This recurrence is independent of the closed-form solver on the server.
function profile(k) {
  if (profiles.has(k)) return profiles.get(k)
  const gain = -Math.expm1(-step / k)
  const taper = Math.max(1, Math.round((2.5 * k) / step))
  const plans = []
  for (let n = 2; n <= Math.ceil((5 * k) / step) + 6; n++) {
    const j = Math.min(Math.floor((3 * n) / 4), taper)
    let a = 0,
      b = 0,
      x = 0,
      y = 0
    for (let t = 0; t < n; t++) {
      const q = Math.min(1, (n - t - 0.5) / j)
      const f = q * q,
        r = 2 * q * (1 - q)
      a += step * f
      b += step * r
      x += gain * (f - x)
      y += gain * (r - y)
    }
    const det = a * y - b * x
    const residual = Math.exp((-n * step) / k)
    plans.push({ n, j, f1: y / det, f2: (b * residual) / det, r1: -x / det, r2: (-a * residual) / det })
  }
  const table = { gain, plans, ramp: step / Math.min(4.8, Math.max(1.6, 1.2 * k)) }
  if (profiles.size >= 16) profiles.delete(profiles.keys().next().value)
  profiles.set(k, table)
  return table
}

// A turn is continuous helm control. The second leg starts at rest
// with the same available thrust as at the end of the first leg.
export function dockingTicks(drive, metres, initialRamp = 0) {
  if (metres <= 1000 + 1e-5) return 1
  const k = tau(drive)
  if (!(k > 0 && k <= 60 && drive.cruise > 0 && Number.isFinite(metres))) return null
  const { gain, plans, ramp } = profile(k)
  // Normalise velocity by cruise and track the range left after coasting.
  // Under a held command u this range changes by exactly step * u.
  let left = metres / drive.cruise,
    speed = 0,
    phase = initialRamp,
    elapsed = 0
  let count = 0,
    taper = 0,
    ahead = 0,
    reverse = 0
  for (let i = 0; i < 1024; i++) {
    phase = Math.min(1, phase + ramp)
    if (!count) {
      if (Math.abs(left) > k + step) {
        ahead = Math.sign(left)
        // Skip the flat cruise portion in one exact integration.
        if (phase === 1) {
          const ticks = Math.max(1, Math.ceil((Math.abs(left) - k - step) / step))
          speed += -Math.expm1((-ticks * step) / k) * (ahead - speed)
          left -= ticks * step * ahead
          elapsed += ticks
          continue
        }
      } else {
        ahead = -Math.sign(speed)
        for (const row of plans) {
          const a = row.f1 * left + row.f2 * speed
          const b = row.r1 * left + row.r2 * speed
          if (Math.max(a * a, b * b) > 1 + 1e-12) continue
          count = row.n
          taper = row.j
          ahead = a
          reverse = b
          break
        }
      }
    }
    let order = ahead
    if (count) {
      if (phase === 1) return elapsed + count
      if (count <= taper) {
        const q = (count - 0.5) / taper
        order = q * q * ahead + 2 * q * (1 - q) * reverse
      }
      count--
    }
    const cap = phase * phase * (3 - 2 * phase)
    if (Math.abs(order) > cap) {
      order = Math.sign(order) * cap
      count = 0
    }
    left -= step * order
    speed += gain * (order - speed)
    elapsed++
    if (!count && Math.abs(speed) * drive.cruise < 1e-5 && Math.abs(left + k * speed) * drive.cruise < 1e-5)
      return elapsed
  }
  return null
}
