// A one-dimensional lower bound on the apparent terrain silhouette.
// Treat a patch as solid only below BOTH endpoints of its geomorph.
import * as T from 'three'
import { half, pitch } from './heightfield.js'
const { floor, ceil, min, max, abs } = Math
// Four faces looking down the axes in the terrain's tangent frame.
export const bins = 192
export function skyline() {
  const data = new Float32Array(bins * 4)
  function clear() {
    data.fill(-1e6)
  }
  clear()
  function face(which, l, r, a, b, y) {
    if (b <= 3 || l >= b || r <= -b) return
    const near = max(3, a),
      far = b
    if (!(far > near)) return
    // Intersect every bearing in a bin. Partial bins at either
    // end and the interior cutouts of the clipmap stay uncovered.
    const left = max(0, ceil((1 + l / (l < 0 ? near : far)) * (bins / 2)))
    const right = min(bins, floor((1 + r / (r < 0 ? far : near)) * (bins / 2)))
    const slope = y / (y < 0 ? near : far)
    const offset = bins * which
    for (let j = offset + left; j < offset + right; j++) if (data[j] < slope) data[j] = slope
  }
  function cover(left, right, top, bottom, y) {
    if (!(left < right && top < bottom && Number.isFinite(y))) return
    face(0, left, right, top, bottom, y)
    face(1, left, right, -bottom, -top, y)
    face(2, top, bottom, left, right, y)
    face(3, top, bottom, -right, -left, y)
  }
  return { data, cover, clear }
}

// A terrain post on the spherical gnomonic chart has tangent coordinate
// x*(R+y)/R. Shrink the rectangle to its interior to cover the lateral
// displacement as well as both endpoints of each interpolated height.
export function crestFrame(radius, terrain, tiles, material) {
  const mask = skyline(),
    eye = new T.Vector3()
  const inverse = new T.Matrix4()
  // A low ray is blocked only when it starts above the surface. Check
  // every patch touched by the near plane, including an off-axis lens.
  // Fail open if this part of the new survey is still arriving.
  function above(cam) {
    const p = cam.projectionMatrix.elements
    const reach = cam.near * Math.hypot(1, (1 + abs(p[8])) / p[0], (1 + abs(p[9])) / p[5]) + 0.12
    if (!(reach < 2.8)) return false
    const scale = radius / (radius + eye.y),
      x = eye.x * scale,
      z = eye.z * scale
    const width = (reach * (radius + max(abs(x), abs(z)))) / (radius + eye.y - reach) + 0.12
    for (let level = 0; level < min(5, tiles.length); level++) {
      const tile = tiles[level],
        step = pitch(level)
      if (!tile.stone.visible) continue
      const tx = (x - tile.x) / step + half,
        tz = (z - tile.z) / step + half,
        d = width / step
      if (min(tx, tz, half * 2 - tx, half * 2 - tz) < d) continue
      if (tile.left != null && max(abs(tx - half - tile.left), abs(tz - half - tile.top)) <= half / 2 + d)
        continue
      const patch = tile.limits.hills()
      if (!patch) return false
      const { span, across, layers } = patch
      for (let j = floor((tz - d) / span); j <= floor((tz + d) / span); j++) {
        for (let k = floor((tx - d) / span); k <= floor((tx + d) / span); k++) {
          if (!(layers[2 * (j * across + k) + 1] < eye.y - reach)) return false
        }
      }
      return true
    }
    return false
  }
  function prepare(cam, height, out) {
    if (
      !cam ||
      !terrain.visible ||
      !material.visible ||
      !material.depthWrite ||
      material.opacity !== 1 ||
      cam.near > 1 ||
      radius < 100000 ||
      height < 0 ||
      height > 2450
    )
      return
    inverse.copy(terrain.matrix).invert()
    eye.copy(cam.position).applyMatrix4(inverse)
    if (!(abs(eye.x) + abs(eye.z) < 18000 && abs(eye.y) < 3500)) return
    if (!above(cam)) return
    out.setFromMatrix4(inverse)
    mask.clear()
    // For rays within 0.6 of horizontal, ground inside this radius
    // lies well in front of even the nearest possible cloud base.
    const reach = (2770 - height - 4) * 0.74
    let active = false
    for (let level = 0; level < min(5, tiles.length); level++) {
      const tile = tiles[level]
      const patch = tile.limits.hills()
      if (!patch || !tile.stone.visible) continue
      const { span, across, layers } = patch
      const step = pitch(level),
        size = span * step
      const left = tile.x - half * step,
        top = tile.z - half * step
      const skip = tile.left != null
      const u = half / 2 + tile.left,
        v = half / 2 + tile.top
      for (let j = 0; j < across * across; j++) {
        const ix = (j % across) * span,
          iz = floor(j / across) * span
        if (skip && ix + span > u && ix < u + half && iz + span > v && iz < v + half) continue
        const lo = layers[2 * j],
          hi = layers[2 * j + 1]
        const x = left + ix * step,
          z = top + iz * step
        const scale = max(abs(lo), abs(hi)) / radius
        const inset = 0.2 + (max(abs(x), abs(z)) + size) * scale
        const dx = x - eye.x,
          dz = z - eye.z
        const mx = abs(dx + size * 0.5) + size * 0.5,
          mz = abs(dz + size * 0.5) + size * 0.5
        if (mx * mx + mz * mz > reach * reach) continue
        if (lo - eye.y < -0.2 * (mx + mz)) continue
        mask.cover(dx + inset, dx + size - inset, dz + inset, dz + size - inset, lo - eye.y - 0.34)
        active = true
      }
    }
    if (active) return mask.data
  }
  return prepare
}
