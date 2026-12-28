// Passenger gantries in the 536 m lift shaft. Positions use the port
// datum so the corridor turns with the surface, even at the poles.
import * as T from 'three'
import { castingBatch, unpackCastings } from './castingstock.js'
import { ringwayPaint } from './concourse.js'
import { modelRequest } from './modelrequest.js'

const sections = 24
const pitch = Math.PI / 12
const base = 252
const track = 258
const wagons = 3
const trains = 3
const kits = {
  concourse: 0, shutter: 8, coach: 16,
  far_concourse: 24, far_shutter: 32, far_coach: 40,
  joint: 48, fitter: 56, guard: 56,
  trunk: 64, gusset: 72, far_trunk: 80, far_gusset: 88,
}
// Signed bench positions are numbered from the centre doors out.
// Assign them once so a passenger stays with the same carriage.
const seats = [[-6, 3, 4], [-3], [5, -1], [], [-7, -4, 4], [2, 5]]
const carCapacity = 1 + Math.max(...seats.map((row) => row.length))
const consistCapacity = wagons * carCapacity + wagons - 1

export function readRingway(data) {
  const set = unpackCastings(data, kits, 'concourse')
  for (const [name, { pos }] of set) {
    const support = kits[name] >= 64
    const joint = name === 'joint'
    const rider = name === 'fitter' || name === 'guard'
    const car = name.endsWith('coach') || joint || rider
    for (let j = 0; j < pos.length; j += 3) {
      const x = pos[j], y = pos[j + 1], z = pos[j + 2] + (car ? track : base)
      const r = Math.hypot(x, z)
      let valid
      if (car) {
        const max = rider ? 0.49 : joint ? 1.58 : 8.28
        valid = r >= 256 && r <= 260.65 && y >= -8.1315 && y <= -2.06 && Math.abs(x) < max
      } else if (support) {
        valid = r >= 239 && r <= 268 && y >= -37 && y <= 35 && Math.abs(x) < z * 0.121
      } else {
        valid = r > 245 && r <= 268 && Math.abs(y) < 19.4 && Math.abs(x) < z * 0.13166
      }
      if (!valid) throw Error('Outside transfer deck')
    }
  }
  return set
}

let order
function pieces() {
  order ??= modelRequest(new URL('./media/ringway.bin', import.meta.url), async (r) =>
    readRingway(await r.arrayBuffer()),
  ).catch((error) => {
    order = undefined
    throw error
  })
  return order
}

function seat(matrix, angle, r, frame) {
  return matrix.makeRotationY(angle).setPosition(r * Math.sin(angle), 0, r * Math.cos(angle)).premultiply(frame)
}

// The middle two decks have opposite-running tracks. Keep the positions
// analytical, including on the first frame after a long absence.
export function shuttleAngle(level, train, car, time) {
  const sign = level === 1 ? 1 : -1
  const progress = sign * (time * 17.4 + car * 16.92) / track
  const start = level === 1 ? 0.69 : 3.619
  return (start + progress + train * Math.PI * 2 / trains) % (Math.PI * 2)
}

export function shuttleSeat(matrix, frame, level, train, car, time) {
  return seat(matrix, shuttleAngle(level, train, car, time), track, frame)
}

