// Camera axes, disk crossings and the probe's 2D section. The display's
// pixel units are arbitrary, the on-sky impact parameter is not.
import { critical, pathAt, diskAxes } from './bentlight.js'
import { stars, starNumber } from './galaxy.js'
import { surveyStars } from './triangulation.js'
import { stellarRadius } from './parallax.js'
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const pi = Math.PI
export const shadeRadius = stellarRadius[5]
export const horizonRadius = shadeRadius / critical
export const holes = stars.filter((a) => a.star === 5).map((a) => a.id)
const reserve = new Map(holes.map((id) => [id, new Set(surveyStars(id))]))
export const eligible = (from, to) => reserve.get(to)?.has(from) === true

// Breadth first over real stargate connections. No implied travel,
// expenditure or new order is created by changing the preview.
export function lensTargets(from) {
  const via = new Int16Array(stars.length).fill(-1)
  const q = [from]
  via[from] = 0
  for (let k = 0; k < q.length; k++) {
    const id = q[k]
    for (const to of stars[id].links)
      if (via[to] === -1) {
        via[to] = via[id] + 1
        q.push(to)
      }
  }
  return holes
    .map((id) => {
      const candidates = [...reserve.get(id)].sort(
        (a, b) => via[a] - via[b] || stars[b].security - stars[a].security || a - b,
      )
      const entry = candidates[0]
      const { name } = stars[id]
      return {
        id,
        name,
        code: starNumber(id),
        hops: via[id],
        entry,
        legs: via[entry],
        local: from === id,
        measure: entry === from,
      }
    })
    .sort((a, b) => Number(b.local) - Number(a.local) || a.legs - b.legs || a.hops - b.hops || a.id - b.id)
}

export function fromObserver(system, n) {
  const { right, up, pole } = diskAxes(system)
  return {
    latitude: Math.asin(Math.max(-1, Math.min(1, -dot(pole, n)))),
    longitude: Math.atan2(-dot(up, n), -dot(right, n)),
  }
}
export function rayFrame(latitude, longitude) {
  const x = Math.cos(longitude),
    y = Math.sin(longitude),
    a = Math.cos(latitude),
    b = Math.sin(latitude)
  return { eye: [x * a, y * a, b], right: [-y, x, 0], up: [-x * b, -y * b, a] }
}

function impactLight(u, arm, phase, order) {
  if (!(u > 0 && u <= 1 / 3 && u >= 0.045)) return null
  const g = Math.sqrt(1 - 1.5 * u) / (1 - arm * u * Math.sqrt(0.5 * u))
  return { u, km: horizonRadius / u, g, phase, order }
}
export function probe(x, y, inclination) {
  const b = Math.hypot(x, y)
  const hit = b * shadeRadius
  const captured = b <= 1
  if (b < 1e-5) return { x, y, b, hit, captured, phase: 0, end: 0, turn: 0, images: [] }
  const p = pathAt(b)
  const s = Math.sin(inclination),
    c = Math.cos(inclination)
  const phase = Math.atan2(Math.max(0.006, Math.abs(s)), (-y / b) * c * (s < -1e-6 ? -1 : 1))
  const arm = -critical * x * c
  const k = Math.max(0, Math.floor((p.end - phase) / pi))
  const first = impactLight(p.sample(phase), arm, phase, 0)
  const last = k && impactLight(p.sample(phase + pi * k), arm, phase + pi * k, k)
  return {
    x,
    y,
    b,
    hit,
    phase,
    captured,
    end: p.end,
    turn: captured ? null : p.end - pi,
    images: [first, last].filter(Boolean),
  }
}

// Descriptive meridional section, independent of WebGL. The observer
// is at +X; the photon enters from infinity with transverse offset b.
export function sectionPath(b) {
  if (b < 1e-5)
    return [
      [30, 0],
      [1, 0],
    ]
  const scale = Math.min(b, 1),
    h = pi / 288
  const a = (u) => scale * scale * u * (1.5 * u - 1)
  let u = 0,
    v = 1 / (Math.max(b, 1) * critical)
  const points = [[30, b * critical]]
  for (let k = 1; k < 4608; k++) {
    const m = h * a(u)
    const l = h * a(u + h * 0.5 * v)
    const p = h * a(u + h * 0.5 * (v + 0.5 * m))
    const n = h * a(u + h * (v + 0.5 * l))
    u += h * (v + (m + l + p) / 6)
    v += (m + 2 * l + 2 * p + n) / 6
    if (u <= 0) break
    const radius = Math.max(1, 1 / u)
    if (radius < 30) {
      const phi = k * h * scale
      points.push([radius * Math.cos(phi), radius * Math.sin(phi)])
      if (u >= 1) break
    } else if (v < 0) break
  }
  return points
}

// A ray on a second, strongly bent image which is actually present
// at this inclination. Avoid assuming the underside is always visible.
export function chooseProbe(mode, latitude) {
  if (mode === 'shadow') return [0, 0]
  const side = Math.sin(latitude) < -1e-6 ? -1 : 1
  if (mode === 'return') {
    // Hold the same emitting annulus on the first returning arc as the
    // observer moves. At a fixed screen azimuth the escaping ray sweeps
    // through the selected radius exactly once on its outgoing branch.
    const a = 0.82
    const phase = Math.atan2(Math.max(0.006, Math.abs(Math.sin(latitude))), a * Math.cos(latitude))
    let min = 1.001,
      max = 3
    for (let i = 0; i < 24; i++) {
      const midpoint = (min + max) * 0.5
      const path = pathAt(midpoint)
      if (path.end - phase > 2 * pi || path.sample(phase + pi) > 0.238) min = midpoint
      else max = midpoint
    }
    return [-Math.sqrt(1 - a * a) * max, -a * max * side]
  }
  const dir = mode === 'red' ? 1 : -1
  for (const b of [1.91, 2.1, 1.84, 2.42, 2.9, 3.2]) {
    const q = probe(b * dir, 0.082 * side, latitude)
    if (q.images.length && q.images[0].order === 0) return [q.x, q.y]
  }
  return [dir * 2, 0]
}
