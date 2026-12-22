// Local metres east and south. Keep the painted apron and the ground
// crew's mowing boundary on the same centrelines on every landing site.
export const serviceRoutes = [
  [-40, -20, -76, -38],
  [-32, 31, -68, 47],
  [30, -32, 74, -42],
  [30, 33, 83, 29],
  [0, -44, 0, -91],
  [17, 43, 30, 76],
]
// The terminal faces the loop. The server uses the same centre in
// east/north metres. Heights include the highest aerial on each roof.
const roofs = { 0: 19.75, 2: 20.5, 3: 17.75, 4: 16.75, 5: 18.25, 7: 19 }
export const concourse = (terrain) => [30, -76, roofs[terrain] ?? 19, 20.75]
export const roadLines = serviceRoutes
  .map(([x, z, u, v]) => `service=min(service,serviceRoad(p,vec2(${x}.,${z}.),vec2(${u}.,${v}.)));`)
  .join('\n')

// Roots use globally addressed cells, so a patch crossing cannot change
// an individual tuft. The ornamental blades fit below skid clearance.
export function service(x, z) {
  const d = Math.hypot(x, z)
  if (d < 51) return true
  if (d > 112) return false
  if (Math.hypot(x - 30, z - 76) < 21.6) return true
  // The concrete fan at the hangar door narrows to the access road.
  const along = ((74 - x) * 44 + (z + 42) * 10) / Math.hypot(44, 10)
  const across = Math.abs((x - 74) * 10 + (z + 42) * 44) / Math.hypot(44, 10)
  if (along >= 9 && along <= 28 && across < Math.min(12.25, 13.2 - (along - 13) * 0.58)) return true
  for (const [a, b, u, v] of serviceRoutes) {
    if (Math.hypot(x - u, z - v) < 17.3) return true
    const p = u - a,
      q = v - b
    const s = Math.max(0, Math.min(1, ((x - a) * p + (z - b) * q) / (p * p + q * q)))
    if (Math.hypot(x - a - s * p, z - b - s * q) < 4.95) return true
  }
  return false
}

export const roadStops = ['塔台', '温室', '航站', '燃料站', '机库', '中继站']
