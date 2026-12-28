// The inspection walk shares the pin's frame, paint and surveyed mounting.
// At this scale even a single light-map texel can be wider than the part.
// Keep four light measurements per vertex and reuse the pin's attribute.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'

export function readFooting(data, revision) {
  const v = new DataView(data)
  const n = (i) => v.getUint32(i, true)
  if (data.byteLength < 60 || n(0) !== 0x54465753 || n(4) !== 1 || n(8) !== revision)
    throw Error('Unmatched inspection gear')
  const end = 16 + n(12)
  if (end < 60 || end >= data.byteLength) throw Error('Invalid inspection gear')
  const part = unpackCastings(data.slice(16, end), { footing: 1 }).get('footing')
  const count = part.pos.length / 3
  if (end + count * 4 !== data.byteLength) throw Error('Missing fitting light')
  for (let i = 0; i < part.code.length; i += 2) part.code[i] += 8
  return { ...part, light: new Uint8Array(data, end) }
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
