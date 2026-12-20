// The articles in the shared catalogue are immutable. A projected article
// exists just for this serial and does not participate in any stack counts.
export const pulseKeys = ['emDamage', 'thermalDamage', 'kineticDamage', 'explosiveDamage']
export const prismStats = ['cpu', 'mw', 'drawGJ', 'cycleMS', 'radiusM']
export const phaseNames = ['衰变', '富集', '不稳定']
export const sizeNames = ['', '', '小型', '中型', '大型']
export const waveNames = ['电磁', '热能', '动能', '爆炸']
export function mountedPrism(a, piece) {
  if (!a || !piece?.serial || a.id !== piece.base || a.role !== 'ringPulse' || a.piece) return a
  const stats = { ...a.stats },
    flags = { ...a.flight.flags }
  for (const [i, key] of prismStats.entries()) stats[key] = (stats[key] * piece.rolls[i]) / 1e6
  stats.radiusM = Math.round(stats.radiusM)
  for (const k of pulseKeys) if (flags[k]) flags[k] = (flags[k] * piece.rolls[5]) / 1e6
  return {
    ...a,
    name: '重构 · ' + a.name + ' #' + piece.serial,
    stats,
    need: [[154, 1]],
    piece,
    volume: [0, 0, 5000, 10000, 50000][stats.pulseSize],
    flight: { ...a.flight, flags },
  }
}
export function comparePrism(source, agent, piece = null) {
  if (!agent?.pattern?.accepted.includes(source?.id)) return []
  const band = agent.stats.waveType
  const values = [...prismStats.map((k) => source.stats[k]), source.flight.flags[pulseKeys[band]]]
  return values.map((base, i) => {
    const [lo, hi] = agent.pattern.bounds[i]
    const positive = i >= 4
    const unit = ['tf', 'MW', 'GJ', 's', 'm', 'HP'][i]
    const label = ['CPU', '电网', '启动耗电', '基础周期', '作用半径', waveNames[band] + '伤害'][i]
    const get = (ppm) => {
      const n = (base * ppm) / 1e6
      return i === 4 ? Math.round(n) : i === 3 ? n / 1000 : n
    }
    const k = piece?.rolls[i] ?? 1e6
    const midpoint = (1e4 - lo) / (hi - lo)
    const ratio = (k - lo * 100) / (100 * (hi - lo))
    const delta = (k - 1e6) / 1e4
    return {
      unit,
      label,
      low: get(100 * lo),
      high: get(100 * hi),
      base: get(1e6),
      value: get(k),
      positive,
      ratio,
      midpoint,
      delta,
      benefit: delta * (positive ? 1 : -1),
    }
  })
}
