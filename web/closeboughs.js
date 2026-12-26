import * as T from 'three'
import { branchShadows } from './branchrange.js'
import { freeRows } from './woodline.js'

// Only the plants inside the volume of the nearest level need solid
// twigs. The latest survey can be from before a turn. Test the same
// transformed root as the vertex shader, not the old order of the rows.
const reach = 119
export function inCrown(x, y, z, m) {
  const a = m[0] * x + m[4] * y + m[8] * z + m[12]
  if (Math.abs(a) > reach) return false
  const b = m[2] * x + m[6] * y + m[10] * z + m[14]
  if (a * a + b * b > reach * reach) return false
  const alt = m[1] * x + m[5] * y + m[9] * z + m[13]
  return Math.abs(alt) * 0.71 <= reach
}
export function nearCrown(geometry, wood, shadeMap) {
  const layer = new T.InstancedMesh(geometry, wood, 0)
  layer.customDepthMaterial = shadeMap
  layer.frustumCulled = false
  layer.castShadow = true
  layer.receiveShadow = true
  layer.visible = false
  layer.name = 'Crown wood'
  let source, sourceBounds, bounds, dirty
  const rows = []
  function allocate(capacity) {
    if (layer.instanceMatrix.count) {
      freeRows(layer)
    }
    const attr = (w) =>
      new T.InstancedBufferAttribute(new Float32Array(w * capacity), w).setUsage(T.DynamicDrawUsage)
    layer.instanceMatrix = attr(16)
    layer.instanceColor = attr(3)
    geometry.setAttribute('lowerRoot', attr(3))
    geometry.setAttribute('upperRoot', attr(4))
    bounds = branchShadows(layer)
  }
  function collect(write, read, tag = false) {
    const size = write.itemSize
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i] * size,
        b = i * size
      for (let j = 0; j < size; j++) write.array[b + j] = read.array[a + j]
      if (tag) write.array[b + 3] = 6
    }
    write.clearUpdateRanges()
    write.addUpdateRange(0, size * rows.length)
    write.needsUpdate = true
  }
  function update(root) {
    const count = source?.count || 0
    let n = 0
    if (count) {
      const src = source.instanceMatrix.array
      for (let j = 0; j < count; j++) {
        const start = j * 16 + 12
        if (!inCrown(src[start], src[start + 1], src[start + 2], root.elements)) continue
        if (rows[n] !== j) dirty = true
        rows[n++] = j
      }
    }
    if (rows.length !== n) dirty = true
    rows.length = n
    layer.visible = !!n
    layer.count = n
    if (!dirty || !n) return
    if (n > layer.instanceMatrix.count) allocate(Math.max(24, Math.ceil(1.5 * n)))
    collect(layer.instanceMatrix, source.instanceMatrix)
    collect(layer.instanceColor, source.instanceColor)
    collect(geometry.attributes.lowerRoot, source.geometry.attributes.lowerRoot)
    collect(geometry.attributes.upperRoot, source.geometry.attributes.upperRoot, true)
    for (let i = 0; i < n; i++) bounds[i] = sourceBounds[rows[i]]
    dirty = false
  }
  function align(l, b) {
    layer.visible = false
    source = l
    sourceBounds = b
    dirty = true
  }
  function dispose() {
    layer.dispose()
    geometry.dispose()
  }
  return { layer, align, update, dispose }
}
