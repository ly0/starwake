// All vectors here are in server coordinates, east / north / height.
// The local origin for the chart is the beacon, not server (0,0,0).
import { residual } from './shipview.js'
import { liftOf } from './spatial.js'
import { localLimitKM } from './flightbounds.js'
import { KM_AU } from './foldspeed.js'

const outward = (q) => [-q.n[0], q.n[2], -q.n[1]]
export function altitudeProfile(fix) {
  if (!fix) return null
  const offset = residual(fix, fix.reference.home)
  if (!offset) return null
  const { base, target, difference, travel, transverse } = offset
  const normal = outward(base)
  const radial = fix.dx * normal[0] - fix.dy * normal[1] + fix.dz * normal[2]
  // Use the same surface reference for the two endpoints. The star at
  // a deep-space gate is measured to its centre, including dark primaries.
  const deep = base.type === 'star'
  const level = base.distance - (deep ? 0 : base.radius)
  return {
    body: base,
    deep,
    giant: base.terrain === 1 || base.terrain === 6,
    normal,
    here: outward(target),
    beacon: level,
    vessel: level + difference,
    difference,
    center: target.distance,
    run: transverse,
    z: radial,
    range: travel,
    target,
  }
}

export const radialOps = ['raise', 'match', 'lower', 'outer', 'inner']
export function localMove(profile, me, hub, op, step = 8) {
  if (!profile || !me || !hub || !radialOps.includes(op)) return null
  const end = op === 'outer' || op === 'inner'
  const vector = end ? profile.normal : profile.here
  const distance = end
    ? op === 'outer'
      ? step
      : -step
    : op === 'raise'
      ? 5
      : op === 'lower'
        ? -5
        : -profile.difference
  // Move along the pilot's own radius to match altitude. Moving straight
  // to the tangent plane would leave a curvature error of up to many km.
  const origin = end ? hub : me
  const x = origin.x + vector[0] * distance,
    y = origin.y + vector[1] * distance,
    z = liftOf(origin) + vector[2] * distance
  if (!(Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= localLimitKM)) return null
  return { x, y, z }
}

const number = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
export function radialLength(km) {
  return km > 5e6 ? (km / KM_AU).toFixed(6) + ' AU' : number.format(km) + ' km'
}
