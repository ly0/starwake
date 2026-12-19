import { portDesign } from './dockplans.js'
import {shelterAt} from './reach.js'
import { berthLayout } from './gridlayout.js'
import { gateRim, gateRadii } from './flightbounds.js'
import { wayAt, inDeep, stars, galaxy, gateDest, gateType, offices } from './galaxy.js'

export function berthPosition(id, way) {
  if(shelterAt(id,way))return [-7,5]
  if (inDeep(way)) return [0, 0]
  return berthLayout(stars[id], way, galaxy.anchorages)
}
// The star chart can show the site of a distant facility. This record
// deliberately has no actor ID, targetability or knowledge of traffic.
export function chartRim(star,way) {
  const other=gateDest(star,way)
  return gateRim && other!=null ? gateRadii[gateType(star,stars[other])]/1000 : 0
}
export function installation(star, way, catalog) {
  if (inDeep(way)&&!shelterAt(star.id,way)) return { kind: 'fix', x: 0, y: 0, variant: 0 }
  const destination = gateDest(star, way)
  if (destination != null) return {
    kind: 'gate', x: -7.8, y: 10.4, variant: destination + 1,
    ...(gateRim ? {rimM:gateRadii[gateType(star,stars[destination])]} : {}),
  }
  const [x, y] = berthPosition(star.id, way)
  const office = wayAt(star, way)[5]
  if (office) {
    const variant = way ? offices[office].model : catalog.sectors[star.id % catalog.sectors.length].portClass
    return { kind:'station', x, y, variant, style:portDesign(star,way,variant) }
  }
  return { kind: 'landmark', x, y, variant: Math.min(5, way) }
}

// A deep-space gateway isn't in orbit around a planet. The closest
// planetary centre in three dimensions provides a bearing, not a parent.
export function referencePlanet(star, way) {
  const v = wayAt(star, way)
  let n = -1,
    km = Infinity
  for (let i = 0; i < star.planets; i++) {
    const [x, y, z] = star.bodies[i]
    const d = Math.hypot(x - v[0], y - v[1], z - v[6])
    if (d < km) {
      km = d
      n = i + 5
    }
  }
  return { n, km }
}
