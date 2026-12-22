// Waterline cuts of the actual render mesh. Work in metres in the
// district frame, then rotate each cut to the local current direction.
import { basis, dot3, mix, smooth } from './geodesy.js'
import { jitter } from './crust.js'
import { riverBlocks } from './riffle.js'

const { sqrt, abs, max, min, floor, ceil } = Math
const size = 4096,
  rows = 256
const stride = 4 * size

function trace(route, s) {
  const u = min(255, max(0, (s - route.start) / route.step)),
    i = min(254, floor(u)),
    f = u - i
  const a = route.nodes[i],
    b = route.nodes[i + 1],
    lo = route.nodes[max(0, i - 1)],
    hi = route.nodes[min(255, i + 2)]
  const d = mix((b[0] - lo[0]) / (i === 0 ? 1 : 2), (hi[0] - a[0]) / (i === 254 ? 1 : 2), f) / route.step
  const grade = mix((lo[1] - b[1]) / (i === 0 ? 1 : 2), (a[1] - hi[1]) / (i === 254 ? 1 : 2), f) / route.step
  const along = 1 / sqrt(1 + d * d)
  return {
    t: mix(a[0], b[0], f),
    level: mix(a[1], b[1], f),
    width: mix(a[2], b[2], f),
    x: along,
    y: d * along,
    rapid: smooth((grade * along - 0.026) / 0.124),
  }
}

// Local X and Z match the worker's east/south planting frame. Only
// the primary shell is solid, and it is identical at all three LODs.
export function waterline(c, bed, q, triangles) {
  const { route, along, side } = bed
  const nodes = route.nodes
  const { e, n } = basis(q.at)
  const angle = (((q.salt >>> 20) % 1024) * Math.PI) / 512
  const co = Math.cos(angle),
    si = Math.sin(angle)
  const ex = dot3(e, along),
    nx = dot3(n, along),
    ey = dot3(e, side),
    ny = dot3(n, side)
  const ax = (ex * co + nx * si) * q.width,
    bx = (ex * si - nx * co) * q.width
  const ay = (ey * co + ny * si) * q.width,
    by = (ey * si - ny * co) * q.width
  const p = trace(route, q.s)
  const local = new Float64Array(9),
    edges = []
  let front = Infinity,
    back = -Infinity,
    left = Infinity,
    right = -Infinity
  if (q.stage - q.h < -q.width * 1.56) return null
  for (let k = 0; k < triangles.length; k += 9) {
    for (let j = 0; j < 9; j += 3) {
      const x = triangles[k + j],
        z = triangles[k + j + 2]
      const a = ax * x + bx * z,
        b = ay * x + by * z
      const u = min(255, max(0, (q.s + a - route.start) / route.step)),
        idx = min(254, floor(u))
      const depth = mix(nodes[idx][1], nodes[idx + 1][1], u - idx) - q.h
      local[j] = p.x * a + p.y * b
      local[j + 1] = p.x * b - p.y * a
      local[j + 2] = triangles[k + j + 1] * q.rise - depth
    }
    for (let j = 0; j < 9; j += 3) {
      const i = j === 6 ? 0 : j + 3
      if (local[j + 2] > 0 === local[i + 2] > 0) continue
      const f = local[j + 2] / (local[j + 2] - local[i + 2])
      const x = mix(local[j], local[i], f),
        y = mix(local[j + 1], local[i + 1], f)
      front = min(front, x)
      back = max(back, x)
      left = min(left, y)
      right = max(right, y)
      edges.push(x, y)
    }
  }
  if (right - left < 0.18 || back - front < 0.18) return null
  return { left, right, front, back, edges, p }
}

// Orthogonal profiles retain overhangs and shoulders. The two long
// sides are where the current accelerates past the flanks. The other
// pair locate the upstream lip and the start of the recirculation zone.
function envelopes({ edges, front, back, left, right }) {
  const rows = new Float32Array(4 * 65)
  const u = 65 / (back - front),
    v = 65 / (right - left)
  for (let i = 0; i < 65; i++) {
    rows[4 * i] = right
    rows[4 * i + 1] = left
    rows[4 * i + 2] = back
    rows[4 * i + 3] = front
  }
  for (let k = 0; k < edges.length; k += 4) {
    const x = edges[k],
      y = edges[k + 1],
      dx = edges[k + 2] - x,
      dy = edges[k + 3] - y
    const steps = ceil(max(abs(dx * u), abs(dy * v))) + 1
    for (let j = 0; j <= steps; j++) {
      const f = j / steps,
        a = x + dx * f,
        b = y + dy * f
      const r = 4 * min(64, floor((a - front) * u + 0.00001))
      const t = 4 * min(64, floor((b - left) * v + 0.00001)) + 2
      rows[r] = min(rows[r], b)
      rows[r + 1] = max(rows[r + 1], b)
      rows[t] = min(rows[t], a)
      rows[t + 1] = max(rows[t + 1], a)
    }
  }
  return rows
}

