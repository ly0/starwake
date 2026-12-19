// Metres throughout. The turn envelope includes bow, stern, external
// equipment and recesses, regardless of the orientation of the hull.
import { serviceBay } from './stationgauge.js'
import { hullAxes } from './hullaxes.js'
import { vehicleSpec, capsuleClass, capsuleModel } from './capspec.js'
import { pilotHull } from './shipkeys.js'

const measure = new WeakMap()
export const metres = (n) => Math.round(n).toLocaleString('en-US') + ' m'
export function stationFit(hull, id) {
  if (!hull) return null
  const cache = measure.get(hull)
  if (cache && cache.id === id) return cache.reading
  const { length } = hull
  let { beam = 0, height = 0 } = hull
  let radius = hull.radiusMM / 1000
  if ((!radius || !beam || !height) && id >= 0 && id < 8) {
    const xyz = hullAxes[id]
    let r = 0
    let bottom = Infinity,
      top = -Infinity,
      port = Infinity,
      starboard = -Infinity
    for (let i = 0; i < xyz.length; i += 3) {
      const y = xyz[i + 1],
        z = xyz[i + 2]
      r = Math.max(r, Math.hypot(xyz[i], y, z))
      bottom = Math.min(bottom, y)
      top = Math.max(top, y)
      port = Math.min(port, z)
      starboard = Math.max(starboard, z)
    }
    const metre = 1e-8 * length
    radius ||= Math.ceil(r * metre * 1000) / 1000
    beam ||= (starboard - port) * metre
    height ||= (top - bottom) * metre
  }
  const { bore, depth, margin } = serviceBay
  const span = Math.max(2 * radius, beam, height, length)
  const side = (bore - span) / 2
  const end = (depth - span) / 2
  const fits = length > 0 && radius > 0 && beam >= 0 && height >= 0 && side >= margin && end >= margin
  const reading = { length, beam, height, radius, span, side, end, fits, bore, depth, margin }
  measure.set(hull, { id, reading })
  return reading
}
export function portFit(catalog, ship) {
  const id = ship.index === capsuleModel ? capsuleClass : pilotHull(ship.index)
  return stationFit(vehicleSpec(catalog, id), id)
}
export const baySize = '坞口直径 ' + metres(serviceBay.bore) + ' · 净深 ' + metres(serviceBay.depth)
export const bayClearance = (q) =>
  q.fits
    ? '回转直径 ' + metres(q.span) + ' · 居中后单侧余量 ' + metres(Math.floor(q.side))
    : '本舰超出坞门或泊位净空限制'
