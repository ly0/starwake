// Machine-shop modules from tools/ship/castings.py. Coordinates in metres.
// Keep HTTP, decoding and culling separate so that a slow download never
// hides a collision surface, and high-detail bearings never cross a planet.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'
import { tenders } from './yardtenders.js'

import { unpackCastings } from './castingstock.js'

const limits = { clevis: 16, trestle: 26, riser: 21, shoe: 42, tender: 22 }
export const readCastings = (data) => unpackCastings(data, limits)

let request
function stockroom() {
  request ??= modelRequest(new URL('./media/castings.bin', import.meta.url), async (r) =>
    readCastings(await r.arrayBuffer()),
  ).catch((err) => {
    request = undefined
    throw err
  })
  return request
}

// Place each fitting inside the same bay used for the sweep. Keep a
// separate transform for the high girder, the compression clevis and
// the inward-facing run of service lifts.
export function castingSeats(plan) {
  const slots = Object.fromEntries(Object.keys(limits).map((k) => [k, []]))
  const cell = new T.Object3D(),
    local = new T.Object3D()
  function fit(name, x, y, z, sx = 1, sy = sx, sz = sx, a = 0, b = 0, c = 0) {
    local.position.set(x, y, z)
    local.rotation.set(b, a, c, 'YXZ')
    local.scale.set(sx, sy, sz)
    local.updateMatrix()
    slots[name].push(new T.Matrix4().multiplyMatrices(cell.matrix, local.matrix))
  }
  for (const {
    kind,
    center,
    size: [w, h, d],
    turn = 0,
    lean = 0,
  } of plan.parts) {
    cell.position.fromArray(center)
    cell.rotation.set(0, turn, lean, 'YZX')
    cell.updateMatrix()
    if (kind === 'span') {
      const n = Math.ceil(w / 155),
        step = w / n
      for (let i = 0; i < n; i++)
        fit('trestle', step * (i + 0.5 - n / 2), 0, 0, step / 146, h / 154, d / 171)
    } else if (kind === 'shore' || kind === 'fin' || kind === 'rail') {
      for (const s of [-1, 1]) {
        const a = s === 1 ? 0 : Math.PI
        const g = Math.min(1.21, w / 198, d / 284)
        for (const v of [-1, 1]) fit('clevis', 0, v * 0.327 * h, s * (d * 0.5 - 23 * g), g, g, g, a)
        fit('riser', 0, 0, s * (d * 0.5 - 20 * g), g, h / 540, g, a)
        if (kind === 'shore')
          for (let v = -1; v <= 1; v++)
            fit('riser', s * (w * 0.5 - 11), v * h * 0.31, 0, 0.94, h / 1036, 0.53, (s * Math.PI) / 2)
      }
    } else if (['silo', 'mill', 'foot', 'anchor', 'abutment', 'gantry'].includes(kind)) {
      for (const s of [-1, 1]) {
        const a = s === 1 ? 0 : Math.PI
        const count =
          kind === 'foot' ? 1 : kind === 'anchor' ? 5 : kind === 'mill' || kind === 'abutment' ? 2 : 3
        for (let v = 0; v < count; v++) {
          const y = h * 0.5 - 152 - v * 306
          for (const e of [-1, 1]) {
            fit('riser', e * w * 0.289, y, s * (d * 0.5 - 14), Math.min(w / 411, 1.52), 1, 0.63, a)
            fit(
              'riser',
              s * (w * 0.5 - 14),
              y,
              e * d * 0.234,
              Math.min(d / 390, 1.52),
              1,
              0.61,
              (s * Math.PI) / 2,
            )
          }
        }
        if (kind !== 'foot')
          fit(
            'clevis',
            s * (w * 0.5 - 19),
            h * 0.5 - 154,
            0,
            Math.min(1, d / 480),
            1,
            0.8,
            (s * Math.PI) / 2,
          )
      }
    } else if (['bell', 'head', 'drum', 'crown', 'shaft', 'kiln'].includes(kind)) {
      const n = kind === 'kiln' ? 10 : kind === 'head' ? 12 : 24
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) * Math.PI * 2) / n
        const k = Math.min(1.33, (w * Math.PI) / n / 136)
        const r = w * 0.5 - 23 * k
        fit('shoe', Math.sin(a) * r, -0.064 * h, Math.cos(a) * r, k, Math.min(1.5, h / 285), k, a)
        if (kind === 'bell' || kind === 'crown') {
          const radial = w * 0.341
          fit(
            'shoe',
            Math.sin(a) * radial,
            -h * 0.5 + 13,
            Math.cos(a) * radial,
            1.08,
            1.43,
            0.66,
            a,
            Math.PI / 2,
          )
        }
      }
    }
  }
  return slots
}

export function machineShop(c, material, root) {
  const plan = c.chart.terminal
  let fleet
  const batches = []
  let closed = false
  const key = material.customProgramCacheKey()
  const mat = material.clone()
  mat.vertexColors = true
  mat.onBeforeCompile = material.onBeforeCompile
  mat.customProgramCacheKey = () => key + '-machined'
  const ready = stockroom()
    .then((stock) => {
      if (closed) return
      const slots = castingSeats(plan)

      for (const [name, { pos, nrm, col, code, index }] of stock) {
        const mobile = name === 'tender'
        if (!mobile && !slots[name].length) continue
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.BufferAttribute(pos, 3))
        geo.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
        geo.setAttribute('color', new T.BufferAttribute(col, 3, true))
        geo.setAttribute('plate', new T.BufferAttribute(code, 2))
        geo.setIndex(new T.BufferAttribute(index, 1))
        const mesh = new T.InstancedMesh(
          geo,
          mat,
          mobile ? limits[name] : Math.min(slots[name].length, limits[name]),
        )
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.name = mobile ? 'K-8 / tenders' : 'Machined / ' + name
        mesh.frustumCulled = false
        mesh.castShadow = mesh.receiveShadow = true
        mesh.visible = false
        mesh.count = 0
        if (mobile) {
          root.add(mesh)
          fleet = tenders(c, mesh, root)
          continue
        }
        geo.computeBoundingSphere()
        const items = slots[name].map((matrix) => ({
          matrix,
          shape: geo.boundingSphere.clone().applyMatrix4(matrix),
          d: 0,
        }))
        const radius = name === 'trestle' ? 1910 : name === 'shoe' ? 1720 : 1520
        batches.push({ items, mesh, radius })
        root.add(mesh)
      }
      return mat
    })
    .catch(() => null)
  return {
    ready,
    update(bays, zoom, time) {
      if (!batches.length) return
      const eye = bays.camera
      fleet?.update(time, eye)
      const up = Math.max(1, Math.min(3, zoom))
      for (const { items, mesh, radius } of batches) {
        const maxSq = (radius * up) ** 2
        for (const r of items)
          r.d = bays.visible(r.shape) ? r.shape.center.distanceToSquared(eye) : Infinity
        items.sort((a, b) => a.d - b.d)
        let count = 0
        for (const r of items) {
          if (count === mesh.instanceMatrix.count || r.d >= maxSq) break
          mesh.setMatrixAt(count++, r.matrix)
        }
        mesh.visible = count > 0
        mesh.count = count
        if (count) mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      closed = true
      fleet?.dispose()
      for (const { mesh } of batches) {
        root.remove(mesh)
        mesh.dispose()
        mesh.geometry.dispose()
      }
      mat.dispose()
    },
  }
}
