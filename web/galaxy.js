import { hostWay } from './orbitaddress.js'
import {inDeep as midAddress,deepRoute,originalPortWay} from './midcourse.js'
import {reaches,reachPoint,reachLabel,reachName,shelterAt,shelterName,realmOf,shelters,reachKind} from './reach.js'
export const inDeep=i=>midAddress(i)||reaches(i)
export function midRoute(star, i) {
  return deepRoute(star, i, galaxy)
}
export function wayAt(star, i) {
  if (!star) return
  return i < 48 ? star.ways[i] : reaches(i)?reachPoint(star,i):midRoute(star, i)?.point
}
// One immutable chart, served from the binary running the simulation.
// Node navigation tests load that same compiled file without a web server.
// A response tag identifies this immutable chart. A proxy may omit it,
// in which case calculated indexes remain fully available.
export let skyDigest = null
async function load() {
  if (typeof window === 'undefined')
    return (await import('../internal/sim/galaxy.json', { with: { type: 'json' } })).default
  const r = await fetch('/galaxy.json')
  if (!r.ok) throw Error('星表不可用 · HTTP ' + r.status)
  skyDigest = /^(?:W\/)?"([a-f0-9]{64})"$/.exec(r.headers?.get?.('ETag'))?.[1] ?? null
  return r.json()
}
export const galaxy = await load()
if (galaxy.version !== 2 || galaxy.stars.length !== 4096) throw Error('星表版本与导航仪不符')
export const { stars, regions, groups, offices, lyPerUnit } = galaxy
// The personal capsule is a vehicle outside of the market hull table.
export const warpSpeed = [...galaxy.warpSpeed, 4]
export const KM_LY = 9460730472580.8
export const KM_UNIT = KM_LY * lyPerUnit
// Historical readings never guide a ship or alter a live site. Reconstruct
// only the small, fixed per-system slice needed for the optical instrument.
const earlier = new WeakMap()
export function surveyChart(id, historical = false) {
  const star = stars[id]
  if (!historical) return star
  // A plate may span both surveys. "true" denotes the founding chart.
  const feederOnly = historical === 'feeder' || historical === 'beforeHub'
  const oldGate = historical !== 'port' && star.originGates
  const oldPort = historical !== 'gate' && historical !== 'feeder' && star.formerHub
  if (!oldGate && !oldPort) return star
  if (!earlier.has(star)) earlier.set(star, new Map())
  const slices = earlier.get(star)
  if (!slices.has(historical)) {
    const ways = star.ways.map((w, i) => {
      if (!i && oldPort) return originalPortWay(star)
      if (feederOnly && !star.feederSurvey?.includes(i)) return w
      return oldGate?.[i] || w
    })
    slices.set(historical, { ...star, ways })
  }
  return slices.get(historical)
}
export const systemCount = stars.length
export const sector = (id) => (Number.isInteger(id) ? stars[id] || null : null)
export const systemOf = (port) => port % systemCount
export const gridOf = (port) => Math.floor(port / systemCount)
export const atShelter = (port) => !!shelterAt(systemOf(port),gridOf(port))
export const portRating=port=>atShelter(port)?-1:sector(systemOf(port)).security
export const portRegion=port=>atShelter(port)?'沉舟海':regions[sector(systemOf(port)).region].name
export const portAt = (id, way) => id + way * systemCount
export const starKinds = ['黄矮星', '蓝白主序星', '红巨星', '白矮星', '双星', '黑洞', '脉冲星']
export const starTints = ['#ffe5a1', '#a0caff', '#ff835a', '#e6faff', '#e4b7ff', '#ffb978', '#79efff']
export const surfaces = ['海洋', '气态巨', '熔岩', '冰封', '岩质', '荒漠', '氨云', '绿洲']
export const pigments = [
  '#68b9fa',
  '#dcb393',
  '#f88349',
  '#b6f0ff',
  '#c2bdb8',
  '#dfab6a',
  '#86b4ae',
  '#96db94',
]
export const numerals = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']
export function bodyCode(w) {
  return numerals[w[2]] + (w[3] ? '-' + w[3] : '')
}
export const bodyName = (id, i) =>
  reaches(i)?reachLabel(stars[id],i):stars[id].name + ' ' + (inDeep(i) ? '深空' : bodyCode(stars[id].ways[i]))
