import { padCode } from './landingnames.js'

// The port mesh and the local aviation chart share a metric frame.
// The industry chart rounds positions to the nearest survey cell.
export const worksBay = Object.freeze({ east: -42.5, north: 77, angle: Math.atan2(9.3, 13.02) })
export function plantAt(chart, pad) {
  return chart?.ports?.mills?.[pad] || 0
}
// The harbour views are service cameras on the occupied A-01 pad.
// A forced landing or merely flying over the site does not open them.
export function cargoDeck(chart, state) {
  return !!(
    chart?.terminal &&
    (chart.ports?.built & 1) &&
    state?.phase === 'ground' &&
    state.surface?.site === 0 &&
    state.service?.length === 2 &&
    state.crew?.length === 4
  )
}
export const towerStart = 14
export const towerViews = ['跟车', '环廊', '风机', '全景', '升降', '低飞', '高飞']
export const towerKeys = [1, 2, 3, 4, 6, '-', '=']
export const patrolStart = towerStart + towerKeys.indexOf('-')
export function onTower(view) {
  return view >= towerStart && view < towerStart + towerViews.length
}
export function nextCargoView(view) {
  if (view === 9) return 10
  return (view >= 10 && view <= 13) || onTower(view) ? 0 : 9
}
export function cargoCaption(view) {
  return view === 9 ? '货桥' : view === 10 ? '索道' : '回舰'
}
export function visibleProcess(code) {
  if (!code) return ''
  if (code & 4096) return '精炼中'
  if (code & 3072) return '采运中'
  return '待机'
}
export function plantLabel(pad, status) {
  return padCode(pad) + ' 厂区' + (status && status !== '军团产业区' ? ' · ' + status : '')
}

// The same small silhouettes identify a facility on both maps and in flight.
const symbols = {
  station: 'M1 8 A8 8 0 1 0 17 8 A8 8 0 1 0 1 8 M6 4V12 M12 4V12 M6 8H12',
  pad: 'M1 11V15H17V11 M9 12V0 M4 5L9 0L14 5',
  center: 'M2 15H16 M9 10V15 M2 2A8 8 0 0 0 15 10Z M9 6L12 1 M10 1H13V4',
  storage: 'M1 4L9 0L17 4V12L9 16L1 12Z M1 4L9 8L17 4 M9 8V16 M5 2L13 6V10',
  mine: 'M1 15H17 M5 15L8 1H10L13 15 M7 6L12 10L6 13 M3 1H15 M15 1V10L17 8',
  plant: 'M0 15V6L6 3V7L11 4V8H13L14 0H17L18 15Z M3 11H6 M8 11H11',
}
const paths = new Map()

// A leader keeps the landing beacon and factory separately selectable even
// at world scale. Only the plotted plaque is active, never the empty gap.
export function placard(g, w, h, point, pad, status, busy = [], top = 0, bottom = 0, facility) {
  if (!point) return
  const [x, y] = point
  if (x < 0 || x > w || y < 0 || y > h || w < 64 || h < 56) return
  const color = ['精炼中', '采运中', '备料中', '已复工', '运转中'].includes(status) ? '#7df1ce' : '#ffd189'
  g.save()
  g.font = '600 12px system-ui'
  const tx = facility?.name || plantLabel(pad, status)
  const name = facility || g.measureText(tx).width + 39 <= w - 10 ? tx : padCode(pad) + ' 厂区'
  const width = Math.min(w - 6, Math.ceil(g.measureText(name).width) + 39)
  const height = 27
  const limit = Math.max(3, h - height - bottom)
  const bound = (lo, value, hi) => Math.max(lo,Math.min(value,hi))
  let best, cost = Infinity
  for (const dy of [-57, 32, -89, 64, -13]) {
    for (const dx of [23, -width - 23, -width / 2]) {
      const left = bound(3,x+dx,w-width-3)
      const up = bound(Math.min(limit,top+3),y+dy,limit)
      let penalty = Math.abs(x + dx - left) + Math.abs(y + dy - up)
      if (x > left - 14 && x < left + width + 14 && y > up - 18 && y < up + height + 18) penalty += 800
      for (const [a,b,length,t=20] of busy)
        if (a < left + width + 4 && a + length > left - 4 && b < up + height + 3 && b + t > up - 3) penalty += 300
      if (penalty < cost) {
        best = [left,up]
        cost = penalty
      }
    }
    if (!cost) break
  }
  if (facility && cost>=300) {
    g.restore()
    return
  }
  const [l,t]=best
  const a=bound(l+6,x,l+width-6), b=bound(t,y,t+height)
  const length=Math.hypot(a-x,b-y) || 1
  g.lineJoin='round'
  g.beginPath()
  g.moveTo(x+(a-x)*Math.min(1,9/length),y+(b-y)*Math.min(1,9/length))
  g.lineTo(a,b)
  g.strokeStyle='#041625'
  g.lineWidth=3
  g.stroke()
  g.lineWidth=1.4
  g.strokeStyle=color
  g.stroke()
  g.beginPath()
  g.arc(x,y,8,0,2*Math.PI)
  g.stroke()
  g.fillStyle='#051c29f5'
  g.fillRect(l,t,width,height)
  g.strokeRect(l+.5,t+.5,width-1,height-1)
  g.translate(l+7,t+6)
  const kind = facility?.kind
  const type = kind === 'ecu' ? 'mine' : symbols[kind] ? kind : 'plant'
  if (!paths.has(type)) paths.set(type, new Path2D(symbols[type]))
  g.stroke(paths.get(type))
  g.fillStyle=color
  g.textAlign='left'
  g.textBaseline='middle'
  g.fillText(name,24,8,width-35)
  g.restore()
  busy.push([l,t,width,height])
  return {l,t,width,height,pad}
}
export function tagHit(box,x,y) {
  return !!box && x>=box.l && y>=box.t && x<=box.l+box.width && y<=box.t+box.height
}

