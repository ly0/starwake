// Near-field grass follows the same four contacts as the leg solver.
// Keep the deformation on the ground, even as the observer moves,
// a tile is replaced or a different tuft comes into the frustum.
import * as T from 'three'
import { basis, smooth } from './geodesy.js'
import { localFrame } from './lowerair.js'
import { localPoint } from './terrainkit.js'

const { abs, floor, ceil, sqrt, sin, cos, exp, min, max } = Math
const pitch = 0.1
// Re-anchor within 2 km so even the negative offsets are unique.
const address = (i, j) => j * 65536 + i

export function footfalls(c) {
  const cells = new Map()
  let soles = new Map()
  const ground = new T.Matrix4(),
    toObserver = new T.Matrix3(),
    toChart = new T.Matrix3()
  const tuft = new T.Vector3(),
    push = new T.Vector3()
  const ankle = new T.Vector3(),
    forward = new T.Vector3()
  let patch,
    axes,
    last = -Infinity

  // East / up / south at a moving position, measured in one persistent
  // tangent. Transform with double precision before selecting a 10 cm cell.
  function from(at, origin) {
    return new T.Matrix4().setFromMatrix3(localFrame(at).premultiply(axes)).setPosition(...origin)
  }

  function contacts(v, next) {
    const origin = localPoint(patch, c.R, v.at, v.height)
    const eye = ground.elements
    if (abs(origin[0] - eye[12]) > 14 || abs(origin[2] - eye[14]) > 14 || abs(origin[1] - eye[13]) > 32)
      return
    const body = from(v.at, origin)
    const scale = v.small ? 0.59 : 1
    const r = scale * (v.kind === 4 ? 0.51 : 0.61)
    for (let j = 0; j < 4; j++) {
      const row = v.feet[j]
      const k = row[4] * 0.001
      const lift = 16 * k * k * (1 - k) * (1 - k) * row[5] * 0.001
      const force = 1 - smooth((lift / scale - 0.012) / 0.195)
      const { x, y, z } = ankle.set(row[0], row[1], row[2]).multiplyScalar(0.001).applyMatrix4(body)
      if ((x - eye[12]) ** 2 + (z - eye[14]) ** 2 > 100) continue
      const yaw = row[3] * 0.001
      forward.set(sin(yaw), 0, -cos(yaw)).transformDirection(body)
      next.set(v.id * 4 + j, { x, y, z, dx: forward.x, dz: forward.z, r, force })
    }
  }

  function press(a, b, t) {
    const force = a.force + (b.force - a.force) * t
    if (force < 0.001) return
    const x = a.x + (b.x - a.x) * t,
      z = a.z + (b.z - a.z) * t,
      y = a.y + (b.y - a.y) * t
    const ex = 0.14 * (a.dx + (b.dx - a.dx) * t),
      ez = 0.14 * (a.dz + (b.dz - a.dz) * t)
    const r = b.r
    const endX = floor((x + r) / pitch),
      endZ = floor((z + r) / pitch)
    for (let j = ceil((z - r) / pitch); j <= endZ; j++) {
      const v = (j * pitch - z) / r
      for (let i = ceil((x - r) / pitch); i <= endX; i++) {
        const u = (i * pitch - x) / r
        const s = u * u + v * v
        if (s >= 1) continue
        const weight = force * (1 - smooth((s - 0.05) / 0.95))
        if (weight < 0.001) continue
        const key = address(i, j)
        let p = cells.get(key)
        if (!p) {
          p = { x: 0, z: 0, down: 0, y, load: 0, dx: 0, dz: 0, sy: 0 }
          cells.set(key, p)
        }
        const reach = weight / sqrt(0.045 + (u + ex) ** 2 + (v + ez) ** 2)
        p.dx += reach * (u + ex)
        p.dz += reach * (v + ez)
        p.sy += y * weight
        p.load += weight
      }
    }
  }

  function settle(fast, slow) {
    for (const [key, p] of cells) {
      if (p.load > 0) {
        const bend = 1.25 * min(1, p.load)
        const reach = sin(bend) / p.load
        const down = 1 - cos(bend)
        const rate = down > p.down ? fast : slow
        p.down += (down - p.down) * rate
        p.x += (p.dx * reach - p.x) * rate
        p.z += (p.dz * reach - p.z) * rate
        p.y = p.sy / p.load
        p.load = p.dx = p.dz = p.sy = 0
      } else {
        p.down *= 1 - slow
        p.x *= 1 - slow
        p.z *= 1 - slow
        if (p.down + abs(p.x) + abs(p.z) < 0.001) cells.delete(key)
      }
    }
  }

  function update(at, h, t, life, reset) {
    let elapsed = t - last
    last = t
    let offset = patch && localPoint(patch, c.R, at, h)
    const cut =
      !patch ||
      reset ||
      elapsed < 0 ||
      elapsed > 0.3 ||
      abs(offset[0]) > 2000 ||
      abs(offset[2]) > 2000 ||
      abs(offset[1] - h) > 2000
    if (cut) {
      patch = basis(at)
      axes = localFrame(at).transpose()
      cells.clear()
      soles.clear()
      elapsed = 0
      offset = [0, h, 0]
    }
    ground.copy(from(at, offset))
    toObserver.setFromMatrix4(ground).transpose()
    if (!cut && elapsed === 0) return cells.size ? bend : null
    if (!life?.length && !cells.size) {
      soles.clear()
      return null
    }
    const next = new Map()
    for (const v of life ?? []) {
      if ((v.kind !== 3 && v.kind !== 4) || v.feet?.length !== 4 || abs(v.height - h) > 28) continue
      contacts(v, next)
    }
    if (next.size || cells.size) {
      // Integrate along the moving sole, even on a slower frame.
      const count = max(1, ceil(elapsed * 120 - 1e-6))
      const dt = elapsed / count
      const fast = dt ? 1 - exp(-dt / 0.05) : 1
      const slow = dt ? 1 - exp(-dt / 0.27) : 1
      for (let i = 0; i < count; i++) {
        for (const [id, b] of next) {
          const a = soles.get(id)
          const linked = a && (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 9
          press(linked ? a : b, b, (i + 0.5) / count)
        }
        settle(fast, slow)
      }
    }
    soles = next
    return cells.size ? bend : null
  }

  function bend(p, a, b, frame) {
    const d2 = p.x * p.x + p.z * p.z
    if (d2 >= 81) return
    tuft.copy(p).applyMatrix4(ground)
    const x = tuft.x / pitch,
      z = tuft.z / pitch
    const j = floor(z),
      i = floor(x)
    const u = x - i,
      v = z - j
    const h = tuft.y
    const weight = 1 - smooth((d2 - 25) / 56)
    let dx = 0,
      dz = 0,
      down = 0
    for (let q = 0; q < 4; q++) {
      const cell = cells.get(address(i + (q & 1), j + (q >> 1)))
      if (!cell) continue
      const w =
        weight *
        (q & 1 ? u : 1 - u) *
        (q < 2 ? 1 - v : v) *
        (1 - smooth((abs(cell.y - h) - 0.47) / 0.53))
      dx += cell.x * w
      dz += cell.z * w
      down += cell.down * w
    }
    if (down <= 0) return
    // Bend the height axis only. All vertices in the root plane
    // retain their planting positions, in both light and depth passes.
    const a0 = a[b + 4],
      a1 = a[b + 5],
      a2 = a[b + 6]
    const scale = sqrt(a0 * a0 + a1 * a1 + a2 * a2)
    toChart.setFromMatrix4(frame).transpose()
    push.set(dx, 0, dz).applyMatrix3(toObserver).applyMatrix3(toChart)
    a[b + 4] = (1 - down) * a0 + scale * push.x
    a[b + 5] = (1 - down) * a1 + scale * push.y
    a[b + 6] = (1 - down) * a2 + scale * push.z
  }
  return update
}
