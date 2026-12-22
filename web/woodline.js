// The worker keeps a full survey behind the camera, so a turn never
// fetches scenery. Compact only the draw rows for this frame, in survey
// order. Every position is in the current survey's tangent frame.
import * as T from 'three'
import { branchCount } from './branchrange.js'

const dimensions = new WeakMap()
function envelope(geometry) {
  if (dimensions.has(geometry)) return dimensions.get(geometry)
  const { position, spine, fragmentRoot } = geometry.attributes
  let radial = 0,
    axial = 0
  // Deformed vertices are on segments between these endpoints.
  for (const a of [position, spine, fragmentRoot]) {
    if (!a) continue
    for (let j = 0; j < a.count; j++) {
      const x = a.getX(j),
        z = a.getZ(j)
      radial = Math.max(radial, x * x + z * z)
      axial = Math.max(axial, Math.abs(a.getY(j)))
    }
  }
  // Full storm and twig flex in branchVisibility, in mesh units.
  const spread = Math.sqrt(radial) * (spine ? 1.032 : 1) + (spine ? 0.076 : 0)
  const result = { side: spread * spread, up: axial * axial }
  dimensions.set(geometry, result)
  return result
}

export function standBounds(radius, geometry, batch) {
  const { side, up } = envelope(geometry)
  const { matrix: m, upper, lower, count } = batch
  const bounds = new Float32Array(count)
  for (let j = 0; j < count; j++) {
    const i = j * 16
    const x = m[i + 12],
      y = m[i + 13],
      z = m[i + 14]
    const width2 = m[i] * m[i] + m[i + 1] * m[i + 1] + m[i + 2] * m[i + 2]
    const depth2 = m[i + 8] * m[i + 8] + m[i + 9] * m[i + 9] + m[i + 10] * m[i + 10]
    const height2 = m[i + 4] * m[i + 4] + m[i + 5] * m[i + 5] + m[i + 6] * m[i + 6]
    let lift = 0
    for (let k = 0; k < 3; k++) {
      lift = Math.max(lift, Math.abs(lower[3 * j + k] - y), Math.abs(upper[4 * j + k] - y))
    }
    // mountHeight interpolates any two of six surveyed elevations.
    // Convert the maximum vertical excursion to radial displacement.
    lift *= Math.sqrt(1 + (x * x + z * z) / ((radius + y) * (radius + y)))
    bounds[j] = Math.sqrt(side * Math.max(width2, depth2) + up * height2) + lift + 1
  }
  return bounds
}

export function surveyViews() {
  const view = new T.Frustum(),
    sun = new T.Frustum()
  const pv = new T.Matrix4()
  function local(f, c, m) {
    pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(m)
    f.setFromProjectionMatrix(pv)
  }
  const eye = { view, shadow: null }
  return (matrix, camera, light) => {
    if (!camera) return null
    local(view, camera, matrix)
    eye.shadow = null
    if (light?.castShadow) {
      // This is the same orthographic camera used by the renderer.
      // Read the current sunlight before the depth pass, not last frame.
      light.updateMatrixWorld(true)
      light.target.updateMatrixWorld(true)
      light.shadow.updateMatrices(light)
      local(sun, light.shadow.camera, matrix)
      eye.shadow = sun
    }
    return eye
  }
}

function gather(dst, source, indices, count) {
  const { array, itemSize } = dst
  for (let k = 0; k < count; k++) {
    let from = indices[k] * itemSize,
      to = k * itemSize
    for (let end = to + itemSize; to < end; to++) array[to] = source[from++]
  }
  dst.clearUpdateRanges()
  dst.addUpdateRange(0, itemSize * count)
  dst.needsUpdate = true
}

