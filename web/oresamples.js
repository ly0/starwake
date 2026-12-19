// Cache only points that reached this bridge. The server supplies the total
// even when the tab dropped a sample. Never draw a synthetic past cycle.
import { ordinaryDraw, highDraw } from './oreplan.js'

export function oreSamples() {
  let key, report
  function sample(p, address) {
    const m = p.mining
    if (!m) {
      if (p.action !== 'idle' || p.docked || report?.address !== address) key = report = null
      return
    }
    const identity = [p.id, address, m.run, m.target].join('/')
    if (key !== identity || report.count > m.taken) {
      key = identity
      report = { address, target: m.target, lines: [], count: 0, peak: m.peak, complete: true, initial: null }
    }
    const r = report
    if (m.rounds && m.taken > r.count) {
      if (m.rounds !== r.lines.length + 1 || m.taken - r.count !== m.last) r.complete = false
      if (!r.lines.length) r.initial = Math.min(100, p.energy + m.cost)
      if (r.complete) r.lines.push({ count: m.taken, energy: p.energy, cost: m.cost, taken: m.last })
      r.peak = Math.max(r.peak, m.peak)
      r.count = m.taken
      r.energy = p.energy
    }
    if (m.result && !r.result) {
      const peak = m.boosted || 0
      r.result = m.result
      r.high = peak
      r.low = m.rounds - peak
      r.miners=m.miners||1
      r.spent = (ordinaryDraw * r.low + highDraw * r.high)*r.miners
      r.held = m.held
      r.goal = m.goal || 0
      if (!r.complete || r.lines.length !== m.rounds) r.lines = []
    }
  }
  const forTarget = (id, held) =>
    report?.target === id && report.held === held && report.result && report.count ? report : null
  return { sample, forTarget }
}
