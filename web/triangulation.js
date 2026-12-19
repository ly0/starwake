// Parallax reduction from two directions and the measured baseline.
// Keep all lengths in km. Range is solved from the two sight lines, not
// copied from the chart. The chart can then be an independent check.
import { stars, groups } from './galaxy.js'
import { fieldAt, offset } from './parallax.js'
import { primary } from './neighbours.js'
import { localFix } from './shipview.js'

export const grades = ['未达标', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ']
export const limits = [0, 1000, 10000, 40000, 100000, 200000]
export const gradeOf = (mas) => limits.findLastIndex((k) => k <= mas)
export const award = (id, grade) =>
  [0, 900, 1200, 1600, 2100, 2800][grade] * (stars[id].security < 0.5 ? 1.5 : 1)
export function surveyStars(id) {
  const s = stars[id]
  return [...new Set([...s.links, ...groups[s.group].members])].filter((t) => t !== id)
}
// Old measurements are relative to the historical aperture, even if the
// other half of the exposure is completed from the station after a rechart.
export function surveyField(id, [site, x, y, z = 0], entry = null) {
  const a = stars[id]
  let historical = false
  if (entry && site === 1 && !entry.currentHub && a.formerHub)
    historical = entry.revised ? 'port' : true
  if (entry && !entry.revised && a.originGates?.[site - 1])
    historical = entry.currentHub ? 'gate' : true
  // Feeder records predate only this gate's move. A neighbouring
  // gate may have its own, much older optical archive.
  if (historical && !entry.revised && a.feederSurvey?.length) {
    const touches = (n) => a.feederSurvey.includes(n - 1)
    if (touches(site) || touches(entry.a?.[0]) || touches(entry.b?.[0])) {
      historical =
        !entry.currentHub && a.formerHub && (site === 1 || entry.a?.[0] === 1 || entry.b?.[0] === 1)
          ? 'beforeHub'
          : 'feeder'
    }
  }
  return localFix(fieldAt(id, site - 1, undefined, historical), x / 100, y / 100, z / 100).eye
}

const mas = (180 * 3600 * 1000) / Math.PI
const across = (a, b) =>
  Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
const diff = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const observeAt = (field, star) => ({ field, q: primary(field, star), way: field.way })
export function measuredAngle(a, b) {
  return Math.round(offset(a.q.n, b.q.n) * mas)
}
export function blocked(a, b) {
  return Number(!!a.q.shadow) + 2 * Number(!!b.q.shadow)
}

export function reducePair(a, b) {
  const u = a.q.n,
    v = b.q.n
  const delta = diff(b.field.origin, a.field.origin)
  const denominator = across(u, v)
  const turn = offset(u, v)
  const milliarcs = measuredAngle(a, b)
  const span = Math.hypot(...delta)
  const transverse = across(delta, u)
  const grade = gradeOf(milliarcs),
    mask = blocked(a, b)
  const clean = !mask && grade > 0
  // Length in the A->star direction from the intersection of the
  // two lines. Shift the result back to the system's central emitter.
  const da = clean ? across(delta, v) / denominator : null
  const db = clean ? transverse / denominator : null
  const distance = clean ? Math.hypot(...u.map((n, i) => a.field.origin[i] + n * da)) : null
  return {
    a,
    b,
    span,
    transverse,
    turn,
    milliarcs,
    mask,
    grade,
    clean,
    da,
    db,
    distance,
  }
}
export function restorePair(entry) {
  if (!entry?.a || !entry.b) return null
  const { system: id, star } = entry
  const fixed = (point) => ({
    ...observeAt(surveyField(id, point, entry), star),
    dx: point[1] / 100,
    dy: point[2] / 100,
    dz: (point[3] || 0) / 100,
    kind: 'saved',
  })
  return reducePair(fixed(entry.a), fixed(entry.b))
}
export function rewardPreview(id, read, last) {
  const before = last?.grade || 0
  const next = read?.clean ? read.grade : 0
  return {
    prior: before,
    next,
    pay: Math.max(0, award(id, next) - award(id, before)),
    standing: Math.max(0, next - before),
  }
}
