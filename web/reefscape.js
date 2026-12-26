// Subtidal colonies belong to the island's survey datum, independent of
// the streamed terrain lattice, camera frustum and viewing direction.
import { basis, offsetPoint, rangeBearing, smooth } from './geodesy.js'
import { localPoint } from './terrainkit.js'

const { sin, cos, min, max, abs, imul, hypot, PI } = Math
const unit = 10,
  side = 8
export const reefSpan = side * unit

// Enclose the buried foot, the open crown and the virtual image raised
// by a flat interface. The remaining margin covers the change of up
// direction across one island. Visibility must not change a physical LOD.
export function reefBounds(ball, item, bend) {
  // Roots extend to -1.76 and the mesh sits 36 mm below the datum.
  const lower = -1.78 * item.top - 0.04
  const upper = item.top + 0.74 * bend * (item.depth - item.top)
  ball.center.set(item.x, item.y + 0.5 * (upper + lower), item.z)
  ball.radius = Math.sqrt((1.15 * item.size) ** 2 + (0.5 * (upper - lower)) ** 2) + 0.03 * bend * item.depth
}

function pattern(seed, j, k) {
  let a = seed ^ imul(j, 0xb5297a4d) ^ imul(k, 0x68e31da5)
  return () => {
    a = (a + 0x9e3779b9) | 0
    let q = imul(a ^ (a >>> 16), 0x7feb352d)
    q = imul(q ^ (q >>> 15), 0x846ca68b)
    return ((q ^ (q >>> 16)) >>> 0) / 4294967296
  }
}

export function reefDatum(c, at) {
  if (c.terrain !== 0 || !c.solid) return
  let port,
    distance = 12300
  for (const site of c.chart.sites) {
    const d = rangeBearing(site.at, at, c.R).range
    if (d < distance) {
      port = site.at
      distance = d
    }
  }
  return port
}

// A shoal breaks into groups separated by open sand. Each patch has
// a dominant growth form, a depth-dependent crown and a few smaller
// daughter colonies. Sample each foot on the sphere, even within a patch.
export function patchSurvey(c, port) {
  const R = c.R,
    frame = basis(port),
    seed = c.seed
  const phi = (seed & 255) * 0.15,
    beta = (seed >>> 16) * 0.074
  const sample = (x, z) => offsetPoint(port, x, -z, R)
  function tile(i, k) {
    const colonies = []
    for (let a = 0; a < side; a++)
      for (let b = 0; b < side; b++) {
        const s = i * side + a,
          t = k * side + b
        const rand = pattern(seed, s, t)
        const x = (s + 0.1 + 0.8 * rand()) * unit,
          z = (t + 0.1 + 0.8 * rand()) * unit
        const channel =
          sin(0.069 * x + 0.028 * z + phi + 1.4 * sin(z * 0.065)) +
          0.68 * cos(0.097 * z - 0.036 * x + beta) +
          0.52 * sin(0.214 * x - 0.13 * z)
        const abundance = smooth(0.58 + 0.46 * channel)
        if (rand() > 0.14 + 0.8 * abundance) continue
        const h = c.at(sample(x, z))
        if (h > -0.1 || h < -14.5) continue
        const direction = rand() * PI * 2
        const family = rand() < 0.47 ? 0 : rand() < 0.56 ? 1 : 2
        const hue = rand()
        const mass = 0.88 + 1.41 * rand()
        const members = 2 + Math.floor(2 * rand() + 3.7 * abundance)
        for (let m = 0; m < members; m++) {
          // Arching spurs have an open, irregular, sunlit side.
          const theta = direction + m * 2.39996 + (rand() - 0.5) * 0.67
          const reach = m === 0 ? 0 : mass * (1.05 + rand() * 0.43) * Math.sqrt(m)
          const e = x + cos(theta) * reach
          const n = z + sin(theta) * reach * 0.82
          const at = sample(e, n),
            depth = m === 0 ? -h : -c.at(at)
          if (depth < 0.91 || depth > 12.8) continue
          const kind = m === 0 || rand() < 0.72 ? family : Math.floor(rand() * 3)
          const r = mass * (m === 0 ? 1 : 0.27 + rand() * 0.51) * (kind === 1 ? 0.8 : 1)
          const size = min(r, 0.49 + 0.87 * (depth - 0.88)) * smooth((13 - depth) / 4.7)
          if (size < 0.32) continue
          // Reject vertical scarps and the lips of the beach. Keep space
          // for waves and prevent a shelf creeping onto dry sand.
          const reachX = size * 0.86
          const g = c.at(sample(e + reachX, n)) + depth
          const f = c.at(sample(e, n + reachX)) + depth
          if (hypot(g, f) > 0.55 * size || max(g, f) > depth - 0.39) continue
          const top = min(size * (0.4 + 0.34 * rand()) * (kind === 1 ? 1.24 : 1), depth - 0.58)
          if (top < 0.22 || top < 0.29 * size) continue
          const [px, py, pz] = localPoint(frame, R, at, -depth)
          colonies.push({
            x: px,
            y: py,
            z: pz,
            depth,
            kind,
            size,
            top,
            aspect: 0.65 + rand() * 0.37,
            yaw: theta + rand() * 0.41,
            hue: hue * 0.68 + rand() * 0.32,
            phase: rand(),
            light: 0.8 + 0.32 * rand(),
          })
        }
      }
    return colonies
  }
  function where(at) {
    return localPoint(frame, R, at)
  }
  return { tile, where }
}
