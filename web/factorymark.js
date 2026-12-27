import { padCode } from './landingnames.js'

// The port mesh and the local aviation chart share a metric frame.
// The industry chart rounds positions to the nearest survey cell.
export const worksBay = Object.freeze({ east: -42.5, north: 77, angle: Math.atan2(9.3, 13.02) })
export function plantAt(chart, pad) {
  return chart?.ports?.mills?.[pad] || 0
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

// A leader keeps the landing beacon and factory separately selectable even
// at world scale. Only the plotted plaque is active, never the empty gap.
export function placard(g, w, h, point, pad, status, busy = [], top = 0, bottom = 0, facility = '') {
  if (!point) return
  const [x, y] = point
  if (x < 0 || x > w || y < 0 || y > h || w < 64 || h < 56) return
  const color = ['精炼中','采运中','备料中'].includes(status) ? '#7df1ce' : '#ffd189'
  g.save()
  g.font = '600 12px system-ui'
  const tx = facility || plantLabel(pad, status)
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
  g.beginPath()
  g.moveTo(0,15)
  g.lineTo(0,6)
  g.lineTo(6,3)
  g.lineTo(6,7)
  g.lineTo(11,4)
  g.lineTo(11,8)
  g.lineTo(13,8)
  g.lineTo(14,0)
  g.lineTo(17,0)
  g.lineTo(18,15)
  g.closePath()
  g.stroke()
  g.fillStyle=color
  g.fillRect(3,10,3,2)
  g.fillRect(8,10,3,2)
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

// Keep a clear view across the conveyor. Camera height stays above the
// roofs near the loading spur. Zoom uses the lens, not a dolly through it.
export function yardPose(chart, pad, frame, cam, target, look, tilt, zoom) {
  const {east,north,angle}=worksBay
  const h=chart.sites[pad].h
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
