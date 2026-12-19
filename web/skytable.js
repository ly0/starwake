import { stars, groups, gateWay, KM_LY } from './galaxy.js'
import { KM_AU, separation } from './astrometry.js'
import { direction } from './firmament.js'
import { route } from './graph.js'
import { primary } from './neighbours.js'

// Index all navigable primaries in the observer's inertial frame. Within
// the home system use the actual local sun. No node at the mean position
// of a constellation or region is a destination.
export function skyTable(eye) {
  const { id, origin } = eye
  const discs = eye.discs
    .map((d) => ({ d, limit: 4 * Math.sin(0.5 * d.half) ** 2 }))
    .sort((a, b) => a.d.distance - b.d.distance)
  return stars.map((s) => {
    if (s.id === id) {
      const q = eye.light
      return {
        id,
        n: q.n,
        yaw: q.yaw,
        pitch: q.pitch,
        distance: q.distance,
        cover: q.shadow?.center ? q.shadow.disc : null,
      }
    }
    const { x, y, z, yaw, latitude, distance } = direction(id, s.id, origin)
    let cover = null
    for (const { d, limit } of discs) {
      const dx = x - d.n[0],
        dy = y - d.n[1],
        dz = z - d.n[2]
      if (dx * dx + dy * dy + dz * dz < limit) {
        cover = d
        break
      }
    }
    return { id: s.id, n: [x, y, z], yaw, pitch: latitude, distance: distance * KM_LY, cover }
  })
}

export function skySelection(eye, id, mode) {
  const a = stars[eye.id]
  const group = groups[mode === 'away' ? stars[id].group : a.group]
  const peers = mode === 'links' ? a.links : group.members.filter((n) => n !== a.id)
  const list = [...new Set([id, ...peers])]
  const members = new Set(mode === 'links' ? [a.id, ...peers] : group.members)
  const links = []
  for (const i of members)
    for (const j of stars[i].links) {
      if (i < j && members.has(j) && (mode !== 'links' || i === a.id || j === a.id))
        links.push([i, j])
    }
  // Resolved foreground silhouettes and the selected star come from
  // the same orbital field as the narrow camera, even at a remote site.
  const far = list.map((n) => primary(eye, n))
  const suns = new Map(far.map((o) => [o.remote, o]))
  const field = { ...eye, far, suns, discs: [...eye.discs, ...far] }
  const path = route(a.id, id)
  const first = path[0]
  const way = gateWay(a.id, first)
  const door = eye.byKey.get('w' + way)
  const folded = way === eye.way ? '本地门区' : door ? separation(door.distance / KM_AU) : '—'
  const port = a.ways[eye.way]?.[5]
    ? null
    : eye.markers.filter((q) => q.type === 'port').sort((x, y) => x.distance - y.distance)[0]
  const portRange = port ? separation(port.distance / KM_AU) : ''
  const portLabel = port?.name.split(' · ').at(-1)
  return {
    port,
    portLabel,
    portRange,
    field,
    group,
    peers,
    members,
    links,
    list,
    path,
    first,
    way,
    door,
    folded,
    sun: far[0],
  }
}