export function fitRingway({ root, platforms, bays }, shared) {
  if (platforms?.length !== 4) return
  const { mat, attach, lead } = ringwayPaint(shared)
  const rows = [], coaches = []
  const camera = new T.Vector3(), inverse = new T.Matrix4(), position = new T.Vector3()
  let mesh, closed = false
  const ready = pieces().then((kit) => {
    if (closed) return false
    // Four galleries, two sealed decks and one support in every
    // second sector of each of the three intervening spaces.
    const fixed = (4 + 2) * sections + 3 * sections / 2
    const capacity = fixed + 2 * trains * consistCapacity
    const batch = castingBatch(kit, kits, capacity, mat, 'Crown / shaft', attach)
    mesh = batch.mesh
    const ids = batch.ids
    const middle = new T.Vector3().setFromMatrixPosition(platforms[1].frame)
      .lerp(position.setFromMatrixPosition(platforms[2].frame), 0.5)
    mesh.boundingSphere = new T.Sphere(middle, 355)
    function place(name, level, instance, car, train) {
      const far = ids['far_' + name] ?? ids[name]
      const item = {
        level, car, train, instance,
        near: ids[name], far,
        id: mesh.addInstance(far),
        detail: false,
        reach: 338 + 77 * ((rows.length * 0.61803399) % 1),
      }
      mesh.setMatrixAt(item.id, instance)
      rows.push(item)
      return item
    }
    for (const [level, { frame }] of platforms.entries()) {
      const sealed = level === 0 || level === 3
      for (let i = 0; i < sections; i++) {
        const instance = seat(new T.Matrix4(), i * pitch, base, frame)
        place('concourse', level, instance)
        if (sealed) place('shutter', level, instance)
      }
      if (sealed) continue
      for (let train = 0; train < trains; train++) {
        for (let car = 0; car < wagons; car++) {
          const shell = place('coach', level, new T.Matrix4(), car, train)
          coaches.push(shell)
          const row = car + train * wagons + (level - 1) * trains
          shell.riders = seats[row % seats.length].map((seat, i) => {
            const person = place((i + row) % 2 ? 'guard' : 'fitter', level, new T.Matrix4(), car, train)
            person.bench = Math.sign(seat) * (2.164 + (Math.abs(seat) - 1) * 0.638)
            person.shell = shell
            return person
          })
          if (car < wagons - 1) coaches.push(place('joint', level, new T.Matrix4(), car + 0.5, train))
        }
      }
    }
    // The two outside intervals alternate with compensators. In the
    // central one, two cooling shoes share each group of four seats.
    for (let gap = 0; gap < 3; gap++) {
      const lower = platforms[gap].frame
      const frame = lower.clone()
      const midpoint = new T.Vector3().setFromMatrixPosition(lower)
      midpoint.lerp(position.setFromMatrixPosition(platforms[gap + 1].frame), 0.5)
      frame.setPosition(midpoint)
      for (let i = 0; i < sections; i++) {
        if (gap === 1 ? i % 4 < 2 : (i + gap / 2) % 2 === 0) continue
        const offset = gap === 1 ? 0.5 : 0
        const pipes = gap === 1 ? i % 4 === 2 : (i + gap) % 6 < 2
        place(pipes ? 'trunk' : 'gusset', gap, seat(new T.Matrix4(), (i + offset) * pitch, base, frame))
      }
    }
    root.add(mesh)
    return true
  }).catch(() => false)

  function show(active) {
    if (mesh.visible === active) return
    for (const { bay } of platforms) {
      if (active) bays.replaced.add(bay)
      else bays.replaced.delete(bay)
    }
    mesh.visible = active
  }
  let last
  function update(frame, cam, zoom, travel) {
    if (!mesh || closed) return
    camera.copy(cam.position).applyMatrix4(inverse.copy(frame).invert())
    const scale = T.MathUtils.clamp(zoom, 1, 3)
    const range = (mesh.visible ? 2910 : 2650) * scale
    const { center } = mesh.boundingSphere
    show(camera.distanceToSquared(center) < range * range)
    if (!mesh.visible) return
    if (travel !== last) {
      lead.set(
        shuttleAngle(1, 0, wagons - 1, travel) + 8.15 / track,
        shuttleAngle(2, 0, wagons - 1, travel) - 8.15 / track,
      )
      for (const { level, id, train, car, instance, riders } of coaches) {
        shuttleSeat(instance, platforms[level].frame, level, train, car, travel)
        mesh.setMatrixAt(id, instance)
        if (!riders) continue
        for (const rider of riders) {
          rider.instance.makeTranslation(rider.bench, 0, 0).premultiply(instance)
          mesh.setMatrixAt(rider.id, rider.instance)
        }
      }
      last = travel
    }
    // Only the facing half of the gallery can be seen. Keep extra
    // cells on each tangent for the cantilevered roof and long shadows.
    const dx = camera.x - center.x, dz = camera.z - center.z
    const cut = Math.cos(Math.acos(Math.min(1, 227 / Math.max(227, Math.hypot(dx, dz)))) + 0.59)
    const horizon = cut * Math.hypot(dx, dz)
    for (const row of rows) {
      const p = row.instance.elements
      const visible = row.shell
        ? row.shell.detail && mesh.getVisibleAt(row.shell.id)
        : dx * p[8] + dz * p[10] >= horizon
      mesh.setVisibleAt(row.id, visible)
      if (!visible || row.far === row.near) continue
      const radius = (row.reach + (row.detail ? 66 : 0)) * scale
      const detail = position.setFromMatrixPosition(row.instance).distanceToSquared(camera) < radius * radius
      if (detail !== row.detail) {
        mesh.setGeometryIdAt(row.id, detail ? row.near : row.far)
        row.detail = detail
      }
    }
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
