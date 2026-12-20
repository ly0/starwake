import { berthType, harborLabel } from './berthspec.js'
import { capsuleClass } from './capspec.js'
import { shelterAt, seaAddress, seaAtlas, reachKind, lunarHost, moorBody } from './reach.js'
import { hostWay } from './orbitaddress.js'
// Docking slips look toward the lit edge of the nearest parent body.
// The industrial function chooses the service hardware. Dock numbers are
// cosmetic, stable within a station and never used for travel decisions.
import { wayAt, stars, offices, stationName, bodyCode, portAt } from './galaxy.js'
import { orbitalAltitude, leg } from './astrometry.js'
import { environment } from './regions.js'
import { installation } from './installation.js'
import { sizeName, hangarName } from './citadel.js'

const rigs = [
  null,
  // branch, signal colour, structural paint, strip lights, fill, bulkhead, lens roll
  ['PORT', 0xfbb662, 0xdc812d, 0x80e8f8, 0x69aaff, 0x162836, -0.35],
  ['FOUNDRY', 0xff9a5c, 0xda5b2e, 0xffc587, 0x9ebed9, 0x36252a, 0.28],
  ['SHIPYARD', 0x9de8ff, 0x357eb8, 0x68dbff, 0x91dfff, 0x112640, -0.16],
  ['CRYO', 0x7ceedd, 0x399a9d, 0x93fff2, 0x57aec1, 0x0c2a35, 0.45],
  ['SOLAR', 0xffdb8e, 0xc5973c, 0xffe391, 0xe28b42, 0x302224, 0.11],
  ['ACADEMY', 0xbeb9ff, 0x7376be, 0xaaa8ff, 0x7583ff, 0x201e39, -0.48],
]
const two = (n) => String(n).padStart(2, '0')
// The public grid and private berth can arrive in different messages on a
// passenger transfer. Don't cache an XL pier under an NPC station address.
export function mooring(s, previous) {
  if (!s.scene?.sector) return null
  const { id, orbit: way = 0 } = s.scene.sector
  // Public station previews have no pilot. A citadel still needs a matching
  // private berth before we can paint or cache its hangar.
  const { citadel = 0, dockName } = s.self ?? {}
  const entry = citadel && s.brief?.citadels?.find((x) => x.id === citadel)
  const size = entry?.size || 4
  const variant = entry?.variant || 0
  if (!!citadel !== (reachKind(way) === 12 || reachKind(way) === 20)) return null
  if (
    previous?.id === id &&
    previous.way === way &&
    (previous.citadel || 0) === citadel &&
    (!citadel || previous.station === dockName && previous.size === size && previous.variant === variant)
  )
    return previous
  return pier(id, way, s.catalog, s.self, size, variant)
}

export function pier(id, way, catalog, pilot, size = 4, variant = 0) {
  if (pilot?.citadel) {
    const star = stars[id],
      w = wayAt(star, way)
    const host = reachKind(way) === 20 ? lunarHost(star, way) : 4 + moorBody(way)
    const disk = star.bodies[host - 5]
    const type = berthType({variant})
    const rig = rigs[type === 'foundry' ? 2 : 3]
    const distance = Math.hypot(w[0] - disk[0], w[1] - disk[1], w[6] - disk[2])
    const n = 7 + (pilot.citadel % 90)
    return {
      id,
      way,
      host,
      citadel: pilot.citadel,
      nearest: nearestGate(id, way),
      slot: portAt(id, way),
      role: type === 'foundry' ? 2 : 3,
      primary: false,
      model: 2,
      size,
      variant,
      branch: harborLabel({size, variant}) + ' · ' + hangarName(size, {variant}),
      station: pilot.dockName,
      parent: bodyCode(star.ways[host]),
      terrain: star.ways[host][4],
      radius: disk[3],
      altitude: distance - disk[3],
      half: Math.asin(Math.min(1, disk[3] / distance)),
      key: sizeName(size) + '  /  ' + type.toUpperCase(),
      mark: type === 'haven' ? 0xf8ca88 : rig[1],
      steel: type === 'haven' ? 0x6b7b91 : rig[2],
      strip: type === 'haven' ? 0x84e3ff : rig[3],
      ambient: type === 'haven' ? 0x78b7da : rig[4],
      fog: type === 'haven' ? 0x101e30 : rig[5],
      sky: environment(id).sky,
      port: two(n),
      starboard: two(n + 1),
      roll: -0.22,
    }
  }
  const star = stars[id],
    sea = shelterAt(id, way),
    w = wayAt(star, way),
    role = w[5]
  if (!role) return null
  const site = installation(star, way, catalog)
  const slot = portAt(id, way)
  const primary = role === 1
  const model = site.variant
  const paint = primary ? [1, 5, 2, 4, 3][model] : role
  const [name, mark, steel, strip, ambient, fog, turn] = rigs[paint]
  const berth = 7 + ((id * 61 + way * 38 + role * 2 - 2) % 90)
  const nearest = sea ? null : nearestGate(id, way)
  const range = orbitalAltitude(star, way)
  const host = sea ? seaAddress(sea.world) : hostWay(star, way)
  const disk = sea ? seaAtlas(id, way)?.byWay.get(host)?.center : star.bodies[host - 5]
  const quarter = environment(id)
  return {
    id,
    way,
    nearest,
    slot,
    role,
    primary,
    model,
    branch: offices[role].name,
    station: stationName(id, way),
    parent: sea?.code || bodyCode(w),
    sheltered: !!sea,
    host,
    terrain: w[4],
    radius: disk[3],
    altitude: range.altitude,
    half: Math.asin(disk[3] / range.center),
    key: primary ? 'PORT' : name,
    mark,
    steel,
    strip,
    ambient,
    fog,
    sky: quarter.sky,
    port: two(berth),
    starboard: two(berth + 1),
    roll: turn + 0.12 * Math.sin((id + way) * 3.4),
  }
}
export const hex = (n) => '#' + n.toString(16).padStart(6, '0')
export const kmAltitude = (site) => Math.round(site.altitude).toLocaleString('en-US') + ' km'
export const dockCode = (site) =>
  (site.sheltered ? 'C12 沉舟海' : 'SW ' + String(site.id).padStart(4, '0')) +
  ' / ' +
  site.parent +
  ' / ' +
  site.port

// Use the local exit grid, never the other side of the interstellar link.
// Ship class affects the estimate on the chart but cannot change which
// gate is physically closest to this dock.
export function nearestGate(id, way) {
  const star = stars[id]
  let nearest
  for (const [i, k] of star.gates.entries()) {
    const { au } = leg(id, way, k)
    if (!nearest || au < nearest.au) {
      const exit = star.links[i]
      nearest = { way: k, exit, au, name: stars[exit].name }
    }
  }
  return nearest
}

// The same ten-unit shipyard model is used on the turntable and in the
// dock. A slip is selected by the registered LOA. The dock scene changes
// units with that slip. A long ship must not be shrunk in its own berth.
const slips = [38, 48, 60, 78, 96, 117, 126, 180, 220, 350, 500, 720]
export function cradle(index, catalog) {
  // The station stores pilot classes. Asset IDs 8–21 belong to NPCs.
  if (index === capsuleClass) return { length: 4, capacity: 6, scale: 4 / 6, metres: 0.6 }
  const length = catalog.hulls[index].length
  const capacity = slips.find((n) => n >= length) ?? Math.ceil(length / 20) * 20
  return { length, capacity, scale: length / capacity, metres: capacity / 10 }
}
