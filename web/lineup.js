// The player's position is the floating origin. Reported locations in
// the departure cell are launch coordinates, never current flight fixes.
import { alongArc, pilotTrack } from './endpoints.js'
import { localBounds } from './localorbit.js'
import { windowOf } from './apertureview.js'
import { wingFrame } from './wingframe.js'
import { shipLength, isLaunch, vesselID } from './vessels.js'
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const norm = (p) => Math.hypot(...p)
const sectorAxes = ([east, south, up]) => [east, up, south]
export function wingPaths(s, path) {
  const all = []
  for (const { pilot } of s.self.wing.seats) {
    const e = s.scene.entities.find(
      (u) =>
        u.id === pilot &&
        (u.kind === 'player' || isLaunch(u)) &&
        u.action === 'cross' &&
        u.target === s.self.target,
    )
    if (!e) continue
    const track =
      pilot === s.id
        ? path
        : pilotTrack(
            {
              scene: s.scene,
              id: pilot,
              me: e,
              self: s.self,
              catalog: s.catalog,
              features: s.features,
            },
            path.from,
            path.to,
          )
    if (!track) continue
    const length = shipLength(vesselID(e), s.catalog) / 1000
    all.push({ id: pilot, me: pilot === s.id, e, track, length })
  }
  return all
}

export function lineupAt(all, path, fraction) {
  const own = alongArc(path, fraction).offset
  return all.map((q) => ({
    ...q,
    rel: q.me ? [0, 0, 0] : sectorAxes(sub(alongArc(q.track, fraction).offset, own)),
  }))
}

export function wingBounds(w, h, cinema, caption) {
  if (!cinema) return localBounds(w, h, false)
  const { l, r, top, bottom } = windowOf(w, h, caption)
  return { left: l, right: r, top, bottom }
}

// Choose one broadside for the middle of the voyage. Evaluate the
// spacing in projection through the flight, not just on the final pad.
// At wide angles it is easy for a big hull to hide a lighter one.
export function bearingFor(all, path) {
  const frames = [0.03, 0.29, 0.56, 0.96].map((t) => lineupAt(all, path, t))
  const velocity = sectorAxes(path.travel.map((u) => u / path.km))
  let best = -Infinity,
    out = [0, 0, -1]
  for (let i = 0; i < 96; i++) {
    const a = i * 2.39996323,
      y = (i / 95 - 0.5) * 1.74,
      l = Math.sqrt(1 - y * y)
    const look = [Math.cos(a) * l, y, Math.sin(a) * l]
    const rear = dot(look, velocity)
    if (rear < -0.34 || rear > 0.93) continue
    let min = 2.5,
      average = 0,
      count = 0
    for (const group of frames) {
      for (let n = 0; n < group.length; n++)
        for (let j = 0; j < n; j++) {
          const delta = sub(group[n].rel, group[j].rel)
          const z = dot(look, delta)
          const shell = 0.64 * (group[n].length + group[j].length)
          const size = Math.sqrt(Math.max(0, dot(delta, delta) - z * z)) / shell
          min = Math.min(min, size)
          average += Math.min(4, size)
          count++
        }
    }
    const score =
      min + (average / Math.max(1, count)) * 0.7 - Math.abs(rear - 0.39) * 0.7 - 0.32 * Math.abs(y)
    if (score > best) {
      best = score
      out = look
    }
  }
  return out
}

// Rigid perspective. Only camera placement and focal length change.
// A sphere around each hull bounds its two screen tangents.
export function formationView(ships, look, w, h, box) {
  const width = box.right - box.left,
    height = box.bottom - box.top
  const midpoint = (k) => ships.reduce((sum, q) => sum + q.rel[k], 0) / ships.length
  const aim = [midpoint(0), midpoint(1), midpoint(2)]
  if (ships.length === 2) {
    const d = sub(ships[1].rel, ships[0].rel)
    const v = wingFrame(d, ships[0].length, ships[1].length, { w, h, fov: 48, bounds: box })
    const c = Math.cos(v.pitch)
    return { ...v, aim, view: [Math.sin(v.yaw) * c, -Math.sin(v.pitch), -Math.cos(v.yaw) * c] }
  }
  const [dx, , dz] = look,
    flat = Math.hypot(dx, dz)
  const right = [-dz / flat, 0, dx / flat],
    down = [right[2] * look[1], -flat, -right[0] * look[1]]
  let radius = 0.01
  const bodies = ships.map((q) => {
    const v = sub(q.rel, aim)
    const r = q.length * 0.68
    radius = Math.max(radius, norm(v) + r)
    return [dot(v, right), dot(v, down), dot(v, look), r]
  })
  // The entire orbit of the camera also stays clear of the fleet.
  const range = 3.35 * radius
  let left = 1,
    rightEdge = -1,
    top = 1,
    bottom = -1
  for (const [u, v, depth, r] of bodies) {
    const z = range + depth,
      d = z * z - r * r
    const x = (u * z) / d,
      y = (v * z) / d
    const a = (r * Math.sqrt(u * u + d)) / d,
      b = (r * Math.sqrt(v * v + d)) / d
    left = Math.min(left, x - a)
    rightEdge = Math.max(rightEdge, x + a)
    top = Math.min(top, y - b)
    bottom = Math.max(bottom, y + b)
  }
  const focal = Math.min(
    (width * 0.92) / (rightEdge - left),
    (height * 0.89) / (bottom - top),
    h * 4,
  )
  const ox = (box.left + box.right - focal * (rightEdge + left)) * 0.5
  const oy = (box.top + box.bottom - focal * (bottom + top)) * 0.5
  return { view: look, aim, range, ox, oy, fov: (Math.atan2(h * 0.5, focal) * 360) / Math.PI }
}
