// Paired hoists on the two broad faces of each of the four crown fins.
// Coordinates are in the terminal frame, before landing.
import * as T from 'three'
import { castingBatch, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { plateMargins, riserFinish } from './riserfinish.js'

const shapes = { landing: 0, far_landing: 8, cage: 16, far_cage: 24, apron: 32, hoist: 40, buffer: 48 }
const levels = 5
const datum = 54.55
const stride = levels + 5 // stops, carriage, two drawers and two ends

export function readRisers(data) {
  const kit = unpackCastings(data, shapes, 'landing')
  for (const [name, { pos }] of kit) {
    const lift = name.endsWith('cage')
    const fixed = name.endsWith('landing')
    for (let i = 0; i < pos.length; i += 3) {
      const x = Math.abs(pos[i]), y = Math.abs(pos[i + 1]), z = pos[i + 2]
      // Leave at least 25 cm inside the existing 126 m flight hull.
      if (x > 72 || y > 50 || z < -2 || datum + z > 62.75 ||
          (lift && (x > 5.86 || y > 8.31 || z < .99)) ||
          (fixed && x < 6 && z > .81) ||
          (name === 'apron' && (x > 1.586 || y > .223 || z < 5.1 || z > 7.41)) ||
          (!lift && !fixed && y > 28.1))
        throw Error('Outside fin guide')
    }
  }
  return kit
}

// Each flight covers 100 m. Accelerate for two seconds, coast for
// ten, brake for two and wait three at the door. The apron is fully
// inside before departure. Offset both the stop and the phase per fin.
export function liftTravel(line, clock, out = new T.Vector2()) {
  const cycle = 2 * (levels - 1)
  const t = (clock + line * 53 + cycle * 17 - 1.5) % (cycle * 17)
  const leg = Math.floor(t / 17)
  const phase = t - leg * 17
  const u = Math.min(14, phase)
  const distance = u < 2 ? u * u / 4 : u <= 12 ? u - 1 : 12 - (14 - u) ** 2 / 4
  const stop = leg + distance / 12
  return out.set(
    100 * (Math.min(stop, cycle - stop) - 2) - 27.13,
    T.MathUtils.smoothstep(Math.min(phase - 14, 17 - phase), .12, .83),
  )
}

let order
function pieces() {
  order ??= modelRequest(new URL('./media/riser.bin', import.meta.url), async (r) =>
    readRisers(await r.arrayBuffer()),
  ).catch((e) => {
    order = undefined
    throw e
  })
  return order
}

export function guideFrame(frame, sign) {
  return new T.Matrix4().makeRotationY(sign * Math.PI / 2)
    .setPosition(sign * datum, 0, 0).premultiply(frame)
}

export function fitRisers({ fins, root, bays }, shared) {
  if (fins?.length !== 4) return
  const { mat, attach, travel } = riserFinish(shared, stride)
  const camera = new T.Vector3(), inverse = new T.Matrix4(), point = new T.Vector3()
  const parts = []
  let mesh, closed = false, last
  const ready = pieces().then((kit) => {
    if (closed) return false
    const batch = castingBatch(kit, shapes, fins.length * 2 * stride, mat, 'Crown / risers', attach)
    mesh = batch.mesh
    mesh.geometry.setAttribute('margin', plateMargins(mesh.geometry))
    const center = new T.Vector3()
    for (const { frame } of fins) center.add(point.setFromMatrixPosition(frame))
    mesh.boundingSphere = new T.Sphere(center.multiplyScalar(1 / fins.length), 832)
    // Keep the ten IDs of each face consecutive. Recover them from
    // the indirect draw order in the lighting pass, even after culling.
    for (const { frame } of fins) {
      for (const sign of [-1, 1]) {
        const plane = guideFrame(frame, sign)
        const line = parts.length / stride
        function add(name, y, side = 0) {
          const near = batch.ids[name], far = batch.ids['far_' + name] ?? near
          const id = mesh.addInstance(far)
          const pose = new T.Matrix4().makeTranslation(0, y, 0).premultiply(plane)
          const reach = (name === 'cage' ? 702 : 593) + 79 * ((id * .61803398) % 1)
          mesh.setMatrixAt(id, pose)
          parts.push({ id, line, near, far, plane, pose, reach, side, cage: name === 'cage', detail: false })
        }
        for (let i = 0; i < levels; i++) add('landing', (i - 2) * 100)
        add('cage', 0)
        add('apron', 0, -1)
        add('apron', 0, 1)
        add('hoist', 182.9)
        add('buffer', -250)
      }
    }
    root.add(mesh)
    return true
  }).catch(() => false)

  function show(value) {
    if (mesh.visible === value) return
    mesh.visible = value
    for (const { bay } of fins) {
      if (value) bays.replaced.add(bay)
      else bays.replaced.delete(bay)
    }
  }
  function update(frame, cam, zoom, clock) {
    if (closed || !mesh) return
    camera.copy(cam.position).applyMatrix4(inverse.copy(frame).invert())
    const scale = T.MathUtils.clamp(zoom, 1, 3)
    const radius = scale * (mesh.visible ? 2680 : 2440)
    show(camera.distanceToSquared(mesh.boundingSphere.center) < radius * radius)
    if (!mesh.visible) return
    for (const p of parts) {
      if ((p.cage || p.side) && last !== clock) {
        const motion = travel[p.line]
        if (p.cage) liftTravel(p.line, clock, motion)
        const x = p.side * (4.149 + .913 * motion.y)
        const y = motion.x - (p.side ? 6.394 : 0)
        p.pose.makeTranslation(x, y, 0).premultiply(p.plane)
        mesh.setMatrixAt(p.id, p.pose)
      }
      // Keep projecting parts and their shadows when passing a corner.
      const e = p.plane.elements
      const exposed = (camera.x - e[12]) * e[8] + (camera.z - e[14]) * e[10] > -95
      mesh.setVisibleAt(p.id, exposed)
      if (!exposed || p.near === p.far) continue
      const reach = scale * (p.reach + (p.detail ? 87 : 0))
      point.setFromMatrixPosition(p.pose)
      const detail = point.distanceToSquared(camera) < reach * reach
      if (detail !== p.detail) {
        mesh.setGeometryIdAt(p.id, detail ? p.near : p.far)
        p.detail = detail
      }
    }
    last = clock
  }
  return {
    ready, update,
    dispose() {
      closed = true
      if (mesh) {
        show(false)
        mesh.removeFromParent()
        mesh.dispose()
      }
      mat.dispose()
    },
  }
}
