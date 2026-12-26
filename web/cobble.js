// A sealed, water-worn block inside a surveyed cylinder. Reconstruct the
// supporting planes of the scan before rounding the intersections. Sampling
// a hull directly from the raw scan can leave a single narrow peak above
// a deep waterline when a long, thin rock is fitted to a short footprint.
import * as T from 'three'

const { cos, sin, abs, max, min, sqrt, exp } = Math
const caches = new WeakMap()
let sphere, planes

// One welded vertex for each direction, including at the UV seam and poles.
function directions(detail) {
  const raw = new T.IcosahedronGeometry(1, detail)
  const keys = new Map(),
    vectors = [],
    index = []
  const p = raw.attributes.position
  for (let i = 0; i < p.count; i++) {
    const point = new T.Vector3().fromBufferAttribute(p, i)
    const key = point
      .toArray()
      .map((v) => Math.round(v * 1e6))
      .join(',')
    if (!keys.has(key)) {
      keys.set(key, vectors.length)
      vectors.push(point.normalize())
    }
    index.push(keys.get(key))
  }
  raw.dispose()
  return { vectors, index }
}

function envelope(scan, style) {
  const attr = new T.BufferAttribute(scan.position, 3)
  const box = new T.Box3().setFromBufferAttribute(attr)
  const centre = box.getCenter(new T.Vector3())
  const radii = box.getSize(new T.Vector3()).multiplyScalar(0.5)
  const body = []
  for (let i = 0; i < attr.count; i++)
    body.push(new T.Vector3().fromBufferAttribute(attr, i).sub(centre).divide(radii))
  const normals = planes.vectors.map((n) => {
    let support = -Infinity
    for (const p of body) support = max(support, n.dot(p))
    // Round by the support of a ball. Preserve the scan's asymmetry.
    return n.clone().multiplyScalar(1 / (0.413 + 0.587 * support))
  })
  // Bedding, joint and exposed broken corner. Each entry encodes a
  // plane by n.p <= 1 in normalised space. The joints are not vertical.
  const faces = [
    [
      [0.19, 1.362, -0.226],
      [-1.18, 0.192, 0.088],
      [0.643, 0.117, -0.889],
    ],
    [
      [-0.292, 1.318, 0.071],
      [0.677, 0.379, 0.94],
      [-0.231, -0.093, 1.202],
    ],
    [
      [0.282, 1.23, 0.381],
      [-0.329, 0.45, -1.035],
      [0.967, 0.213, -0.634],
    ],
    [
      [0.159, 1.456, 0.133],
      [0.927, 0.569, -0.375],
      [-1.094, 0.201, 0.426],
    ],
  ][style]
  for (const face of faces) normals.push(new T.Vector3(...face))
  const span = max(radii.x, radii.z)
  const width = 0.59 + (0.41 * radii.x) / span
  const length = 0.59 + (0.41 * radii.z) / span
  return { normals, width, length }
}