export const isPort = (n) => Number.isInteger(n) && n >= 0 && (!!stars[systemOf(n)]?.ways[gridOf(n)]?.[5] || !!shelterAt(systemOf(n),gridOf(n)))
export const portList = (id) => stars[id].ways.flatMap((w, i) => (w[5] ? [i] : []))
export function stationName(id, i = 0) {
  const o=shelterAt(id,i)
  if(o)return shelterName(o)
  const s = stars[id]
  if (!s) return '—'
  const r = regions[s.region]
  if (!i) return (s.id === r.capital ? '' : s.name + ' · ') + r.port
  const office = offices[s.ways[i]?.[5]]
  return office?.id ? bodyName(id, i) + ' · ' + office.name : '—'
}
export function portName(n, s, quay) {
  if (n >= 0 && [12, 20].includes(reachKind(gridOf(n)))) {
    const key = quay || (s?.self?.docked && s?.scene?.sector && herePort(s) === n ? s.self.citadel : 0)
    const x = s?.brief?.citadels?.find((v) => v.port === n && (!key || key === v.id))
    return (stars[systemOf(n)]?.name || '—') + ' · ' + (x?.name || (reachKind(gridOf(n)) === 20 ? '卫星泊位' : '城塞'))
  }
  return isPort(n) ? stationName(systemOf(n), gridOf(n)) : '—'
}
export function herePort(s) {
  const z = s.scene.sector,
    i = z.orbit || 0
  if (s.self?.citadel) return portAt(z.id,i)
  if(realmOf(z.id,i)===6694 && reachKind(i)!==11&&!shelterAt(z.id,i))return portAt(z.id,shelters[0].way)
  return wayAt(stars[z.id], i)[5] ? portAt(z.id, i) : z.id
}
export function role(s) {
  const z = s.scene.sector
  return offices[wayAt(stars[z.id], z.orbit || 0)[5]]
}
export function gateWay(from, to) {
  return stars[from].gates[stars[from].links.indexOf(to)]
}
export function gateKey(from, to) {
  const i = gateWay(from, to)
  return (i ? 'o' + i + '-' : '') + 'gate-' + to
}
export function gateType(a, b) {
  return a.region !== b.region ? 2 : a.group !== b.group ? 1 : 0
}
export const plateColor = ['#90c9ff', '#55ead8', '#c8a0ff']
export const passages = ['座内', '跨星座', '跨星域']
export const portalNames = ['双弧门架', '六翼门架', '双层门架']
export const jumps = stars.flatMap((a) =>
  a.links.filter((i) => a.id < i).map((i) => [a.id, i, gateType(a, stars[i])]),
)
export const high = (id) => stars[id].security >= 0.5
export const gradeTint = (n) =>
  [
    '#fc4e64',
    '#fc5b45',
    '#fc8051',
    '#ffb05a',
    '#ffd176',
    '#a3ea85',
    '#68e3a1',
    '#57e8d6',
    '#68d5fa',
    '#58bdff',
  ][Math.max(0,Math.min(9,Math.round(n * 10)))]
export const starNumber = (n) => String(n).padStart(4, '0')
export function ribbon(id) {
  const s = stars[id]
  return regions[s.region].name + '  ›  ' + groups[s.group].name + '  ›  ' + s.name
}
export const edgeLength = (a, b) => lyPerUnit * Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const gateDest = (a, i) => a?.links[i - a.gates[0]] ?? null
// Two distinct local grids at one planet. Sharing the primary never
// implies that the two gates lead to each other.
export function samePlanetGates(a, i, j) {
  return (
    i !== j &&
    gateDest(a, i) !== null &&
    gateDest(a, j) !== null &&
    a.ways[i][2] > 0 &&
    a.ways[i][2] === a.ways[j][2]
  )
}
export function companionGate(a, i) {
  return a.gates.find((j) => samePlanetGates(a, i, j)) ?? -1
}
export const gateSite = (a, i) => (a.ways[i][2] ? numerals[a.ways[i][2]] + ' 高轨' : '深空')
export const gateName = (a, i) => '星门 · ' + stars[gateDest(a, i)].name
export const moonsOf = (a) => a.bodies.length - a.planets
export const orbitalCode = (star, i) =>
  inDeep(i)
    ? reachName(i)
    : i === 0
      ? '中心港'
      : i < 5
        ? ['', '天梯', '矿带', '方舟', star.star === 5 ? '吸积盘' : '星冕'][i]
        : gateDest(star, i) != null
          ? gateSite(star, i)
          : bodyCode(star.ways[i])
// The same roman numeral can label two independent docking grids.
// Preserve the compact celestial code everywhere else.
export function pairedLabel(star, i, other, fallback = orbitalCode(star, i)) {
  if (
    i !== other &&
    star.ways[i]?.[5] &&
    star.ways[other]?.[5] &&
    hostWay(star, i) === hostWay(star, other)
  )
    return offices[star.ways[i][5]].name
  return fallback
}
// The span is a 3D distance between the two most distant member stars.
// A constellation is a group, never a destination at its label's centroid.
export function constellationSpan(group) {
  return constellationExtent(group).ly
}
export function constellationExtent(group) {
  const ids = group.members
  let ly = 0,
    a = ids[0],
    b = a
  for (let j = 1; j < ids.length; j++)
    for (let i = 0; i < j; i++) {
      const d = edgeLength(stars[ids[i]], stars[ids[j]])
      if (d > ly) {
        a = ids[i]
        b = ids[j]
        ly = d
      }
    }
  return { a, b, ly }
}
