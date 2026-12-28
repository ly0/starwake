// The inspection walk shares the pin's frame, paint and surveyed mounting.
// At this scale even a single light-map texel can be wider than the part.
// Keep four light measurements per vertex and reuse the pin's attribute.
import * as T from 'three'
import { castingGeometry } from './castingstock.js'
import { readFittings } from './lightwell.js'
import { modelRequest } from './modelrequest.js'

export function readFooting(data, revision) {
  return readFittings(data, revision, 'footing')
}

let order
export async function fitFooting(revision, lifts, mat, root, batches, alive) {
  const load = () =>
    modelRequest(new URL('./media/footing.bin', import.meta.url), async (r) =>
      readFooting(await r.arrayBuffer(), revision),
    ).catch((err) => {
      order = undefined
      throw err
    })
  order ??= load()
  const part = await order
  if (!alive()) return
  const g = castingGeometry(part)
  g.setAttribute('lightUV', new T.BufferAttribute(part.light, 4, true))
  g.computeBoundingSphere()
  const mesh = new T.InstancedMesh(g, mat, Math.min(4, lifts.length))
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.name = 'Pier / inspection walk'
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = false
  mesh.count = 0
  const items = lifts.map((matrix) => ({
    matrix,
    shape: g.boundingSphere.clone().applyMatrix4(matrix),
    d: 0,
  }))
  batches.push({ mesh, items, radius: 225 })
  root.add(mesh)
  return mesh
}