function layField(image, river, q, cut, grid) {
  const { front, back, left, right, p } = cut
  const profile = envelopes(cut)
  const step = (river.step * 255) / size
  const width = (right - left) * 0.5
  const length = back - front
  const centre = (left + right) * 0.5
  const impact =
    (0.79 + 0.21 * p.rapid) *
    min(1, 0.46 + 0.45 * width) *
    min(1, 0.58 + 0.31 * max(0, q.h + q.rise - q.stage))
  const toe = min(0.91, 0.34 + 0.128 * width)
  const reach = min(46, 6 + width * (4.1 + 3.76 * p.rapid))
  const flare = 0.12 + 0.127 * p.rapid
  const span = (2.4 + q.width) * 1.49
  const lo = max(0, floor((q.s - river.start - span) / step))
  const hi = min(size, ceil((q.s - river.start + span + reach) / step))
  // Only visit the small rectangle downstream of this stone. The map is
  // straightened along the river, so convert every column separately.
  for (let ix = lo; ix < hi; ix++) {
    const a = river.start + (ix + 0.5) * step - q.s
    const c = grid[ix],
      scale = c.range / rows
    const origin = q.t - c.t
    const skirt = width + toe * 4 + 1 + reach * flare
    const middle = origin + (centre + p.y * a) / p.x
    const minY = max(1, floor(rows * 0.5 + (middle - skirt / p.x) / scale))
    const maxY = min(rows - 1, ceil(rows * 0.5 + (middle + skirt / p.x) / scale))
    for (let iy = minY; iy < maxY; iy++) {
      const b = (iy + 0.5 - rows * 0.5) * scale - origin
      const x = p.x * a + p.y * b
      const y = p.x * b - p.y * a
      if (x < front - 3.9 * toe || x > back + reach) continue
      const k = 4 * min(64, max(0, floor((65 * (x - front)) / length)))
      const m = 4 * min(64, max(0, floor((65 * (y - left)) / (right - left)))) + 2
      const dist = y - centre
      const sign = dist > 0 ? 1 : -1
      const lateral = abs(dist)
      const side = sign > 0 ? y - profile[k + 1] : profile[k] - y
      const along = profile[m] - x
      const after = x - profile[m + 1]
      const lip = max(0, 1 - abs(along - 0.32 * toe) / (1.39 * toe))
      const bow = lip * lip * (1 - smooth((lateral - width) / toe))
      const belly = smooth((x - front + 1.27 * toe) / (2.3 * toe)) * (1 - smooth((x - back) / toe))
      const shoulder = belly * max(0, 1 - abs(side - 0.31 * toe) / (1.23 * toe))
      const trail = smooth((x - back + toe * 1.7) / (toe * 2.76)) * (1 - smooth((x - back) / reach))
      const wake = lateral - width - flare * (x - back)
      const arm = trail * max(0, 1 - abs(wake) / (1.44 * toe + max(0, x - back) * 0.088))
      const shade = smooth((after + 0.24 * toe) / (1.2 * toe)) * (1 - smooth((x - back) / (0.746 * reach)))
      const eddy =
        shade *
        (1 - smooth((wake + width * 0.72) / max(0.63, width * 0.94))) *
        (1 - smooth((lateral - 1.34 * width) / (1.8 * toe)))
      const jet = smooth((x - front + 2 * toe) / (1.34 * toe)) * (1 - smooth((x - back) / (toe * 3.1)))
      const chute = jet * max(0, 1 - abs(side - toe) / (toe * 2.4))
      // A lateral offset of the stream function splits the animated
      // streaks around each shoulder. The sign decays on the lee side.
      const centreX = (back + front) * 0.5
      const radius = max(0.6, width)
      const bend =
        (dist * radius * radius) / max(0.65 * radius * radius, dist * dist + (x - centreX) ** 2 * 0.68)
      const warp =
        bend *
        (1 - smooth((lateral - width) / (width + toe * 2.3))) *
        (1 - smooth((x - back) / (0.58 * reach))) *
        smooth((x - front + 3.9 * toe) / (4.1 * toe))
      const foam = impact * min(1, 1.32 * bow + shoulder + 0.66 * arm + 0.12 * eddy)
      const start = 4 * ix + stride * (iy + river.site * rows)
      image[start] = max(image[start], min(255, floor(foam * 255 + 0.5)))
      if (abs(warp) * 26 > abs(image[start + 1] - 128))
        image[start + 1] = min(255, max(0, 128 + Math.round(warp * 26)))
      image[start + 2] = max(image[start + 2], floor(eddy * 255 + 0.5))
      image[start + 3] = max(image[start + 3], floor(chute * 255 + 0.5))
    }
  }
}

export function streamImage(c, shells, report) {
  if (!c.channels || !shells) return null
  const height = c.chart.sites.length * rows
  const pixels = new Uint8Array(size * height * 4)
  for (let i = 1; i < pixels.length; i += 4) pixels[i] = 128
  for (const bed of c.channels) {
    if (!bed) continue
    const r = bed.route
    const grid = Array.from({ length: size }, (_, i) => {
      const p = trace(r, r.start + ((i + 0.5) * r.step * 255) / size)
      return { t: p.t, range: 2 * max(51, 2.2 * p.width + 12) }
    })
    for (const q of riverBlocks(c, bed, jitter)) {
      const cut = waterline(c, bed, q, shells[q.salt >>> 30])
      if (!cut) continue
      layField(pixels, r, q, cut, grid)
      if (report) report(q, r, cut)
    }
  }
  return { pixels, width: size, height }
}
