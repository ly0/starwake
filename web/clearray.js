// Nominal radial lanes remain available for surveying. The physical
// arrival point must also leave an unobstructed inbound ray. Each of
// these planes is a support computed from all opaque mesh vertices.
import { stationRadii } from './stationgauge.js'
import { supports } from './approachplanes.js'
import { stars } from './galaxy.js'
import { portDesign } from './dockplans.js'
import { installedYaw, modelOffset } from './proportions.js'
import { linkAxis } from './gateaxis.js'
import { position3 } from './spatial.js'
import { solidApproach } from './flightbounds.js'
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a) => {
  const f = 1 / Math.sqrt(dot(a, a))
  return a.map((n) => n * f)
}
const axes = []
for (let x = -2; x <= 2; x++)
  for (let y = -2; y <= 2; y++)
    for (let z = -2; z <= 2; z++) if (x % 2 || y % 2 || z % 2) axes.push(unit([x, y, z]))
const cell = (x) => (Math.sign(x) * Math.round(Math.abs(x) * 100)) / 100
export function structureFrame({ id, to, gate, hub }) {
  if (gate) {
    const { matrix: m, tier } = linkAxis(id, to)
    return {
      model: tier + stationRadii.length,
      planes: supports[tier + stationRadii.length],
      origin: [0, 0, 0],
      basis: [
        [m[0], -m[6], m[3]],
        [m[1], -m[7], m[4]],
        [m[2], -m[8], m[5]],
      ],
    }
  }
  const e = { ...hub, x: cell(hub.x), y: cell(hub.y) }
  const model = portDesign(stars[id], to, e.variant)
  const [x, y, z] = modelOffset(e, model)
  const angle = installedYaw(e, id, to)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return {
    model,
    planes: supports[model],
    origin: [hub.x - e.x - x, hub.y - e.y + z, -y],
    basis: [
      [c, s, 0],
      [0, 0, 1],
      [s, -c, 0],
    ],
  }
}
// Mirror structure.serviceRay in Go. Preserve the radius and choose the
// point with the smallest angular change across the available planes.
function clearDirection(frame, km, direction, padding) {
  const { origin, basis, planes } = frame
  const local = (p) => basis.map((n) => dot(p, n))
  const offset = local(origin)
  const aim = unit(local(direction))
  let choice,
    score = -2
  for (let j = 0; j < axes.length; j++) {
    const n = axes[j]
    const low = Math.max(0, (planes[j] * 0.001 + padding - dot(n, offset)) / km)
    if (low > 1) continue
    const d = dot(aim, n)
    if (d + 1e-10 >= low) return
    let t = aim.map((x, i) => x - d * n[i])
    if (dot(t, t) < 1e-18) t = Math.abs(n[2]) < 0.99 ? [n[1], -n[0], 0] : [0, n[2], -n[1]]
    const u = unit(t),
      k = Math.sqrt(1 - low * low)
    const v = n.map((x, i) => x * low + u[i] * k)
    if (dot(v, aim) > score + 1e-10) {
      score = dot(v, aim)
      choice = v
    }
  }
  if (!choice) return
  return [0, 1, 2].map((i) => choice[0] * basis[0][i] + choice[1] * basis[1][i] + choice[2] * basis[2][i])
}
// Two passes, as in landingPoint and pilot.destination. The first
// resolves the published beacon lane. The second preserves that bearing
// if this particular hull clears the installation by at least 12 m.
export function serviceDirection(plan, km) {
  if (!solidApproach || km<1 || !plan.hub) return
  const gap = km + (plan.datum ?? plan.rim ?? 0)
  const regular = !plan.gate || gap < 3
  if (!regular && !plan.vessel) return
  const frame=structureFrame(plan)
  const direction=[plan.dx,plan.dy,plan.dz]
  const initial=regular ? clearDirection(frame,gap,direction,.4) : undefined
  if (!plan.vessel) return initial
  return clearDirection(frame,gap+plan.vessel,initial ?? direction,plan.vessel+.012) ?? initial
}
export function arrivalPoint(plan, km) {
  plan = plan.nominal ?? plan
  const v = serviceDirection(plan, km)
  const r=km+(plan.rim || 0)
  return v ? position3(plan.hub.x + v[0] * r, plan.hub.y + v[1] * r, v[2] * r) : plan.point(km)
}
export function servicePlan(plan, km) {
  // The range selector can be adjusted more than once. Recalculate from
  // the requested bearing, even if the caller retained a corrected plan.
  plan = plan.nominal ?? plan
  const v = serviceDirection(plan, km)
  if (!v) return plan
  const [dx, dy, dz] = v
  const run = Math.hypot(dx, dy)
  return {
    ...plan,
    dx,
    dy,
    dz,
    run,
    adjusted: true,
    nominal: plan,
    point: (d) => {const r=d+(plan.rim||0);return position3(plan.hub.x + dx * r, plan.hub.y + dy * r, dz * r)},
    angle: run ? Math.atan2(-dy, dx) : 0,
    bearing: run ? ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360 : null,
    pitch: Math.atan2(dz, run),
  }
}