export function standRows(radius, layer, batch, shadowBounds, range = 0) {
  const { matrix: m, count } = batch
  const source = { instanceMatrix: { array: m } }
  const sphere = new T.Sphere()
  const radii = standBounds(radius, layer.geometry, batch)
  const indices = new Uint32Array(count)
  for (let i = 0; i < count; i++) indices[i] = i
  let previous = count
  return function trim(matrix, views) {
    const end = range ? branchCount(source, count, range, matrix) : count
    let n = 0,
      changed = false
    for (let j = 0; j < end; j++) {
      if (views && (!layer.castShadow || views.shadow)) {
        sphere.center.fromArray(m, j * 16 + 12)
        sphere.radius = radii[j]
        if (
          !views.view.intersectsSphere(sphere) &&
          !(layer.castShadow && views.shadow.intersectsSphere(sphere))
        )
          continue
      }
      if (indices[n] !== j) changed = true
      indices[n++] = j
    }
    layer.count = n
    layer.visible = n > 0
    changed ||= n > previous
    const reset = n !== previous || changed
    previous = n
    if (changed) {
      gather(layer.instanceMatrix, m, indices, n)
      gather(layer.instanceColor, batch.color, indices, n)
      gather(layer.geometry.attributes.lowerRoot, batch.lower, indices, n)
      gather(layer.geometry.attributes.upperRoot, batch.upper, indices, n)
      if (shadowBounds) for (let j = 0; j < n; j++) shadowBounds[j] = batch.bounds[indices[j]]
    }
    return reset
  }
}

// The far meadow uses the whole cell. The near fans have many more
// triangles but do not cast a depth pass. Keep their original roots,
// colour and twelve foot heights separate from the visible subset.
export function bladeRows(layer) {
  const field = layer.field
  const { tussock, position, footA, footB, footC, pasture } = layer.geometry.attributes
  const original = [footA, footB, footC].map((a) => new Float32Array(a.array.length))
  const contacts = [footA, footB, footC]
  const indices = new Uint32Array(layer.instanceMatrix.count)
  const radius = new Float32Array(indices.length)
  const displacement = new Float32Array(indices.length)
  const sphere = new T.Sphere()
  let reach = 0,
    tip = 0,
    previous = -1
  for (let i = 0; i < position.count; i++) {
    const h = Math.max(0, position.getY(i))
    tip = Math.max(tip, h)
    // Account for all three gust axes and the largest tip depression
    // in bendStalk. The shader contracts each blade onto its own heel.
    reach = Math.max(
      reach,
      Math.hypot(tussock.getX(i), tussock.getY(i)),
      Math.hypot(position.getX(i), position.getY(i), position.getZ(i)) + 0.49 * h * h + 0.58 * h,
    )
  }
  function reset() {
    previous = -1
    for (let k = 0; k < 3; k++) original[k].set(contacts[k].array.subarray(0, 4 * field.count))
    const m = field.instanceMatrix.array
    for (let j = 0; j < field.count; j++) {
      let depth = 0
      for (let k = 0; k < 3; k++)
        for (let u = 0; u < 4; u++) depth = Math.max(depth, Math.abs(original[k][4 * j + u]))
      const i = j * 16
      const s = Math.max(
        Math.hypot(m[i], m[i + 1], m[i + 2]),
        Math.hypot(m[i + 4], m[i + 5], m[i + 6]),
        Math.hypot(m[i + 8], m[i + 9], m[i + 10]),
      )
      radius[j] = (reach + depth) * s + 0.25
      displacement[j] = tip * s
    }
  }
  function trim(view, wash) {
    const m = field.instanceMatrix.array,
      x = field.position.x,
      z = field.position.z
    // max r * 1.66 * 2^(-.68*r²) is below 1.04. Bound both
    // projections even where the chart axes are oblique to the jets.
    let flow = 0
    for (let i = 0; i < (wash?.jetCount.value || 0); i++) flow += 1.4 * Math.abs(wash.jets.value[i].w)
    let n = 0,
      changed = false
    for (let j = 0; j < field.count; j++) {
      const i = j * 16 + 12
      sphere.center.set(x + m[i], m[i + 1], z + m[i + 2])
      sphere.radius = radius[j] + displacement[j] * flow
      if (view && !view.intersectsSphere(sphere)) continue
      if (indices[n] !== j) changed = true
      indices[n++] = j
    }
    layer.visible = n > 0
    layer.count = n
    if (n && (changed || n > previous)) {
      gather(layer.instanceMatrix, m, indices, n)
      gather(layer.instanceColor, field.instanceColor.array, indices, n)
      gather(pasture, field.geometry.attributes.pasture.array, indices, n)
      for (let k = 0; k < 3; k++) gather(contacts[k], original[k], indices, n)
    }
    previous = n
  }
  return { reset, trim }
}