function dress(scan, style) {
  const { normals, width, length } = envelope(scan, style)
  const position = []
  let top = 0,
    bottom = 0,
    extent = 0
  const grade = [0.194, -0.287, 0.34, 0.17][style]
  const skew = [-0.2, 0.11, 0.374, -0.159][style]
  for (const d of sphere.vectors) {
    // Smooth the union of the supporting planes over a finite bevel.
    let q = 0
    for (const plane of normals) {
      const t = plane.dot(d)
      const h = max(0, 0.087 - abs(q - t))
      q = max(q, t) + (h * h) / 0.348
    }
    const x = d.x / q,
      y = d.y / q,
      z = d.z / q
    const a = x + style * 5.48,
      b = y - style * 1.72,
      c = z + style * 3.39
    const ripple =
      sin(8 * a + 1.4 * b) * cos(7 * c - b) + 0.6 * sin(12.2 * b + 3.5 * c) * sin(5.2 * a + 2.1 * c)
    const band = y + grade * x + skew * z - 0.316 + 0.052 * ripple
    const split = x * cos(style * 3.77) + z * sin(style * 3.77) + 0.32 * y - 0.118 - 0.043 * ripple
    const seam = exp(-128 * band * band) * (0.51 + 0.47 * sin(4 * c + 2 * a))
    const joint = exp(-153 * split * split) * max(0, 0.44 + y)
    const warp = 0.0215 * ripple + 0.026 * sin(5.3 * a - 1.8 * b + 2.15 * c)
    const shrink = 1 + warp - 0.073 * seam - 0.083 * joint
    const u = x * width * shrink,
      v = z * length * shrink
    const h = y * (1 + 0.53 * warp) - 0.025 * seam - 0.091 * joint
    position.push(u, h, v)
    top = max(top, h)
    bottom = min(bottom, h)
    extent = max(extent, sqrt(u * u + v * v))
  }
  // Retain a shoulder even when the stage cuts high through the stone.
  // Keep the full lower half below the bed so a sloping bank cannot open it.
  const swell = [0.411, 0.263, 0.319, 0.498][style]
  for (let i = 0; i < position.length; i += 3) {
    position[i] /= extent
    position[i + 2] /= extent
    const y = position[i + 1]
    const t = y / top
    position[i + 1] = y < 0 ? y * (-1.43 / bottom) : t * (1 + swell * (1 - t))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(sphere.index)
  g.computeVertexNormals()
  const result = {
    position: g.attributes.position.array,
    normal: g.attributes.normal.array,
    index: g.index.array,
  }
  g.dispose()
  return result
}

export function waterWorn(scan, style) {
  if (!sphere) {
    planes = directions(3)
    sphere = directions(7)
  }
  let shapes = caches.get(scan)
  if (!shapes) caches.set(scan, (shapes = []))
  return (shapes[style] ??= dress(scan, style))
}

// Two families of low granite shelves. A cut through the radial hull
// follows the joint planes to the bank. Erode the exposed rims and cut
// smaller bedding grooves across them, keeping the broad crown intact.
// The sealed underside remains available for waterline cuts.
const ledges = []
export function spillLedge(style) {
  if (ledges[style]) return ledges[style]
  const model = directions(11)
  const positions = []
  const phase = style ? 1.61 : -0.33
  for (const v of model.vectors) {
    const { x, y, z } = v
    const q = y + 0.077 * x - 0.096 * z
    const planes = [
      x - 0.18 * y + 0.2 * z,
      -x + 0.12 * y + 0.124 * z,
      z / (style ? 0.79 : 0.595) + 0.131 * x - 0.108 * y,
      -z / (style ? 0.72 : 0.61) + 0.099 * x + 0.13 * y,
      q / (style ? 0.73 : 0.479),
      -q / 0.79,
      -0.78 * x - 0.86 * z + 0.28 * y,
      0.96 * x + 0.55 * y + 0.381 * z,
      -0.654 * x + 1.03 * z + 0.51 * y,
      0.615 * x - 0.997 * z + 0.29 * y,
      (style ? -0.9 : 0.693) * x + 0.389 * y - 1.01 * z,
      (style ? 0.61 : -0.79) * x + 0.8 * y - 0.21 * z,
      (style ? 0.75 : -0.68) * x + 0.88 * z + 0.15 * y,
      (style ? -0.73 : 0.93) * x - 0.32 * y - 0.714 * z,
    ]
    // Smooth only the transition between the two supporting faces.
    let limit = 0
    for (const p of planes) {
      const f = max(0, 0.116 - abs(limit - p))
      limit = max(limit, p) + (f * f) / (4 * 0.116)
    }
    limit = limit * 0.684 + 0.316 * Math.hypot(0.99 * x, 1.28 * y, (style ? 1.29 : 1.55) * z)
    const a = x / limit,
      b = y / limit,
      c = z / limit
    const face = sin(6.47 * a + phase + 1.8 * c) * cos(9.38 * b - 2.31 * c)
    const seam = b + 0.099 * a - 0.144 * c + 0.041 * face
    const cleft = abs(a + 0.281 * c - 0.13 * b - (style ? -0.287 : 0.386) + 0.036 * face)
    const r =
      1 +
      0.049 * face -
      0.053 * exp(-275 * (seam - 0.21) ** 2) -
      0.115 * exp(-125 * cleft * cleft) +
      0.008 * sin(35 * seam + 0.6 * c)
    const crown = min(1, max(0, b * 3.8))
    const lift =
      crown *
      (0.033 * cos(8.4 * c + phase) +
        0.016 * face -
        0.077 * exp(-145 * cleft * cleft) +
        0.045 * Math.tanh((c - 0.19) * 14 + phase))
    positions.push(
      a * r + 0.095 * b,
      b * r + lift,
      c * r * (1 + 0.048 * cos(17.43 * seam + phase)) + 0.079 * a * b,
    )
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(model.index)
  g.computeVertexNormals()
  const shell = {
    position: g.attributes.position.array,
    normal: g.attributes.normal.array,
    index: g.index.array,
  }
  g.dispose()
  return (ledges[style] = shell)
}
