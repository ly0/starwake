// The receiving optic is based exclusively on the immutable ephemeris.
// A locally visible jump gate does not make entities in another volume visible.
import { stars, gateDest, gateWay, gateSite, edgeLength, gateType, stationName } from './galaxy.js'
import { linkAxis } from './gateaxis.js'
import { leg } from './astrometry.js'
import { fieldAt, lens } from './parallax.js'
import { referencePlanet } from './installation.js'
export function receivingSite(home, way) {
  const a = stars[home],
    id = gateDest(a, way)
  if (id == null) return null
  const b = stars[id],
    back = gateWay(id, home)
  if (back == null || gateDest(b, back) !== home) return null
  return {
    from: home,
    way,
    id,
    back,
    name: b.name,
    gate: gateSite(b, back),
    kind: gateType(a, b),
    ly: edgeLength(a, b),
    axis: linkAxis(home, way),
    port: stationName(id),
    portAU: leg(id, back, 0).au,
  }
}
export function receivingOptic(home, way) {
  const pair = receivingSite(home, way)
  if (!pair) return null
  const { id, back } = pair
  const field = fieldAt(id, back)
  const subject = field.byKey.get(field.home)
  // A tight telescope resolves the remote primary at a deep gate. A
  // wide-angle lens fits the parent planet at a high gate. The scale
  // of the projection changes, never the measured angular diameter.
  const deep = subject.type === 'star'
  const fraction = deep ? 0.342 : 0.637
  const cone = 2 * Math.atan(Math.tan(subject.half) / fraction)
  const view = lens(subject.yaw, subject.pitch, cone, 2, 2)
  const nearest = deep ? referencePlanet(stars[id], back) : null
  return { ...pair, subject, deep, field, view, cone, fraction, nearest }
}

// A new arrival should first see where the ship is now. The reverse
// optical projection is shown only on a deliberate look back.
export function landingSite(id, back) {
  const remote = receivingSite(id, back)
  if (!remote) return null
  const here = receivingSite(remote.id, remote.back)
  return { ...here, arrived: true, returnName: remote.name }
}
