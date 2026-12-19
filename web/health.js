// All bars use the owner's private readings. Comparing unrounded amounts
// matters when a layer is fractionally above the configured percentage.
export function lowReserve(value, rules, i) {
  return value.max[i] > 0 && rules[i].enabled && value.left[i] * 100 <= rules[i].level * value.max[i]
}

// Hull points here are raw. Never include capacitor or multiply by
// resistances, which depend on the incoming damage distribution.
export function defenses(value) {
  const total = (a) => a[0] + a[1] + a[2]
  return { left: total(value.left), max: total(value.max) }
}

export function changedBand(previous, current, i) {
  if (!previous || previous.max[i] !== current.max[i] || current.max[i] <= 0) return
  const from = previous.left[i] / previous.max[i]
  const to = current.left[i] / current.max[i]
  if (Math.abs(from - to) < (i === 3 ? 0.04 : 0.004)) return
  return { gain: to > from, start: Math.min(from, to), span: Math.abs(to - from) }
}

// Display a strict inequality if rounding to an integer would make a
// healthy bar appear to have reached the threshold (or the reverse).
export function reserveNumber(value, rules, i) {
  if (!value.max[i]) return '—'
  const percent = value.percent[i]
  const level = rules[i].level
  if (rules[i].enabled && percent === level) {
    const diff = value.left[i] * 100 - level * value.max[i]
    if (diff > 0) return '>' + level + '%'
    if (diff < 0) return '<' + level + '%'
  }
  return percent + '%'
}
