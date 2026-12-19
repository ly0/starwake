// Near-field positions only. The camera uses east, up, south (km).
// We never place a remote waypoint at a clamped local distance.
import { jumpRange } from './fastest.js'
import { modelOffset } from './proportions.js'
import { shipLength, vesselID, isLaunch } from './vessels.js'
import { liftOf } from './spatial.js'

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const localXYZ = (e) => [e.x, liftOf(e), -e.y]
export const wingContact = (e) => e.kind === 'player' || isLaunch(e)
export function visibleCraft(e) {
  return !e.docked && e.action !== 'cross' && vesselID(e) >= 0
}
export function craft(e, plot, catalog) {
  const length = shipLength(vesselID(e), catalog) / 1000
  return { id: e.id, e, p: localXYZ(plot), length, r: length * 0.71 + 0.038, wing: wingContact(e) }
}
export function quayHull(hub, site) {
  const p = localXYZ(hub),
    offset = modelOffset(hub, site.style)
  const center = p.map((v, i) => v + offset[i])
  const points = site.points.map(([east, south, up]) => ({
    p: [center[0] + east, center[1] + up, center[2] + south],
    r: 0.008,
  }))
  return {
    e: hub,
    id: hub.id,
    p,
    center,
    points,
    site,
    span: site.span,
    r: site.gate ? jumpRange+(hub.rimM||0)/1000 : 1,
    gate: site.gate,
  }
}
export function closest(list, chosen) {
  let found = null,
    d = Infinity
  for (const row of list) {
    if (row.id === chosen.id) continue
    const r = Math.hypot(
      row.e.x - chosen.e.x,
      row.e.y - chosen.e.y,
      liftOf(row.e) - liftOf(chosen.e),
    )
    if (r < d || (r === d && row.id < found?.id)) {
      found = row
      d = r
    }
  }
  return found
}

// Constrain both extents of every projected sphere. Camera retreat is
// the maximum of the three independent linear constraints. Installation
// points are already rotated and placed in the same frame as the scene.
export function frameQuay(items, box, yaw, pitch, zoom = 1) {
  const { w, h, left, right, top, bottom } = box
  const fov = Math.min(58, Math.max(29, 38 + Math.max(0, h / w - 1) * 14))
  const focal = h / (2 * Math.tan((fov * Math.PI) / 360))
  const kx = (right - left) / 2 / focal,
    ky = (bottom - top) / 2 / focal
  const mx = Math.hypot(kx, 1),
    my = Math.hypot(ky, 1)
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch)
  const X = [c, 0, -s],
    Y = [-u * s, v, -u * c],
    Z = [v * s, u, v * c]
  let west = Infinity,
    east = -Infinity,
    up = -Infinity,
    down = Infinity,
    front = -Infinity,
    back = Infinity
  for (const { p, r } of items) {
    const x = dot(X, p),
      y = dot(Y, p),
      z = dot(Z, p)
    west = Math.min(west, x - z * kx - r * mx)
    east = Math.max(east, x + z * kx + r * mx)
    down = Math.min(down, y - z * ky - r * my)
    up = Math.max(up, y + z * ky + r * my)
    front = Math.max(front, z + r)
    back = Math.min(back, z - r)
  }
  const depth = Math.max(front + 0.035, (east - west) / (2 * kx), (up - down) / (2 * ky))
  const cx = (east + west) * 0.5,
    cy = (up + down) * 0.5,
    mid = (front + back) * 0.5
  const eyeDepth = Math.max(front + 0.023, mid + (depth - mid) / zoom)
  const eye = X.map((x, i) => x * cx + Y[i] * cy + Z[i] * eyeDepth)
  const aim = eye.map((v, i) => v - Z[i])
  const ox = (left + right) * 0.5,
    oy = (top + bottom) * 0.5
  function project(p) {
    const z = eyeDepth - dot(p, Z)
    const k = focal / Math.max(0.0001, z)
    return { x: ox + (dot(X, p) - cx) * k, y: oy - (dot(Y, p) - cy) * k, z, k }
  }
  return { X, Y, Z, aim, eye, fov, ox, oy, w, h, project, focal }
}

export function quaySubjects(mode, hub, ships, chosen, peer) {
  const pair = mode === 'gap' && peer
  const contacts = pair ? [chosen, peer] : mode === 'range' ? [chosen] : ships
  const facility = mode === 'range' || mode === 'all'
  const bounds = facility ? [...contacts, hub, ...hub.points] : contacts
  return { bounds, contacts, facility }
}

