import {
  depthFrame,
  depthExtent,
  depthLegend,
  signedDepth,
  sideAngles,
  depthTone,
  reportSpan,
  compassHTML,
} from './viewdepth.js'
import { escapeHTML as esc } from './icons.js'
import { warning, minuteUTC } from './silo.js'
import { measuredRoutes } from './starlens.js'
import { monitorTraffic } from './shipmap.js'
import { makeAtlas } from './atlasboard.js'
import { outerLimit } from './atlasfocus.js'
import { KM_UNIT } from './astrometry.js'
import { rangeHint, rangeColor, rangeDistance } from './stationrange.js'
import { pickLane, orderEnds, laneCaption } from './corridor.js'
import { drawPlume } from './stardust.js'
import { chartField, starGlint, vacantSky, vacantLabel, placeTag } from './chartfield.js'
import { shadowClass, footprintsIn, kindOf, codeOf } from './shadowguide.js'
import { signature, pigments as skyPalette, lightmarks } from './sunmap.js'
import { scenery } from './regions.js'
import { diagramZoom, printDiagram } from './schematic.js'
import {
  stars,
  groups,
  lyPerUnit,
  regions,
  jumps,
  gradeTint,
  starKinds,
  starTints,
  portList,
  passages,
  high,
  systemOf,
  gateType,
} from './galaxy.js'
import {
  camera,
  disc,
  reticle,
  sky,
  label,
  crosshair,
  tooltip,
  plate,
  line,
  fonts,
  gold,
  frost,
  ink,
  surveyLabel,
} from './skycontrol.js'
import { frameGroup } from './neighborhood.js'
const laneInk = ['#92bcd6', '#7adedf', '#b599f2']
const bridgeInk=b=>!b?'#3c5265':!b.live?'#90a3b4':b.access?'#68e7d2':'#f1a46d'
const bridgeNote=b=>(b.to>=0?'→ '+stars[b.to].name+' · ':'')+(!b.live?'未接通':b.access?'已授权 · 第'+b.zone+'区':'受限')
const hubs = new Set(regions.map((r) => r.capital))
const span = stars.map((s) => portList(s.id).length)
const key = (a, b) => Math.min(a, b) * 4096 + Math.max(a, b)
const customs = new Set(jumps.filter(([, , t]) => t === 2).flatMap(([a, b]) => [a, b]))
function extents(points) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const [x, y] of points) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    w: Math.max(1, right - left),
    h: Math.max(1, bottom - top),
  }
}
const bounds = extents(stars.map((s) => [s.x, s.y]))
const scaleOf = (w, h, b = bounds) => Math.max(0.102, Math.min((w - 64) / b.w, (h - 72) / b.h) / 1.058)
const fullZoom = (w, h) => Math.max(1.08, scaleOf(w, h) * 1.16)
const groupZoom = (w, h) => Math.max(6, Math.min((w - 89) / 25.5, (h - 88) / 24.8))
export const mapThemes = {
  security: '安全等级',
  geography: '星域地貌',
  depth: '视线纵深',
  sun: '主星类型',
  daylight: '日食、凌日与环影',
  shadows: '天体投影',
  lanes: '枢纽航路',
  settled: '测绘记录',
  footprints: '个人航迹',
  activity: '在线与领地',
  workforce: '联盟人力运输',
  bridges: '中继跃桥',
  sovereignty: '主权防御窗口',
  raids: '轨道试剂仓预警',
  trade: '空间站密度',
  mileage: '站门航程',
}
const policy = {
  geography: '星云色　所属星域　　亮星　首府',
  depth: '暖色 靠前　蓝色 靠后',
  security: '高安　0.9 → 0.5　　 0.4 → 0.1　低安',
  sun: '恒星光谱　◆ 黑洞',
  daylight: '金色 偏食　青色 凌日　紫色 环影',
  shadows: '金色 行星上的月影　紫色 卫星受食',
  lanes: '紫色 跨星域　青色 跨星座',
  settled: '金色 已提交　青色 测绘中',
  footprints: '青环 近期经过　蓝色 已到访',
  activity: '青色 在线舰长　橙色 领地',
  workforce: '金色 输出　紫色 中转　绿色 输入',
  bridges: '绿 已授权　橙 受限　灰 离线　箭头 通行方向',
  sovereignty: '橙 开窗　蓝 保护　金环 首都　橙框 战役',
  raids: '黄 1–2 h　橙 10–60 分　红 <10 分　双环 已开放',
  trade: '空间站　2 → 6 座',
}
function galaxyBattles(rows=[]){
  const map=new Map()
  for (const row of rows){
    if(!map.has(row.star))map.set(row.star,[])
    map.get(row.star).push(row)
  }
  return map
}
export function battleSummary(rows,full=false) {
  if(!rows?.length)return ''
  if(rows.length===1){
    const r=rows[0]
    return (full?stars[r.home].name+' · ':'')+(r.count?'节点 '+r.count+' · ':r.status+' ')+(r.score?'守 '+r.score+'%':full&&r.muster?new Date(r.muster*1000).toISOString().slice(5,16).replace('T',' ')+' UTC':'')
  }
  return rows.length+' 场战役 · 节点 '+rows.reduce((v,r)=>v+(r.count||0),0)
}
const tones = {
  watch: ['#f2db72',1.7,7], soon: ['#ff9f47',2.1,10], near:['#ff6854',2.7,14],
  open: ['#78ebd1',2.9,13], active:['#ffbb70',3.3,16],
}
export function publicRaids(rows,now) {
  const map = new Map()
  for (const r of rows || []) {
    if (!stars[r.star] || r.close<=now || r.open>now+7200) continue
    const [level,label]=warning(r,now)
    const style=tones[level]
    if(!style)continue
    const current=map.get(r.star)||{ entries:[], weight:0 }
    const [color,weight,radius]=style
    const local=level==='open'||level==='active'
    const until=local?r.close:r.open
    const time=minuteUTC(until,false)+' UTC'
    current.entries.push({row:r,label,level,color,time,local})
    if (weight>current.weight || weight===current.weight && until<current.until) {
      Object.assign(current,{color,weight,radius,level,until,label,time})
    }
    map.set(r.star,current)
  }
  return map
}
function raidTitle(signal) {
  return signal.entries.length+' 仓　'+signal.label+'　'+signal.time
}
function raidCircles(c,x,y,r,signal) {
  const ring=Math.round(Math.max(signal.radius,r+4))
  c.save()
  c.strokeStyle=signal.color
  c.fillStyle=signal.color
  c.lineWidth=1.5
  c.beginPath()
  c.arc(x,y,ring,0,Math.PI*2)
  c.stroke()
  c.globalAlpha=.15
  c.fill()
  c.globalAlpha=.93
  if(signal.level==='open'||signal.level==='active'){
    c.beginPath()
    c.arc(x,y,ring-3,0,Math.PI*2)
    c.lineWidth=.85
    c.stroke()
  }
  c.restore()
  return ring
}
function watchTint(row,now) {
  return !row ? '#476175' : now >= row.clock.mid-Math.round(324000/row.clock.factor) && now < row.clock.mid+Math.round(324000/row.clock.factor) ? '#ff9661' : '#82d3ff'
}
export function watchSummary(q,full=false) {
  const half=Math.round(324000/q.clock.factor)
  const clock=t=>new Date(t*1000).toISOString().slice(full?5:11,full?19:16).replace('T',' ')
  return (q.capital?'首都 · ':'')+(q.factor/10).toFixed(1)+'×　'+clock(q.clock.mid-half)+' – '+clock(q.clock.mid+half)+' UTC'
}
const laborTint = {export:'#ffd189',import:'#7de6bd',transit:'#c69aff',local:'#9acbe1'}
export function laborSummary(hub) {
  if (!hub) return ''
  if (!hub.available) return '中枢暂停服务'
  const [role, value] = {export:['输出',hub.out],import:['输入',hub.in],transit:['中转',hub.passing],local:['本地',hub.local]}[hub.mode]
  return role + ' · ' + value.toLocaleString('en-US')
}
function pigment(a, meta, theme) {
  switch (theme) {
    case 'mileage':
      return meta.range.tone[a.id] || '#415469'
    case 'geography':
      return scenery[a.region].color
    case 'shadows':
      return { none: '#435675', lunar: '#ffc97b', satellite: '#c597fe' }[shadowClass(a.id)]
    case 'daylight':
      return skyPalette[signature(a.id)]
    case 'sun':
      return starTints[a.star]
    case 'footprints':
      return meta.recent.has(a.id) ? '#79ffea' : meta.calls.has(a.id) ? '#76aaff' : '#4c6179'
    case 'settled':
      return meta.completed.has(a.id) ? gold : meta.visited.has(a.id) ? frost : '#536b86'
    case 'lanes':
      return customs.has(a.id) ? '#eda7ff' : a.links.length >= 4 ? '#72f9f4' : '#5986a6'
    case 'activity':
      return meta.online.get(a.id) ? frost : meta.owners[a.id] ? '#ff9466' : '#4f647a'
    case 'raids':
      return meta.raids.get(a.id)?.color || '#425a70'
    case 'sovereignty':
      return meta.battles.has(a.id)?'#ffad77':watchTint(meta.watches.get(a.id),meta.snapshot?.time)
    case 'bridges':
      return bridgeInk(meta.bridges.get(a.id))
    case 'workforce':
      return laborTint[meta.crew.get(a.id)?.mode] || '#446076'
    case 'trade':
      return ['#5b7496', '#7396bd', '#86d8df', '#ebd275', '#fff7c1'][span[a.id] - 2]
    default:
      return gradeTint(a.security)
  }
}
function magnitude(a, meta, theme) {
  switch (theme) {
    case 'mileage':
      return !meta.range.tone[a.id]
        ? 0.59
        : meta.range.picks.length <= 150
          ? 2.57
          : meta.range.picks.length <= 640
            ? 1.82
            : meta.range.picks.length < 2500
              ? 1.31
              : 1.05
    case 'geography':
      return hubs.has(a.id) ? 2.75 : 1.06
    case 'shadows':
      return { none: 0.44, lunar: 3.3, satellite: 2.4 }[shadowClass(a.id)]
    case 'daylight':
      return { clear: 0.42, hidden: 0.62, partial: 2.34, veil: 2.16, transit: 3.5 }[signature(a.id)]
    case 'sun':
      return a.star === 5 ? 2 : a.star === 4 ? 1.3 : 1
    case 'footprints':
      return meta.recent.has(a.id) ? 3.4 : meta.calls.has(a.id) ? 2.45 : 0.56
    case 'settled':
      return meta.visited.has(a.id) ? 2.45 : 0.62
    case 'activity':
      return meta.online.get(a.id) ? 2.6 : meta.owners[a.id] ? 2.1 : 0.7
    case 'raids':
      return meta.raids.get(a.id)?.weight || .56
    case 'sovereignty':
      return meta.battles.has(a.id) ? 2.36 : meta.watches.has(a.id) ? 1.7 + meta.watches.get(a.id).factor / 55 : 0.55
    case 'bridges':
      return meta.bridges.has(a.id)?2.35:.58
    case 'workforce':
      return meta.crew.has(a.id) ? 2.25 : 0.6
    case 'lanes':
      return customs.has(a.id) ? 1.8 : a.links.length >= 4 ? 1.3 : 0.8
    case 'trade':
      return 0.51 + (span[a.id] - 1) * 0.245
    default:
      return 1
  }
}
// Screen-space intersections mark an actual long outbound lane, not a
// fictitious extra node lying just beyond the constellation boundary.
function rim(a, b, w, h) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const t = Math.min(
    1,
    (dx > 0 ? w - 47 - a[0] : 44 - a[0]) / (dx || 1e-12),
    (dy > 0 ? h - 44 - a[1] : 44 - a[1]) / (dy || 1e-12),
  )
  return t > 0.05 && t < 1 ? [a[0] + dx * t, a[1] + dy * t] : null
}
export function mountStars(host, home, options) {
  const canvas = host.querySelector('canvas'),
    tip = host.querySelector('.sky-tip')
  const scaleText = host.querySelector('.galactic-scale')
  const bg = plate('nocturne', () => lens?.redraw())
  // Keep only small edge-feathered previews on the interactive map.
  // Their anchors are the same projected capitals as the route graph.
  const swatches = new Map()
  const preview = plate('skychart', () => lens?.redraw())
  function cloud(id) {
    if (swatches.has(id)) return swatches.get(id)
    if (!preview.naturalWidth) return null
    const out = document.createElement('canvas')
    out.width = 480
    out.height = 360
    {
      const c = out.getContext('2d')
      c.drawImage(preview, 448 * (id % 4), 252 * Math.floor(id / 4), 448, 252, -62, 0, 640, 360)
      c.globalCompositeOperation = 'destination-in'
      c.translate(240, 180)
      c.scale(1.37, 1)
      const mask = c.createRadialGradient(0, 0, 0, 0, 0, 174)
      mask.addColorStop(0, '#fff')
      mask.addColorStop(0.45, '#fffc')
      mask.addColorStop(1, '#fff0')
      c.fillStyle = mask
      c.fillRect(-180, -180, 360, 360)
    }
    swatches.set(id, out)
    return out
  }
  let lens,
    mode = options.scope || 'galaxy',
    target = options.target ?? home,
    way = options.path || [],
    alternate = options.alternate || [],
    reference = options.reference ?? null,
    endpoint = options.target ?? null,
    via = [],
    blocked = new Set()
  let selected = target,
    hover = null,
    hits = [],
    lanes = [],
    pin = null,
    savedView = null,
    laneType = options.laneType ?? null,
    lastLevel,
    showLabels = true,
    theme = 'security'
  let blueprint = null
  let pitch = 0,
    spin = 0,
    anchor = stars[home]
  let swing = 0,
    scaleCode
  const meta = {
    calls: new Set(),
    recent: new Set(),
    trails: [],
    online: new Map(),
    owners: {},
    crew: new Map(),
    bridges: new Map(),
    raids: new Map(),
    watches: new Map(),
    battles: new Map(),
    transfers: [],
    phasings: {},
    visited: new Set(),
    completed: new Set(),
  }
  const unshifted = (p) => {
    if (!pitch && !spin) return [p.x, p.y]
    const u = p.x - anchor.x,
      v = p.y - anchor.y,
      z = p.z - anchor.z
    return [
      anchor.x + u * Math.cos(spin) - v * Math.sin(spin),
      anchor.y + (v * Math.cos(spin) + u * Math.sin(spin)) * Math.cos(pitch) - z * Math.sin(pitch),
    ]
  }
  // Rebase before passing the inner planetary orbits. Even the farthest
  // stars then have enough floating-point precision for a metre grid.
  let shiftX = 0,
    shiftY = 0
  const transform = (p) => {
    const pos = unshifted(p)
    pos[0] -= shiftX
    pos[1] -= shiftY
    return pos
  }
  const locations = stars.map(() => [0, 0])
  const project = ({ x, y, z }) => transform({ x, y, z })
  const starAPI = {
    lens: () => lens,
    survey: (spec) => ships?.survey(spec),
    invalidate() {
      lastLevel = null
    },
  }
  const ships = measuredRoutes(host, options, starAPI, monitorTraffic(host, options, starAPI))
  const watching = () => ships?.open()
  const atlas = makeAtlas(host, options, {
    lens: () => lens,
    project,
    invalidate: () => {
      lastLevel = null
    },
    level: (a) => {
      const tag = 'detail-' + a.id
      if (lastLevel !== tag) {
        lastLevel = tag
        options.level?.('detail', regions[a.region], groups[a.group], a)
      }
    },
    near(u, v) {
      const view = lens.state()
      let best = null,
        dist = Infinity
      for (const a of stars) {
        const [x, y] = view.project(...project(a))
        const d = Math.hypot(u - x, v - y)
        if (d < dist && x >= -8 && y >= -8 && x <= view.width + 8 && y <= view.height + 8) {
          best = a.id
          dist = d
        }
      }
      return best ?? target
    },
    setAttitude(a, b, cam) {
      spin = a
      pitch = b
      cam.setView(a, b)
      options.rotating?.(!!(a || b))
    },
    origin(a, cam) {
      const [x, y] = a ? unshifted(a) : [0, 0]
      cam.shift(shiftX - x, shiftY - y)
      shiftX = x
      shiftY = y
      if (a) {
        mode = 'free'
        hover = null
      }
    },
    out: (id) => {
      focus('system', id, 825)
    },
  })
  function cancelSwing() {
    if (swing) cancelAnimationFrame(swing)
    swing = 0
    delete canvas.dataset.slewing
  }
  function faceStars() {
    if (
      reference == null ||
      endpoint == null ||
      reference === endpoint ||
      atlas.locked() ||
      blueprint ||
      watching() ||
      pin
    )
      return
    cancelSwing()
    leave()
    const a = stars[reference],
      b = stars[endpoint]
    const frame = depthFrame(spin, pitch)
    const level = Math.abs(signedDepth(a, b, frame)) < 1e-8
    const top = frame.u > 1 - 1e-14 && Math.abs(frame.s) < 1e-10 && frame.c > 0
    const start = lens.state()
    const roll =
      level && !top
        ? { spin: spin - Math.atan2(Math.sin(spin), Math.cos(spin)), pitch: 0 }
        : sideAngles(a, b, spin, pitch, start.width / start.height)
    const from = { spin, pitch }
    const before = extents([project(a), project(b)])
    const dx = (start.x - before.x) * start.k,
      dy = (start.y - before.y) * start.k
    const begun = performance.now()
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 730
    const move = () => {
      if (
        !canvas.isConnected ||
        !canvas.clientWidth ||
        !canvas.clientHeight ||
        watching() ||
        atlas.locked() ||
        pin ||
        blueprint ||
        a.id !== reference ||
        b.id !== endpoint
      )
        return cancelSwing()
      const ratio = duration ? Math.min(1, (performance.now() - begun) / duration) : 1
      const s = ratio * ratio * (3 - 2 * ratio)
      spin = from.spin + (roll.spin - from.spin) * s
      pitch = from.pitch + (roll.pitch - from.pitch) * s
      if (ratio === 1 && level && !top) spin = pitch = 0
      lens.setView(spin, pitch)
      const { width, height } = lens.state()
      const box = extents([project(a), project(b)])
      const zoom = rangeZoom(box, width, height)
      const k = Math.exp(Math.log(start.k) * (1 - s) + Math.log(zoom) * s)
      // Interpolate the screen offset, not a world coordinate that grows
      // with the zoom. The two endpoints stay in the same frame.
      lens.fly(box.x + ((1 - s) * dx + s * 15) / k, box.y + ((1 - s) * dy + s * 8) / k, k, 0)
      if (ratio < 1) swing = requestAnimationFrame(move)
      else {
        options.rotating?.(!!(pitch || spin))
        cancelSwing()
      }
    }
    anchor = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }
    // Use the current projected centre as the pivot at the first frame.
    mode = 'range'
    canvas.dataset.slewing = '1'
    move()
  }
  function rangeZoom(box, w, h) {
    return Math.max(0.15, Math.min(52, Math.max(130, w - 210) / box.w, Math.max(95, h - 228) / box.h))
  }
  function focus(scope, id = target, duration = 430, cam = lens) {
    cancelSwing()
    if (watching()) ships.stop()
    const { width: w, height: h, k } = cam.state()
    const a = stars[id] || stars[home]
    if (scope !== 'detail') atlas.exit(cam, scope === 'diagram')
    mode = scope
    if (scope === 'diagram') {
      blueprint = groups[a.group]
      options.blueprint?.(true)
      lastLevel = null
      cam.fly(0, 0, diagramZoom(w, h), 0)
      return
    }
    if (blueprint) {
      blueprint = null
      options.blueprint?.(false)
      duration = 0
      lastLevel = null
    }
    if (scope === 'detail' && options.catalog) {
      const restore = !duration && options.atlas?.id === a.id ? options.atlas : null
      atlas.activate(a.id, restore?.way, 0, duration ? Math.max(880, duration) : 0, cam, restore)
    } else if ((scope === 'bridges' && meta.bridges.size) || (scope === 'raids' && meta.raids.size) || (scope === 'workforce' && meta.crew.size) || (scope==='sovereignty' && meta.watches.size)) {
      const markers=scope==='bridges'?meta.bridges:scope==='raids'?meta.raids:scope==='workforce'?meta.crew:new Map([...meta.watches,...meta.battles])
      const b = extents(Array.from(markers.keys(), n => project(stars[n])))
      const zoom = markers.size === 1 ? groupZoom(w, h) : Math.min(48,Math.max(128,w-216)/b.w,Math.max(84,h-205)/b.h)
      cam.fly(b.x,b.y,zoom,duration)
    } else if (scope === 'trail') {
      // The whole galaxy can collapse two nearby systems into one dot.
      // Fit flown endpoints in map space without selecting any destination.
      const ids = new Set([home, ...meta.recent])
      const b = extents(Array.from(ids, (n) => project(stars[n])))
      const k =
        ids.size === 1
          ? groupZoom(w, h) * 1.23
          : Math.min(49, Math.max(110, w - 236) / b.w, Math.max(74, h - 215) / b.h)
      cam.fly(b.x, b.y, k, duration)
    } else if (scope === 'galaxy') {
      const b = spin || pitch ? extents(stars.map(project)) : bounds
      cam.fly(b.x, b.y, scaleOf(w, h, b), duration)
    } else if (scope === 'corridor' && pin) {
      const b = extents([pin.a, pin.b].map((n) => project(stars[n])))
      const k = Math.max(0.15, Math.min(97, Math.max(109, w - 206) / b.w, Math.max(62, h - 175) / b.h))
      cam.fly(b.x + 13 / k, b.y - 6 / k, k, duration)
    } else if (scope === 'region') {
      const pts = regions[a.region].groups.flatMap((i) =>
        groups[i].members.map((id) => project(stars[id])),
      )
      const b = extents(pts)
      cam.fly(b.x, b.y, Math.min(8, (w - 68) / b.w, (h - 82) / b.h), duration)
    } else if (scope === 'group') {
      const frame = frameGroup(groups[a.group], project, w, h)
      cam.fly(frame.x, frame.y, frame.k, duration)
    } else if (scope === 'system') {
      const [x, y] = project(a)
      cam.fly(x, y, Math.max(groupZoom(w, h) * 1.47, Math.min(k, 42)), duration)
    } else if (scope === 'range' && reference !== null && id !== reference) {
      const b = extents([reference, id].map((n) => project(stars[n])))
      const k = rangeZoom(b, w, h)
      cam.fly(b.x + 15 / k, b.y + 8 / k, k, duration)
    } else if (scope === 'course' && way.length) {
      const b = extents([home, ...way, ...alternate].map((n) => project(stars[n])))
      cam.fly(b.x, b.y, Math.min(24, (w - 138) / b.w, (h - 116) / b.h), duration)
    } else {
      const [x, y] = project(groups[a.group])
      cam.fly(x, y, groupZoom(w, h), duration)
    }
  }
  function pinPassage(q) {
    if (watching()) ships.stop()
    leave()
    if (!pin) {
      const { x, y, k, width, height } = lens.state()
      savedView = {
        mode,
        blueprint,
        anchor,
        pitch,
        spin,
        x,
        y,
        k,
        width,
        height,
        atlas: atlas.snapshot(),
      }
    }
    pin = q
    lens.resize()
    focus('corridor', q.a, 385)
  }
  function release(restore = true) {
    if (!pin) return
    leave()
    pin = null
    const v = savedView
    savedView = null
    mode = 'free'
    lens.resize()
    if (!restore) {
      lens.redraw()
      return
    }
    ;({ mode, blueprint, anchor, pitch, spin } = v)
    lens.setView(spin, pitch)
    options.rotating?.(!!(pitch || spin))
    options.blueprint?.(!!blueprint)
    if (v.atlas) {
      atlas.activate(v.atlas.id, v.atlas.way, 0, 0, lens, v.atlas)
      return
    }
    const { width, height } = lens.state()
    const scale = Math.min(width / v.width, height / v.height)
    lens.fly(v.x, v.y, v.k * scale, blueprint ? 0 : 345)
  }
  const center = (cam = lens) => {
    const { width: w, height: h, x, y } = cam.state()
    let closest = stars[home],
      dist = 1e9
    for (const a of stars) {
      const [u, v] = project(a),
        d = (x - u) ** 2 + (y - v) ** 2
      if (d < dist) {
        dist = d
        closest = a
      }
    }
    return { a: closest, w, h }
  }
  function rotate(a, b) {
    if (watching()) return ships.orient(a, b)
    if (blueprint) focus('group', target, 0)
    if (atlas.locked()) {
      spin = a
      pitch = b
      atlas.orient(a, b)
      options.rotating?.(Boolean(a || b))
      return
    }
    const before = center().a
    const [x, y] = project(before)
    const view = lens.state()
    anchor = before
    pitch = b
    spin = a
    lens.fly(view.x + anchor.x - x, view.y + anchor.y - y, view.k, 0)
    options.rotating?.(Boolean(a || b))
  }
  function orient() {
    if (watching()) return ships.turn()
    cancelSwing()
    const angled = !!(pitch || spin)
    const a = angled ? 0 : 0.28,
      b = angled ? 0 : 0.75
    lens.setView(a, b)
    rotate(a, b)
    if (['galaxy', 'course', 'region', 'group', 'range', 'corridor'].includes(mode))
      focus(mode, target, 0)
  }
  function density(kind) {
    if (canvas.dataset.density !== kind) canvas.dataset.density = kind
  }
  function draw(state) {
    if (watching()) {
      density('flight')
      scaleCode = null
      return ships.paint(state, showLabels)
    }
    lanes = []
    const { ctx: c, width: w, height: h, k, x: cx, y: cy, project: screen } = state
    if (blueprint) {
      density('diagram')
      scaleCode = null
      hits = printDiagram(state, {
        group: blueprint,
        home,
        selected,
        hover,
        blocked,
        photo: bg,
        path: way,
        alternate,
        pigment: (a) => pigment(a, meta, theme === 'depth' ? 'security' : theme),
      })
      if (lastLevel !== 'diagram') {
        options.level?.('diagram', regions[blueprint.region], blueprint)
        lastLevel = 'diagram'
      }
      if (scaleText)
        scaleText.textContent =
          theme === 'mileage'
            ? '航路示意图　·　' + meta.range.legend
            : theme === 'depth'
              ? '航路示意图　·　颜色为安全等级，无投影纵深'
              : '航路示意图　·　连线代表可通行星门'
      return
    }
    if (atlas.paint(state, showLabels)) {
      density('system')
      scaleCode = null
      return
    }
    const level =
      mode === 'galaxy'
        ? 'galaxy'
        : mode === 'region'
          ? 'region'
          : ['near', 'group', 'system', 'corridor'].includes(mode)
            ? 'group'
            : k < fullZoom(w, h)
              ? 'galaxy'
              : k < Math.min(8.2, groupZoom(w, h) * 0.88)
                ? 'region'
                : 'group'
    const universe = level === 'galaxy',
      regional = level === 'region',
      close = level === 'group'
    const a = (pin && stars[pin.a]) || stars[target] || stars[home]
    const homeStar = stars[home],
      local = groups[homeStar.group]
    const focusGroup = groups[mode === 'near' ? homeStar.group : a.group]
    const { a: near } = center(lens)
    const group =
      mode === 'near'
        ? local
        : ['group', 'system', 'corridor'].includes(mode)
          ? focusGroup
          : groups[near.group]
    const region = regions[mode === 'region' ? a.region : group.region]
    const levelKey = level + '-' + group.id + '-' + region.id
    if (levelKey !== lastLevel) {
      lastLevel = levelKey
      options.level?.(level, region, group)
    }
    const [ox, oy] = screen(...transform({ x: 0, y: 0, z: 0 }))
    const shade = new Set([home, ...way])
    const edges = (path) => new Set(path.map((id, j) => key(id, j ? path[j - 1] : home)))
    const measured = !pin && reference != null && endpoint != null && reference !== endpoint
    const basis = depthFrame(spin, pitch)
    const nearPlane = regional ? region.x * basis.x + region.y * basis.y + region.z * basis.z : 0
    const depthSpan = regional ? 38 + 61 * Math.abs(basis.t) : 68 + 172 * Math.abs(basis.t)
    if (measured) reportSpan(host, reference, endpoint, basis)
    const depthFocus = stars[reference ?? home]
    const depth = theme === 'depth'
    const routeEdges = edges(way)
    const otherEdges = edges(alternate)
    const otherStars = new Set(alternate)
    const active = hover?.kind === 'system' ? hover.id : selected
    const direct = new Set(homeStar.links)
    const examined = pin ? key(pin.a, pin.b) : null
    const litLane = hover?.kind === 'lane' ? key(hover.id, hover.peer) : null
    const terrain = theme === 'geography'
    const ranging = theme === 'mileage'
    const eclipseView = ranging || theme === 'daylight' || theme === 'shadows' || theme === 'footprints'
    const scene = terrain && !universe ? plate(scenery[region.id].sky, lens.redraw) : bg
    sky(c, w, h, scene, universe ? (terrain ? 0.18 : 0.24) : terrain ? (regional ? 0.14 : 0.22) : regional ? 0.09 : 0.16)
    // Reference plane and scale. These do not move to put the selected
    // system back at screen centre.
    const scale =
      [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((n) => k * n > 48 * lyPerUnit) || 200
    const gap = (k * scale) / lyPerUnit
    for (let u = ((ox % gap) + gap) % gap; u < w; u += gap) {
      for (let v = ((oy % gap) + gap) % gap; v < h; v += gap) {
        line(c, u - 1.55, v, u + 1.55, v, '#97c8d52c', 0.86)
        line(c, u, v - 1.55, u, v + 1.55, '#97c8d52c', 0.86)
      }
    }
    const on = (p, pad = 0) => p[0] >= -pad && p[0] <= w + pad && p[1] >= -pad && p[1] <= h + pad
    const point = (obj) => screen(...transform(obj))
    const rxy = regions.map(point),
      gxy = groups.map(point)
    const hoveredRegion = hover?.kind === 'region' ? stars[hover.id].region : null
    const hoveredGroup = hover?.kind === 'group' ? stars[hover.id].group : null
    const emphasis = universe ? hoveredRegion : regional ? region.id : null
    const core = hoveredGroup ?? group.id
    const inField = (s) =>
      universe
        ? emphasis == null || s.region === emphasis
        : regional
          ? s.region === emphasis && (hoveredGroup == null || s.group === core)
          : s.group === core
    const visible = []
    for (const s of stars) {
      const p = locations[s.id]
      const [u, v] = transform(s)
      p[0] = (u - cx) * k + w / 2
      p[1] = (v - cy) * k + h / 2
      if (on(p, 17)) visible.push(s.id)
    }
    const depthLimit = depth ? depthExtent(depthFocus, basis, visible) : 1
    const volume = drawPlume(
      c,
      {
        k,
        w,
        h,
        ox,
        oy,
        spin,
        pitch,
        pixel: state.pixel,
        theme,
        depthFocus,
        depthLimit,
        universe,
        regional,
      },
      lens.redraw,
    )
    density(volume ? 'space' : 'plane')
    chartField(c, locations, cloud, {
      volume,
      k,
      w,
      h,
      universe,
      regional,
      group,
      region: universe ? regions[a.region] : region,
      hover,
      theme,
      active,
    })
    const offscreen = []
    const marked = [],
      alternative = []
    const draws = [[], [], []],
      dim = [[], [], []]
    // Display individual gate links, not a Voronoi border or nearest-point
    // guess. Skip lines that have no visible endpoint at close range.
    for (const [i, j, t] of jumps) {
      const p = locations[i],
        q = locations[j]
      const pHere = on(p),
        qHere = on(q)
      const pair = key(i, j)
      const route = routeEdges.has(pair),
        other = !route && otherEdges.has(pair)
      const picked = pair === examined
      if (!route && !other && !picked && laneType !== null && t !== laneType) continue
      if (!pHere && !qHere && !route && !other) continue
      if (ranging && !route && !other && !picked && !meta.range.tone[i] && !meta.range.tone[j]) continue
      const current = i === home || j === home
      const focused = i === active || j === active
      const lit = picked || route || other
      if (
        lit ||
        laneType === t ||
        (universe ? t === 2 : !regional || t !== 0 || current || i === selected || j === selected)
      ) {
        lanes.push({ id: i, peer: j, kind: 'lane', p, q, lit })
      }
      if (picked || pair === litLane) continue
      if (
        !universe &&
        t !== 0 &&
        pHere !== qHere &&
        (focused || current || route || stars[pHere ? i : j].group === group.id)
      ) {
        const pos = rim(pHere ? p : q, pHere ? q : p, w, h)
        if (pos)
          offscreen.push({
            id: pHere ? j : i,
            xy: pos,
            from: pHere ? p : q,
            route,
            t,
            current,
            focused,
          })
      }
      if (!other && (route || (!universe && (current || focused))))
        marked.push({ p, q, route, focused, t })
      else if (!route && !other && !inField(stars[i]) && !inField(stars[j])) dim[t].push(p, q)
      else draws[t].push(p, q)
      if (other) alternative.push([p, q])
    }
    c.save()
    if (eclipseView) c.globalAlpha = 0.36
    for (const rows of [dim, draws])
      for (let t = 0; t < 3; t++) {
        if (!rows[t].length) continue
        c.beginPath()
        for (let i = 0; i < rows[t].length; i += 2) {
          const p = rows[t][i],
            q = rows[t][i + 1]
          c.moveTo(...p)
          c.lineTo(...q)
        }
        const color = universe && t === 2 ? '#c7afff' : laneInk[t]
        c.strokeStyle =
          color +
          (rows === dim
            ? ['1b', '27', '31']
            : universe
              ? ['1a', '63', 'f0']
              : regional
                ? ['5f', 'a8', 'b9']
                : ['8e', '9c', 'a1'])[t]
        c.lineWidth = universe ? [0.5, 0.64, 0.96][t] : regional ? [0.78, 1.01, 1.17][t] : 1.12
        if (t === laneType) {
          c.strokeStyle = color + (rows === draws ? 'ef' : '91')
          c.lineWidth = Math.max(c.lineWidth, universe ? 0.94 : 1.29)
        }
        if (rows === draws && t === 2) {
          c.save()
          if (universe) {
            c.strokeStyle = '#05081690'
            c.lineWidth = 2.7
            c.stroke()
          }
          c.strokeStyle = '#8c76d136'
          c.lineWidth = universe ? 2.75 : 3.8
          c.stroke()
          c.restore()
        }
        c.stroke()
      }
    c.restore()
    if (theme === 'bridges') {
      c.save()
      for (const b of meta.bridges.values()) {
        const a=locations[b.star], z=locations[b.to]
        if (!a || !z) continue
        const dx=z[0]-a[0],dy=z[1]-a[1],length=Math.hypot(dx,dy)
        if (length<12) continue
        c.save()
        c.translate(...a)
        c.rotate(Math.atan2(dy,dx))
        c.setLineDash(b.live?[]:[3,4])
        const ry=Math.min(9,length/13)
        const tone=bridgeInk(b)
        c.strokeStyle=tone
        c.lineWidth=b.live ? 1.65 : 1.1
        c.beginPath()
        c.moveTo(0,0)
        c.quadraticCurveTo(length*.5,-2*ry,length,0)
        c.stroke()
        if(length>32){
          c.fillStyle=tone
          c.beginPath()
          c.moveTo(length*.5+5,-ry)
          c.lineTo(length*.5-4,-ry-3.4)
          c.lineTo(length*.5-4,-ry+3.4)
          c.fill()
        }
        c.restore()
      }
      c.restore()
    }
    if (theme === 'workforce') {
      for (const leg of meta.transfers) {
        for (let i=1;i<(leg.path?.length || 0);i++) {
          const p=locations[leg.path[i-1]], q=locations[leg.path[i]]
          if (leg.sent) traceLane(c,p,q,'#79decf',true)
          else line(c,...p,...q,'#d3986e88',2)
        }
      }
    }
    if (theme === 'footprints') {
      c.save()
      c.setLineDash([3, 3])
      for (const { from, to, ly } of meta.trails) {
        if (!ly) continue
        const i = systemOf(from),
          j = systemOf(to)
        if (
          !locations[i] ||
          !locations[j] ||
          (laneType !== null && gateType(stars[i], stars[j]) !== laneType)
        )
          continue
        line(c, ...locations[i], ...locations[j], '#6dfbeccb', 1.75)
      }
      c.restore()
    }
    for (const [p, q] of alternative) {
      c.save()
      line(c, ...p, ...q, '#152840', 4)
      c.setLineDash([5, 4])
      line(c, ...p, ...q, '#93d7fd', 2)
      c.restore()
    }
    for (const { p, q, route, focused, t } of marked) {
      const color = route ? gold : focused ? frost : laneInk[t]
      line(c, ...p, ...q, color + '22', route ? 6 : 3.5)
      line(c, ...p, ...q, color + (route ? 'ff' : 'c7'), route ? 1.85 : 1.2)
      if (route && Math.hypot(q[0] - p[0], q[1] - p[1]) > 67) {
        // Chevrons point along the itinerary; endpoints in the atlas have
        // no intrinsic orientation.
        const j = way.findIndex((n, i) => locations[n] === q && locations[i ? way[i - 1] : home] === p)
        c.save()
        c.translate((p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5)
        c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]) + (j !== -1 ? 0 : Math.PI))
        line(c, -3, -4, 2, 0, color, 1.5)
        line(c, -3, 4, 2, 0, color, 1.5)
        c.restore()
      }
    }
    const cross = atlas.passage()
    if (cross) traceLane(c, locations[cross[0]], locations[cross[1]], gold, true)
    if (pin) traceLane(c, locations[pin.a], locations[pin.b], laneInk[pin.tier], true)
    if (litLane != null && litLane !== examined)
      traceLane(c, locations[hover.id], locations[hover.peer], '#cbf8ff', false)
    if (measured) {
      const a = locations[reference],
        b = locations[endpoint]
      c.save()
      line(c, ...a, ...b, '#03171daf', 4)
      c.setLineDash([7, 4])
      line(c, ...a, ...b, '#93ffd4', 1.7)
      c.restore()
    }
    hits = []
    const boxes = [
      [0, 0, w < 490 ? 155 : 206, w < 490 ? 49 : 72],
      [w - 54, 0, w, 258],
      [0, h - 43, w * 0.73, h],
    ]
    if (!pin && reference !== null)
      boxes.push([Math.max(0, w / 2 - 179), h - 105, Math.min(w, w / 2 + 179), h - 32])
    const captions = []
    const reserve = (x, y, r) => boxes.push([x - r, y - r, x + r, y + r])
    const size = universe
      ? Math.min(1.27, 0.49 + k * 0.65)
      : regional
        ? Math.min(2.76, 1.15 + k * 0.245)
        : Math.min(5.8, 2.3 + k * 0.086)
    for (const id of visible) {
      const src = stars[id],
        p = locations[id],
        [x, y] = p
      const bridge = theme === 'bridges' && meta.bridges.get(id)
      const labor = theme === 'workforce' && meta.crew.get(id)
      const signal = theme === 'raids' && meta.raids.get(id)
      const watch = theme === 'sovereignty' && meta.watches.get(id)
      const fighting = theme === 'sovereignty' && meta.battles.get(id)
      const flown = theme === 'footprints' && meta.recent.has(id)
      const checking = !!pin && (id === pin.a || id === pin.b)
      const selectedLeg = ranging && checking ? pin.ends[id === pin.a ? 0 : 1].selected : null
      const root = id === home,
        hl = checking || id === active || id === selected,
        key = shade.has(id),
        large = root || hl || key || id === reference,
        hub = hubs.has(id)
      const backup = otherStars.has(id) && !key
      const foreground = signal || bridge || labor || watch || fighting || large || backup || direct.has(id) || inField(src)
      const col = blocked.has(id)
        ? '#ffa7a7'
        : selectedLeg
          ? rangeColor(selectedLeg.au)
          : key && !root && !ranging
            ? gold
            : depth
              ? depthTone(signedDepth(depthFocus, src, basis), depthLimit)
              : pigment(src, meta, theme)
      const boost = magnitude(src, meta, theme)
      let r = size * boost * (hub ? 1.47 : 1)
      if (large) r = Math.max(r, universe ? 2.1 : regional ? 3.25 : 5)
      const unusual = !!signal || !!bridge || !!labor || !!watch || !!fighting || (eclipseView && boost > 2)
      const trunk = customs.has(id) && !eclipseView
      if (universe && trunk) r *= 1.49
      if (
        universe &&
        !trunk &&
        !hub &&
        !large &&
        !unusual &&
        !flown &&
        !backup &&
        (terrain || depth || theme === 'security')
      )
        r *= terrain ? 0.76 : 0.81
      const rare = ranging && meta.range.tone[id] && meta.range.picks.length <= 16
      if (ranging && universe && !large && boost < 2 && w < 520) r *= 0.76
      if (ranging)
        c.globalAlpha = large ? 1 : !meta.range.tone[id] ? 0.49 : !universe || boost > 1.5 ? 1 : 0.89
      else if (unusual) c.globalAlpha = 1
      else if (!foreground) c.globalAlpha = 0.285
      else if (universe && !large && !hub && !trunk)
        c.globalAlpha = hover || way.length ? (inField(src) && hover ? 0.83 : 0.49) : 0.7
      else c.globalAlpha = 1
      // Cue depth on the survey without changing a gate's hit area or
      // tinting routes, warnings and numeric overlays.
      const normalRadius = r, opacity = c.globalAlpha
      if (
        (universe || regional) && (terrain || theme === 'security') &&
        !large && !unusual && !flown && !backup && !trunk && !hub
      ) {
        const face = src.x * basis.x + src.y * basis.y + src.z * basis.z - nearPlane
        const z = Math.max(-1, Math.min(1, face / depthSpan))
        r *= 1 + 0.26 * z
        c.globalAlpha = Math.min(1, c.globalAlpha * (0.91 + 0.17 * z))
      }
      if (
        (!universe && (close || boost > 1 || hub)) ||
        large ||
        boost >= 2 ||
        trunk ||
        hub ||
        (ranging && meta.range.tone[id])
      )
        starGlint(
          c,
          x,
          y,
          r * (large ? 6.7 : hub ? 6 : ranging && universe && boost < 1.5 ? 2.65 : trunk ? 4.8 : 4.3),
          col,
          hub || large || (trunk && universe),
        )
      if (src.star === 5 && !universe) {
        crosshair(c, x, y, r + 1, col)
        disc(c, x, y, r * 0.65, '#02060e')
      } else {
        disc(c, x, y, r, col)
        if ((universe && trunk) || hub || (!universe && r > 2.9))
          disc(c, x - 0.2, y - 0.28, r * 0.49, '#f5fbff')
      }
      r = normalRadius
      c.globalAlpha = opacity
      if (blocked.has(id)) {
        line(c, x - 5, y - 5, x + 5, y + 5, '#ff6767', 2)
        line(c, x - 5, y + 5, x + 5, y - 5, '#ff6767', 2)
      }
      if(signal) reserve(x,y,raidCircles(c,x,y,r,signal)+1)
      if(fighting){
        const span=Math.round(Math.max(8,r+(watch?8:5)))
        c.save()
        c.strokeStyle='#ffc090'
        c.lineWidth=1.4
        c.beginPath()
        for(const dx of [-span,span])for(const dy of [-span,span]){
          c.moveTo(x+dx*.50,y+dy)
          c.lineTo(x+dx,y+dy)
          c.lineTo(x+dx,y+dy*.50)
        }
        c.stroke()
        c.restore()
        reserve(x,y,span+1)
      }
      if(watch){
        c.save()
        c.strokeStyle=watch.capital?'#ffe09a':watchTint(watch,meta.snapshot?.time)
        c.lineWidth=watch.capital?2.2:1.4
        c.beginPath()
        c.arc(x,y,r+5,-Math.PI/2,-Math.PI/2+Math.PI*2*watch.factor/60)
        c.stroke()
        c.restore()
      }
      if(bridge){
        c.save()
        c.translate(x,y)
        c.rotate(Math.PI/4)
        c.lineWidth=1.3
        c.strokeStyle=bridgeInk(bridge)
        c.strokeRect(-r-3,-r-3,2*r+6,2*r+6)
        c.restore()
      }
      if(labor){
        c.save()
        c.strokeStyle=labor.available?laborTint[labor.mode]:'#e68a76'
        c.lineWidth=1.6
        c.beginPath()
        c.arc(x,y,r+4,0,Math.PI*2)
        c.stroke()
        c.restore()
      }
      if(meta.phasings[id]&&(!universe||boost>1.25||large||theme==='activity')){
        const span = Math.max(6,r+3)
        const light = '#ffc188'
        line(c,x-span*.65,y-span*.8,x,y-span*1.52,light,1.45)
        line(c,x,y-span*1.52,x+span*.65,y-span*.8,light,1.45)
        disc(c,x,y-span*1.08,1.1,'#fff0ca')
      }
      if (rare && universe && !large) disc(c, x, y, r + 4, col, 1)
      if (flown) disc(c, x, y, r + 3, '#79ffea', 1.25)
      if (checking) disc(c, x, y, r + 9, laneInk[pin.tier], 1.35)
      if (!pin && id === reference) disc(c, x, y, Math.max(8, r + 4), '#93ffd4', 1.6)
      if (root) reticle(c, x, y, Math.max(9, r + 6), frost)
      if (id === selected && id !== home) reticle(c, x, y, r + 6, gold, Math.PI * 0.25)
      if (hover?.id === id && hover.kind === 'system') disc(c, x, y, r + 4, '#ffffff', 1)
      if (backup) disc(c, x, y, r + 3, '#93d7fd', 1.2)
      if (via.includes(id)) crosshair(c, x, y, r + 6, gold)
      if (!universe && hub) disc(c, x, y, r + 3, '#f5eabea6', 0.8)
      c.globalAlpha = 1
      if (
        !universe ||
        large ||
        unusual ||
        (ranging && meta.range.tone[id] && meta.range.bin != null) ||
        reference != null
      )
        hits.push({ id, x, y, r: Math.max(6, r + 5), kind: 'system' })
      if (close || large || rare) reserve(x, y, large || rare ? r + 7 : r + 2)
      if (
        hl ||
        root ||
        flown ||
        (bridge || labor || watch || fighting) ||
        rare ||
        (close && foreground) ||
        (!universe && hub) ||
        (regional && (key || backup)) ||
        (close && k > 28)
      ) {
        const detail = close && (k >= 15 || large || direct.has(id))
        captions.push({
          id,
          x,
          y,
          color: checking
            ? '#eefcff'
            : root
              ? frost
              : hl || key
                ? gold
                : flown
                  ? '#85fcea'
                  : backup
                    ? '#a9dbf9'
                    : foreground
                      ? ink
                      : '#7992a8',
          name: src.name,
          sub: bridge ? bridgeNote(bridge) : signal ? raidTitle(signal) : fighting ? battleSummary(fighting) : watch ? watchSummary(watch) : labor ? laborSummary(labor) : selectedLeg
            ? '站门 ' + rangeDistance(selectedLeg.au)
            : ranging && meta.range.tone[id] && (detail || rare || large)
              ? rangeDistance(meta.range.sites[id].au)
              : detail
                ? src.security.toFixed(1) + (root ? '  ·  所在地' : hub ? '  ·  首府' : '')
                : '',
          kind: 'system',
          size: large ? 13.5 : close ? 12.5 : 12,
          gap: r + (large ? 11 : 7),
          priority:
            bridge || watch || labor ? 107 : rare && !checking
              ? 93
              : checking
                ? 109
                : root
                  ? 95
                  : hl
                    ? 99
                    : key
                      ? 82
                      : flown
                        ? 90
                        : backup
                          ? 79
                          : direct.has(id)
                            ? 63
                            : hub
                              ? 59
                              : 40,
        })
      }
    }
    if (universe)
      for (const r of regions) {
        const [x, y] = rxy[r.id]
        if (!on([x, y], 42)) continue
        const id = r.capital
        const active = hover?.kind === 'region' && hover.id === id
        const spot = active || r.id === a.region
        if (spot) starGlint(c, x, y, 14, scenery[r.id].color, true)
        hits.push({ id, x, y, r: Math.max(23, 78 * k), kind: 'region' })
        captions.push({
          id,
          x,
          y,
          name: r.name,
          kind: 'region',
          gap: Math.max(13, k * 51),
          size: w < 470 ? 10 : 13,
          color: spot ? '#dfffef' : terrain ? scenery[r.id].color : '#cedae7',
          priority: spot ? 84 : 72,
          center: true,
        })
      }
    if (universe)
      for (const g of groups) {
        const [x, y] = gxy[g.id]
        if (on([x, y], 10))
          hits.push({
            id: regions[g.region].capital,
            x,
            y,
            r: Math.max(10, 15 * k),
            kind: 'region',
          })
      }
    if (regional)
      for (const g of groups) {
        const [x, y] = gxy[g.id]
        if (!on([x, y])) continue
        const id = g.members[0]
        const lit = g.id === a.group || (hover?.kind === 'group' && hover.id === id)
        if (g.region !== region.id && !lit) continue
        captions.push({
          id,
          x,
          y,
          name: g.name,
          kind: 'group',
          gap: Math.min(46, k * 8.1),
          size: lit ? 13 : 11,
          color: lit ? '#e8fcff' : high(id) ? '#acc8dc' : '#d9a78e',
          priority: lit ? 85 : 50,
          center: true,
        })
        hits.push({ id, x, y, r: Math.min(26, 9 * k), kind: 'group' })
      }
    for (const exit of offscreen) {
      const { id, xy, from, t, current, route, focused } = exit
      if (!current && !route && !focused && !close) continue
      const [x, y] = xy,
        tint = route ? gold : current || focused ? laneInk[t] : '#73869f'
      const a = Math.atan2(y - from[1], x - from[0])
      c.save()
      c.translate(x, y)
      c.rotate(a)
      c.beginPath()
      c.moveTo(6, 0)
      c.lineTo(-4, -4)
      c.lineTo(-4, 4)
      c.closePath()
      c.fillStyle = tint
      c.fill()
      c.restore()
      hits.push({ x, y, id, kind: 'system', r: 10 })
      captions.push({
        id,
        x,
        y,
        name: stars[id].name,
        kind: 'system',
        color: tint,
        gap: 9,
        size: 11,
        priority: route ? 90 : current || focused ? 74 : 26,
        sub: current || route ? passages[t] : '',
      })
    }
    const pinned = new Set()
    if (measured)
      for (const id of [reference, endpoint]) {
        const [x, y] = locations[id],
          [u, v] = locations[id === reference ? endpoint : reference]
        const tag = surveyLabel(
          c,
          w,
          h,
          boxes,
          { x, y },
          { x: u, y: v },
          stars[id].name,
          id === reference,
        )
        if (!tag) continue
        hits.push({ id, kind: 'system', l: tag.l, t: tag.t, right: tag.r, bottom: tag.d })
        pinned.add(id)
      }
    // Labels are laid down by priority; every visible caption is itself
    // pickable and independent of the backing-star pixel size.
    const area = universe || regional ? vacantSky(w, h, visible, locations) : null
    captions.sort((a, b) => b.priority - a.priority)
    for (const { id, x, y, name, kind, color, size, gap, sub, priority, center } of captions) {
      if ((kind === 'system' && pinned.has(id)) || (!showLabels && priority < 80)) continue
      c.font = '500 ' + size + 'px ' + fonts
      const length = Math.max(22, c.measureText(name).width, (sub?.length || 0) * 8.2)
      const ry = sub ? 17 : 10
      if (center && area) {
        const pos = vacantLabel(area, boxes, { x, y, gap, length, ry, w, h, universe })
        if (pos) {
          const { l, t, r, b, u, v } = pos
          boxes.push([l - 1, t - 1, r + 1, b + 1])
          hits.push({ id, kind, x: u, y: v, l, t, right: r, bottom: b })
          placeTag(c, { x, y }, pos, priority >= 80)
          label(c, name, u, v, color, size, priority >= 80 ? 600 : 500, 'center')
          continue
        }
      }
      const slots = center
        ? [
            [0, -1],
            [0, 1],
            [1, 0],
            [-1, 0],
            [0, 0],
          ]
        : [
            [1, 0],
            [-1, 0],
            [0, -1],
            [0, 1],
            [1, -1],
            [-1, 1],
            [1, 1],
            [-1, -1],
          ]
      for (const [dx, dy] of slots) {
        const u = x + dx * (length * 0.5 + gap + 2),
          v = y + dy * (ry + gap),
          l = u - length / 2 - 3,
          t = v - ry,
          r = u + length / 2 + 3,
          b = v + ry
        if (
          l < 5 ||
          r > w - 4 ||
          t < 4 ||
          b > h - 6 ||
          boxes.some((m) => l < m[2] && r > m[0] && t < m[3] && b > m[1])
        )
          continue
        boxes.push([l - 2, t - 1, r + 2, b + 1])
        hits.push({ id, kind, x: u, y: v, l, t, right: r, bottom: b })
        const alignment = dx === 1 ? 'left' : dx === -1 ? 'right' : 'center',
          px = dx === 1 ? l + 3 : dx === -1 ? r - 3 : u
        label(c, name, px, v - (sub ? 7 : 0), color, size, priority > 80 ? 600 : 500, alignment)
        if (sub)
          label(
            c,
            sub,
            px,
            v + 9,
            theme==='raids' && kind==='system' && meta.raids.has(id) ? meta.raids.get(id).color :
            theme==='sovereignty' && kind==='system' && meta.battles.has(id) ? '#ffc197' :
            theme==='sovereignty' && kind==='system' && meta.watches.has(id)
            ? watchTint(meta.watches.get(id),meta.snapshot?.time)
            : theme==='bridges' && kind==='system' && meta.bridges.has(id) ? bridgeInk(meta.bridges.get(id))
            : theme === 'workforce' && kind === 'system' && meta.crew.has(id)
              ? laborTint[meta.crew.get(id).mode]
              : ranging && sub.startsWith('站门 ')
              ? ink
              : ranging && sub.endsWith(' AU')
                ? meta.range.tone[id]
                : sub.startsWith('跨')
                  ? color
                  : gradeTint(stars[id].security),
            10.5,
            500,
            alignment,
          )
        break
      }
    }
    if (scaleText) {
      const legend = depth
        ? depthLegend(depthFocus, basis, depthLimit, w, hover)
        : `<span>${ranging ? meta.range.legend : policy[theme]}</span>`
      const text = `<i style="width:${Math.round(gap)}px"></i>${scale} ly ${legend}`
      if (scaleCode !== text) {
        scaleText.innerHTML = text
        scaleCode = text
      }
    }
  }

  function hit(x, y) {
    let best = null,
      score = Infinity
    for (const p of hits) {
      if (p.r === undefined) {
        if (x >= p.l && x < p.right && y >= p.t && y < p.bottom) return p
        continue
      }
      const d = Math.hypot(x - p.x, y - p.y)
      if (d <= p.r && d + (p.kind === 'system' ? 0 : 5) < score) {
        best = p
        score = d + (p.kind === 'system' ? 0 : 5)
      }
    }
    if (best?.kind === 'system' || !options.passage) return best
    return pickLane(lanes, x, y, coarse ? 8 : 5) ?? best
  }
  const coarse = matchMedia('(pointer:coarse)').matches
  function ends(p) {
    if (pin && key(pin.a, pin.b) === key(p.id, p.peer)) return [pin.a, pin.b]
    return orderEnds(p.id, p.peer, home, selected, way)
  }
  let hoverNote = ''
  function identify(x, y) {
    if (watching()) return ships.hover(x, y)
    if (atlas.available()) return atlas.point(x, y)
    const p = hit(x, y)
    if (p?.id !== hover?.id || p?.kind !== hover?.kind || p?.peer !== hover?.peer) {
      hover = p
      hoverNote = p?.kind === 'lane' ? laneCaption(...ends(p)) : ''
      lens.redraw()
    }
    canvas.classList.toggle('hotspot', !!p)
    if (!p) return tooltip(tip, x, y, '')
    if (p.kind === 'lane') return tooltip(tip, x, y, hoverNote)
    const s = stars[p.id],
      r = regions[s.region],
      g = groups[s.group]
    const subject = p.kind === 'region' ? r.name : p.kind === 'group' ? g.name : s.name
    const details =
      p.kind === 'region'
        ? r.groups.length + ' 星座　首府 ' + s.name
        : p.kind === 'group'
          ? g.members.length + ' 星系　' + r.name
          : starKinds[s.star] + '　' + span[s.id] + ' 站　' + s.links.length + ' 门'
    const checkEnd = pin?.ends.find((q) => q.id === s.id)
    const summary =
      theme === 'mileage' && p.kind === 'system'
        ? (checkEnd ? `<small>所选站门 · ${rangeDistance(checkEnd.selected.au)}</small>` : '') +
          rangeHint(meta.range, s.id)
        : !blueprint && theme === 'depth' && p.kind === 'system' && p.id !== (reference ?? home)
          ? compassHTML(stars[reference ?? home], s, depthFrame(spin, pitch))
          : theme === 'footprints' && p.kind === 'system'
            ? '<small>' +
              (meta.recent.has(s.id)
                ? '最近 18 段内经过'
                : meta.calls.has(s.id)
                  ? '航迹簿已到访'
                  : '尚无航迹记录') +
              '</small>'
            : theme === 'shadows' && p.kind === 'system'
              ? footprintsIn(p.id)
                  .map((e) => `<small>${kindOf(e)} · ${codeOf(e)}</small>`)
                  .join('')
              : theme === 'daylight' && p.kind === 'system'
                ? lightmarks(p.id)
                    .filter((k) => k.kind === 'transit' || k.normal)
                    .slice(0, 3)
                    .map((e) => `<small>${e.label} · ${e.site}</small>`)
                    .join('')
                : ''
    const watch = theme==='sovereignty' && p.kind==='system' && meta.watches.get(p.id)
    const alerts = theme==='raids' && p.kind==='system' && meta.raids.get(p.id)
    const detail = alerts ? alerts.entries.map(q=>`<small style="color:${q.color}">${esc(q.row.name)}　${q.label} · ${q.time}</small>`).join('') : ''
    const fights = theme==='sovereignty' && p.kind==='system' && meta.battles.get(p.id)
    const bridge=theme==='bridges'&&p.kind==='system'&&meta.bridges.get(p.id)
    const labor = theme==='workforce' && p.kind==='system' && meta.crew.get(p.id)
    const lode=p.kind==='system'&&meta.phasings[p.id]
    const html = `<b>${subject}</b> ${p.kind === 'system' ? '<em style="color:' + gradeTint(s.security) + '">' + s.security.toFixed(1) + '</em>' : ''}<small>${details}</small>${summary}${lode?`<small style="color:#ffc188">虹析裂隙　·　前沿 ${lode.stage}/4　·　公开</small>`:""}`
    tooltip(
      tip,
      x,
      y,
      html + detail + (bridge?'<small>'+esc(bridgeNote(bridge))+'</small>':'') + (fights?fights.map(row=>'<small style="color:#ffc197">'+esc(battleSummary([row],true))+'</small>').join(''):'') + (watch?'<small>'+watchSummary(watch,true)+'</small>':'') + (labor ? '<small>'+laborSummary(labor)+'</small>' : '') + (p.kind === 'system' ? '<small>' + r.name + ' › ' + g.name + '</small>' : ''),
    )
  }
  function leave() {
    if (atlas.available()) atlas.leave()
    tip.hidden = true
    if (hover) {
      hover = null
      lens.redraw()
    }
  }
  function choose(x, y, double = false) {
    if (watching()) return ships.click(x, y, double)
    if (atlas.locked()) return atlas.available() && atlas.pick(x, y, double)
    const p = hit(x, y)
    if (!p) return
    leave()
    if (p.kind === 'lane') {
      if (!double) options.passage?.(...ends(p))
      return
    }
    if (p.kind !== 'system') {
      options.explore(p.kind, p.id)
      return
    }
    options.select(p.id)
    if (double) focus(!blueprint && !pin && lens.state().k >= 18 ? 'detail' : 'system', p.id)
  }
  function keyEvent(e) {
    if (watching()) return ships.keyboard(e)
    if (atlas.transferring()) return e.preventDefault()
    if (atlas.available()) return atlas.key(e)
    if (e.key === 'Enter' && !pin && !blueprint) {
      e.preventDefault()
      focus('detail', target)
      return
    }
    const i = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].indexOf(e.key)
    if (i < 0) return
    e.preventDefault()
    if (blueprint) focus('group', target, 0)
    const a = stars[target],
      p = locations[a.id],
      angle = i * Math.PI * 0.5
    const score = (n) => {
      const q = locations[n]
      return Math.cos(Math.atan2(q[1] - p[1], q[0] - p[0]) - angle)
    }
    const best = [...a.links].sort((a, b) => score(b) - score(a))[0]
    options.select(best)
    focus('group', best)
  }
  lens = camera(canvas, {
    limits: (w, h) =>
      blueprint
        ? [diagramZoom(w, h) * 0.73, 4]
        : [scaleOf(w, h) * 0.76, atlas.locked() ? KM_UNIT * Math.max(w, h) : outerLimit],
    navigate: (v, ...args) =>
      watching() ? ships.zoom(...args) : !blueprint && !pin && atlas.navigate(v, ...args),
    pan: (u, v) => watching() && ships.pan(u, v),
    interrupt: (view) => {
      cancelSwing()
      return !watching() && atlas.interrupt(view)
    },
    get tiltRange() {
      return watching() || atlas.locked() || Math.abs(pitch) > 1.18 ? Math.PI / 2 : 1.18
    },
    bridge: (k, tk) => atlas.locked() && Math.min(k, tk) > outerLimit,
    resize: (cam) => {
      if (watching()) return
      if (atlas.locked()) return atlas.resize(cam)
      if (mode === 'range') focus('range', target, 0, cam)
      if (mode === 'trail') focus('trail', home, 0, cam)
      if (mode === 'raids' && meta.raids.size) focus('raids',home,0,cam)
      if (mode === 'sovereignty' && meta.watches.size) focus('sovereignty',home,0,cam)
      if (mode === 'bridges' && meta.bridges.size) focus('bridges',home,0,cam)
      if (mode === 'workforce' && meta.crew.size) focus('workforce',home,0,cam)
      if (mode === 'region' || mode === 'group') focus(mode, target, 0, cam)
      if (mode === 'corridor' && pin) focus('corridor', pin.a, 0, cam)
    },
    home: (cam) => {
      if (options.atlas && stars[options.atlas.id]) return focus('detail', options.atlas.id, 0, cam)
      focus(mode, mode === 'near' ? home : target, 0, cam)
    },
    change: () => {
      cancelSwing()
      if (!watching()) mode = 'free'
    },
    rotate: ({ angle, tilt }) => rotate(angle, tilt),
    pick: (x, y) => choose(x, y),
    double: (x, y) => choose(x, y, true),
    key: keyEvent,
    leave,
    draw,
    hover: identify,
  })
  return {
    focus,
    atlas() {
      const plan = atlas.snapshot()
      if (plan && watching()) Object.assign(plan, ships.attitude())
      return plan
    },
    ships,
    pin: pinPassage,
    revisePin(q) {
      if (pin && pin.a === q.a && pin.b === q.b) {
        pin = q
        lens.redraw()
      }
    },
    unpin: release,
    filter(t) {
      laneType = t
      leave()
      lens.redraw()
    },
    orient,
    faceStars,
    zoom: (n) => lens.zoom(n),
    labels() {
      showLabels = !showLabels
      lens.redraw()
      return showLabels
    },
    theme(v, range) {
      meta.range = range
      leave()
      theme = v
      if(theme==='raids'&&meta.raids.size) focus('raids',home)
      if(theme==='sovereignty'&&meta.watches.size) focus('sovereignty',home)
      if(theme==='bridges'&&meta.bridges.size) focus('bridges',home)
      if(theme==='workforce'&&meta.crew.size) focus('workforce',home)
      lens.redraw()
    },
    update(id, ids, points, avoid, other = [], base = null) {
      reference = base
      endpoint = id
      alternate = other
      target = id ?? home
      selected = id ?? home
      way = ids || []
      via = points
      blocked = avoid
      atlas.refresh()
      lens.redraw()
    },
    refresh(traffic, charts, book) {
      if (meta.snapshot === traffic && meta.files === charts && meta.book === book) return
      const realign = mode === 'trail' && meta.book?.legs?.[0]?.at !== book?.legs?.[0]?.at
      meta.book = book
      meta.calls = new Set(book?.seen)
      meta.trails = book?.legs || []
      meta.recent = new Set(meta.trails.flatMap(({ from, to }) => [systemOf(from), systemOf(to)]))
      if (realign) focus('trail', home, 0)
      meta.snapshot = traffic
      meta.files = charts
      meta.online = new Map((traffic?.live || []).map((r) => [r.id, r.total]))
      meta.owners = traffic?.ownership || {}
      const fitAlerts = !meta.raids.size && theme==='raids'
      meta.raids = publicRaids(traffic?.raids,traffic?.time)
      if (fitAlerts && meta.raids.size) focus('raids',home)
      const fitDefense = !meta.watches.size && theme==='sovereignty'
      meta.watches = new Map((traffic?.watches||[]).map(d=>[d.realm,d]))
      meta.battles = galaxyBattles(traffic?.campaigns)
      if(fitDefense && meta.watches.size) focus('sovereignty',home)
      const fitBridges=!meta.bridges.size && theme==='bridges'
      meta.bridges = new Map((traffic?.bridges||[]).map(b=>[b.star,b]))
      if(fitBridges && meta.bridges.size) focus('bridges',home)
      const fitCrew = !meta.crew.size && theme==='workforce'
      meta.crew = new Map((traffic?.workforce?.nodes||[]).map(hub=>[hub.realm,hub]))
      meta.transfers = traffic?.workforce?.lines || []
      if(fitCrew && meta.crew.size) focus('workforce',home)
      meta.phasings = traffic?.phasings || {}
      meta.visited = new Set((charts || []).map((n) => n >> 5))
      meta.completed = new Set((charts || []).filter((n) => (n & 31) === 31).map((n) => n >> 5))
      lens.redraw()
    },
  }
}

// The illuminated direction follows the chosen pair, even when the route
// in gold goes somewhere else. Use projected centers for the entire stroke.
function traceLane(c, p, q, color, point) {
  const length = Math.hypot(q[0] - p[0], q[1] - p[1])
  if (!length) return
  c.save()
  c.translate(...p)
  c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0]))
  line(c, 0, 0, length, 0, '#010f1bd4', 9)
  line(c, 0, 0, length, 0, color + '45', 7)
  line(c, 0, 0, length, 0, color + 'a0', 3.2)
  line(c, 0, 0, length, 0, '#f3feff', 1.25)
  if (point && length > 51) {
    c.translate(length * 0.5, 0)
    for (const x of [-4, 3]) {
      for (const y of [-5, 5]) {
        line(c, x - 2, y, x + 2, 0, '#081522', 4)
        line(c, x - 2, y, x + 2, 0, '#ebfdff', 1.6)
      }
    }
  }
  c.restore()
}
