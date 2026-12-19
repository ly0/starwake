import { capsuleClass } from './capspec.js'
// Keep the old combined hull value on the wire. Split points using the same
// bare hull and role as internal/sim/plating.go, independent of fit changes.
export const layerNames = ['护盾', '装甲', '结构']
export function frameCapacity(hull, role, maximum) {
  if (maximum <= 1) return Math.max(0, maximum)
  const percent = role === 'armor' ? 35 : role === 'shield' || role === 'hold' ? 50 : 40
  return Math.min(maximum - 1, Math.max(1, Math.floor(((hull?.armor ?? maximum) * percent + 50) / 100)))
}
export function condition(s, m = s.self) {
  const index = m.class ?? 0
  const f = index === capsuleClass ? Math.min(m.maxHull, 150) : frameCapacity(s.catalog?.hulls?.[index], s.catalog?.frames?.[index]?.role, m.maxHull)
  const h = Math.min(m.maxHull, Math.max(0, m.hull))
  const core = Math.min(h, f, Math.max(f - (m.breach || 0), h - (m.maxHull - f), h > 0 ? 1 : 0))
  return { left: [m.shield, h - core, core], max: [m.maxShield, m.maxHull - f, f] }
}
// Percentages must never report 0% or 100% while there is partial damage.
export function reserve(value, max) {
  return !max || value <= 0
    ? 0
    : value >= max
      ? 100
      : Math.min(99, Math.max(1, Math.round((100 * value) / max)))
}
export function layerTitle(b) {
  return b?.max?.some(Boolean)
    ? layerNames.flatMap((name, i) => (b.max[i] ? [name + ' ' + b.left[i] + ' / ' + b.max[i]] : [])).join(' · ')
    : ''
}
export function setBands(box, b) {
  box.hidden = !b?.max?.some(Boolean)
  if (box.hidden) return
  for (let i = 0; i < 3; i++) {
    const row = box.children[i]
    const pct = reserve(b.left[i], b.max[i])
    row.hidden = !b.max[i]
    row.classList.toggle('broken', !!b.max[i] && !b.left[i])
    row.style.setProperty('--level', pct + '%')
  }
}
export function layerSummary(parts, separator = ' · ') {
  return parts?.flatMap((n, i) => (n > 0 ? [layerNames[i] + ' ' + n] : [])).join(separator) || ''
}
