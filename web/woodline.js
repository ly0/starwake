// The worker keeps a full survey behind the camera, so a turn never
// fetches scenery. Compact only the draw rows for this frame, in survey
// order. Every position is in the current survey's tangent frame.
import * as T from 'three'
import { branchCount } from './branchrange.js'

const dimensions = new WeakMap()
// Centre tree bounds between the roots and the leader, as in branchShadows.
const trunkCentre = 0.41
function envelope(geometry) {
  if (dimensions.has(geometry)) return dimensions.get(geometry)
  const { position, spine, fragmentRoot } = geometry.attributes
  let radial = 0,
    axial = 0,
    offset = 0
  // Deformed vertices are on segments between these endpoints.
  for (const a of [position, spine, fragmentRoot]) {
    if (!a) continue
    for (let j = 0; j < a.count; j++) {
      const x = a.getX(j),
        z = a.getZ(j)
      radial = Math.max(radial, x * x + z * z)
      axial = Math.max(axial, Math.abs(a.getY(j)))
      offset = Math.max(offset, Math.abs(a.getY(j) - trunkCentre))
    }
  }
  // Full storm and twig flex in branchVisibility, in mesh units.
  const spread = Math.sqrt(radial) * (spine ? 1.032 : 1) + (spine ? 0.076 : 0)
  const result = { side: spread * spread, up: axial * axial, shifted: offset * offset }
  dimensions.set(geometry, result)
  return result
}

// Both passes share each model's static vertices. Only transforms,
// colour and the six hillside heights depend on the list of instances.
export function shadowGeometry(source) {
  const geometry = new T.BufferGeometry()
  geometry.setIndex(source.index)
  for (const [key, attribute] of Object.entries(source.attributes)) {
    if (!attribute.isInstancedBufferAttribute) geometry.setAttribute(key, attribute)
  }
  return geometry
}

// On growth release only the old instance buffers. The other pass can
// still be using every static attribute, including the index.
export function freeRows(layer) {
  layer.dispose()
  const g = layer.geometry
  const { index, attributes } = g
  const { lowerRoot, upperRoot } = attributes
  g.index = null
  g.attributes = { lowerRoot, upperRoot }
  try {
    g.dispose()
  } finally {
    g.index = index
    g.attributes = attributes
  }
}

