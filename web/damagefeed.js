import { lowReserve } from './health.js'
import { condition, layerNames, reserve } from './plating.js'

export const bands = [...layerNames, '电容']
export const tracks = ['shield', 'plate', 'frame', 'cell']
export const voices = ['shieldWatch', 'plateWatch', 'frameWatch', 'cellWatch']

// The guard watches server samples. Three points of hysteresis prevent a
// passive recharge tick from turning sustained fire into an alarm loop.
export function settings(raw) {
  let records
  try {
    records = JSON.parse(raw)
  } catch {}
  return [25, 25, 75, 25].map((level, i) => {
    const record = Array.isArray(records) && records[i]
    return {
      enabled: record?.enabled !== false,
      level: Number.isInteger(record?.level) ? Math.min(99, Math.max(1, record.level)) : level,
    }
  })
}
export function levels(s, ship = s.self) {
  if (!ship) return null
  const { left, max } = condition(s, ship)
  left.push(Math.min(100, (ship.energy || 0) + (ship.cellFraction || 0)))
  max.push(100)
  return { left, max, percent: left.map((x, i) => reserve(x, max[i])) }
}
export function guards() {
  let before = null
  const raised = [false, false, false, false]
  const last = Array(4).fill(-Infinity)
  function reset() {
    before = null
    raised.fill(false)
    last.fill(-Infinity)
  }
  function sample(ship, value, rules, now) {
    if (!ship || ship.docked || !value || ship.hull <= 0) {
      reset()
      return []
    }
    const hull = ship.class ?? 0
    if (before?.hull !== hull) reset()
    const { left, max, percent } = value
    const fired = []
    for (const i of [2, 1, 0, 3]) {
      const { enabled, level } = rules[i]
      // Comparing the actual fractions avoids a trigger at e.g. 25.4%.
      const x = 100 * left[i]
      const at = level * max[i]
      if (
        !max[i] ||
        !enabled ||
        !before ||
        before.max[i] !== max[i] ||
        before.rules[i].level !== level ||
        before.rules[i].enabled !== enabled
      ) {
        raised[i] = x <= at
        continue
      }
      if (x >= Math.min(100, level + 3) * max[i]) raised[i] = false
      if (lowReserve(value, rules, i) && before.left[i] * 100 > at && !raised[i]) {
        raised[i] = true
        if (now - last[i] >= 4000) {
          last[i] = now
          fired.push({ index: i, percent: percent[i], level })
        }
      }
    }
    before = { hull, left, max, rules: rules.map((r) => ({ ...r })) }
    return fired
  }
  return { sample, reset }
}

const clamp = (x) => Math.max(0, Math.min(1, x))
export const breaksPerHull = 10
export const missing = (left, max) => (max > 0 && left >= 0 ? clamp(1 - left / max) : 0)
export function split(bands) {
  if (!bands?.left || !bands.max) return null
  const plate = missing(bands.left[1], bands.max[1])
  const frame = missing(bands.left[2], bands.max[2])
  return plate || frame ? { plate, frame, precise: true } : null
}

// Shared by the 3D surface pass and the two instrument projections. Neither
// the estimated points nor the observed marks are hitboxes.
export function distribution({ plate, frame }, observed) {
  const limit = Math.max(plate * 0.8, frame, 0.34 * frame + plate * 0.66)
  const load = limit > 0 ? Math.min(breaksPerHull, 0.62 + Math.sqrt(limit) * 9.6) : 0
  const count = Math.min(breaksPerHull, Math.max(observed, Math.ceil(load)))
  return { limit, load, count }
}
export function exposed(frame, i, observed) {
  return observed ? observed.core : frame > 0 && i < 1 + 7.5 * Math.sqrt(frame)
}
