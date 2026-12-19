// Parallel projection of the live local grid. Distances are Euclidean,
// including the vertical component. No distant contacts are snapped to a
// common radius. Expand the scale instead, even for an off-plane ship.
import { altitude, range3 } from './spatial.js'
import { coursePlane } from './coursehalo.js'
import { normalFor } from './wingpace.js'
import { jumpRange } from './fastest.js'
import { flightDistance } from './course.js'
import { color } from './icons.js'
import { light, disc, line, label } from './skycontrol.js'
const k = 0.49,
  height = Math.sqrt(1 - k * k),
  radius = 184,
  tau = Math.PI * 2
const ice = '#80deee',
  gold = '#ffcd85'
const levels = [30, 45, 60, 90, 120, 150, 180, 240, 300]
export function localProjection(s, me = s.me, prior = 0) {
  const contacts = []
  const proposal = s.commandRose?.preview()
  let focus,
    hub,
    need = 0
  for (const e of s.entities) {
    if (e.id === s.id || e.docked || e.action === 'cross' || s.self?.action === 'cross') continue
    const dx = e.x - me.x,
      dy = e.y - me.y,
      dz = altitude(e, me)
    const range = range3(e, me)
    const service = e.kind === 'gate' ? jumpRange : e.kind === 'station' ? 1 : 0
    const ref = proposal ? e.id === proposal.id : e.id === s.selected || e.id === s.self?.target
    const point = { e, range, dx, dy, dz, service, ref }
    if (service && (!hub || range < hub.range)) hub = point
    if (ref && (!focus || e.id === s.selected)) focus = point
    const floor = dy * k,
      elevated = floor - dz * height
    need = Math.max(need, range+(e.rimM||0)/1000, Math.abs(elevated) / k)
    if (proposal && ref && (proposal.op === 'orbit' || proposal.op === 'hold')) {
      const form = coursePlane(me, e, proposal.km, normalFor({ self: s.self, me }, e, proposal.km))
      const offset = (p) => ((p.y - e.y) * k - altitude(p, e) * height)
      const half = Math.hypot(offset(form.at(0)), offset(form.at(Math.PI / 2)))
      need = Math.max(need, Math.abs(dx) + form.radius, (Math.abs(elevated) + half) / k)
    }
    contacts.push(point)
  }
  // Put a dead band on the downward change, so small corrections in
  // the received positions cannot alternate between adjacent scales.
  const requested = levels.find((r) => r >= need) || 30 * Math.ceil(need / 30)
  const extent =
    prior > requested && prior <= requested * 1.5 && need > requested * 0.91 ? prior : requested
  const px = radius / extent
  for (const p of contacts) {
    p.x = p.dx * px
    p.base = p.dy * k * px
    p.y = p.base - height * p.dz * px
  }
  return { contacts, focus: focus || hub, extent, px, k, radius }
}
function ring(c, x, y, r, tint, n = 1.5) {
  c.beginPath()
  c.ellipse(x, y, r, k * r, 0, 0, tau)
  c.lineWidth = n
  c.strokeStyle = tint
  c.stroke()
}
function ticks(c) {
  c.save()
  c.scale(1, k)
  const halo = c.createRadialGradient(0, 0, 5, 0, 0, 220)
  halo.addColorStop(0, '#0c263a90')
  halo.addColorStop(0.81, '#0514229c')
  halo.addColorStop(1, '#03122400')
  disc(c, 0, 0, 220, halo)
  c.restore()
  for (let i = 1; i <= 3; i++) ring(c, 0, 0, (radius * i) / 3, i === 3 ? '#85c5dd83' : '#72b4ce5e')
  c.save()
  c.setLineDash([4, 7])
  for (let j = 0; j < 4; j++) {
    const a = (Math.PI * j) / 4,
      x = Math.cos(a) * radius,
      y = Math.sin(a) * radius * k
    line(c, -x, -y, x, y, '#85c9f773', 1.1)
  }
  c.restore()
  for (let i = 0; i < 72; i++) {
    const a = (i * tau) / 72,
      n = i % 9 === 0 ? 14 : 5,
      co = Math.cos(a),
      si = k * Math.sin(a)
    line(
      c,
      co * radius,
      si * radius,
      co * (radius + n),
      si * (radius + n),
      i % 9 === 0 ? '#8fcae4' : '#7397b279',
      2,
    )
  }
}
function blip(c, p, active, px) {
  const { e, x, y, base, service } = p
  const shade = color[e.kind] || ice
  if (Math.abs(y - base) > 1) {
    disc(c, x, base, 3, '#a1dff788')
    line(c, x, base, x, y, shade + 'bd', active ? 2 : 1.4)
  }
  if (service) {
    // A sphere remains circular under orthographic projection. The
    // equator is only a depth cue, never the docking computation.
    const r = (service+(e.rimM||0)/1000) * px
    disc(c, x, y, r, shade + '23')
    disc(c, x, y, r, shade + '9b', 1.4)
    if (r > 8) ring(c, x, y, r, shade + '91', 1)
  }
  if (active || p.ref) {
    c.save()
    c.setLineDash([6, 6])
    line(c, 0, 0, x, y, shade + 'ee', 1.7)
    c.restore()
    light(c, x, y, 24, shade, 0.68)
    const r = Math.max(13, (service+(e.rimM||0)/1000) * px + 4)
    c.strokeStyle = '#beeaffd5'
    c.lineWidth = 1.9
    for (let i = 0; i < 4; i++) {
      const t = (i * tau) / 4
      c.beginPath()
      c.arc(x, y, r, t - 0.41, t + 0.41)
      c.stroke()
    }
  }
  c.save()
  c.translate(x, y)
  c.fillStyle = shade
  if (e.kind === 'pirate' || e.kind === 'raider') {
    c.beginPath()
    c.moveTo(0, 8)
    c.lineTo(-7, -6)
    c.lineTo(7, -6)
    c.closePath()
    c.fill()
  } else if (e.kind === 'station') {
    c.rotate(Math.PI / 4)
    c.fillRect(-6, -6, 12, 12)
  } else if (e.kind === 'gate') {
    disc(c, 0, 0, 7, '#050c19')
    disc(c, 0, 0, 7, shade, 3)
  } else disc(c, 0, 0, active ? 6 : 4.5, shade)
  c.restore()
}
function readout(c, plan) {
  const { focus: p, extent } = plan
  const service = p?.service
  const z = p?.dz
  const showZ = service && Math.abs(z) > 0.03
  label(
    c,
    showZ ? (z > 0 ? '↑ ' : '↓ ') + flightDistance(Math.abs(z)) : 'N',
    0,
    -117,
    '#abcbdc',
    showZ ? 21 : 19,
    600,
    'center',
  )
  const name = !p
    ? '本地航区'
    : p.e.kind === 'gate'
      ? '距星门'
      : p.e.kind === 'station'
        ? '距引航标'
        : '距目标'
  label(c, name, -220, -118, ice, 24, 550)
  if (p) label(c, flightDistance(p.range), 220, -118, '#f0fbff', 25, 600, 'right')
  const status = service
    ? (p.e.kind === 'gate' ? '过门 ' : '停靠 ') + service + ' km'
    : p?.dz
      ? (p.dz > 0 ? '上方 ' : '下方 ') + flightDistance(Math.abs(p.dz))
      : '本地'
  label(c, '外圈 ' + extent + ' km', -220, 119, '#b0ceda', 23, 500)
  label(
    c,
    status,
    220,
    119,
    service ? (p.range <= service ? '#84f6bd' : gold) : ice,
    23,
    500,
    'right',
  )
}
function proposed(c, s, plan, preview) {
  const point = plan.focus
  if (!preview || !point || !s.me || point.e.id !== preview.id) return
  const plane = coursePlane(s.me, point.e, preview.km, normalFor(s, point.e, preview.km))
  const position = (p) => [
    (p.x - s.me.x) * plan.px,
    ((p.y - s.me.y) * k - altitude(p, s.me) * height) * plan.px,
  ]
  const orbit = preview.op === 'orbit', ink = orbit ? '#9bfbed' : gold
  const [x, y] = position(orbit ? plane.at(0) : plane.stop)
  c.save()
  c.beginPath()
  c.rect(-234, -98, 468, 196)
  c.clip()
  c.setLineDash([6, 5])
  line(c, point.x, point.y, x, y, ink, 2.5)
  if (orbit || preview.op === 'hold') {
    if (orbit) c.setLineDash([])
    c.beginPath()
    for (let i = 0; i <= 80; i++) {
      const at = position(plane.at(tau * i / 80))
      if (!i) c.moveTo(...at)
      else c.lineTo(...at)
    }
    c.strokeStyle = ink
    c.lineWidth = 2.4
    c.stroke()
  }
  c.setLineDash([])
  disc(c, x, y, 7, ink, 2.3)
  c.restore()
}
export function localDial(c) {
  const canvas = c.canvas
  let key,
    scale = 0
  return (s, me, timing, paintLine) => {
    const grid = s.scene?.sector
    if (!grid) return
    const id = grid.id + '/' + (grid.orbit || 0)
    const plan = localProjection(s, s.me || me, key === id ? scale : 0)
    key = id
    scale = plan.extent
    c.save()
    c.clearRect(0, 0, 480, 300)
    c.translate(240, 150)
    ticks(c)
    if (timing) paintLine(c, timing, s.me || me, plan.px, radius, k, true)
    for (const p of plan.contacts) if (p !== plan.focus) blip(c, p, false, plan.px)
    if (plan.focus) blip(c, plan.focus, true, plan.px)
    const preview = s.commandRose?.preview()
    proposed(c, s, plan, preview)
    const label = preview && preview.op + ':' + preview.km
    if (canvas.dataset.proposed !== label) {
      if (label) canvas.dataset.proposed = label
      else delete canvas.dataset.proposed
    }
    c.beginPath()
    c.moveTo(0, -13)
    c.lineTo(9, 9)
    c.lineTo(0, 5)
    c.lineTo(-9, 9)
    c.closePath()
    c.lineWidth = 3
    c.strokeStyle = '#05212d'
    c.stroke()
    c.fillStyle = '#ceffff'
    c.fill()
    readout(c, plan)
    c.restore()
    canvas.dataset.range = plan.extent
    canvas.dataset.contact = plan.focus?.e.id || ''
    canvas.dataset.localKm = plan.focus?.range ?? ''
  }
}