// Score only when a framing is requested, not as traffic drifts. Prefer
// a broadside chord, separate silhouettes and leave the nearest hull in
// front of the dock. All ships still occupy their real positions.
// A ship outside the requested pair can still pass between it and the
// camera. Compare in world space, on the ray to each subject, so that
// a very near or partly behind-camera occluder cannot divide by zero.
function blocked(eye, subject, objects) {
  const p = subject.p
  const x = p[0] - eye[0],
    y = p[1] - eye[1],
    z = p[2] - eye[2]
  const d2 = x * x + y * y + z * z
  if (d2 < 1e-9) return 0
  let risk = 0
  for (const q of objects) {
    if (q.id === subject.id) continue
    const a = q.p[0] - eye[0],
      b = q.p[1] - eye[1],
      c = q.p[2] - eye[2]
    const t = (x * a + y * b + z * c) / d2
    if (t >= 1 || t < 0) continue
    const r = q.r + subject.r * t
    const h = (a - t * x) ** 2 + (b - t * y) ** 2 + (c - t * z) ** 2
    if (h < r * r) risk = Math.max(risk, 1 - h / (r * r))
  }
  return risk
}
export function openingAngle(group, box, hub, chosen, peer, mode, scene = group.contacts) {
  const aim = mode === 'gap' && peer ? peer.p : hub.p
  let focus = chosen.p
  if (mode === 'all' || mode === 'ships') {
    focus = [0, 0, 0]
    for (const q of group.contacts)
      for (let j = 0; j < 3; j++) focus[j] += q.p[j] / group.contacts.length
  }
  const [x, y, z] = subtract(focus, aim)
  const initial = Math.atan2(x, z)
  let best = -Infinity,
    view
  const wide = box.right - box.left > box.bottom - box.top
  const pair = mode === 'gap' || mode === 'range'
  const n = group.contacts.length
  const angles = pair
    ? [1.45, -1.45, 1.16, -1.16, 0.82, -0.82, 0.34, -0.34]
    : [0.69, -0.69, 0.31, -0.31, 1.08, -1.08, 0, 1.36, -1.36]
  for (const turn of angles) {
    const yaw = initial + turn
    for (const tilt of [0.175, -0.24, 0.52, -0.53, 0.89, -0.92, 1.32]) {
      const pitch = tilt + Math.max(-0.09, Math.min(0.09, (y / (Math.hypot(x, z) + 1)) * 0.05))
      const v = frameQuay(group.bounds, box, yaw, pitch)
      const a = v.project(chosen.p),
        b = v.project(aim),
        c = v.project(hub.center)
      const width = box.right - box.left,
        height = box.bottom - box.top
      const span2 = Math.hypot((a.x - b.x) / width, (a.y - b.y) / height)
      const straight = wide ? Math.abs(a.x - b.x) / width : Math.abs(a.y - b.y) / height
      const onFront = a.z < c.z ? 1 : 0
      let score = -0.36 * Math.abs(tilt - 0.17) - 0.16 * Math.abs(turn)
      if (pair) {
        score += span2 * 4 + straight * 2 + 0.24 * onFront
        const separation = span(aim, chosen.p)
        if (separation > 0.01) score -= Math.abs(a.z - b.z) / separation
      } else {
        score += Math.log(a.k) * 0.52 + onFront * 0.16
        if (mode === 'all') {
          const middle = v.project(focus)
          const dist = Math.hypot((middle.x - c.x) / width, (middle.y - c.y) / height)
          let l = Infinity,
            r = -Infinity,
            t = Infinity,
            bottom = -Infinity
          for (const item of hub.points) {
            const q = v.project(item.p)
            l = Math.min(l, q.x)
            r = Math.max(r, q.x)
            t = Math.min(t, q.y)
            bottom = Math.max(bottom, q.y)
          }
          const ink = Math.sqrt(((r - l) * (bottom - t)) / (width * height))
          score += Math.min(1.35, dist * 2.2) + Math.min(1.25, ink * 3.9)
        }
      }
      score -= 9 * blocked(v.eye, chosen, scene)
      if (mode === 'gap' && peer) score -= 9 * blocked(v.eye, peer, scene)
      if (mode === 'range') score -= 4 * blocked(v.eye, { p: hub.p, r: 0.07, id: hub.id }, scene)
      const pixels = group.contacts.map((q) => ({ ...v.project(q.p), r: q.r, id: q.id }))
      let loss = 0,
        worst = 0
      for (let i = 0; i < n; i++) {
        const p = pixels[i]
        if (c.z > 0 && p.z > c.z && Math.hypot(p.x - c.x, p.y - c.y) < hub.span * 0.45 * c.k)
          loss += p.id === chosen.id ? 3.2 : 1
        for (let j = 0; j < i; j++) {
          const q = pixels[j],
            dx = p.x - q.x,
            dy = p.y - q.y
          const min = Math.max(15, p.r * p.k + q.r * q.k + 7)
          if (Math.abs(dx) > min || Math.abs(dy) > min) continue
          const overlap = 1 - (dx * dx + dy * dy) / (min * min)
          if (overlap > 0) {
            loss += overlap
            worst = Math.max(worst, overlap * (p.id === chosen.id || q.id === chosen.id ? 2 : 1))
          }
        }
      }
      score -= (loss * 4) / Math.max(1, n) + worst * 1.2
      if (score > best) {
        best = score
        view = { yaw, pitch }
      }
    }
  }
  return view
}
