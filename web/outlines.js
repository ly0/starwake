// Orthographic, original assets rendered by tools/ship/projections.mjs.
// Project the shared art transform instead of stretching identity marks.
import { gatePlate } from './gateplate.js'
import { linkAxis } from './gateaxis.js'
import { modelOffset, installedYaw, objectScale, plateWidth } from './proportions.js'
import { vesselID, shipLength } from './vessels.js'
import { portDesign } from './dockplans.js'
import { stars, gateType } from './galaxy.js'
import { light, line } from './skycontrol.js'
const files = new Map()
function load(key, ready) {
  if (files.has(key)) {
    const img = files.get(key)
    if (ready && !img.complete) img.addEventListener('load', ready, { once: true })
    return img
  }
  const img = new Image()
  if (ready) img.addEventListener('load', ready, { once: true })
  files.set(key, img)
  img.src = 'media/plan/' + key + '.webp'
  return img
}
export function footprint(e, system, way, catalog) {
  const model = vesselID(e)
  if (model >= 0) {
    const km = shipLength(model, catalog) / 1000
    return {
      key: 'ship' + model,
      wide: (km * plateWidth('ship', model)) / 10,
      km,
      x: 0,
      y: 0,
      ship: true,
    }
  }
  const kind =
    e.kind === 'gate' ? 'gate' : e.kind === 'station' ? 'port' : e.kind === 'landmark' ? 'site' : ''
  if (!kind) return null
  const index =
    kind === 'gate'
      ? gateType(stars[system], stars[e.variant - 1])
      : kind === 'port'
        ? portDesign(stars[system], way, e.variant || 0)
        : e.variant || 0
  const [x, , y] = modelOffset(e, index)
  const size = objectScale(e, index)
  const km = 2 * size
  return {
    key: kind + index,
    wide: size * plateWidth(kind, index),
    km,
    x,
    y,
    yaw: kind === 'gate' ? linkAxis(system, way).planRotation : -installedYaw(e, system, way),
  }
}
export function diagramScale(p, system, way, catalog, w, h) {
  const geometry = footprint(p.e, system, way, catalog)
  const compact = w < 520 || h < 440
  const target = geometry ? Math.max(geometry.wide * (geometry.ship ? 1.5 : 1.04), 0.46) : 3
  const span = Math.min(w - (compact ? 78 : 100), h - (compact ? 120 : 160))
  const k = Math.max(11, Math.min(980, span / target))
  const x = p.x + (geometry?.x ?? 0) * 0.76 + (compact ? 16 : 6) / k
  const y = p.y + (geometry?.y ?? 0) * 0.76
  return { x, y, k }
}
export function outline(c, p, system, way, catalog, k, w, h, course, ready) {
  const g = footprint(p.e, system, way, catalog)
  if (!g || p.e.docked) return null
  const span = g.wide * k
  if (span < 6) return null
  const x = p.u + g.x * k,
    y = p.v + g.y * k
  const radius = span * 0.71
  if (x + radius < -50 || x - radius > w + 50 || y + radius < -50 || y - radius > h + 50)
    return null
  const gate = p.e.kind === 'gate'
  const img = gate ? gatePlate(linkAxis(system, way)) : load(g.key, ready)
  if (!gate && (!img.complete || !img.naturalWidth)) return null
  const yaw = gate ? 0 : (g.yaw ?? course ?? -Math.PI * 0.12)
  c.save()
  c.translate(x, y)
  c.rotate(yaw)
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  if (!g.ship && span > 48 && span < 1150) light(c, 0, 0, span * 0.7, '#38788d', 0.29)
  if (g.ship && course != null && span > 16) {
    const colour = p.me ? '#8eceff' : p.ink
    const back = -g.km * k * 0.44
    const length = Math.max(24, span * 0.6)
    const jet = c.createLinearGradient(back, 0, back - length, 0)
    jet.addColorStop(0, colour + 'e1')
    jet.addColorStop(1, colour + '00')
    c.fillStyle = jet
    c.beginPath()
    c.moveTo(back, -span * 0.044)
    c.lineTo(back - length, 0)
    c.lineTo(back, span * 0.044)
    c.closePath()
    c.fill()
    light(c, back, 0, Math.min(span * 0.22, 29), colour, 0.62)
  }
  c.drawImage(img, -span / 2, -span / 2, span, span)
  c.restore()
  if (!g.ship && span > 84 && (g.x || g.y)) line(c, x, y, p.u, p.v, '#a9dbeb80', 0.87)
  return { x, y, span, length: g.km * k, ship: g.ship, key: g.key }
}
