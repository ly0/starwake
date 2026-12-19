import { jumpRange } from './fastest.js'

// Vertical section of the spherical transfer volume, containing both
// the arrival and the physical aperture. All samples are projected with
// the live perspective camera. Never infer distance from screen pixels.
export function gateRange(gate, ship, project) {
  const { x, y, z } = ship
  const h = Math.hypot(x, y),
    r = Math.hypot(h, z)
  const rim = (gate.rimM || 0) / 1000
  const outer = rim + jumpRange
  const clearance = r - rim
  if (!(clearance > jumpRange)) return null
  const along = [x / r, y / r, z / r]
  const up = h > 1e-6 ? [(-x * z) / (h * r), (-y * z) / (h * r), h / r] : [1, 0, 0]
  const at = (d, a = 0) =>
    project(
      gate.x + d * along[0] + a * up[0],
      (gate.z || 0) + d * along[2] + a * up[2],
      -gate.y - d * along[1] - a * up[1],
    )
  const center = at(0)
  const gateside = at(rim)
  const end = at(r)
  const edge = at(outer)
  if (gateside.back || end.back || edge.back) return null
  const ticks = []
  for (let i = 1; i < clearance - 0.5; i++) if (Math.abs(i - jumpRange) > 0.4) ticks.push({ i, p: at(rim+i) })
  const disc = Array.from({ length: 80 }, (_, j) => {
    const a = (j * Math.PI) / 40
    return at(outer * Math.cos(a), outer * Math.sin(a))
  })
  return { r:clearance, center, rim, gateside, end, edge, disc, ticks, mid: at(rim+clearance * 0.6) }
}

export function drawGateRange(c, { r, center, rim, gateside: a, end: b, edge, disc, ticks, mid }) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dist = Math.hypot(dx, dy)
  if (dist < 36) return
  const nx = dy / dist,
    ny = -dx / dist
  const line = (u, v, ink, dash = []) => {
    c.beginPath()
    c.moveTo(u.x, u.y)
    c.lineTo(v.x, v.y)
    c.setLineDash(dash)
    c.strokeStyle = ink
    c.stroke()
    c.setLineDash([])
  }
  const step = (q, off) => ({ x: q.x + off * nx, y: q.y + off * ny })
  const tick = (q, l, ink) => line(step(q, -l), step(q, l), ink)
  const teal = '#8df4e8',
    ice = '#c5ebff',
    gold = '#ffd995'
  c.save()
  c.shadowColor = '#000c'
  c.shadowBlur = 3
  c.lineWidth = 1.2
  if (disc.every((q) => !q.back)) {
    c.beginPath()
    for (const q of disc) c.lineTo(q.x, q.y)
    c.closePath()
    c.fillStyle = '#46c7be10'
    c.strokeStyle = '#77ecd3ad'
    c.setLineDash([4, 4])
    c.fill()
    c.stroke()
    c.setLineDash([])
  }
  if (rim && !center.back) {
    line(center,a,'#95c6edbd',[2,3])
    tick(center, 3, ice)
  }
  line(a, edge, teal)
  line(edge, b, '#e9c18dbc', [5, 3])
  if (dist > 149)
    for (const { p, i } of ticks) tick(p, i % 3 ? 2.6 : 5, i < jumpRange ? teal : '#f6d29cbf')
  tick(edge, 7, teal)
  c.beginPath()
  c.arc(a.x, a.y, 5, 0, 2 * Math.PI)
  c.strokeStyle = ice
  c.stroke()
  c.beginPath()
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      c.moveTo(b.x + 6 * x, b.y + 12 * y)
      c.lineTo(b.x + 12 * x, b.y + 12 * y)
      c.lineTo(b.x + 12 * x, b.y + 6 * y)
    }
  c.strokeStyle = gold
  c.stroke()
  c.font = '500 11px system-ui,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function note(at, label, color) {
    const width = c.measureText(label).width
    c.fillStyle = '#081420db'
    c.fillRect(at.x - width * 0.5 - 6, at.y - 9, width + 12, 18)
    c.fillStyle = color
    c.fillText(label, at.x, at.y + 0.5)
  }
  const side = dx >= 0 ? 1 : -1
  const off = Math.abs(ny) > 0.72 ? 18 : 48
  note(step(mid, off * side), (dist > 290 ? (rim ? '距门缘　' : '距门心　') : '') + r.toFixed(2) + ' km', gold)
  if (dist > 153)
    note(
      step(edge, -off * side),
      (dist > 280 ? (rim ? '通行范围　' : '通行半径　') : '') + jumpRange.toFixed(1) + ' km',
      teal,
    )
  c.restore()
}
