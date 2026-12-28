// The close range machines on the first ten kilometres of the A-01
// tether. All coordinates are in terminal metres. Each wagon is hidden
// inside the roof or upper transfer drum before wrapping to another run.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { firstCar, haulClock, haulPitch } from './haulclock.js'

const limits = {
  bogie: 1,
  ascent: 1,
  descent: 1,
  freight: 1,
  vessel: 1,
  guide: 1,
  spine: 1,
  tendon: 1,
  lock: 1,
  splice: 1,
  far_ascent: 1,
  far_descent: 1,
  far_vessel: 1,
  far_freight: 1,
  far_tendon: 1,
  far_spine: 1,
  far_lock: 1,
  far_splice: 1,
}
// A negative mark keeps the finish in the car frame. The magnitude
// selects the matching local lamp positions.
const rolling = { bogie: -1, ascent: -2, descent: -3, freight: -4, vessel: -5 }
const lane = 27
export function readHaulers(buffer) {
  const stock = unpackCastings(buffer, limits)
  for (const [key, { pos }] of stock) {
    const name = key.replace(/^far_/, '')
    const head = Object.hasOwn(rolling, name)
    const height = head ? 12.05 : name === 'lock' || name === 'splice' ? 40 : name === 'tendon' ? 62.5 : 125
    for (let i = 0; i < pos.length; i += 3) {
      const x = Math.abs(pos[i]),
        h = Math.abs(pos[i + 1]),
        z = Math.abs(pos[i + 2])
      const width = head ? 11.79 : name === 'tendon' ? 15 : 62
      const depth = head ? 10.71 : 62
      if (!(x <= width && h <= height && z <= depth)) throw Error('Hauler clearance')
    }
  }
  return stock
}
let shipment
function haulerStock() {
  shipment ??= modelRequest(new URL('./media/haulers.bin', import.meta.url), async (response) =>
    readHaulers(await response.arrayBuffer()),
  ).catch((e) => {
    shipment = undefined
    throw e
  })
  return shipment
}

const liftDistance = { guide: 2710, spine: 2040, tendon: 1360, lock: 2850, bogie: 1270 }
export function haulPlan(plan) {
  const lift = plan.parts.find((p) => p.kind === 'lift')
  if (!lift || !plan.cable || lift.size[1] !== 10000) return
  const [x, y, z] = lift.center
  const tip = y + lift.size[1] / 2
  const foot = y - lift.size[1] / 2
  const length = Math.hypot(...plan.cable)
  if (!(length > 17000)) return
  const mounts = []
  function place(name, side, altitude, offset = 0, depth = 0, moving = null, invert = false) {
    const matrix = new T.Matrix4().makeRotationY(side === 1 ? 0 : Math.PI)
    if (invert) matrix.multiply(new T.Matrix4().makeRotationZ(Math.PI))
    matrix.setPosition(x + offset, altitude, z + depth)
    const range = liftDistance[name] || 3260
    mounts.push({ name, matrix, moving, range })
  }
  for (let j = 0; j < 40; j++) {
    const h = foot + 125 + 250 * j
    place('spine', 1, h)
    for (const side of [-1, 1]) {
      place('guide', side, h)
      place('tendon', side, h - 62.5, 39 * side)
      place('tendon', side, h + 62.5, 39 * side)
    }
  }
  place('splice', 1, tip - 40)
  for (const side of [-1, 1]) {
    place('lock', side, foot + 205)
    place('lock', side, tip - 40)
    // 216 m trains. Two locomotives straddle seven independent
    // cassettes. Each cassette has its own running gear.
    for (let run = 0; run < 2; run++)
      for (let k = -4; k <= 4; k++) {
        const key =
          Math.abs(k) === 4 ? (side === 1 ? 'ascent' : 'descent') : k === -2 || k === 1 ? 'vessel' : 'freight'
        const moving = { side, offset: run * haulPitch + 24 * k }
        place(key, side, 0, 0, side * lane, moving, k === -4)
        place('bogie', side, 0, 0, side * lane, moving)
      }
  }
  // Cull the complete run before walking the individual seats. Include
  // the offsets of the outer tendons and the full transverse span.
  const axis = new T.Box3(new T.Vector3(x - 70, foot, z - 70), new T.Vector3(x + 70, tip, z + 70))
  return { mounts, foot, tip, length, axis }
}

