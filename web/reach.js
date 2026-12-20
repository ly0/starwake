// Coordinate codec shared with sim/reaches.go and sim/stead_map.go.
// A decoded position is a chart projection only. It never authorizes a warp.
import { stellarRadius, limbFix } from './limbfix.js'
import { familyCounts } from './familycount.js'
import { KM_AU } from './foldspeed.js'
const labels = [
  '',
  '散落矿群',
  '前哨异常',
  '封锁区',
  '失联工区',
  '资料站',
  '遗迹',
  '云气',
  '漂流秘库',
  '虫洞',
  '追踪信标',
  '深渊',
  '远港',
  '深渊余迹',
  '临时坐标',
  '行星',
  '碎冰带',
  '静默实验场',
  '虹析裂隙',
  '边卫委托',
  '卫星锚地',
 '深空港',
 '云海交换所',
  '作战行动',
  '指挥节点',
  '', '', '蒸馏工坊', '镜库', '临空轨道',
]
const skip = new Set([
  857, 409, 697, 665, 3625, 377, 713, 553, 633, 4009, 3593, 3577, 3945, 345, 425, 745, 569, 809, 4025, 3977,
  3657, 3721, 3801, 3913, 313, 457, 281, 777, 601, 841, 3833, 4057, 3689, 3737, 3769, 3337, 3881, 489, 521,
  953, 3865, 4089, 3305, 3369, 985, 921, 889, 3289, 3401, 1001, 1033, 3513, 3433,
])
const roots = new Map()
for (let i = 0; roots.size < 2599; i++) {
  const id = (i * 1217 + 169) % 4096
  if (!skip.has(id)) roots.set(id, 4096 + roots.size)
}
export const reaches = (i) => Number.isSafeInteger(i) && i >= 2 ** 27 && i < 2 ** 28
export const reachKind = (i) => {
  const raw = reaches(i) ? (i >>> 3) & 31 : 0
  return raw === 25 || raw === 26 ? 12 : raw
}
export const stellarWay = (way) => reaches(way) && ((way >>> 3) & 31) === 26
export const stellarAngle = (way) => (way >>> 8) & 262143
export const moorBody = (way) => stellarWay(way) ? 0 : 1 + ((way >>> 8) & 7) + (((way >>> 3) & 31) === 25 ? 8 : 0)
// All connected pockets, including the first rail (stage 0), share
// one warp restriction. Matching addresses only have meaning in one realm.
export const complex = (way) => [3,4,10,19].includes(reachKind(way))
export const railRoute = (here,to) => {
  if (!complex(to) || here===to) return ''
  return (here & ~7) === (to & ~7) ? 'rail' : 'entrance'
}
export const night = (i) => reaches(i) && !!(i & (1 << 26))
export const isolated = (i) => night(i) || reachKind(i) === 11
export const realmOf = (id, i) => (night(i) ? roots.get(id) : id)
export const realmName = (s, i) =>
  !night(i)
    ? s.name
    : roots.get(s.id) === 6694
      ? '沉舟海'
      : '渊海 ' + (100000 + (((roots.get(s.id) - 4096) * 3491) % 900000))