// The five inspection stations are actual sight lines from outside
// the swept envelope. A missing machine also removes its station.
const windows = [
  ['全线',0],
  ['抽采机',3, -21.15,13.39,8.19, -16.45,11.26,.49, 43],
  ['矿斗',12, 2.63,2.87,5.916, -1.89,2.494,3.271, 36],
  ['精炼炉',48, .217,3.356,5.667, -2.479,3.194,2.336, 38],
  ['风机',192, -7.084,8.361,.277, -10.304,5.23,-2.966, 42],
  ['仓库',768, 17.872,4.212,10.619, 15.892,2.89,4.128, 41],
]
export function millWindow(site,view=0) {
  if(!view||!(site&windows[view]?.[1]))return 0
  return view
}
export function nextMillWindow(site,view=0) {
  for(let i=view+1;i<windows.length;i++)if(millWindow(site,i))return i
  return 0
}
export function millCaption(view) {
  return windows[view]?.[0]||'全线'
}

// Pan at the lens. Moving the eye on a close orbit would let it
// intersect the rods, cargo stacks or a neighbour on the third lane.
function inspectMill(window,frame,h,cam,target,look,tilt,zoom) {
  const [,,x,y,z,tx,ty,tz,fov]=window
  const {east,north,angle}=worksBay
  const c=Math.cos(angle),s=Math.sin(angle)
  const u=east+c*x+s*z,v=-north-s*x+c*z
  const dx=tx-x,dz=tz-z
  const yaw=angle+Math.atan2(-dx,-dz)+look
  const slope=Math.atan2(y-ty,Math.hypot(dx,dz))
  const pitch=Math.max(-1.39,Math.min(1.39,slope+tilt))
  const run=Math.cos(pitch)
  cam.position.set(u,h+y,v).applyMatrix4(frame)
  target.set(u-run*Math.sin(yaw),h+y-Math.sin(pitch),v-run*Math.cos(yaw)).applyMatrix4(frame)
  const full=Math.tan(cam.fov*Math.PI/360)/Math.tan(fov*Math.PI/360)
  const narrow=Math.max(.674,Math.min(1,.52+cam.aspect*.36))
  return full*narrow/Math.max(.34,Math.min(1.31,zoom))
}

// Keep a clear view across the conveyor. Camera height stays above the
// roofs near the loading spur. Zoom uses the lens, not a dolly through it.
export function yardPose(chart, pad, frame, cam, target, look, tilt, zoom, view=0) {
  const {east,north,angle}=worksBay
  const h=chart.sites[pad].h
  if(millWindow(plantAt(chart,pad),view))return inspectMill(windows[view],frame,h,cam,target,look,tilt,zoom)
  const yaw=angle+look
  const pitch=Math.max(.37,Math.min(1.32,.48+tilt))
  const distance=42
  const span=distance*Math.cos(pitch)
  target.set(east,h+5.8,-north).applyMatrix4(frame)
  cam.position.set(east+span*Math.sin(yaw),h+5.8+distance*Math.sin(pitch),-north+span*Math.cos(yaw)).applyMatrix4(frame)
  const aperture=2*Math.tan(cam.fov*Math.PI/360)*distance
  const full=aperture/Math.max(33,57/Math.max(.15,cam.aspect))
  return full/Math.max(.34,Math.min(1.3,zoom))
}
