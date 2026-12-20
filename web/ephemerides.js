import { stars, starKinds, starTints, wayAt, pigments, surfaces } from './galaxy.js'
import { KM_AU } from './foldspeed.js'
import { stellarRadius } from './limbfix.js'
import { orbitalAddress, observationWay, reachKind, night, realmOf, seaAtlas, outerDigits } from './reach.js'
import { hostWay } from './orbitaddress.js'

export function celestialIndex(id, home) {
  const star = stars[id],
    realm = realmOf(id, home)
  const deep = night(home)
  const chart = seaAtlas(id, home)
  if (!star || (deep && !chart) || reachKind(home) === 11 || !wayAt(star, home)) return
  const all = [],
    byWay = new Map()
  function add(host, center, no, moon, terrain, broken = false) {
    const way = orbitalAddress(home, host),
      fix = wayAt(star, way)
    if (!fix) return
    const sun = !no
    const [x, y, z, r] = center
    const height = Math.hypot(fix[0] - x, fix[1] - y, fix[6] - z) - r
    const code = sun ? '主星' : outerDigits[no] + (moon ? '-' + moon : '')
    const kind = sun ? starKinds[star.star] : (broken ? '破碎' : surfaces[terrain]) + (moon ? '卫星' : '行星')
    const tint = sun ? starTints[star.star] : pigments[terrain]
    const key = sun ? 'sun' : 'b' + host
    const area = {
      host,
      way,
      key,
      sun,
      realm,
      no,
      moon,
      terrain,
      center,
      r,
      au: Math.hypot(x, y, z) / KM_AU,
      code,
      kind,
      tint,
      height,
      broken,
      here: home === way,
    }
    all.push(area)
    byWay.set(host, area)
  }
  add(4, [0, 0, 0, stellarRadius[star.star]], 0, 0, -1)
  if (deep) {
    for (const b of chart.atlas) add(b.way, b.center, b.n, b.j, b.terrain, b.kind === 9)
  } else {
    for (const [i, b] of star.bodies.entries()) {
      const w = star.ways[i + 5]
      add(i + 5, b, w[2], w[3], w[4])
    }
  }
  all.sort((a, b) => a.no - b.no || a.moon - b.moon)
  const planets = all.filter((b) => b.no && !b.moon)
  const current = byWay.get(observationWay(home))
  const near = byWay.get(deep ? home : hostWay(star, home))
  const initial = current || near || planets[0] || all[0]
  return { realm, id, deep, star, home, all, planets, byWay, initial, current }
}