export const outerDigits = [
  '',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
]
export const seaName = (id) => (id === 6694 ? '沉舟海' : '渊海 ' + (100000 + (((id - 4096) * 3491) % 900000)))
export const outerNo = (i) => (i >>> 8) & 15
export const outerMoon = (i) => (i >>> 12) & 16383
// Moon ordinals are local to a planet. Companion grids at the same moon
// must not become additional parents in the hangar or the optical field.
export function lunarHost(star, way) {
  const planet = outerNo(way), moon = outerMoon(way) & 255
  let seen = 0
  for (let j = 5 + star.planets; j < 5 + star.bodies.length; j++) {
    const row = star.ways[j]
    if (row[2] === planet && row[3] > 0 && ++seen === moon) return j
  }
  return -1
}
export const seaAddress = (n, m = 0) => 2 ** 27 + 2 ** 26 + (n + 16 * m) * 256 + 15 * 8
export const archiveStar=1557
export const exchangeDocks=['边卫馆','考古馆'].map((name,index)=>({name,way:2**27+(index+1)*256+22*8,item:index?7315:7164,rate:index?'annals':'keys'}))
export const shelters = [
 {world:2,office:6,hull:6,name:'弦月标局',r:3995,dir:[.25,-.85,.42]},
 {world:4,office:1,hull:11,name:'灰帆交易栈',r:37022,dir:[-.68,.41,.31]},
 {world:5,office:3,hull:9,name:'落钟船台',r:13704,dir:[-.79,-.62,.15]},
 {world:14,office:2,hull:12,name:'无昼观测所',r:4809,dir:[-.25,.96,.13]},
].map((o,j)=>({...o,way:2**27+2**26+256*(j+1)+21*8,slot:j,code:outerDigits[o.world]}))
export const shelterAt=(id,i)=>reachKind(i)===21&&realmOf(id,i)===6694?shelters.find(o=>o.way===i):null
export const shelterName=o=>'沉舟海 '+o.code+' · '+o.name
export const observation = way => reachKind(way) === 29 && !(way & 7)
export function observationWay(way) {
  if (!observation(way)) return -1
  const ordinal = stellarAngle(way)
  if (!ordinal) return 4
  return night(way) ? seaAddress(ordinal & 15, ordinal >> 4) : ordinal + 4
}
export function orbitalAddress(here, way) {
  if (!Number.isSafeInteger(way) || way < 4) return -1
  const deep = night(here)
  if (way !== 4 && (deep ? reachKind(way)!==15 || !night(way) || way & 7 : way>=48)) return -1
  const ordinal = way === 4 ? 0 : deep ? stellarAngle(way) : way - 4
  return 2**27 + (deep ? 2**26 : 0) + ordinal*256 + 29*8
}
function limbOrbit(star,way) {
  const realm=realmOf(star.id,way), host=observationWay(way)
  const theta=reachMix(realm,stellarAngle(way)+913) / 4294967296*2*Math.PI
  if(host===4) return limbFix([0,0,0,stellarRadius[star.star]],theta,0)
  if(night(way)){
    const body=seaAtlas(star.id,way)?.byWay.get(host)
    if(body) return limbFix(body.center,theta,body.n,body.j,body.terrain,[seaPoint(realm,body.n,body.j)])
    return
  }
  const center=star.bodies[host-5]
  if(!center)return
  const w=star.ways[host]
  return limbFix(center,theta,w[2],w[3],w[4],star.ways)
}
function limbLabel(s,i){
  const host=observationWay(i)
  if(host===4)return '主星'
  if(night(i))return reachName(host)
  const w=s.ways[host]
  return w?outerDigits[w[2]]+(w[3]?'-'+w[3]:''):'—'
}
export const reachName = (i) =>
  stellarWay(i)?'主星锚地 '+String(stellarAngle(i)).padStart(3,'0')+'°':
  reachKind(i)===22?exchangeDocks.find(o=>o.way===i)?.name||'云海交换所':
  reachKind(i)===21?shelters.find(o=>o.way===i)?.name||'深空港':
  reachKind(i)===20?'卫星锚地 · '+outerDigits[outerNo(i)]+'-'+(outerMoon(i)&255):
  reachKind(i) === 15
    ? outerDigits[outerNo(i)] + (outerMoon(i) ? '-' + outerMoon(i) : '')
    : (labels[reachKind(i)] || '深空') + (reaches(i) && i & 7 ? ' ' + (i & 7) : '')
