import { gridBasis } from './heightfield.js'

// Orient each tree, rock and grass tuft to the actual ground vertical.
// Write directly in the column-major order of the instance attribute.
export function plantingFrame(radius, origin) {
  const frame = gridBasis(origin)
  const nx = frame.e[1],
    ny = frame.u[1],
    nz = -frame.n[1]
  return function place(m, j, x, y, z, yaw, width, height, depth = width, cell) {
    const v = radius + y
    const inverse = 1 / Math.sqrt(x * x + v * v + z * z)
    const ux = x * inverse,
      uy = v * inverse,
      uz = z * inverse
    let ex = ny * uz - nz * uy,
      ey = nz * ux - nx * uz,
      ez = nx * uy - ny * ux
    const len = ex * ex + ey * ey + ez * ez
    if (len < 1e-20) {
      ex = 1
      ey = ez = 0
    } else {
      const scale = 1 / Math.sqrt(len)
      ex *= scale
      ey *= scale
      ez *= scale
    }
    const sx = ey * uz - ez * uy,
      sy = ez * ux - ex * uz,
      sz = ex * uy - ey * ux
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const i = j * 16
    m[i] = (ex * c - sx * s) * width
    m[i + 1] = (ey * c - sy * s) * width
    m[i + 2] = (ez * c - sz * s) * width
    m[i + 3] = 0
    m[i + 4] = ux * height
    m[i + 5] = uy * height
    m[i + 6] = uz * height
    m[i + 7] = 0
    m[i + 8] = (ex * s + sx * c) * depth
    m[i + 9] = (ey * s + sy * c) * depth
    m[i + 10] = (ez * s + sz * c) * depth
    m[i + 11] = 0
    // The axes above need the full position on the sphere. A grass
    // cell supplies its own translation through its parent mesh.
    m[i + 12] = cell ? x - cell.x : x
    m[i + 13] = y
    m[i + 14] = cell ? z - cell.z : z
    m[i + 15] = 1
  }
}
