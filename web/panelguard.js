import { Matrix4, Vector4 } from 'three'

// A pair of triangles per display. Keep the projected corners in homogeneous
// coordinates so a display that turns past the eye cannot wrap across the sky.
export function panelGuard(screens) {
  const positions = screens.geometry.getAttribute('position')
  const matrix = new Matrix4()
  const corners = []
  for (let i = 0; i < positions.count; i += 6) {
    for (const k of [0, 1, 2, 5]) corners.push({ index: i + k, point: new Vector4() })
  }

  // Four separating planes of the label rectangle, in CSS pixels. Ignore a
  // panel only if all four corners lie beyond the same edge or behind the eye.
  function overlaps(left, top, right, bottom) {
    for (let i = 0; i < corners.length; i += 4) {
      let outside = 31
      for (let j = i; j < i + 4 && outside; j++) {
        const { x, y, w } = corners[j].point
        outside &=
          (x < left * w ? 1 : 0) |
          (x > right * w ? 2 : 0) |
          (y < top * w ? 4 : 0) |
          (y > bottom * w ? 8 : 0) |
          (w <= 0 ? 16 : 0)
      }
      if (!outside) return true
    }
    return false
  }

  // The bridge uses the same four corners to place movable nameplates.
  // Clip each edge crossing the near plane before dividing by depth.
  const pool = []
  function reserve(boxes, width, height, near) {
    boxes.length = 0
    for (let i = 0; i < corners.length; i += 4) {
      let left = width, right = 0, top = height, bottom = 0
      let a = corners[i + 3].point
      for (let j = i; j < i + 4; j++) {
        const b = corners[j].point
        if (b.w >= near) {
          left = Math.min(left, b.x / b.w)
          right = Math.max(right, b.x / b.w)
          top = Math.min(top, b.y / b.w)
          bottom = Math.max(bottom, b.y / b.w)
        }
        if ((a.w < near) !== (b.w < near)) {
          const t = (near - a.w) / (b.w - a.w)
          const x = (a.x + (b.x - a.x) * t) / near
          const y = (a.y + (b.y - a.y) * t) / near
          left = Math.min(left, x)
          right = Math.max(right, x)
          top = Math.min(top, y)
          bottom = Math.max(bottom, y)
        }
        a = b
      }
      left = Math.max(0, left)
      right = Math.min(width, right)
      top = Math.max(0, top)
      bottom = Math.min(height, bottom)
      if (right <= left || bottom <= top) continue
      const rect = (pool[i / 4] ??= {})
      rect.left = left
      rect.right = right
      rect.top = top
      rect.bottom = bottom
      boxes.push(rect)
    }
  }

  return (camera, width, height, boxes) => {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(screens.matrixWorld)
    for (const { index, point } of corners) {
      point.set(positions.getX(index), positions.getY(index), positions.getZ(index), 1).applyMatrix4(matrix)
      point.x = (point.w + point.x) * width * 0.5
      point.y = (point.w - point.y) * height * 0.5
    }
    if (boxes) reserve(boxes, width, height, camera.near)
    return overlaps
  }
}
