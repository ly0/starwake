// Hull-space observations only. Damage, repair and visibility are server
// decisions. A hot patch is neither a target nor an extra combat entity.
import { Vector3 } from 'three'
import { armourContact } from './hardpoints.js'
import { condition } from './plating.js'

import { breaksPerHull, distribution, exposed, missing, split } from './damagefeed.js'
export { breaksPerHull }
const clamp = (x) => Math.max(0, Math.min(1, x))
const pads = new WeakMap()
const histories = new WeakMap()

export function ownDamage(s) {
  const v = s.self
  if (!v || v.docked || !(v.hull > 0 && v.hull < v.maxHull) || v.optics?.device || s.scene?.reception?.[s.id])
    return null
  return split(condition(s, v))
}

export function seenDamage(s, entity) {
  if (
    !entity ||
    entity.docked ||
    entity.action === 'cross' ||
    entity.immortal ||
    entity.flag === 'police' ||
    !(entity.hp > 0 && entity.hp < entity.maxHp)
  )
    return null
  // An observer without a completed lock knows only the public aggregate.
  // No use of the bare-hull class, fitting, hits or the other pilot's HUD
  // to guess whether a particular compartment is exposed.
  const track = s.self?.sensors?.tracks?.find((v) => v?.id === entity.id && !v.left && !v.waiting)
  const layers = track?.layers
  if (
    layers?.max &&
    layers.max[1] + layers.max[2] === entity.maxHp &&
    layers.left?.[1] + layers.left?.[2] === entity.hp
  )
    return split(layers)
  return { plate: missing(entity.hp, entity.maxHp), frame: 0, precise: false }
}

// Altitudes are relative to each casting's bounding box. Rays from above,
// below and both sides find *visible metal*, even on asymmetrical and split
// hulls. A gap in the first pass gives the second pass a chance to find a
// better facet. This cache belongs to a surface revision and not a pilot.
const survey = [
  [-0.245, 0.08, 0, -0.31, 0.64, 0.86],
  [0.149, 0.06, 0, 0.24, 0.57, -0.81],
  [-0.09, 0.01, 0, -0.18, -0.86, -0.52],
  [0.226, -0.08, 0, 0.18, -0.37, 0.91],
  [-0.346, 0.0, 0, -0.87, 0.13, -0.37],
  [0.052, 0.0, 0.076, 0.08, 0.97, 0.23],
  [-0.093, 0.07, 0, 0.11, 0.19, 0.97],
  [0.342, 0.04, 0, 0.87, 0.45, -0.34],
  [-0.165, -0.01, 0, -0.11, 0.65, -0.88],
  [0.061, 0.0, 0.052, 0.05, -0.98, 0.22],
]
export function anchor(surface, index) {
  if (!pads.has(surface)) pads.set(surface, [])
  const anchors = pads.get(surface)
  if (anchors[index]) return anchors[index]
  if (index && !anchors[index - 1]) anchor(surface, index - 1)
  const [x, y, z, dx, dy, dz] = survey[index]
  const bearing = new Vector3(dx, dy, dz).normalize()
  let best,
    score = -1
  for (const k of [1, 0.66, 0.29, 0]) {
    const found = surface.survey(x * k, y * k, z * k, bearing)
    if (!found) continue
    let gap = 0.102
    for (const p of anchors) if (p) gap = Math.min(gap, p.point.distanceTo(found.point))
    const s = gap * 8 + found.normal.dot(bearing) + 0.14 * k
    if (s > score) {
      score = s
      best = found
    }
    if (s > 1.56) break
  }
  return (anchors[index] = best || surface.strike(bearing, 348 + index))
}

export function clearDamage(actor) {
  // A single impact may stay visible beyond completion of a repair.
  // Retain its weak receipt so it cannot open a second wound. Release
  // every reference to the retired geometry and hit locations.
  const log = histories.get(actor)
  if (log?.surface) {
    log.surface = null
    log.marks.length = 0
  }
}

export function marksFor(actor, surface, id, damage, impacts, time) {
  let log = histories.get(actor)
  if (!log || log.surface !== surface || log.id !== id) {
    log = { surface, id, marks: [], consumed: log?.id === id ? log.consumed : new WeakSet() }
    histories.set(actor, log)
  }
  // If a layer is restored, its old contacts can never reappear when
  // another shot strikes. An observer who loses lock keeps only locations,
  // never the previously acquired layer telemetry.
  for (let i = log.marks.length - 1; i >= 0; i--) {
    const v = log.marks[i]
    if (!damage.precise) v.core = false
    if (!(v.core ? damage.frame : damage.plate)) log.marks.splice(i, 1)
  }
  for (const fx of impacts || []) {
    if (
      fx.victim !== id ||
      fx.detached ||
      log.consumed.has(fx) ||
      fx.effect === 'link' ||
      fx.effect === 'immune' ||
      fx.effect === 'limit' ||
      !(fx.parts?.[1] > 0 || fx.parts?.[2] > 0)
    )
      continue
    const t = time - fx.start - (fx.bloom || 0)
    if (!(t >= 0 && t <= 0.95)) continue
    const hit = armourContact(fx, surface)
    if (!hit) continue
    log.consumed.add(fx)
    const core = !!(damage.precise && fx.parts[2] && damage.frame)
    if (!core && !damage.plate) continue
    const prev = log.marks.findIndex((p) => p.hit.point.distanceToSquared(hit.point) < 0.001)
    if (prev >= 0) log.marks.splice(prev, 1)
    log.marks.unshift({ hit, core })
    if (log.marks.length > 4) log.marks.pop()
  }
  return log.marks
}

// Each site uses two vec4s. Locations, normals and radii are in fractions
// of the calibrated overall length. They follow attitude, not camera space.
// Different materials can coexist (e.g. repaired armour on a broken keel).
export function writeSites(surface, damage, marks, points, faces) {
  const { frame } = damage
  const { limit, load, count } = distribution(damage, marks.length)
  const broad = Math.max(0.6, Math.min(1.33, Math.pow((surface.size.y + surface.size.z) / 0.65, 0.48)))
  let vents = 0
  for (let i = 0; i < count; i++) {
    const observed = marks[i]
    const p = observed?.hit || anchor(surface, i)
    const seat = observed ? 1 : Math.sqrt(clamp(load - i))
    const s = observed ? 1 : [0.96, 0.87, 0.87, 0.76, 0.68, 0.71, 0.77, 0.66, 0.61, 0.58][i]
    const radius = (0.025 + 0.086 * Math.sqrt(limit)) * broad * seat * s
    const open = exposed(frame, i, observed)
    const tempered = [1, 0.67, 0.42, 0.91, 0.34, 0.74, 0.55, 0.46, 0.29, 0.43]
    const heat = open ? (0.21 + 0.79 * Math.sqrt(frame)) * (observed ? 1 : tempered[i]) : 0
    points[i].set(p.point.x, p.point.y, p.point.z, radius)
    faces[i].set(p.normal.x, p.normal.y, p.normal.z, heat)
    if (open) vents++
  }
  return { count, vents }
}
