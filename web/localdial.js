import { altitude, rim } from './spatial.js'
import { coursePlane } from './coursehalo.js'
import { normalFor } from './wingpace.js'
import { light, disc, line } from './skycontrol.js'
import {
  localProjection,
  positionContacts,
  projected,
  scopeZoom,
  radius,
  tilt as k,
  outsideBearing,
  scopeIdentity,
} from './scopeframe.js'
import { scopePanel, scopeColor } from './scopepanel.js'
import { ownMark } from './gridnorth.js'

export { localProjection } from './scopeframe.js'
const tau = Math.PI * 2
const gold = '#ffcd85'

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
function bearingCue(c, p) {
  const a = outsideBearing(p)
  if (a === undefined) return
  const x = Math.cos(a),
    y = Math.sin(a) * k
  c.save()
  c.translate(x * (radius + 13), y * (radius + 13))
  c.rotate(Math.atan2(y, x))
  c.beginPath()
  c.moveTo(11, 0)
  c.lineTo(-6, -9)
  c.lineTo(-3, 0)
  c.lineTo(-6, 9)
  c.closePath()
  c.strokeStyle = '#031423'
  c.lineWidth = 3
  c.stroke()
  c.fillStyle = p.pressure ? '#ff816b' : '#a6eff9'
  c.fill()
  c.restore()
}
function blip(c, p, active, px, own, mark) {
  const { e, x, y, base, service } = p
  const shade = scopeColor(p)
  if (Math.abs(y - base) > 1) {
    disc(c, x, base, 3, '#a1dff788')
    line(c, x, base, x, y, shade + 'bd', active ? 2 : 1.4)
  }
  if (service) {
    // A sphere remains circular under orthographic projection. The
    // equator is only a depth cue, never the docking computation.
    const r = (service + rim(e) + own) * px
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
    const r = service ? Math.max(13, (service + rim(e) + own) * px + 4) : 14
    c.strokeStyle = '#beeaffd5'
    c.lineWidth = 1.9
    for (let i = 0; i < 4; i++) {
      const t = (i * tau) / 4
      c.beginPath()
      c.arc(x, y, r, t - 0.41, t + 0.41)
      c.stroke()
    }
  }
  if (mark) {
    if (mark.offset) {
      line(c, x, y, mark.x, mark.y, shade + 'bf', 1.9)
      disc(c, x, y, 4, shade)
    }
    return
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
function proposed(c, s, plan, preview) {
  const point = plan.focus
  if (!preview || !point || !s.me || point.e.id !== preview.id) return
  const plane = coursePlane(s.me, point.e, preview.km, normalFor(s, point.e, preview.km))
  const position = (p) => [
    (p.x - s.me.x) * plan.px,
    projected(p.x - s.me.x, p.y - s.me.y, altitude(p, s.me)).elevated * plan.px,
  ]
  const orbit = preview.op === 'orbit',
    ink = orbit ? '#9bfbed' : gold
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
      const at = position(plane.at((tau * i) / 80))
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
  const ui = scopePanel(canvas)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let key,
    zoom,
    last = -Infinity,
    mode
  function clear() {
    if (key === undefined) return
    key = undefined
    last = -Infinity
    ui.clear()
    for (const name of ['range', 'contact', 'localKm', 'proposed', 'outside', 'rangeMode'])
      delete canvas.dataset[name]
  }
  function draw(s, me, points, now, timing, paintLine) {
    const id = scopeIdentity(s)
    if (!id) return clear()
    if (key !== id) {
      clear()
      key = id
      zoom = scopeZoom()
    }
    if (now - last < (s.saver ? 125 : ui.large() || zoom.moving() ? 32 : 64) && !ui.dirty()) return
    last = now
    const next = ui.mode()
    const plan = localProjection(s, me, mode === next ? zoom.goal() : 0, next, points)
    mode = next
    const goal = plan.extent
    const shown = zoom.step(goal, now, s.saver || reduce.matches || !!plan.proposal)
    if (shown !== goal) positionContacts(plan, shown)
    const markers = ui.display(s, plan, goal, id)
    const highlight = plan.reading || plan.focus
    const own = rim(s.me)
    const paint = (p) => {
      if (p.outside) bearingCue(c, p)
      else blip(c, p, p === highlight, plan.px, own, markers.get(p.e.id))
    }
    c.save()
    c.clearRect(0, 0, 480, 300)
    c.translate(240, 150)
    ticks(c)
    if (timing) paintLine(c, timing, me, plan.px, radius, k, true)
    for (const p of plan.contacts) if (p !== highlight) paint(p)
    if (highlight) paint(highlight)
    proposed(c, s, plan, plan.proposal)
    ownMark(c, s.me.face, k, false, ui.large() ? 0.73 : 1.03)
    c.restore()
    const preview = plan.proposal
    if (preview) canvas.dataset.proposed = preview.op + ':' + preview.km
    else delete canvas.dataset.proposed
    canvas.dataset.range = shown
    canvas.dataset.rangeMode = typeof mode === 'number' ? 'fixed' : mode
    canvas.dataset.outside = plan.outside
    canvas.dataset.contact = plan.focus?.e.id || ''
    canvas.dataset.localKm = plan.focus?.range ?? ''
  }
  return { draw, clear }
}
