// The catalogue uses kilometres and Z up. The cameras use Y up.
// Test the *surface* of each body against the opposite cone tangent to
// the finite emitter and each intervening sphere. A shadow can brush the
// limb while the line through all three centres misses by several radii.
import { seaChart,night,realmOf } from './reach.js'
import { stars } from './galaxy.js'
import { stellarRadius } from './parallax.js'
import { dot, unit, distance, delta, scale, sum } from './orbitalframe.js'
import { masks, transmission } from './daylight.js'

const xyz = ([x, y, z]) => [x, z, y]
const cache = new Map()
export function systemShadows(id) {
  let table = cache.get(id)
  if (table) return table
  table = new Map()
  const chart=stars[id]||seaChart(id)
  if(!chart)return table
  const {bodies}=chart
  const star=chart.star??stars[chart.observer].star
  if(cache.size>=stars.length+32)cache.delete(cache.keys().next().value)
  cache.set(id, table)
  if (star === 5) return table // no direct photosphere
  const source = stellarRadius[star]
  // Let h be the light-to-occulter range, u the distance beyond the
  // occulter and p the impact parameter. The cone half angle
  // obeys sin(gamma) = (R + r)/h. The signed normal distance to the
  // cone is p*cos(gamma)-u*sin(gamma)-r. All actual bodies are disjoint.
  for (let j = 0; j < bodies.length; j++) {
    const b = bodies[j],
      h = Math.hypot(b[0], b[1], b[2]),
      r = b[3]
    const x = b[0] / h,
      y = b[1] / h,
      z = b[2] / h,
      s = (source + r) / h,
      c = Math.sqrt(1 - s * s)
    for (let i = 0; i < bodies.length; i++) {
      if (i === j) continue
      const a = bodies[i],
        t = a[3],
        dx = a[0] - b[0],
        dy = a[1] - b[1],
        dz = a[2] - b[2]
      const u = x * dx + y * dy + z * dz
      if (u <= 0) continue
      const px = dx - x * u,
        py = dy - y * u,
        pz = dz - z * u
      const reach = (r + t + s * u) / c
      if (px * px + py * py + pz * pz >= reach * reach) continue
      const entry = {
        id,
        way: i + 5,
        by: j + 5,
        radius: t,
        source,
        h,
        r,
        axis: [x, z, y],
        impact: [px / t, pz / t, py / t],
        u: u / t,
        star: scale(xyz(a), -1),
        caster: [-dx, -dz, -dy],
      }
      const list = table.get(i + 5) || []
      list.push(entry)
      table.set(i + 5, list)
    }
  }
  return table
}
export function footprints(id, way) {
  if(night(way)){
    const realm=realmOf(id,way)
    const index=seaChart(realm)?.byCode.get(way)
    if(!index)return []
    return systemShadows(realm).get(index)||[]
  }
  return systemShadows(id).get(way) || []
}

// Ground truth for the cursor. This is the stellar disk visible above a
// plane facing the emitter before terrain and horizon clipping. Normal
// n is geocentric and in the optical frame, not the relief normal.
function apparent(xyz, radius) {
  const range = distance(xyz)
  return { n: scale(xyz, 1 / range), radius, distance: range, half: Math.asin(radius / range) }
}
export function sunlightOn(shadow, n) {
  const p = scale(n, shadow.radius)
  const light = apparent(delta(shadow.star, p), shadow.source)
  const blocker = apparent(delta(shadow.caster, p), shadow.r)
  const list = masks(light, [blocker])
  return {
    fraction: transmission(light.half, list),
    cosine: dot(n, light.n),
    height: blocker.distance - shadow.r,
    alpha: light.half,
    beta: blocker.half,
  }
}

// Analytic inner footprint centre (when present) is among the samples;
// use a nearly equal-area net to cover grazing and more distant events.
const samples = []
export function surfaceProbes(shadow, count = 920) {
  if (!samples[count]) {
    const points = []
    for (let i = 0; i < count; i++) {
      const y = ((i + 0.5) * 2) / count - 1,
        r = Math.sqrt(1 - y * y),
        phi = i * 2.399963229728653
      points.push([r * Math.sin(phi), y, r * Math.cos(phi)])
    }
    samples[count] = points
  }
  const { impact, axis } = shadow,
    p = distance(impact),
    out = []
  if (p <= 1) out.push(sum(scale(impact, -1), scale(axis, -Math.sqrt(Math.max(0, 1 - p * p)))))
  if (p > 0) {
    // Sample denser along the shadow meridian for shallow grazes.
    const direction = unit(impact)
    for (let i = 0; i <= 32; i++) {
      const t = (i * Math.PI) / 64
      out.push(sum(scale(direction, -Math.sin(t)), scale(axis, -Math.cos(t))))
    }
  }
  return out.concat(samples[count])
}
