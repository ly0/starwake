// Removable equipment under the 1,488 m shoulder. There is one slot
// per structural bay. The approach lamps remain live without the model.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { downlightCoat } from './downlights.js'
import { modelRequest } from './modelrequest.js'

const datum = 394
const inlet = -75
const sectors = 24

export function crownFrame(frame, height, { box, pipe }, mount) {
  const top = 18 - height / 2
  for (let i = 0; i < sectors; i++) {
    const a = (2 * Math.PI * i) / sectors
    const u = Math.sin(a),
      v = Math.cos(a)
    const pose = new T.Matrix4().makeRotationY(a).multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
    mount(pose.setPosition(datum * u, top, datum * v).premultiply(frame))
    const block = (x, y, z, w, h, d, color, code = 0) =>
      box(color, x * v + u * (datum + y), top - z, v * (datum + y) - u * x, w, d, h, code, a)
    block(0, 18, 2.8, 34.7, 122, 18.4, 0x3d454c)
    const r = datum + inlet
    pipe(0x64676b, u * r, top - 5.2, v * r, 45, 18, 0)
    pipe(0x633d2e, u * r, top - 13.9, v * r, 36, 1.7, 0)
    for (const s of [-1, 1]) {
      block(s * 7.59, 20, 12.52, 4.42, 71.8, 1.71, i % 6 >= 4 ? 0xffdba0 : 0xb2deff, 2)
    }
    block(0, 87, 5, 39, 15, 20, 0x74675c)
  }
}

export function readCeiling(data) {
  const kit = unpackCastings(data, { plenum: 1, extractor: 1, far_plenum: 1 }, 'plenum')
  for (const [name, { pos }] of kit) {
    const fan = name === 'extractor'
    for (let j = 0; j < pos.length; j += 3) {
      const x = pos[j], r = datum + pos[j + 1], z = pos[j + 2]
      if (
        fan
          ? Math.hypot(x, pos[j + 1]) >= 19.3 || z < 4.6 || z > 11
          : r < 269 || r > 490 || Math.abs(x) > r * 0.131 || z > 18 || z < -14
      ) throw Error('Plenum exceeds its recess')
    }
  }
  return kit
}

let freight
function stock() {
  freight ??= modelRequest(new URL('./media/plenum.bin', import.meta.url), async (r) =>
    readCeiling(await r.arrayBuffer()),
  ).catch((error) => {
    freight = undefined
    throw error
  })
  return freight
}

// Keep the motion of each extractor independent of its fan guard. Both
// geometries and both levels of detail share one set of vertex buffers.
export function fitCeiling({ ceiling, bays, root }, shared) {
  if (!ceiling?.length) return
  const { mat, attach } = downlightCoat(shared)
  const eye = new T.Vector3(), shift = new T.Matrix4()
  const rows = []
  let closed = false, mesh, near, far
  const ready = stock().then((kit) => {
    if (closed) return false
    let vertices = 0, indices = 0
    for (const part of kit.values()) {
      vertices += part.pos.length / 3
      indices += part.index.length
    }
    mesh = new T.BatchedMesh(2 * ceiling.length, vertices, indices, mat)
    mesh.name = 'Crown / projectors'
    mesh.castShadow = mesh.receiveShadow = true
    mesh.sortObjects = mesh.visible = false
    const mount = (name, mask) => {
      const part = kit.get(name)
      const geometry = castingGeometry(part)
      // Do not edit the cached casting. A second port may open before
      // the first one's light map has arrived.
      if (mask) {
        const plate = geometry.attributes.plate.clone()
        for (let j = 0; j < plate.count; j++) plate.setX(j, plate.getX(j) + mask)
        geometry.setAttribute('plate', plate)
      }
      const id = mesh.addGeometry(geometry)
      geometry.dispose()
      return id
    }
    near = mount('plenum', 0)
    far = mount('far_plenum', 16)
    const rotor = mount('extractor', 8)
    const part = kit.get('plenum')
    attach(mesh.geometry, part.revision, part.pos.length / 3)
    for (const [i, { matrix }] of ceiling.entries()) {
      const bank = mesh.addInstance(far)
      const motor = mesh.addInstance(rotor)
      mesh.setMatrixAt(bank, matrix)
      rows.push({
        matrix, bank, motor,
        phase: i * 2.39996323,
        fine: false,
        limit: 517 + 178 * ((i * 0.61803399) % 1),
        origin: new T.Vector3(0, -15, 5).applyMatrix4(matrix),
      })
    }
    const center = new T.Vector3(0, -datum, 0).applyMatrix4(ceiling[0].matrix)
    mesh.boundingSphere = new T.Sphere(center, 497)
    root.add(mesh)
    return true
  }).catch(() => false)
  function show(active) {
    if (mesh.visible === active) return
    for (const { bay } of ceiling) {
      if (active) bays.replaced.add(bay)
      else bays.replaced.delete(bay)
    }
    mesh.visible = active
  }
  let angle
  function update(frame, cam, zoom, spin) {
    if (!mesh || closed) return
    const scale = T.MathUtils.clamp(zoom, 1, 3)
    eye.copy(cam.position).applyMatrix4(shift.copy(frame).invert())
    const { center } = mesh.boundingSphere
    const range = (mesh.visible ? 3530 : 3240) * scale
    show(eye.y < center.y + 131 && eye.distanceToSquared(center) < range * range)
    if (!mesh.visible) return
    for (const row of rows) {
      const reach = (row.limit + (row.fine ? 93 : 0)) * scale
      const fine = eye.distanceToSquared(row.origin) < reach * reach
      if (fine !== row.fine) {
        mesh.setGeometryIdAt(row.bank, fine ? near : far)
        row.fine = fine
      }
      if (angle !== spin) {
        shift.makeRotationZ(row.phase + spin * 6.1).setPosition(0, inlet, 0)
        mesh.setMatrixAt(row.motor, shift.premultiply(row.matrix))
      }
    }
    angle = spin
  }
  function dispose() {
    closed = true
    if (mesh) {
      show(false)
      mesh.removeFromParent()
      mesh.dispose()
    }
    mat.dispose()
  }
  return { ready, update, dispose }
}
