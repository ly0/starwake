// A-01 / harbour heat exchanger. The stationary castings are
// seated in port coordinates. The runner is in the local frame of the
// existing drive so it cannot drift a turn when the LOD changes.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { recoveryCoat } from './annealed.js'
import { modelRequest } from './modelrequest.js'

// Radius, number of seats and angular clocking in pitches.
const housing = {
  plenum: [229, 20],
  hub: [0, 1],
  inlet: [82, 18],
  anchor: [412, 24],
  shoe: [414, 24],
  cooler: [414, 8],
  walk: [464, 24],
  cab: [463, 8, 1 / 6],
  liner: [41, 18],
}
const wheel = {
  vane: [219, 40],
  root: [126, 40, -0.895],
  tie: [220, 10],
  bucket: [325, 40],
}
export const driveSeats = { ...housing, ...wheel }
const outline = {}
for (const [name, seat] of Object.entries(driveSeats)) outline['far_' + name] = seat

// Encode a surface family beside the finish. No per-seat texture,
// buffer or material is required. Near and distant castings agree.
const wrapping = { vane: 2, root: 3, plenum: 4, hub: 5, inlet: 6, tie: 7, bucket: 8, shoe: 9, liner: 10 }

export function readWheel(data) {
  const parts = unpackCastings(data, { ...driveSeats, ...outline })
  for (const [name, { pos, code }] of parts) {
    const key = name.replace(/^far_/, '')
    const [r] = driveSeats[key]
    const moving = Object.hasOwn(wheel, key)
    for (let i = 0; i < pos.length; i += 3) {
      const radius = Math.hypot(pos[i], pos[i + 2] + r)
      const y = pos[i + 1]
      const outside = moving
        ? radius < 109 || radius > 360 || y > 29
        : key === 'plenum'
          ? y < 32
          : radius > 108 && radius < 363
      if (radius > 468 || Math.abs(y) > 48 || outside) throw Error('Port drive clearance')
      if (moving) code[(i / 3) * 2] += 20
      code[(i / 3) * 2 + 1] = wrapping[key] ?? 0
    }
  }
  return parts
}
let shipment
function wheelStock() {
  shipment ??= modelRequest(new URL('./media/turbocharger.bin', import.meta.url), async (response) =>
    readWheel(await response.arrayBuffer()),
  ).catch((e) => {
    shipment = undefined
    throw e
  })
  return shipment
}

function fitRing(seats, parts, mat, centre, name) {
  let vertices = 0,
    indices = 0,
    n = 0
  for (const [key, [, count]] of Object.entries(seats)) {
    for (const name of [key, 'far_' + key]) {
      const piece = parts.get(name)
      vertices += piece.pos.length / 3
      indices += piece.index.length
    }
    n += count
  }
  const mesh = new T.BatchedMesh(n, vertices, indices, mat)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.sortObjects = mesh.visible = false
  const place = new T.Matrix4()
  const location = new T.Vector3()
  const steps = []
  const mount = (key) => {
    const geo = castingGeometry(parts.get(key))
    const id = mesh.addGeometry(geo)
    geo.dispose()
    return id
  }
  for (const [key, [radius, count, shift = 0]] of Object.entries(seats)) {
    const near = mount(key)
    const far = mount('far_' + key)
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * (i + shift)) / count
      location.set(Math.sin(a) * radius, 0, Math.cos(a) * radius)
      if (centre) location.add(centre)
      const slot = mesh.addInstance(near)
      // Change one rib at a time. Group its vane, retainer and rim
      // shoe, then distribute the other ribs through the approach.
      const rib = count === 10 ? 4 * i : count === 8 ? 3 * i : i
      const limit = 1470 + 451 * ((rib * 0.61803398875) % 1)
      steps.push({ slot, near, far, limit })
      mesh.setMatrixAt(slot, place.makeRotationY(a).setPosition(location))
    }
  }
  mesh.boundingSphere = new T.Sphere(centre?.clone() ?? new T.Vector3(), 471)
  steps.sort((a, b) => a.limit - b.limit)
  let distant = 0
  return {
    mesh,
    show(enabled, range) {
      mesh.visible = enabled
      if (!enabled) return
      while (distant < n && range > steps[distant].limit + 170) {
        const { slot, far } = steps[distant++]
        mesh.setGeometryIdAt(slot, far)
      }
      while (distant > 0 && range < steps[distant - 1].limit) {
        const { slot, near } = steps[--distant]
        mesh.setGeometryIdAt(slot, near)
      }
    },
  }
}

export function fitTurbine(work, paint) {
  const { dynamoBay, root, flywheel, bays } = work
  if (dynamoBay == null) return
  const oldRunner = work.near.filter((m) => m.parent === flywheel)
  const centre = new T.Vector3()
  const mat = recoveryCoat(paint.shared)
  let closed = false,
    stator,
    runner
  // Surface scans are optional. Do not stall the landing if one is
  // still retrying. The alloy shader has a dry, unmachined fallback.
  const ready = wheelStock()
    .then((parts) => {
      if (closed) return false
      stator = fitRing(housing, parts, mat, flywheel.position, 'A-01 / stator')
      runner = fitRing(wheel, parts, mat, null, 'A-01 / impeller')
      root.add(stator.mesh)
      flywheel.add(runner.mesh)
      return true
    })
    .catch(() => false)
  return {
    ready,
    update(transform, eye, zoom) {
      if (!runner) return
      const distance = centre.copy(flywheel.position).applyMatrix4(transform).distanceTo(eye.position)
      // Even in the wide view keep the same swept silhouette. Only
      // exchange the fittings outside the near ring. Hysteresis keeps
      // the castings stable as a hovering ship drifts across the limit.
      const scale = T.MathUtils.clamp(zoom, 1, 3)
      const active = distance < 9200 * scale
      stator.show(active, distance / scale)
      runner.show(active, distance / scale)
      if (active) {
        for (const mesh of oldRunner) mesh.visible = false
        bays.replaced.add(dynamoBay)
      } else bays.replaced.delete(dynamoBay)
    },
    dispose() {
      closed = true
      if (bays.replaced.delete(dynamoBay)) for (const mesh of oldRunner) mesh.visible = true
      for (const mesh of [runner?.mesh, stator?.mesh]) {
        mesh?.removeFromParent()
        mesh?.dispose()
      }
      mat.dispose()
    },
  }
}
