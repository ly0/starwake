// Gate-centred, east/north/up in km. The normal view looks back
// towards the gate from the traffic lane, with north in the grid
// plane and positive altitude up. It never invents an unobserved ship.
import { range3, altitude } from './spatial.js'
import { isLaunch, vesselID, shipLength } from './vessels.js'
import { reception } from './fastest.js'

export function gatePlacements(s, gate) {
  const items = []
  const bearing = Math.atan2(-gate.x, gate.y)
  const ax = Math.cos(bearing),
    ay = Math.sin(bearing)
  let dx = 0,
    dy = 0,
    lo = Infinity,
    hi = -Infinity
  for (const e of s.entities) {
    if (e.kind !== 'player' && !isLaunch(e)) continue
    if (e.action === 'cross' || e.docked) continue
    const radius = range3(e, gate)
    // Server locations are rounded on all three axes to ten metres.
    if (Math.abs(radius - reception) > 0.015) continue
    const x = e.x - gate.x,
      y = e.y - gate.y,
      z = altitude(e, gate)
    const side = ax * x + ay * y,
      depth = ay * x - ax * y
    const hull = shipLength(vesselID(e), s.catalog) / 1000
    items.push({
      e,
      x,
      y,
      z,
      hull,
      side,
      depth,
      radius,
      nearest: Infinity,
      nearby: null,
      ticks: s.scene?.reception?.[e.id] || 0,
    })
    dx = Math.max(dx, Math.abs(side))
    dy = Math.max(dy, Math.abs(z))
    hi = Math.max(hi, z)
    lo = Math.min(lo, z)
  }
  items.sort((a, b) => (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0))
  let min = Infinity
  for (let i = 0; i < items.length; i++) {
    const a = items[i]
    for (let j = 0; j < i; j++) {
      const b = items[j]
      const d = range3(a.e, b.e)
      if (d < a.nearest) {
        a.nearest = d
        a.nearby = b.e.id
      }
      if (d < b.nearest) {
        b.nearest = d
        b.nearby = a.e.id
      }
      min = Math.min(min, d)
    }
  }
  const scale = Math.min(48, 99 / (dx + 0.12), 52 / (dy + 0.12))
  return { items, bearing, gate, lo, hi, min, scale }
}

// Camera coordinates use (east, up, -north). Bound every full hull
// against all four sides of the clear viewport, including perspective
// on the curved receiving surface. Fit is recomputed after a resize.
export function receiverLens(field, screen, angle, focus, mouth = 0) {
  const c = Math.cos(angle.yaw),
    s = Math.sin(angle.yaw)
  const ct = Math.cos(angle.pitch),
    st = Math.sin(angle.pitch)
  const { left, right, top, bottom, focal } = screen
  const kx = Math.max(1, right - left) / (2 * focal),
    ky = Math.max(1, bottom - top) / (2 * focal)
  let lo = Infinity,
    hi = -Infinity,
    down = Infinity,
    up = -Infinity,
    front = Infinity,
    back = -Infinity
  const subject = focus && field.items.find((a) => a.e.id === focus)
  const list = subject ? [subject] : field.items
  if (subject && mouth) list.push({ x: 0, y: 0, z: 0, radiusBound: mouth })
  const basis = []
  for (const p of list) {
    const { x, y, z, hull } = p
    // half-diagonal including lateral drives and idle vertical sway
    const r = p.radiusBound || 0.71 * hull + 0.038
    const a = x * c - y * s,
      north = x * s + y * c
    const b = north * st + z * ct,
      d = north * ct - z * st
    lo = Math.min(lo, a - r)
    hi = Math.max(hi, a + r)
    down = Math.min(down, b - r)
    up = Math.max(up, b + r)
    front = Math.min(front, d)
    back = Math.max(back, d)
    basis.push({ a, b, d, r })
  }
  const gate = field.gate
  let x = gate.x,
    y = gate.z || 0,
    z = -gate.y
  let range = 13
  if (list.length) {
    const ac = (lo + hi) * 0.5,
      bc = (down + up) * 0.5,
      dc = (front + back) * 0.5
    const n = bc * st + dc * ct
    x += ac * c + n * s
    z += ac * s - n * c
    y += bc * ct - dc * st
    range = list.length > 1 || subject ? 0.56 : Math.min(6, 2.95 / Math.min(kx, ky))
    const rx = Math.hypot(1, kx),
      ry = Math.hypot(1, ky)
    for (const p of basis) {
      range = Math.max(
        range,
        dc -
          p.d +
          Math.max((Math.abs(p.a - ac) + rx * p.r) / kx, (Math.abs(p.b - bc) + ry * p.r) / ky),
      )
    }
    range *= 1.07
  } else {
    // Waiting for a ship. Keep the entire gate and leave its approach clear.
    range = Math.max(7.8, 3.6 / Math.min(kx, ky))
  }
  return { x, y, z, range, ox: (left + right) / 2, oy: (top + bottom) / 2, n: list.length }
}

// Find the widest usable area even if the chart is on the left in
// landscape or above the ships with collapsed chat at bottom left.
// Every candidate ends at an actual visible panel edge.
export function receivingWindow(w, h, blocks) {
  const margin = Math.max(5, Math.min(18, Math.round(h * 0.013)))
  const areas = blocks.filter(
    (b) =>
      b && b.width > 1 && b.height > 1 && b.right > 0 && b.left < w && b.bottom > 0 && b.top < h,
  )
  const xs = [0, w, ...areas.flatMap((b) => [b.left, b.right]).filter((x) => x > 0 && x < w)]
  const rows = areas.slice().sort((a, b) => a.top - b.top)
  let best = 0,
    view = null
  function consider(left, right, top, bottom) {
    const width = right - left - 2 * margin,
      height = bottom - top - 2 * margin
    if (width < 20 || height < 20) return
    const merit = Math.min(width, height * 1.15) + Math.sqrt(width * height) * 0.07
    if (merit <= best) return
    view = {
      left: left + margin,
      right: right - margin,
      top: top + margin,
      bottom: bottom - margin,
    }
    best = merit
  }
  for (const left of xs)
    for (const right of xs) {
      if (right - left < 20 + 2 * margin) continue
      let top = 0
      for (const q of rows) {
        if (q.right <= left || q.left >= right) continue
        consider(left, right, top, q.top)
        top = Math.max(top, q.bottom)
      }
      consider(left, right, top, h)
    }
  return view || { left: w * 0.08, right: w * 0.92, top: h * 0.16, bottom: h * 0.8 }
}
