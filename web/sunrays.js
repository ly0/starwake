import { transmission } from './daylight.js'

const turn = Math.PI * (3 - Math.sqrt(5)),
  cache = new WeakMap()
const clear = new Float32Array(128)
for (let j = 0; j < 64; j++) {
  const r = Math.sqrt((j + 0.5) / 64)
  clear[j * 2] = Math.cos(j * turn) * r
  clear[j * 2 + 1] = Math.sin(j * turn) * r
}

// Conditional sampling avoids double-counting an occulted part of the
// disc when a celestial body and a local hull cover the same rays. A
// narrow crescent keeps its full sample budget without rejection loops.
export function clearRays(light, blockers) {
  if (!blockers?.length) return clear
  const prior = cache.get(light)
  if (prior?.blockers === blockers) return prior.points
  const arcs = []
  let area = 0
  const edge = Math.tan(light.half)
  transmission(light.half, blockers, (theta, left, right, mass) => {
    area += mass
    arcs.push({ r: Math.tan(theta) / edge, left, right, area })
  })
  if (!area) return null
  let index = 0
  const points = new Float32Array(128)
  for (let j = 0; j < 64; j++) {
    const target = ((j + 0.5) / 64) * area
    while (index < arcs.length - 1 && arcs[index].area < target) index++
    const { left, right, r } = arcs[index]
    const bearing = left + ((0.5 + (j * turn) / (2 * Math.PI)) % 1) * (right - left)
    points[j * 2] = Math.cos(bearing) * r
    points[j * 2 + 1] = Math.sin(bearing) * r
  }
  cache.set(light, { blockers, points })
  return points
}
