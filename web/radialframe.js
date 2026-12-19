// Side elevation through the destination and landing point. Rotate the
// camera about the vertical axis until the start and end are in its plane.
// Both screen axes use the same km/pixel, including poles and steep routes.
import { observer } from './orbitalframe.js'
import { structure } from './dimensions.js'
import { facility } from './voyageframe.js'

const silhouettes = new WeakMap()
function installationView(plan, catalog) {
  let shape = silhouettes.get(plan)
  if (shape) return shape
  const { id, to, angle, run } = plan
  const site = structure(id, to, catalog)
  const { offset } = facility(site.spot, catalog)
  const frame = observer(run ? -angle : site.yaw, Math.PI / 2)
  const points = site.points.map(([x, y, z]) =>
    frame.project([x + offset[0], y + offset[1], z + offset[2]]),
  )
  const radius = plan.limit + plan.rim
  const left = Math.min(-radius, ...points.map((v) => v[0]))
  const right = Math.max(radius, ...points.map((v) => v[0]))
  const top = Math.min(-radius, ...points.map((v) => v[1]))
  const bottom = Math.max(radius, ...points.map((v) => v[1]))
  shape = { site, frame, points, left, right, top, bottom }
  silhouettes.set(plan, shape)
  return shape
}
export function radialFrame(plan, km, w, h, catalog) {
  const a = installationView(plan, catalog)
  const center=km+plan.rim
  const run = plan.run * center,
    height = plan.dz * center
  const l = a.left,
    r = Math.max(run, a.right),
    t = Math.min(-height, a.top),
    b = Math.max(-height, a.bottom)
  const padding = w < 360 ? 23 : 38
  const k = Math.min((w - 2 * padding) / (r - l), (h - 68) / (b - t))
  const x = (w - (l + r) * k) * 0.5,
    y = (h - (t + b) * k) * 0.5
  const u = x + run * k,
    v = y - height * k
  const project = (p) => {
    const [i, j] = a.frame.project(p.offset)
    return { x: x + i * k, y: y + j * k }
  }
  return {
    ...a,
    run,
    height,
    x,
    y,
    k,
    u,
    v,
    project,
    inspection: true,
    section: true,
    box: { w, h },
  }
}

// A projected silhouette of the measured 3D envelope is the no-GPU
// alternative. A top-down photograph would put the gate on its side.
export function outlineHull(points) {
  const ordered = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  function half(values) {
    const path = []
    for (const v of values) {
      while (path.length > 1 && turn(path.at(-2), path.at(-1), v) <= 0) path.pop()
      path.push(v)
    }
    return path.slice(0, -1)
  }
  return [...half(ordered), ...half(ordered.reverse())]
}
