// Keep navigation and observation distinct. The navigation origin is a
// permanent installation. Moving a pilot by a few kilometres changes the
// line of sight to the moon, but must never move the installation or alter
// the planned length of a jump. Calculate in km before normalising rays.
import { fieldAt } from './parallax.js'
import { localFrame } from './nearspace.js'
import { orbitOf } from './astrometry.js'

// The instrument is X right, Y height, Z down on the chart. The near
// field is X right, Y down on the chart, Z height. Convert axes once.
export function localFix(chart, dx, dy, dz = 0) {
  const { id, way, origin } = chart
  const travel = Math.hypot(dx, dy, dz)
  const eye =
    travel === 0
      ? chart
      : fieldAt(id, way, [origin[0] + dx, origin[1] + dz, origin[2] + dy], chart.historical)
  return { id, way, reference: chart, eye, dx, dy, dz, travel }
}
export function residual(fix, key) {
  if (!fix) return null
  const target = fix.eye.byKey.get(key),
    base = fix.reference.byKey.get(key)
  if (!target || !base) return null
  // Numerical cancellation matters for a small displacement perpendicular
  // to a line of sight many AU long. Rationalise |v-d| - |v|, using the
  // original local offset, and use atan2 for the small parallactic angle.
  const { dx, dy, dz = 0 } = fix
  const dot = dx * base.n[0] + dz * base.n[1] + dy * base.n[2]
  const difference =
    (fix.travel * fix.travel - 2 * base.distance * dot) / (target.distance + base.distance)
  const transverse = Math.hypot(
    dy * base.n[1] - dz * base.n[2],
    dy * base.n[0] - dx * base.n[2],
    dx * base.n[1] - dz * base.n[0],
  )
  const turn = Math.atan2(transverse, base.distance - dot)
  return {
    target,
    base,
    difference,
    transverse,
    turn,
    dx,
    dy,
    dz,
    travel: fix.travel,
    diameter: 2 * (target.half - base.half),
  }
}

// A single unchanging coordinate sample drives the helm, disk pick rays
// and telescope. Rebuild only when a server position actually changes.
export function shipView(s) {
  let last, lastScene
  function sample(id = s.scene?.sector?.id, way = orbitOf(s)) {
    if (
      !s.scene ||
      !s.me ||
      s.scene.sector.id !== id ||
      orbitOf(s) !== way ||
      s.self?.action === 'cross' ||
      s.me.action === 'cross'
    )
      return null
    if (lastScene === s.scene && last?.id === id && last.way === way) return last
    const f = localFrame(s, id)
    if (!f) return null
    lastScene = s.scene
    const { x, y, z = 0 } = f.pilot
    const same = last?.id === id && last.way === way
    if (same && last.dx === x && last.dy === y && last.dz === z) return last
    const ref = same ? last.reference : fieldAt(id, way)
    return (last = localFix(ref, x, y, z))
  }
  function visual(id, way) {
    const fix = sample(id, way)
    if (!fix) return null
    return s.trueSky && s.anchorView ? fix.reference : fix.eye
  }
  return { sample, visual }
}
