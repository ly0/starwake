// Sightlines near the edge of a foreground body. Each sample below
// belongs to the installed mesh envelope in the local flight frame.
import * as T from 'three'
import * as atlas from './dayatlas.js'
import { stars, portList, groups, regions, skyDigest, bodyName } from './galaxy.js'
import { stellarRadius, fieldAt } from './parallax.js'
import { director } from './skyframe.js'
import { structure, structureType } from './dimensions.js'
import { modelOffset } from './proportions.js'
import { fieldShift, shadowBoundary, exposureAt, reachKM } from './deckshadow.js'
import { solarExposure } from './daylight.js'

export function deckSurvey(
  site,
  old = false,
  field = fieldAt(site.id, site.way, undefined, site.epoch || (old ? 'port' : false)),
) {
  const line = shadowBoundary(field)
  if (!line) return null
  const rot = director(old && site.epoch !== 'feeder' ? fieldAt(site.id, site.way) : field)
  const inverse = rot.clone().invert()
  const base = new T.Vector3(...modelOffset(site.e))
  let dark, light
  for (const [x, z, y] of site.points) {
    const point = base.clone().add(new T.Vector3(x, y, z))
    const relative = point.clone().applyQuaternion(inverse)
    const { clearance, frac } = fieldShift(line, relative)
    const sample = { point, clearance, relative, frac }
    if (!dark || frac < dark.frac) dark = sample
    if (!light || frac > light.frac) light = sample
  }
  // Entirely within the umbra or entirely in the light.
  if (dark.frac >= 1 || light.frac <= -1) return null
  dark.fraction = exposureAt(line, dark.relative)
  light.fraction = exposureAt(line, light.relative)
  const difference = light.fraction - dark.fraction
  const right = line.bend
    .clone()
    .cross(line.arm)
    .addScaledVector(line.axis, line.radius * line.radius * line.inv)
    .projectOnPlane(line.axis)
    .normalize()
    .applyQuaternion(rot)
  return {
    line,
    dark,
    light,
    difference,
    beacon: solarExposure(field).fraction,
    crosses: dark.clearance < 0 && light.clearance > 0,
    right,
    sun: line.axis.clone().applyQuaternion(rot),
  }
}
// A scalar broad phase on the astronomical coordinates (km). Avoid
// constructing a full sky for tens of thousands of distant sightlines.
export function nearShadow(a, i) {
  if (a.star === 5) return false
  const [x, y, , , , , z] = a.ways[i]
  const distance = Math.sqrt(x * x + y * y + z * z)
  const cos = Math.sqrt(1 - (stellarRadius[a.star] / distance) ** 2)
  const tan = stellarRadius[a.star] / (distance * cos)
  for (const [px, py, pz, r] of a.bodies) {
    const dx = px - x,
      dy = py - y,
      dz = pz - z
    const s = -(x * dx + y * dy + z * dz) / distance
    if (s <= 0 || s >= distance || s * tan > 500) continue
    const k = s / distance
    const u = dx + k * x,
      v = dy + k * y,
      w = dz + k * z
    const offset = Math.sqrt(u * u + v * v + w * w) - r
    if (Math.abs(offset) <= reachKM + s * tan + r * (1 - cos)) return true
  }
  return false
}
export function limbRows(catalog) {
  const rows = []
  for (const a of stars) {
    for (const way of [...portList(a.id), ...a.gates]) {
      if ((!catalog && !way) || !nearShadow(a, way)) continue
      const field = fieldAt(a.id, way),
        line = shadowBoundary(field)
      if (!line) continue
      const site = structure(a.id, way, catalog)
      const d = deckSurvey(site, false, field)
      // Keep every candidate, even a completely dark station. A change
      // to the regional hull can bring it back into the searchable range.
      rows.push([
        a.id,
        way,
        site.key,
        line.body.way,
        Number(!!d?.crosses),
        d?.dark.fraction ?? 0,
        d?.light.fraction ?? 0,
      ])
    }
  }
  return rows
}
export function terminators(catalog, rows = limbRows(catalog)) {
  const hits = []
  for (const [id, way, key, body, cross, lo, hi] of rows) {
    if (!catalog && !way) continue
    const site = structureType(id, way, catalog),
      a = site.a
    let dark = lo,
      light = hi,
      crosses = !!cross
    if (site.key !== key) {
      const d = deckSurvey(structure(id, way, catalog))
      if (!d) continue
      dark = d.dark.fraction
      light = d.light.fraction
      crosses = d.crosses
    }
    if (light - dark < 0.001) continue
    const tags = [
      a.name,
      groups[a.group].name,
      regions[a.region].name,
      site.title,
      site.design,
      site.gate ? '星门' : '空间站 港口',
      bodyName(id, body),
    ]
      .join(' ')
      .toUpperCase()
    hits.push({
      id,
      way,
      site: site.title,
      tags,
      survey: 'height',
      gate: site.gate,
      label: crosses ? '跨影界' : '半影',
      crosses,
      contrast: light - dark,
      range: [dark, light],
    })
  }
  return hits.sort((a, b) => b.contrast - a.contrast || a.id - b.id || a.way - b.way)
}
let cache, key
export function terminatorSearch(value, catalog, limit = 18) {
  const term = value.match(/跨影界|影界|半影/)
  if (!term) return null
  const terms = value.replace(term[0], ' ').trim().toUpperCase().split(/\s+/)
  if (!cache || key !== catalog) {
    key = catalog
    const release = atlas.skyTags.indexOf(skyDigest)
    cache = terminators(catalog, release === 0 || release >= 4 ? atlas.limbTable : undefined)
  }
  return cache
    .filter(
      (r) =>
        (term[0] !== '跨影界' || r.crosses) &&
        terms.every((t) => (t.startsWith('#') ? Number(t.slice(1)) === r.id : r.tags.includes(t))),
    )
    .slice(0, limit)
}
