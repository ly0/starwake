import * as T from 'three'

// The static Sun projection keeps the complete port. For the eye and
// short-range shadow map group consecutive pieces in the same bay, so
// hiding a distant pier also removes its piping, platforms and sheds.
export function bayBatches() {
  const parts = []
  const replaced = new Set()
  const cameraSpace = new T.Matrix4(),
    clip = new T.Frustum()
  const origin = new T.Vector3(),
    camera = new T.Vector3()
  const near = new T.Sphere(),
    centre = new T.Vector3()
  function visible(sphere) {
    // In the terrain tangent the local light is 355 m up-Sun, with a
    // 350 m square frustum extending to 780 m. Include its corners, even
    // behind the pilot, to avoid losing shadows when turning one's head.
    if (sphere.center.distanceToSquared(origin) < (515 + sphere.radius) ** 2) return true
    // Pad the side planes so a fastening entering view is ready to draw.
    near.copy(sphere)
    near.radius += 34
    return clip.intersectsSphere(near)
  }
  function pack(mesh, rows) {
    const chunks = []
    const fields = [mesh.instanceMatrix, mesh.instanceColor, mesh.geometry.getAttribute('plate')]
    for (const a of fields) a.setUsage(T.DynamicDrawUsage)
    const full = fields.map((a) => a.array.slice())
    const box = new T.Box3()
    for (let i = 0; i < rows.length;) {
      let end = i
      box.makeEmpty()
      while (end < rows.length && rows[end].bay === rows[i].bay && end - i < 144) {
        // Bound the bevel as well as the unit block, including sloping
        // girders that cross two or more bays in the port frame.
        const e = rows[end++].matrix.elements
        centre.set(e[12], e[13], e[14])
        const dx = 0.54 * (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8]))
        const dy = 0.54 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9]))
        const dz = 0.54 * (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10]))
        box.expandByPoint(near.center.set(centre.x - dx, centre.y - dy, centre.z - dz))
        box.expandByPoint(near.center.set(centre.x + dx, centre.y + dy, centre.z + dz))
      }
      chunks.push({
        bay: rows[i].bay,
        count: end - i,
        bounds: box.getBoundingSphere(new T.Sphere()),
        source: fields.map(({ itemSize }, j) => full[j].subarray(i * itemSize, end * itemSize)),
        offset: i,
      })
      i = end
    }
    mesh.frustumCulled = false
    parts.push({ mesh, fields, chunks })
  }
  function update(transform, eye) {
    cameraSpace.copy(transform).invert()
    origin.setFromMatrixPosition(cameraSpace)
    camera.copy(eye.position).applyMatrix4(cameraSpace)
    cameraSpace.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).multiply(transform)
    clip.setFromProjectionMatrix(cameraSpace)
    for (const { mesh, fields, chunks } of parts) {
      if (!mesh.visible) continue
      let dst = 0,
        first = Infinity,
        end = 0
      for (const chunk of chunks) {
        if (replaced.has(chunk.bay) || !visible(chunk.bounds)) {
          // Its old slot can be overwritten by any later visible chunk.
          chunk.offset = -1
          continue
        }
        if (dst !== chunk.offset) {
          first = Math.min(first, dst)
          for (let j = 0; j < fields.length; j++)
            fields[j].array.set(chunk.source[j], dst * fields[j].itemSize)
          chunk.offset = dst
          end = dst + chunk.count
        }
        dst += chunk.count
      }
      mesh.count = dst
      if (end > first)
        for (const field of fields) {
          if (field.updateRanges.length) field.clearUpdateRanges()
          else field.addUpdateRange(first * field.itemSize, (end - first) * field.itemSize)
          field.needsUpdate = true
        }
    }
  }
  return { pack, update, visible, camera, replaced }
}
