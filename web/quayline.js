import { initialYaw, installedYaw } from './proportions.js'

const radians = Math.PI / 180
export const bayNumber = (n) => String(n).padStart(2, '0')
export const azimuth = (a) => String(((Math.round(a / 100) % 360) + 360) % 360).padStart(3, '0') + '°'
const drift = (v, d, t) => [v[0] + d[0] * t, v[1] + d[1] * t, v[2]]
const turn = (v, theta) => {
  const s = Math.sin(theta),
    c = Math.cos(theta)
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2] || 0]
}

// Directions are i) survey coordinates in the default frame, ii) live
// emitter positions in modelling space. Both end in east/north/up.
export function quayLines(chart, bearing, lamps = []) {
  const yaw = installedYaw({ kind: 'habitat', variant: chart.item, face: [(bearing || 360) * 100, 0] })
  return (chart.doors || []).map(([x, y, z, dx, dy, width], i) => {
    const pos = turn([x, y, z], yaw - initialYaw)
    const lamp = lamps[i]
    const start = lamp ? turn([lamp.x, -lamp.z, lamp.y], yaw) : pos
    const axis = turn([dx, dy], yaw - initialYaw)
    const a = Math.atan2(axis[0], axis[1]) / radians
    const offset = pos[0] * axis[1] - pos[1] * axis[0]
    const t = Math.sqrt(Math.max(0, 1 - offset ** 2 - pos[2] ** 2))
    const exit = drift(pos, axis, t - pos[0] * axis[0] - pos[1] * axis[1])
    return {
      i,
      start,
      axis,
      exit,
      pos,
      width,
      angle: ((Math.round(a * 100) % 36000) + 36000) % 36000 || 36000,
    }
  })
}

export function quayInfo(data) {
  if (!data?.berth || !data.out?.[0]) return ''
  const number = bayNumber(data.berth)
  const bearing = azimuth(data.out[0])
  return `<div class="bay-pilot" data-pier="${data.berth}" title="离港前会复查通行空间，繁忙时改用其他航道。距外缘 ${(data.gap / 1000).toFixed(3)} km">
 <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" opacity=".4"/><path d="M12 .5v3M.5 12h3m17 0h3M12 20.5v3" stroke="currentColor"/>
 <path transform="rotate(${data.out[0] / 100} 12 12)" d="M12 3 16 18 12 14 8 18Z" fill="currentColor"/></svg>
 <span>预计离港</span><b>${number} 号港道</b><span>方位</span><b>${bearing}</b></div>`
}

// When enlarged, the model still occupies one unit sphere, exactly
// matching the orthographic camera in castingTiles. Only the extent of
// the visible approach beacons changes between the two viewing modes.
export function lightLanes({ g, project, lines, diam, focus = -1, after, paintLabel, text }) {
  const depth = (p) => project(p)[2]
  const xy = (p) => project(p).slice(0, 2)
  const front = focus >= 0
  const stroke = (pts, color, weight = 1) => {
    g.strokeStyle = color
    g.lineWidth = weight
    g.beginPath()
    for (let i = 0; i < pts.length; i++) g[i ? 'lineTo' : 'moveTo'](...pts[i])
    g.stroke()
  }
  for (const line of lines) {
    const { i, start, axis, exit } = line
    const active = focus === i
    const side = [-axis[1], axis[0], 0]
    const end = drift(exit, axis, front ? 0.52 : 0.22)
    const positive = depth(end) > 0
    if (after !== positive) continue
    const tone = active ? '#ffe099' : '#8dd9f1'
    const from = xy(start),
      to = xy(end),
      outer = xy(exit)
    const n = Math.hypot(...to.map((x, j) => x - from[j]))
    if (n < (front ? 5 : 3)) continue
    const size = front ? 1.5 : 1
    g.save()
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.globalAlpha = active ? 1 : front ? 0.67 : 0.78
    const half = Math.min(line.width * 0.142, front ? 0.038 : 0.045)
    const port = [drift(start, side, -half), drift(start, side, half)]
    const far = [drift(end, side, -half), drift(end, side, half)]
    const cone = g.createLinearGradient(...from, ...to)
    cone.addColorStop(0, tone + (active ? '52' : '26'))
    cone.addColorStop(1, tone + '02')
    g.fillStyle = cone
    g.beginPath()
    g.moveTo(...xy(port[0]))
    g.lineTo(...xy(far[0]))
    g.lineTo(...xy(far[1]))
    g.lineTo(...xy(port[1]))
    g.fill()
    for (let side = 0; side < 2; side++) {
      g.setLineDash([front ? 3 : 1.3, front ? 3.6 : 2])
      stroke([xy(port[side]), xy(far[side])], tone + '9a', size * 0.85)
      g.setLineDash([])
    }
    stroke([from, outer, to], tone + (active ? 'd7' : '7f'), active ? 1.24 : 0.7)
    const right = Math.atan2(to[1] - from[1], to[0] - from[0])
    const marks = front ? (active ? 3 : 2) : 1
    g.translate(...to)
    g.rotate(right)
    for (let j = 0; j < marks; j++) {
      const x = -j * Math.min(7, n / (marks + 0.3)),
        a = front ? 3.4 : 2.7
      stroke(
        [
          [x - a, -a * 0.84],
          [x, 0],
          [x - a, a * 0.84],
        ],
        tone,
        active ? 1.8 : 1.25,
      )
    }
    g.restore()
    if (!front) continue
    const dot = active ? 2.4 : 1.35
    g.save()
    g.shadowBlur = 7
    g.shadowColor = tone
    g.fillStyle = tone
    g.beginPath()
    g.arc(...outer, dot, 0, Math.PI * 2)
    g.fill()
    g.restore()
    if (paintLabel && (active || diam > 145)) {
      const x = to[0] + Math.cos(right) * 12,
        y = to[1] + Math.sin(right) * 11
      text([x, y], bayNumber(i + 1), tone, 'center', active ? 13 : 10, active)
    }
  }
}
