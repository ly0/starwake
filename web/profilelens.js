import { Box3, Vector3 } from 'three'

// Reduce the rigid mesh once. Parts share these conservative bounds
// between pilots. Narrow sections at the bow need much less space than
// a radius covering the wings, especially for a three-quarter view.
const cache = new WeakMap()
// A capital nearly fills the height of a phone's remaining viewing area
// at well over 110 km. Let the computed frame establish the zoom scale.
export function watchDistance(frame, zoom) {
  return Math.max(frame.clearance || 0.23, frame.range * Math.min(4, Math.max(0.15, zoom)))
}
function sections(geometry) {
  let result = cache.get(geometry)
  if (result) return result
  const cells = new Map(),
    p = new Vector3(),
    v = geometry.attributes.position
  for (let i = 0; i < v.count; i++) {
    p.fromBufferAttribute(v, i)
    // Ten-unit models. Group vertices at most .5 along and 1.25 across.
    const key = (Math.floor(p.x * 2) * 128 + Math.floor(p.y * 0.8)) * 128 + Math.floor(p.z * 0.8)
    let box = cells.get(key)
    if (!box) cells.set(key, (box = new Box3()))
    box.expandByPoint(p)
  }
  result = new Float32Array(cells.size * 24)
  let offset = 0
  for (const { min, max } of cells.values()) {
    for (let j = 0; j < 8; j++) {
      result[offset++] = (j & 1 ? min : max).x
      result[offset++] = (j & 2 ? min : max).y
      result[offset++] = (j & 4 ? min : max).z
    }
  }
  cache.set(geometry, result)
  return result
}

// Find the tightest off-centre perspective frustum enclosing every
// corner of every occupied hull section. A point at depth d imposes
// |a-centre| <= k*(range+d). The intersection of these intervals
// first becomes non-empty at half their extreme separation divided by k.
export function profileLens(assembly, { left, right, top, bottom, focal }, { yaw, pitch }) {
  if (!assembly?.visible) return null
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const ex = (0.438 * Math.max(1, right - left)) / focal
  const ey = (0.438 * Math.max(1, bottom - top)) / focal
  const tip = new Vector3(),
    origin = new Vector3()
  assembly.updateWorldMatrix(true, true)
  origin.setFromMatrixPosition(assembly.matrixWorld)
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    near = Infinity
  assembly.traverseVisible((o) => {
    if (!o.isMesh || o.material.isShaderMaterial) return
    const corners = sections(o.geometry)
    for (let i = 0; i < corners.length; i += 3) {
      tip.fromArray(corners, i).applyMatrix4(o.matrixWorld).sub(origin)
      const a = c * tip.x + s * tip.z
      const along = s * tip.x - c * tip.z
      const b = cp * tip.y + sp * along
      const depth = cp * along - sp * tip.y
      minX = Math.min(minX, a + ex * depth)
      maxX = Math.max(maxX, a - ex * depth)
      minY = Math.min(minY, b + ey * depth)
      maxY = Math.max(maxY, b - ey * depth)
      near = Math.min(near, depth)
    }
  })
  if (!Number.isFinite(near)) return null
  const u = (minX + maxX) * 0.5,
    v = (minY + maxY) * 0.5
  // A fixed 50 m camera floor dwarfs a 4 m pod. Scale only the safe
  // standoff and near plane for close inspection, never the geometry.
  const fit = Math.max((maxX - minX) / (2 * ex), (maxY - minY) / (2 * ey))
  const standoff = Math.max(0.0004, Math.min(0.036, fit * 0.08))
  const clearance = Math.max(Math.min(0.05, fit * 0.25), standoff - near)
  const range = Math.max(clearance, fit)
  return {
    x: origin.x + u * c + v * s * sp,
    y: origin.y + v * cp,
    z: origin.z + u * s - v * c * sp,
    range,
    clearance,
    clipNear: Math.min(0.003, standoff / 2),
    ox: (left + right) * 0.5,
    oy: (top + bottom) * 0.5,
    n: 1,
  }
}