function loadLine(plan, stock, mat, root) {
  const { mounts, tip, foot, length, axis } = plan
  // Low polygon cars use the same positions and draw as their
  // detailed replacements. Changing the zoom cannot strand a car.
  const far = 9400
  let vertices = 0,
    indices = 0
  for (const part of stock.values()) {
    vertices += part.pos.length / 3
    indices += part.index.length
  }
  const train = new T.BatchedMesh(mounts.length, vertices, indices, mat)
  train.name = 'A-01 / haulage'
  train.frustumCulled = train.perObjectFrustumCulled = train.sortObjects = false
  train.castShadow = train.receiveShadow = true
  train.visible = false
  const library = new Map()
  for (const [name, part] of stock) {
    const geo = castingGeometry(part)
    const lamps = rolling[name.replace(/^far_/, '')]
    if (lamps) {
      const finish = geo.attributes.plate
      for (let i = 0; i < finish.count; i++) finish.setY(i, lamps)
    }
    geo.computeBoundingSphere()
    const index = train.addGeometry(geo)
    library.set(name, { index, sphere: geo.boundingSphere })
    geo.dispose()
  }
  for (const item of mounts) {
    const { index, sphere } = library.get(item.name)
    const i = train.addInstance(index)
    item.id = i
    const proxy = library.get('far_' + item.name)
    item.near = index
    item.distant = proxy?.index
    item.cutoff = proxy ? far : item.range
    item.shape = sphere.clone().applyMatrix4(item.matrix)
    if (proxy) item.shape.union(proxy.sphere.clone().applyMatrix4(item.matrix))
    item.delta = item.shape.center.y
    train.setMatrixAt(i, item.matrix)
    train.setVisibleAt(i, false)
  }
  root.add(train)
  return {
    update(bays, zoom, time) {
      if (axis.distanceToPoint(bays.camera) > far * zoom) {
        train.visible = false
        return
      }
      const clock = haulClock(time)
      const up = firstCar(tip, length, 1, clock, foot - 108)
      const down = firstCar(tip, length, -1, clock, foot - 108)
      let any = false
      for (const { shape, moving, matrix, delta, id, range, near, distant, cutoff } of mounts) {
        let visible = true
        if (moving) {
          const y = (moving.side === 1 ? up : down) + moving.offset
          visible = y > foot + 18 && y < tip - 24
          matrix.elements[13] = y
          shape.center.y = delta + y
        }
        const d = shape.center.distanceToSquared(bays.camera)
        visible = visible && d < (cutoff * zoom) ** 2 && bays.visible(shape)
        train.setVisibleAt(id, visible)
        if (visible) {
          const geometry = d < (range * zoom) ** 2 ? near : distant
          if (train.getGeometryIdAt(id) !== geometry) train.setGeometryIdAt(id, geometry)
          if (moving) train.setMatrixAt(id, matrix)
          any = true
        }
      }
      train.visible = any
    },
    dispose() {
      root.remove(train)
      train.dispose()
    },
  }
}

export function fitHaulers(source, material, root) {
  const plan = haulPlan(source)
  if (!plan) return
  let closed = false,
    line
  const ready = haulerStock()
    .then((stock) => {
      if (!closed) line = loadLine(plan, stock, material, root)
      return !!line
    })
    .catch(() => false)
  return {
    ready,
    update: (bays, zoom, clock) => line?.update(bays, zoom, clock),
    dispose() {
      closed = true
      line?.dispose()
      line = null
    },
  }
}
