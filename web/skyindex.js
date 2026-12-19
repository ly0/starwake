// The index has two rulers. Waypoints are compared in heliocentric km;
// constellations use 3D star positions in ly, never the diagram layout.
// Only an explicit local action carries a way id into the flight controls.
import { bodyIndex } from './orbitaddress.js'
import { fieldMark } from './minerals.js'
import {
  wayAt,
  stars,
  groups,
  regions,
  stationName,
  portList,
  offices,
  bodyCode,
  gateType,
  gateDest,
  gateSite,
  gateWay,
  passages,
  plateColor,
  pigments,
  surfaces,
  orbitalCode,
  edgeLength,
  starTints,
  starKinds,
} from './galaxy.js'
import { KM_AU, leg, orbitalAltitude, solarRange, separation } from './astrometry.js'
import { family, kilometre } from './bodylinks.js'
import { distance, delta } from './orbitalframe.js'
import { gateSymbol } from './icons.js'
import { route } from './graph.js'
import { linkAxis } from './gateaxis.js'
export const indexTabs = ['gates', 'ports', 'planets', 'beacons', 'stars']
const order = (a, b) => a.d - b.d || a.id - b.id
export function indexSite(a, i) {
  const w = wayAt(a, i),
    exit = gateDest(a, i)
  const anchor = w[2] ? bodyCode(w) : ''
  const surface = surfaces[w[4]] + (w[3] ? '卫星' : '行星')
  if (exit != null) {
    const b = stars[exit],
      tier = gateType(a, b)
    return {
      kind: 'gate',
      name: b.name + '门',
      security: b.security,
      base: gateSite(a, i),
      sub: passages[tier] + ' · ' + gateSite(a, i) + ' · ' + groups[b.group].name,
      color: plateColor[tier],
      glyph: gateSymbol(tier),
      exit,
      tier,
    }
  }
  if (w[5])
    return {
      kind: 'port',
      name: i ? offices[w[5]].name : stationName(a.id, 0).split(' · ').at(-1),
      base: anchor,
      sub: anchor + ' · ' + surface,
      color: '#9bdaff',
      glyph: 'station',
    }
  if (i < 5)
    return {
      kind: 'beacon',
      name: orbitalCode(a, i),
      base: anchor || '深空',
      sub: anchor ? anchor + ' · ' + surface : '独立航标',
      color: '#f1c78c',
      glyph: ['', 'landmark', 'asteroid', 'echo', 'scan'][i],
    }
  return {
    kind: 'body',
    name: anchor + ' ' + surface,
    base: anchor,
    sub: fieldMark(a, i)?.name || (w[3] ? '卫星采集区' : '巡天台'),
    color: pigments[w[4]],
    glyph: 'planet',
  }
}
function primary(a, i) {
  const w = wayAt(a, i)
  return w[2] ? 4 + w[2] : null
}
export function indexGroup(id) {
  const home = stars[id]
  return groups[home.group].members
    .map((i) => {
      const a = stars[i],
        d = edgeLength(home, a)
      const path = route(id, i)
      const way = gateWay(id, i)
      return {
        kind: 'star',
        id: i,
        base: starKinds[a.star],
        name: a.name,
        security: a.security,
        sub:
          i === id
            ? '本星系'
            : way != null
              ? '直达 · ' + gateSite(home, way)
              : path
                ? '经 ' + stars[path[0]].name
                : '无通路',
        color: starTints[a.star],
        glyph: 'location',
        here: i === id,
        d,
        text: i === id ? '本星系' : d.toFixed(3) + ' 光年',
        path,
        way,
      }
    })
    .sort(order)
}
export function indexView(id, from, hull = 0) {
  const a = stars[id]
  if (!wayAt(a, from)) throw RangeError('Unknown range origin')
  const all = a.ways.map((w, i) => {
    const { au, time } = leg(id, from, i, hull)
    return {
      ...indexSite(a, i),
      id: i,
      here: from === i,
      host: primary(a, i),
      d: au * KM_AU,
      text: separation(au),
      time,
    }
  })
  const sorted = (indices) => indices.map((i) => all[i]).sort(order)
  const children = new Map()
  const planets = Array.from({ length: a.planets }, (_, j) => {
    const i = j + 5,
      w = wayAt(a, i)
    const list = family(id, from, i, hull)
      .map((p) => all[p.way])
      .sort(order)
    children.set(i, list)
    const count = (kind) => list.filter((r) => r.kind === kind).length
    const moons = list.filter((r) => r.id < a.gates[0] && wayAt(a, r.id)[3]).length
    const extra = [moons + ' 卫星']
    if (count('port')) extra.push(count('port') + ' 站')
    if (count('gate')) extra.push(count('gate') + ' 门')
    return {
      ...all[i],
      kind: 'family',
      name: bodyCode(w) + ' ' + surfaces[w[4]] + '行星',
      glyph: 'planet',
      color: pigments[w[4]],
      sub: extra.join(' · '),
    }
  })
  const pages = {
    gates: sorted(a.gates),
    ports: sorted(portList(id)),
    beacons: sorted([1, 2, 3, 4]),
    planets,
  }
  let members
  const entries = (tab, host = null) =>
    tab === 'stars' ? (members ??= indexGroup(id)) : host != null ? children.get(host) : pages[tab]
  return { a, from, all, entries }
}
export function indexFacts(model, r) {
  const { a } = model
  if (r.kind === 'star')
    return r.here
      ? [r.base, regions[a.region].name, groups[a.group].name]
      : [
          '主星间距 ' + r.text,
          r.path ? r.path.length + ' 跳' : '无通路',
          r.way != null
            ? '门心间距 ' + linkAxis(a.id, r.way).ly.toFixed(6) + ' 光年'
            : '无直达星门',
        ]
  const w = wayAt(a, r.id)
  const info = []
  if (r.here) info.push('测距起点')
  else info.push('航标距 ' + kilometre(r.d))
  if (r.kind === 'gate') {
    const b = stars[r.exit]
    info.push('主星间距 ' + edgeLength(a, b).toFixed(3) + ' 光年')
  } else if (r.kind === 'family' || r.kind === 'body') {
    const center = a.bodies[bodyIndex(a, r.id)]
    info.push(
      w[3]
        ? '卫星与行星球心距 ' + kilometre(distance(delta(center, a.bodies[w[2] - 1])))
        : '行星距主星 ' + separation(distance(center) / KM_AU),
    )
  } else if (w[2]) {
    info.push('轨道高度 ' + kilometre(orbitalAltitude(a, r.id).altitude))
    if (w[3])
      info.push(
        '卫星与行星球心距 ' +
          kilometre(distance(delta(a.bodies[bodyIndex(a, r.id)], a.bodies[w[2] - 1]))),
      )
  } else info.push('距主星 ' + separation(solarRange(a, r.id)))
  return info
}
