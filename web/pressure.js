import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'

const envelope = {
  pressure: [112, 109, 44],
  runner: [65, 66, 28],
  bundle: [61, 110, 46],
  shutters: [100, 61, 40],
}
export function pressureStock(data) {
  const casts = unpackCastings(data, envelope)
  for (const [name, { pos }] of casts) {
    for (let i = 0; i < pos.length; i++)
      if (Math.abs(pos[i]) > envelope[name][i % 3]) throw Error('District machinery outside mounting plate')
  }
  return casts
}
let stock
function request() {
  stock ??= modelRequest(new URL('./media/pressure.bin', import.meta.url), async (response) =>
    pressureStock(await response.arrayBuffer()),
  ).catch((error) => {
    stock = undefined
    throw error
  })
  return stock
}

// Fit the separately exported spindle inside the bearing. All four casts
// use their own Blender vertex paint and occlusion but share the light
// field and the weather of the structure they are fastened to.
export function fitPressure(root, seats, paint, on) {
  if (!seats.length) return
  const mat = paint.mat.clone()
  mat.name = 'District / machined fittings'
  mat.vertexColors = true
  mat.defines = { ...mat.defines, SW_FITTING: 1 }
  mat.onBeforeCompile = paint.mat.onBeforeCompile
  mat.customProgramCacheKey = () => 'district-fitting-1'
  const batches = []
  let closed = false
  const pose = new T.Matrix4(),
    spin = new T.Matrix4()
  const ready = request()
    .then((casts) => {
      if (closed) return false
      for (const [name, cast] of casts) {
        const rows = seats.filter((s) => s.name === name)
        if (!rows.length) continue
        const geometry = castingGeometry(cast)
        const n = cast.pos.length / 3,
          inks = new Float32Array(4 * n)
        for (let i = 0; i < n; i++) {
          const mode = cast.code[2 * i]
          inks[i * 4] = mode > 1 ? 5 : mode
          inks[i * 4 + 1] = 0.36
          inks[i * 4 + 3] = 1.78
        }
        geometry.setAttribute('finish', new T.BufferAttribute(inks, 4))
        const mesh = new T.InstancedMesh(geometry, mat, rows.length)
        mesh.name = 'Fitted / ' + name
        mesh.castShadow = mesh.receiveShadow = true
        mesh.visible = false
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        // Culling is per mount, not per instance batch.
        mesh.frustumCulled = false
        batches.push({ mesh, rows, name, last: 0 })
        root.add(mesh)
      }
      return true
    })
    .catch(() => false)
  const eye = new T.Vector3(),
    origin = new T.Vector3()
  return {
    ready,
    update(t, range, zoom) {
      eye.setFromMatrixPosition(paint.uniforms.toWorks.value)
      for (const b of batches) {
        const { mesh, rows, name } = b
        let n = 0,
          signature = 0
        if (range < 8970 * zoom) {
          for (let i = 0; i < rows.length; i++) {
            const { matrix, size } = rows[i]
            if (origin.setFromMatrixPosition(matrix).distanceTo(eye) > Math.max(2810, 5770 * size) * zoom)
              continue
            signature = (Math.imul(signature, 37) + i + 1) >>> 0
            if (on && name === 'runner') {
              spin.makeRotationZ(t * (0.117 + 0.02 * (i % 3)))
              mesh.setMatrixAt(n, pose.multiplyMatrices(matrix, spin))
            } else mesh.setMatrixAt(n, matrix)
            n++
          }
        }
        mesh.visible = n > 0
        if (n && ((name === 'runner' && on) || b.last !== signature)) mesh.instanceMatrix.needsUpdate = true
        mesh.count = n
        b.last = signature
      }
    },
    dispose() {
      closed = true
      for (const { mesh } of batches) {
        mesh.dispose()
        mesh.geometry.dispose()
      }
      mat.dispose()
    },
  }
}