export const reachLabel = (s, i) => shelterAt(s.id,i)?shelterName(shelterAt(s.id,i)):realmName(s, i) + ' · ' + (observation(i)?limbLabel(s,i)+' · ':'') + reachName(i)
export const reachClass = (id, i) => {
  if (!night(i)) return 0
  let j = roots.get(id) - 4096
  for (const [c, count] of [
    [1, 358],
    [2, 537],
    [3, 506],
    [4, 523],
    [5, 531],
    [6, 118],
    [13, 25],
    [12, 1],
  ]) {
    if (j < count) return c
    j -= count
  }
  return 0
}
export function reachMix(a, b) {
  let x = (Math.imul(a, 0x9e3779b9) + Math.imul(b, 0x68e31da4) + 0x6659fd93) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
export function seaPoint(id, no, moon = 0) {
  const u = (i) => reachMix(id, 257 * no + i) / 4294967296
  const theta = Math.PI * 2 * u(1)
  const r =
    (0.23 + (0.12 * reachMix(id, 0)) / 4294967296) *
    (1 + 0.11 * u(2)) *
    Math.pow(1.48, no) *
    KM_AU *
    (id === 6694 ? 2.4 : 1)
  const p = [r * Math.cos(theta), r * Math.sin(theta), no, moon, 0, 0, r * (u(3) - 0.5) * 0.17]
  if (moon) {
    const t = 2 * Math.PI * u(40 + moon),
      d = 450000 + moon * 226000
    p[0] += d * Math.cos(t)
    p[1] += d * Math.sin(t)
    p[6] += d * 0.12 * Math.sin(t + 0.33)
  }
  return p
}
export function stellarPosition(s,angle){
  const [x,y,,,,,z] = s.ways[4], a = angle*Math.PI/180, u = Math.cos(a), v = Math.sin(a)
  return [x*u-y*v, x*v+y*u,0,0,0,0,z]
}
export const labRegion = (s, relay = false) =>
  !!s && !skip.has(s.id) && s.security < .5 && (!relay || s.security <= 0)
export function reachPoint(s, i) {
  const k = reachKind(i),
    room = i & 7
  if (
    !k ||
    k >= labels.length ||
    (night(i) && !roots.has(s.id)) ||
    ((k === 27 || k === 28) && (night(i) || !labRegion(s,k === 28))) ||
    (room && ![3, 4, 10].includes(k) && !(k === 11 && room <= 2) && !(k===19 && room===1))
  )
    return
  if (k === 29) return limbOrbit(s,i)
  if (stellarWay(i)) {
    const a = stellarAngle(i)
    if(night(i)||room||s.security!==0||a<1||a>359)return
    return stellarPosition(s,a)
  }
  if(k===22&&(s.id!==archiveStar||!exchangeDocks.some(o=>o.way===i)))return
  if (k===21){
   const o=shelterAt(s.id,i)
   if(!o)return
   const pos=seaPoint(6694,o.world)
   const seed=reachMix(6694,seaAddress(o.world)),theta=seed/4294967296*2*Math.PI
   const r=o.r,span=r*(1.72+(seed%71)*.01)
   const len=Math.hypot(...o.dir), d=o.dir.map(v=>v/len*(r+12300))
   return [pos[0]+span*Math.cos(theta)+d[0],pos[1]+span*Math.sin(theta)+d[1],o.world,0,seaAtlas(s.id,i)?.byWay.get(seaAddress(o.world))?.terrain||0,o.office,pos[6]-r*1.45+d[2]]
  }
  if (k === 15) {
    if (!night(i) || outerNo(i) < 1 || outerMoon(i) > 32) return
    const output = seaPoint(roots.get(s.id), outerNo(i), outerMoon(i))
    const body = seaAtlas(s.id, i)?.byWay.get(i)
    if (body) output[4] = body.terrain
    return output
  }
  if (k===20) {
    const realm=realmOf(s.id,i), planet=outerNo(i), moon=outerMoon(i)&255, keep=!!(i & 2**20)
    if(!planet||!moon||outerMoon(i)>511)return
    let source
    if(night(i)) source=seaPoint(realm,planet,moon)
    else source = s.ways[lunarHost(s, i)]
    if(!source)return
    const token=planet*512+moon,
      theta=((reachMix(realm,token)%360)*Math.PI)/180,
      km=(24000+(reachMix(token,realm)%32000))*(keep?-1:1)
    return [source[0]+Math.cos(theta)*km,source[1]+Math.sin(theta)*km,0,0,0,0,source[6]+km*.5]
  }
  if (k === 12 && night(i)) {
    const id = roots.get(s.id),
      seed = (i >>> 8) & 262143,
      no = 1 + (seed & 15)
    const w = seaPoint(id, no, seed & 16 ? 1 : 0),
      theta = (((seed >>> 5) % 360) * Math.PI) / 180,
      km = 24000 + (reachMix(seed, id) % 96000)
    return [
      w[0] + Math.cos(theta) * km,
      w[1] + Math.sin(theta) * km,
      0,
      0,
      0,
      0,
      w[6] + 13000 + (reachMix(id, seed) % 83000),
    ]
  }
  if (k === 12 && !night(i)) {
    const seed = (i >>> 8) & 262143,
      no = moorBody(i)
    let base = no <= s.planets ? 4 + no : 4
    if (base === 4) {
      const w = s.ways[4]
      return [w[0], w[1], 0, 0, 0, 0, w[6]]
    }
    if (seed & 8)
      for (let j = 5 + s.planets; j < 5 + s.bodies.length; j++) {
        if (s.ways[j][2] === no && s.ways[j][3]) {
          base = j
          break
        }
      }
    const w = s.ways[base],
      theta = (((seed >>> 4) % 360) * Math.PI) / 180,
      km = 24000 + (reachMix(seed, s.id) % 96000)
    return [
      w[0] + Math.cos(theta) * km,
      w[1] + Math.sin(theta) * km,
      0,
      0,
      0,
      0,
      w[6] + 13000 + (reachMix(s.id, seed) % 83000),
    ]
  }
  const base = i & ~7,
    u = (j) => reachMix(base, s.id * 31 + j) / 4294967296
  const realm = realmOf(s.id, i),
    sea = night(i)
  const count = sea ? parseInt(familyCounts[realm - 4096], 16) : s.planets
  function planet(j) {
    if (!sea) return s.bodies[j].slice(0, 3)
    const p = seaPoint(realm, j + 1, 0)
    return [p[0], p[1], p[6]]
  }
  let j = reachMix(base, s.id * 31 + 5) % count
  const rim = [1, 6, 7, 8, 16, 17,18,27,28].includes(k)
  let q = planet(j)
  while (j > 0 && !rim && Math.hypot(...q) > 14 * KM_AU) q = planet(--j)
  for (let n = 0; n < 24; n++) {
    const az = 2 * Math.PI * u(n * 7 + 1),
      r = (0.46 + 3.51 * Math.sqrt(u(n * 7 + 2))) * KM_AU
    const d = (0.23 + 0.55 * u(n * 7 + 3)) * (u(n * 7 + 4) > 0.5 ? -1 : 1),
      rxy = r * Math.sqrt(1 - d * d)
    const x = q[0] + rxy * Math.cos(az),
      y = q[1] + rxy * Math.sin(az),
      z = q[2] + r * d
    let ok = Math.hypot(x, y, z) >= 0.23 * KM_AU
    if (ok && sea)
      for (let m = 0; m < count; m++) {
        const a = planet(m)
        if (Math.hypot(a[0] - x, a[1] - y, a[2] - z) < 0.26 * KM_AU) {
          ok = false
          break
        }
      }
    if (ok && !sea) ok = !s.ways.some((a) => Math.hypot(a[0] - x, a[1] - y, a[6] - z) < 0.22 * KM_AU)
    if (ok || n === 23) return [x, y, 0, 0, 0, 0, z + room * 50000]
  }
}

// The initial scene packet carries only the local body's survey. These
// tables are immutable per realm. A pilot's probes and exits are private.
const surveys = new Map()
export function enterSea(sector) {
  const { id, orbit, family } = sector
  if (!night(orbit) || !family) return
  const realm = realmOf(id, orbit)
  if (surveys.has(realm)) return
  if (!Array.isArray(family.bodies) || !family.bodies.length || family.bodies.length > 15) return
  const {atlas,byWay}=seaBodies(realm,family.bodies)
  registerOptics(realm,atlas,family.bodies.length)
  saveSky(realm,atlas,byWay,family)
}
function seaBodies(realm,bodies) {
  const atlas = [],
    byWay = new Map()
  for (const [i, [kind, r, moons]] of bodies.entries()) {
    const n = i + 1
    for (let j = 0; j <= moons; j++) {
      const way = seaAddress(n, j)
      const point = seaPoint(realm, n, j)
      const seed = reachMix(realm, way),
        theta = (seed / 4294967296) * 2 * Math.PI
      const terrain = j ? 4 : [0, 7, 4, 0, 3, 1, 2, 6, 5, 4][kind]
      const size = j ? Math.max(243, Math.min(Math.round(r * 0.58), 490 + (seed % 3240))) : r
      // Sea coordinates denote the arrival point, not the centre of the sphere.
      // All anchorage vectors have positive elevation. Keep the solid body
      // entirely below the orbital plane with the minimum orbital clearance.
      const lane = (j ? 2.64 : 1.72) + (seed % 71) * 0.01
      const xyz = [
        point[0] + size * lane * Math.cos(theta),
        point[1] + size * lane * Math.sin(theta),
        point[6] - size * 1.45,
      ]
      const body = { way, n, j, terrain, kind: j ? 0 : kind, center: [...xyz, size], size, seed }
      byWay.set(way, body)
      atlas.push(body)
    }
  }
  return {atlas,byWay}
}
// A single geometry for sky, PI and probe readouts. Place planets
// first for charts, then map the physical satellite addresses to rows.
const opticalChart=new Map()
const hostKeys=new Map([...roots].map(([id,realm])=>[realm,id]))
function registerOptics(realm,atlas,total){
 const h=hostKeys.get(realm)
 const byCode=new Map(),bodies=[],ways=Array(5).fill(null)
 for(const a of [...atlas.filter(o=>!o.j),...atlas.filter(o=>o.j)]){
   const w=seaPoint(realm,a.n,a.j)
   w[4]=a.terrain
   byCode.set(a.way,ways.length)
   ways.push(w)
   bodies.push(a.center)
 }
 if(opticalChart.size>=32)opticalChart.delete(opticalChart.keys().next().value)
 const chart={id:realm,bodies,ways,planets:total,byCode,observer:h}
 opticalChart.set(realm,chart)
 return chart
}
export function seaChart(realm,worlds){
 const old=opticalChart.get(realm)
 if(old)return old
 const table=surveys.get(realm)
 if(table)return registerOptics(realm,table.atlas,table.worlds.length)
 if(!worlds)return
 return registerOptics(realm,seaBodies(realm,worlds).atlas,worlds.length)
}
function saveSky(realm,atlas,byWay,family){
  if (surveys.size >= 16) surveys.delete(surveys.keys().next().value)
  const effect = family.effect || 0,
    magnitude = family.magnitude || 0
  const yaw = (reachMix(realm, 49001) / 4294967296) * 2 * Math.PI
  const latitude = 0.27 + (reachMix(realm, 49002) % 35) / 100
  const angular = 0.045 + 0.00059 * magnitude
  surveys.set(realm, {
    atlas,
    byWay,
    realm,
    shattered: family.fractured,
    worlds: family.bodies,
    effect,
    magnitude,
    luminary: effect ? { effect, magnitude, yaw, latitude, angular } : null,
  })
}
export const seaAtlas = (id, i) => (night(i) ? surveys.get(realmOf(id, i)) : null)
export const deepWeather = (id, i) => seaAtlas(id, i)?.effect || 0

// Mirror the atmospheric centre only for visual parallax. The authoritative
// navigable shell is part of the private room report and server physics.
export function pocketCentre(way) {
  const theta = (reachMix(way, 174) / 4294967296) * 2 * Math.PI,
    z = ((reachMix(way, 175) % 601) - 300) * 0.001
  const d = ((35 + (reachMix(way, 176) % 36)) * 0.5) / Math.hypot(1, z)
  return [Math.cos(theta) * d, Math.sin(theta) * d, z * d]
}
export function boundaryGap(r, p) {
  const c = r.centre || [0, 0, 0]
  return (r.radius || 65) - Math.hypot(p.x - c[0], p.y - c[1], (p.z || 0) - c[2])
}
