// A chart address is the navigation reference. The geometry is installed
// beside it, with its own yaw, height, dimensions and eclipse state.
import { lens } from './parallax.js'
import { sightline } from './baseline.js'
import { envelopes } from './envelopes.js'
import { modelOffset, objectScale } from './proportions.js'

// Bound a silhouette about its navigation beacon. The station origin and
// its rotation centre are different after the deep berths were installed.
function envelopeRange(key) {
  const [, type, suffix] = /^(gate|port)(\d+)$/.exec(key)
  const style = Number(suffix)
  const e = { kind: type === 'gate' ? 'gate' : 'station', style }
  const raw = envelopes[key]
  let r = 0
  for (let i = 0; i < raw.length; i += 3) r = Math.max(r, Math.hypot(raw[i], raw[i+1], raw[i+2]))
  return Math.hypot(...modelOffset(e,style)) + r*objectScale(e,style)*1e-9
}
export const facilitySearchBound = Math.ceil(Math.max(...Object.keys(envelopes)
  .filter((key) => /^(port|gate)\d+$/.test(key)).map(envelopeRange)) * 1000 + 1) / 1000

const cache = new WeakMap()
export function opticalSite(field, q, catalog) {
  if (!field || !q || (q.type !== 'port' && q.type !== 'gate') || !catalog) return null
  let found = cache.get(field)
  if (!found || found.catalog !== catalog) {
    found = { catalog, sites: new Map() }
    cache.set(field, found)
  }
  if (!found.sites.has(q.way)) found.sites.set(q.way, sightline(field, q, catalog))
  return found.sites.get(q.way)
}

// Measure the apparent width at the centre of the lens. The final edge
// projection also includes perspective, sensor shifts and camera roll.
export function angularSize(site, focal) {
  return Math.max(site.width, site.height) * focal
}
export function targetPlate(site, edge) {
  const { yaw, pitch } = site.fit
  // Fit the whole sphere, including the ends of thin protrusions. The
  // unused rim keeps mip levels of the station clear of the texture edge.
  const cone = 2 * Math.atan(Math.tan(site.limit) * 1.09)
  return lens(yaw, pitch, cone, edge, edge)
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export function onSky(field, catalog, focal, axis, angle, limit = 0.58) {
  if (!field || !catalog || focal <= 0) return []
  const visible = []
  // Reject unresolved facilities before projecting their calibrated hulls,
  // using a conservative derivative at the outside of the camera frustum.
  const tilt = Math.max(0.005, Math.cos(angle))
  const stretch = 1 / (tilt * tilt)
  const range = facilitySearchBound * (1 + (2 * focal * stretch) / limit)
  for (const q of field.markers) {
    if (q.distance > range || q.distance <= 0) continue
    const bound = q.distance <= facilitySearchBound ? Math.PI : Math.asin(facilitySearchBound / q.distance)
    if (dot(q.n, axis) < Math.cos(Math.min(Math.PI, angle + bound))) continue
    const site = opticalSite(field, q, catalog)
    if (!site || site.dark) continue
    const c = dot(site.n, axis)
    if (c < Math.cos(Math.min(Math.PI, angle + site.limit))) continue
    const pixels = angularSize(site, focal) / Math.max(tilt * tilt, c * c)
    if (pixels >= limit) visible.push({ site, pixels })
  }
  return visible.sort((a, b) => b.site.km - a.site.km)
}
