// Light passing through one surveyed tree, in its own coordinate system.
// Bake both live sets together. The close twigs and every distant view
// read the same fit, even while the live boughs are folding into the stem.
import { Uint8BufferAttribute } from 'three'

const w = 20,
  h = 28,
  area = w * w,
  cells = area * h
const step = 24,
  half = (w - 1) * 0.5
export const crownGirth = 0.35
const radius = crownGirth * step
const { sqrt, min, max, floor } = Math
const index = (x, y, z) => x + w * z + area * y

// Linear weights on the eight closest voxel centres. Leave one empty
// cell around the crown for rays arriving from outside.
function deposit(field, x, y, z, v) {
  const a = floor(x),
    b = floor(y),
    c = floor(z)
  const i = index(a, b, c)
  const p = x - a,
    q = y - b,
    r = z - c
  const a0 = v * (1 - q),
    a1 = v * q
  field[i] += (1 - p) * a0 * (1 - r)
  field[i + 1] += p * a0 * (1 - r)
  field[i + w] += (1 - p) * a0 * r
  field[i + w + 1] += p * a0 * r
  field[i + area] += (1 - p) * a1 * (1 - r)
  field[i + area + 1] += p * a1 * (1 - r)
  field[i + area + w] += (1 - p) * a1 * r
  field[i + area + w + 1] += p * a1 * r
}

function splat(g, matter) {
  const vertex = g.attributes.position.array
  const faces = g.index.array
  const uv = g.attributes.uv.array
  for (let j = 0; j < faces.length; j += 3) {
    const i = faces[j] * 3,
      u = faces[j + 1] * 3,
      v = faces[j + 2] * 3
    const x = half + vertex[i] * radius,
      y = 1.5 + step * vertex[i + 1],
      z = half + vertex[i + 2] * radius
    const ax = (vertex[u] - vertex[i]) * radius,
      ay = (vertex[u + 1] - vertex[i + 1]) * step,
      az = (vertex[u + 2] - vertex[i + 2]) * radius
    const bx = (vertex[v] - vertex[i]) * radius,
      by = (vertex[v + 1] - vertex[i + 1]) * step,
      bz = (vertex[v + 2] - vertex[i + 2]) * radius
    // The geometry carries a double-sided cutout, not a solid wedge.
    // Use half its area as mean projected area and a smaller fill for
    // needle sprays than for the broadleaf fans or the solid bole.
    const face = 0.25 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
    const tex = faces[j] * 2
    const opacity = uv[tex + 1] > 0.5 ? 0.49 : uv[tex] > 0.5 ? 0.69 : 1.83
    const count = Math.ceil(face * 6) + 1,
      dose = (face * opacity) / count
    for (let n = 0; n < count; n++) {
      const t = sqrt((n + 0.5) / count)
      const a = t * ((n * 0.61803398875 + 0.5) % 1),
        b = t - a
      const px = x + ax * a + bx * b,
        py = y + ay * a + by * b,
        pz = z + az * a + bz * b
      if (py >= 1 && py < h - 2) deposit(matter, px, py, pz, dose)
    }
  }
}

// Retain centres of projected area in small blocks of the lighting
// lattice. Coordinates are in the same local space as the live branches.
function crownSamples(matter) {
  const result = []
  const block = 2
  for (let y = 0; y < h; y += block)
    for (let z = 0; z < w; z += block)
      for (let x = 0; x < w; x += block) {
        let sum = 0, px = 0, py = 0, pz = 0
        for (let b = y; b < min(y + block, h); b++)
          for (let c = z; c < min(z + block, w); c++)
            for (let a = x; a < min(x + block, w); a++) {
              const weight = matter[index(a,b,c)]
              px += a * weight
              py += b * weight
              pz += c * weight
              sum += weight
            }
        if (sum > 0) result.push(
          (px / sum - half) / radius,
          (py / sum - 1.5) / step,
          (pz / sum - half) / radius,
          sum / (radius * radius),
        )
      }
  return new Float32Array(result)
}

// Symmetric quadrature on the sphere. The three rings of directions
// integrate equal radiance, and have isotropic second moments. Along
// each ray Beer extinction is additive in optical depth. Sweep toward
// the tree from its lit boundary, one pass per direction.
export function skyLattice(pieces, catchment) {
  const matter = new Float32Array(cells)
  for (const geometry of pieces) splat(geometry, matter)
  catchment?.push(crownSamples(matter))
  const optical = new Float32Array(cells)
  const moments = new Float32Array(cells * 4)
  for (let dy = -1; dy <= 1; dy++)
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const squared = dx * dx + dy * dy + dz * dz
        if (!squared) continue
        const distance = sqrt(squared),
          offset = index(dx, dy, dz)
        // 26-point Lebedev rule. The first vector moment fits visibility
        // in a direction, the scalar stores its spherical mean.
        const weight = squared === 1 ? 1 / 21 : squared === 2 ? 4 / 105 : 9 / 280
        const a = (3 * dx) / distance,
          b = (3 * dy) / distance,
          c = (3 * dz) / distance
        const stride = offset > 0 ? -1 : 1
        let row = offset > 0 ? h - 2 : 1
        for (let j = 2; j < h; j++, row += stride) {
          let line = offset > 0 ? w - 2 : 1
          for (let z = 2; z < w; z++, line += stride) {
            let i = index(offset > 0 ? w - 2 : 1, row, line)
            for (let x = 2; x < w; x++, i += stride) {
              const source = i + offset
              const depth = optical[source] + matter[source] * distance
              optical[i] = depth
              const light = weight * Math.exp(-depth - 0.5 * distance * matter[i])
              const p = 4 * i
              moments[p] += a * light
              moments[p + 1] += b * light
              moments[p + 2] += c * light
              moments[p + 3] += light
            }
          }
        }
      }
  return moments
}

function interpolate(data, i, x, y, z) {
  const a = 4 * w,
    b = 4 * area
  return (
    (1 - y) *
      ((1 - z) * (data[i] * (1 - x) + data[i + 4] * x) + z * (data[i + a] * (1 - x) + data[i + a + 4] * x)) +
    y *
      ((1 - z) * (data[i + b] * (1 - x) + data[i + b + 4] * x) +
        z * (data[i + b + a] * (1 - x) + data[i + b + a + 4] * x))
  )
}
export function skyProbes(samples, geometry) {
  const p = geometry.attributes.position
  const output = new Uint8Array(p.count * 4)
  for (let j = 0; j < p.count; j++) {
    const x = min(w - 2.001, max(1, half + radius * p.getX(j)))
    const y = min(h - 2.001, max(1, 1.5 + step * p.getY(j)))
    const z = min(w - 2.001, max(1, half + radius * p.getZ(j)))
    const a = floor(x),
      b = floor(y),
      c = floor(z)
    const base = 4 * index(a, b, c)
    for (let k = 0; k < 4; k++) {
      const light = interpolate(samples, base + k, x - a, y - b, z - c)
      const q = k < 3 ? 0.5 + 0.5 * light : light
      output[j * 4 + k] = Math.round(255 * max(0, min(1, q)))
    }
  }
  geometry.setAttribute('windowLight', new Uint8BufferAttribute(output, 4, true))
  return geometry
}
