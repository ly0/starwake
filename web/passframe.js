// Fit a single perspective camera to both physical ship envelopes and
// every point of the selected pair of courses. Inputs are in the same
// 3-D frame as the live meshes, relative to their rendered midpoint.
import { localBounds } from './localorbit.js'

// Each ship can be 304 km away on all three axes. When fitting both
// diagonals a distant camera can look through the usual 1200 km plane.
export const passFar = (eyeToFirst, eyeToSecond) => Math.max(1200, Math.max(eyeToFirst, eyeToSecond) + 64)

const rad = Math.PI / 180
const dot = (v, n) => v[0] * n[0] + v[1] * n[1] + v[2] * n[2]
const minus = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const error = 1e-6

export function basis(yaw, pitch) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    p = Math.sin(pitch),
    q = Math.cos(pitch)
  return { yaw, pitch, forward: [s * q, -p, -c * q], right: [c, 0, s], up: [s * p, q, -c * p] }
}

// Choose a line of sight once per shot. If two ships overtake, keeping
// the original view direction avoids a sudden 180 degree camera turn.
export function passBearing(delta, paths, box) {
  const arm = [delta, ...paths.map((p) => minus(p.at(-1), p[0])), minus(paths[0].at(-1), paths[1].at(-1))]
    .map((v) => ({ v, size: Math.hypot(...v) }))
    .filter((p) => p.size > 0.012)
  if (!arm.length) return basis(0.55, 0.35)
  const aspect = (box.right - box.left) / (box.bottom - box.top)
  const spread = arm.reduce((s, p) => s + p.size, 0)
  let score = -Infinity,
    chosen
  // Prefer readable separation along both tracks. Screen aspect is a
  // soft constraint; bearings with depth can still win on a phone.
  for (const tilt of [20, -20, 38, -38, 8, -8, 61, -61]) {
    for (let i = 0; i < 20; i++) {
      const pose = basis((i * 18 + 7) * rad, tilt * rad)
      let worst = 1,
        average = 0
      for (const { v, size } of arm) {
        const a = dot(v, pose.right) / size,
          b = dot(v, pose.up) / size
        const diag = Math.hypot(a, b)
        const occupied = Math.min(aspect, 1 / aspect)
        const fit = aspect > 1 ? Math.abs(a) : Math.abs(b)
        worst = Math.min(worst, diag)
        average += (size * (diag + 0.35 * (1 - occupied) * fit)) / spread
      }
      const rating = worst * 0.48 + average * 0.52 - 0.0008 * Math.abs(tilt)
      if (rating > score) {
        score = rating
        chosen = pose
      }
    }
  }
  return chosen
}

export function passFrame(delta, first, second, paths, { w, h, clear = false, fov, bounds }, fixed) {
  const box = bounds ?? localBounds(w, h, clear)
  const width = box.right - box.left,
    height = box.bottom - box.top
  const bearing = fixed ?? passBearing(delta, paths, box)
  const { forward, right, up, yaw, pitch } = bearing
  let range = Math.max(0.025, Math.max(first, second) * 2.7, Math.hypot(...delta) * 0.89)
  const probes = []
  const add = (p, r = 0) => {
    const x = dot(p, right),
      y = -dot(p, up),
      z = dot(p, forward)
    range = Math.max(range, -z + 2.9 * r + 0.025, 1.54 * Math.abs(z) + r)
    probes.push({ x, y, z, r })
  }
  add(
    delta.map((n) => -0.5 * n),
    first * 0.625,
  )
  add(
    delta.map((n) => 0.5 * n),
    second * 0.625,
  )
  for (const path of paths) for (const pt of path) add(pt, pt[3] ?? 0)
  const minFocal = (h * 0.5) / Math.tan(fov * rad * 0.5)
  const maxFocal = (h * 0.5) / Math.tan(3.5 * rad)
  // Perspective division of an enclosing box is conservative for a hull.
  // Lines between consecutive projected points stay inside a convex box.
  const solve = () => {
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity
    for (const { x, y, z, r: radius } of probes) {
      const near = range + z - radius,
        far = range + z + radius
      l = Math.min(l, (x - radius) / (x < radius ? near : far))
      r = Math.max(r, (x + radius) / (x > -radius ? near : far))
      t = Math.min(t, (y - radius) / (y < radius ? near : far))
      b = Math.max(b, (y + radius) / (y > -radius ? near : far))
    }
    const f = Math.min((0.89 * width) / Math.max(error, r - l), (0.85 * height) / Math.max(error, b - t))
    return { cx: (l + r) * 0.5, cy: (t + b) * 0.5, f }
  }
  let view = solve()
  for (let i = 0; i < 12 && view.f < minFocal; i++) {
    range *= Math.max(1.1, (minFocal / view.f) * 1.035)
    view = solve()
  }
  const f = Math.max(minFocal, Math.min(maxFocal, view.f))
  return {
    bearing,
    box,
    yaw,
    pitch,
    range,
    fov: (2 * Math.atan2(h * 0.5, f)) / rad,
    ox: (box.right + box.left) * 0.5 - f * view.cx,
    oy: (box.top + box.bottom) * 0.5 - f * view.cy,
    offX: 0,
    offY: 0,
  }
}
