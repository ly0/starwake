// Subtidal colonies belong to the island's survey datum, independent of
// the streamed terrain lattice, camera frustum and viewing direction.
import { basis, offsetPoint, rangeBearing, smooth } from './geodesy.js'
import { localPoint } from './terrainkit.js'

const { sin, cos, min, max, abs, imul, hypot, PI } = Math
const unit = 10,
  side = 8
export const reefSpan = side * unit
export const grassStride = 8
export const grassRadius = 226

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
  // Sea grass spreads along short, curved runners in the sandy gaps.
  // Use a separate random stream so an extra plant can never move a reef.
  // Anchors are surveyed once. Wave motion only affects the live blades.
  function shoots(i, k, colonies) {
    const plants = []
    for (let a = 0; a < side; a++)
      for (let b = 0; b < side; b++) {
        const s = i * side + a,
          t = k * side + b
        const rand = pattern(seed ^ 0x524797e5, s, t)
        const x = (s + 0.06 + 0.88 * rand()) * unit,
          z = (t + 0.06 + 0.88 * rand()) * unit
        const drift =
          sin(0.123 * x + 0.039 * z + phi + 1.47 * sin(0.081 * z)) + 0.71 * cos(0.091 * z - 0.024 * x + beta)
        if (rand() > 0.13 + 0.7 * smooth(0.59 + 0.53 * drift)) continue
        const floor = c.at(sample(x, z))
        if (floor > -0.52 || floor < -9.2) continue
        const yaw = phi + 0.57 * sin(0.029 * x - 0.044 * z) + 0.7 * (rand() - 0.5)
        const u = cos(yaw),
          v = sin(yaw)
        const hue = rand(),
          phase = rand(),
          mass = 0.54 + 0.54 * rand()
        const extent = 1.26 + 2.5 * rand(),
          thicket = rand() ** 2
        const n = 7 + Math.floor(rand() * 9 + 4 * mass + 13 * thicket)
        // Short side runners divide occasionally. Edges are tapered
        // toward isolated pairs, with brighter, younger leaves mixed in.
        const fork = (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.92)
        const spread = 0.27 + 0.57 * rand() + 0.38 * thicket
        for (let j = 0; j < n; j++) {
          const t = (2 * (j + rand())) / n - 1,
            along = t * extent
          const node = rand() < 0.41 + 0.06 * t
          const cross =
            0.53 * sin(phase * 2 * PI + along * 1.4) +
            spread * (rand() + rand() - 1) +
            (node ? fork * (0.61 + 0.73 * t) : 0)
          const e = x + u * along - v * cross,
            h = z + v * along + u * cross
          let crowded = false
          for (const q of colonies) {
            if ((q.x - e) ** 2 + (q.z - h) ** 2 < (0.92 * q.size + 0.21) ** 2) {
              crowded = true
              break
            }
          }
          if (crowded) continue
          const at = sample(e, h),
            depth = -c.at(at)
          if (depth < 1.06 || depth > 8.6) continue
          const wet = mass * (0.68 + 0.58 * rand()) * (1.15 - 0.29 * t * t) * (node ? 0.8 : 1)
          const height = min(depth - 0.74, wet) * smooth((9 - depth) / 2.6)
          if (height < 0.29) continue
          const [px, py, pz] = localPoint(frame, R, at, -depth)
          plants.push(px, py, pz, height, depth, rand() * 2 * PI, 0.73 * hue + 0.27 * rand(), rand())
        }
      }
    return new Float32Array(plants)
  }
  // Reserve whole swimming lanes in the water column, with room for the
  // tails, plants and crowns. All soundings are in the same coordinates
  // as the colony survey and do not consume any of its random stream.
  function shoals(i, k, rows, grass) {
    const lanes = []
    if (!rows.length && !grass.length) return lanes
    const cells = 3
    for (let u = 0; u < cells; u++)
      for (let v = 0; v < cells; v++) {
        const rand = pattern(seed ^ 0x154e6717, i * cells + u, k * cells + v)
        if (rand() > 0.56) continue
        const e = (i + (u + 0.5) / cells) * reefSpan + 3.2 * (rand() - 0.5)
        const s = (k + (v + 0.5) / cells) * reefSpan + 3.2 * (rand() - 0.5)
        const centre = sample(e, s),
          bottom = -c.at(centre)
        if (bottom < 3.65 || bottom > 11.62) continue
        const track = 3.18 + 0.81 * rand(),
          edge = track + 2.02
        let shallow = bottom,
          obstacle = false,
          close = false
        for (const a of rows) {
          const dist = (a.x - e) ** 2 + (a.z - s) ** 2
          if (dist < 15 ** 2) close = true
          if (dist < (edge + 1.22 * a.size) ** 2 && a.depth - a.top < 2.85) {
            obstacle = true
            break
          }
        }
        if (obstacle) continue
        for (let b = 0; b < grass.length; b += grassStride) {
          const dist = (grass[b] - e) ** 2 + (grass[b + 2] - s) ** 2
          if (dist < 15 ** 2) close = true
          if (dist < edge ** 2 && grass[b + 4] - grass[b + 3] < 2.85) {
            obstacle = true
            break
          }
        }
        if (obstacle || !close) continue
        for (let j = 0; j < 24; j++) {
          const a = (2 * PI * j) / 16
          const r = j < 16 ? edge : 2.51
          shallow = min(shallow, -c.at(sample(e + r * cos(a), s + r * sin(a))))
          if (shallow < 3.54) break
        }
        if (shallow < 3.54) continue
        const depth = 1.76 + 0.26 * rand()
        const [x, y, z] = localPoint(frame, R, centre, -depth)
        lanes.push({
          x,
          y,
          z,
          depth,
          track,
          shallow,
          stretch: 0.85 + 0.16 * rand(),
          angle: rand() * PI * 2,
          bearing: rand() * PI * 2,
          rate: (rand() > 0.5 ? 1 : -1) * (0.253 + 0.092 * rand()),
          hue: rand(),
          size: 0.89 + 0.19 * rand(),
          count: 8 + Math.floor(9 * rand()),
        })
      }
    return lanes
  }
  function where(at) {
    return localPoint(frame, R, at)
  }
  return { tile, where, shoots, shoals }
}
