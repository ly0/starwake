import * as T from 'three'

// The survey remains resident behind a turn. Only skip the tail of a
// draw when every skipped tree is already invisible in the vertex shader.
// Use exactly its translated root, including curvature and chart rotation.
// The sort affects cost only: even at the far side of the cache the same
// test works, and reversing direction can extend the draw on this frame.
export function branchCount(layer, count, range, matrix) {
  const data = layer.instanceMatrix.array,
    m = matrix.elements
  for (let i = count * 16 - 4; i >= 0; i -= 16) {
    const x = data[i],
      y = data[i + 1],
      z = data[i + 2]
    const a = m[0] * x + m[4] * y + m[8] * z + m[12]
    const b = m[2] * x + m[6] * y + m[10] * z + m[14]
    if (a * a + b * b > range * range) continue
    const high = m[1] * x + m[5] * y + m[9] * z + m[13]
    if (Math.abs(high) * 0.71 <= range) return (i + 4) / 16
  }
  return 0
}

// The sun uses a much narrower field than the cockpit. Bound a tree
// around the centre of its trunk, including all interpolated hillside
// heights. This pass only changes the instance count of the shadow draw.
export function branchShadows(layer, radius) {
  const frustum = new T.Frustum()
  const sphere = new T.Sphere()
  const matrix = new T.Matrix4()
  const bounds = new Float32Array(layer.instanceMatrix.count)
  let full
  layer.onBeforeShadow = (renderer, object, camera, light) => {
    full = layer.count
    matrix.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse).multiply(layer.matrixWorld)
    frustum.setFromProjectionMatrix(matrix)
    const data = layer.instanceMatrix.array
    while (layer.count) {
      const j = layer.count - 1,
        i = j * 16
      sphere.center.set(
        data[i + 12] + 0.41 * data[i + 4],
        data[i + 13] + 0.41 * data[i + 5],
        data[i + 14] + 0.41 * data[i + 6],
      )
      sphere.radius = bounds[j]
      if (frustum.intersectsSphere(sphere)) break
      layer.count--
    }
  }
  layer.onAfterShadow = () => {
    layer.count = full
  }
  return (j, items, i) => {
    const h = items[i + 1]
    let delta = 0
    for (let k = 7; k <= 12; k++) delta = Math.max(delta, Math.abs(items[i + k] - h))
    const lift = (delta * Math.hypot(items[i], radius + h, items[i + 2])) / (radius + h)
    bounds[j] = Math.hypot(items[i + 4] * 0.6, items[i + 5]) + lift + 1
  }
}
