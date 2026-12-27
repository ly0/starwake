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
// The last spur only exists after the first machine is installed.
export const yardRoads = [...serviceRoutes,[-22,-40,-42.5,-77]]
// The terminal faces the loop. The server uses the same centre in
// east/north metres. Heights include the highest aerial on each roof.
const roofs = { 0: 19.75, 2: 20.5, 3: 17.75, 4: 16.75, 5: 18.25, 7: 19 }
export const concourse = (terrain) => [30, -76, roofs[terrain] ?? 19, 20.75]
// The server sets the four stops back by different angles to keep the ramps clear.
// Local X points to the kerb. Local -Z points along the bus's nose.
export const coachStages = [0, 1, 2, 4]
export const supplyStages = [3, 1, 5, 4]
export const waysides = coachStages.map((stop, index) => {
  const [x, z] = serviceRoutes[[0, 1, 5, 2][index]]
  const angle = Math.atan2(z, x) + [0.255, 0.3, 0.255, 0.362][index]
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return { stop, angle, c, s, bounds: [51.96 * c + 1.6 * s, -51.96 * s + 1.6 * c, 3.65, 7.84] }
})
// Find the short walk from each ramp to its branch road. Keep metres
// in the same frame as the shelter and use the closest rather than
// summing light from a neighbouring bay.
export const waitFrames = waysides
  .map(
    ({ c, s }) =>
      `lane=vec2(${c.toFixed(9)},${s.toFixed(9)});
   vec=vec2(dot(lane,pathXZ)-47.55,dot(vec2(-lane.y,lane.x),pathXZ));
   if(dot(vec,vec)<dot(waitAt,waitAt))waitAt=vec;`,
  )
  .join('\n')
export const roadLines = serviceRoutes
  .map(([x, z, u, v]) => `service=min(service,serviceRoad(p,vec2(${x}.,${z}.),vec2(${u}.,${v}.)));`)
  .join('\n')

// Roots use globally addressed cells, so a patch crossing cannot change
// an individual tuft. The ornamental blades fit below skid clearance.
export function service(x, z, mill = false) {
  const d = Math.hypot(x, z)
  if (d < 51) return true
  if (d > 112) return false
  if (d <= 58.7)
    for (const { s, c } of waysides) {
      const u = x * c + z * s
      const v = z * c - x * s
      if (u <= 55.9 && u >= 48 && v >= -9.15 && v <= 6.05) return true
    }
  if (Math.hypot(x - 30, z - 76) < 21.6) return true
  // The concrete fan at the hangar door narrows to the access road.
  const along = ((74 - x) * 44 + (z + 42) * 10) / Math.hypot(44, 10)
  const across = Math.abs((x - 74) * 10 + (z + 42) * 44) / Math.hypot(44, 10)
  if (along >= 9 && along <= 28 && across < Math.min(12.25, 13.2 - (along - 13) * 0.58)) return true
  if (mill && x < -15 && z < -53) {
    const a=x+42.5, b=z+77
    if (Math.abs(a*.814 - b*.581) < 24.5 && Math.abs(a*.581 + b*.814) < 6.06) return true
  }
  for (const [a, b, u, v] of mill ? yardRoads : serviceRoutes) {
    if (u !== -42.5 && Math.hypot(x - u, z - v) < 17.3) return true
    const p = u - a,
      q = v - b
    const s = Math.max(0, Math.min(1, ((x - a) * p + (z - b) * q) / (p * p + q * q)))
    if (Math.hypot(x - a - s * p, z - b - s * q) < 4.95) return true
  }
  return false
}

export const roadStops = ['塔台', '温室', '航站', '燃料站', '机库', '中继站']