export function standBounds(radius, geometry, batch, twigs, centred = false) {
  const trunk = envelope(geometry)
  const crown = twigs ? envelope(twigs) : trunk
  const side = Math.max(trunk.side, crown.side)
  const up = centred ? Math.max(trunk.shifted, crown.shifted) : Math.max(trunk.up, crown.up)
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
  const reflection = new T.Frustum()
  const union = {
    intersectsBox: (box) => view.intersectsBox(box) || reflection.intersectsBox(box),
    intersectsSphere: (sphere) => view.intersectsSphere(sphere) || reflection.intersectsSphere(sphere),
  }
  const eye = { view, shadow: null }
  return (matrix, camera, light, mirror) => {
    if (!camera) return null
    local(view, camera, matrix)
    if (mirror) local(reflection, mirror, matrix)
    eye.view = mirror ? union : view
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

export function standRows(
  radius,
  layer,
  batch,
  shadowBounds,
  range = 0,
  bounds,
  empty = false,
  centred = !!bounds,
) {
  const { matrix: m, count } = batch
  const source = { instanceMatrix: { array: m } }
  const sphere = new T.Sphere()
  const radii = bounds || standBounds(radius, layer.geometry, batch)
  const indices = new Uint32Array(count)
  for (let i = 0; i < count; i++) indices[i] = i
  let previous = empty ? 0 : count
  return function trim(matrix, views, single) {
    const end = range ? branchCount(source, count, range, matrix) : count
    let n = 0,
      changed = false
    for (let j = 0; j < end; j++) {
      if (single || (views && (!layer.castShadow || views.shadow))) {
        const i = j * 16
        sphere.center.fromArray(m, i + 12)
        if (centred) {
          sphere.center.x += trunkCentre * m[i + 4]
          sphere.center.y += trunkCentre * m[i + 5]
          sphere.center.z += trunkCentre * m[i + 6]
        }
        sphere.radius = radii[j]
        if (single) {
          if (!single.intersectsSphere(sphere)) continue
        } else if (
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

// The far grass cards face the eye. Their roots travel along the local
// vertical from the fine grid to the parent surface. The same box must
// include both ends, even for a cell reused on a different hillside.
export function pastureBounds(field, box = new T.Box3()) {
  const { position, stemFrame, pasture } = field.geometry.attributes
  const p = new T.Vector3()
  let radius = 0
  for (let i = 0; i < position.count; i++) {
    const centre = p.fromBufferAttribute(stemFrame, i).length()
    radius = Math.max(radius, centre + stemFrame.getW(i) * p.fromBufferAttribute(position, i).length())
  }
  const m = field.instanceMatrix.array
  let scale = 0
  box.makeEmpty()
  for (let j = 0; j < field.count; j++) {
    const i = j * 16
    p.fromArray(m, i + 12).add(field.position)
    box.expandByPoint(p)
    const rise = pasture.getX(j)
    const step = rise / m[i + 5]
    p.x += step * m[i + 4]
    p.y += rise
    p.z += step * m[i + 6]
    box.expandByPoint(p)
    // Bound the transformed card by the Frobenius norm, independent
    // of its azimuth, inclination and the relative scale of the axes.
    let squared = 0
    for (let k = 0; k < 12; k++) squared += m[i + k] * m[i + k]
    scale = Math.max(scale, squared)
  }
  return box.expandByScalar(radius * Math.sqrt(scale) + 0.25)
}

const brushDimensions = new WeakMap()
function brushExtent(geometry) {
  if (brushDimensions.has(geometry)) return brushDimensions.get(geometry)
  const positions = geometry.attributes.position
  // For a storm of strength one, the largest offsets of a stem in
  // stratum are (.179, .036, .034) times its positive tip height.
  // Distance fade contracts that entire shape towards the same pivot.
  let extent = 0
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i)
    extent = Math.max(extent, Math.hypot(x, y, z) + 0.2 * Math.max(0, y))
  }
  brushDimensions.set(geometry, extent)
  return extent
}

// The distance portraits keep their original order, including roots
// beyond the close model. A near plant can cast into the view from
// outside it, so each pass compacts its own prefix of that survey.
export function brushRows(colour, depth, source, count, reach, ceiling) {
  const matrices = source.instanceMatrix.array
  const colors = source.instanceColor.array
  const sphere = new T.Sphere()
  const pivot = new T.Vector3()
  const bounds = new Float32Array(count)
  const extent = brushExtent(colour.geometry)
  for (let k = 0; k < count; k++) {
    const base = k * 16
    let scale = 0
    for (let j = 0; j < 12; j += 4) {
      const off = base + j
      scale += matrices[off] ** 2 + matrices[off + 1] ** 2 + matrices[off + 2] ** 2
    }
    // Frobenius norm also bounds an inclined or non-uniform basis.
    bounds[k] = extent * Math.sqrt(scale) + 0.625
  }
  function list(layer) {
    const ids = new Uint32Array(count)
    let prior = 0,
      changed = false,
      n = 0
    return {
      push(k) {
        if (ids[n] !== k) changed = true
        ids[n++] = k
      },
      publish() {
        layer.count = n
        layer.visible = n > 0
        if (n && (changed || n > prior)) {
          gather(layer.instanceMatrix, matrices, ids, n)
          gather(layer.instanceColor, colors, ids, n)
        }
        prior = n
        changed = false
        n = 0
      },
    }
  }
  const eye = list(colour),
    sun = list(depth)
  return function trim(frame, views) {
    const split = views?.shadow && views.shadowLayer != null
    colour.castShadow = !split
    if (split) depth.layers.set(views.shadowLayer)
    for (let k = 0; k < count; k++) {
      sphere.center.fromArray(matrices, k * 16 + 12)
      pivot.copy(sphere.center).applyMatrix4(frame)
      if (
        Math.abs(pivot.y) > ceiling + 0.625 ||
        pivot.x * pivot.x + pivot.z * pivot.z > (reach + 0.625) ** 2
      )
        continue
      sphere.radius = bounds[k]
      if (!split) {
        // Without a separate depth camera, keep the union. With no
        // shadow frustum assume every nearby plant may cast.
        if (!views?.shadow || views.view.intersectsSphere(sphere) || views.shadow.intersectsSphere(sphere))
          eye.push(k)
      } else {
        if (views.view.intersectsSphere(sphere)) eye.push(k)
        if (views.shadow.intersectsSphere(sphere)) sun.push(k)
      }
    }
    eye.publish()
    sun.publish()
  }
}
