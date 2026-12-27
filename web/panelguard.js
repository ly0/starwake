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

  return (camera, width, height) => {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(screens.matrixWorld)
    for (const { index, point } of corners) {
      point.set(positions.getX(index), positions.getY(index), positions.getZ(index), 1).applyMatrix4(matrix)
      point.x = (point.w + point.x) * width * 0.5
      point.y = (point.w - point.y) * height * 0.5
    }
    return overlaps
  }
}
