// Twin ore viaducts and the suspended line over the working harbour.
// The coloured proxy and the castings share a single movement table.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { pierCamera } from './shiftwalk.js'
import { surveyCamera } from './yardtenders.js'
import { onTower } from './factorymark.js'
import { liftSurvey } from './liftsurvey.js'
import { tramCoat } from './tramcoat.js'

const order = {
  chassis: [0],
  cab: [0],
  hood: [0],
  pan: [-28, 4],
  ore: [-28, 4],
  hanger: [0],
  tank: [-43.68, 0, 43.68],
}
// Surface family in the second component of the 'plate' attribute.
const finish = { chassis: 0, ore: 0, pan: 1, tank: 2, cab: 3, hanger: 4, hood: 5 }
const limits = { ...order }
for (const key of Object.keys(order)) limits['far_' + key] = order[key]

export function readTrams(data) {
  const stock = unpackCastings(data, limits)
  for (const [name, { pos, code }] of stock) {
    const key = name.replace(/^far_/, '')
    const kind = finish[key]
    const rope = key === 'hanger' || key === 'tank'
    const offset = Math.max(...order[key].map(Math.abs))
    for (let i = 0; i < pos.length; i += 3) {
      const x = Math.abs(pos[i]) + offset,
        y = pos[i + 1],
        z = pos[i + 2]
      if (
        key === 'hood'
          ? x > 142.01 ||
            y > 22.04 ||
            y < -2.5 ||
            Math.abs(z) > 14.6 ||
            (Math.abs(z) < 10 && y < 20.86 && x < 140)
          : rope
            ? x > 70 || y > 8.71 || y < -20 || z > 5 || z < -23.7 || (y < -16.96 && z > -5.6)
            : x > 47 || y < -0.003 || y > 21 || Math.abs(z) > 10
      )
        throw Error('Freight outside loading gauge')
      code[(2 * i) / 3 + 1] = kind
    }
  }
  return stock
}

let trains
function loadTrams() {
  trains ??= modelRequest(new URL('./media/oretram.bin', import.meta.url), async (r) =>
    readTrams(await r.arrayBuffer()),
  ).catch((e) => {
    trains = undefined
    throw e
  })
  return trains
}

// Survey of the A-01 receivers, relative to the centre of each bridge.
// The east and west plants overhang the short lines. The wheel room
// at the far end of an incline is deeper than the crown at its foot.
// Inset the whole vehicle on both ends, not just its reference point.
export const hoodLength = 142
export function haulLimits(row) {
  if (row.rope) return { centre: -114, length: row.w - 480 }
  const side = Math.sign(row.matrix.elements[12])
  if (side && row.w === 1000) return { centre: -side * 161, length: row.w - 644 }
  return { centre: 0, length: row.w - 370 }
}

export function lineSchedule(rows) {
  const cars = []
  for (const row of rows) {
    for (const sign of [1, -1]) {
      const ride = row.rope ? 0.1075 * row.h - 8.705 : 0.303 * row.h
      const track = sign * (row.rope ? 0.284 : 0.194) * row.d
      const { centre, length } = haulLimits(row)
      for (let j = 0; j < (row.rope ? 1 : 2); j++) {
        const phase = row.rope
          ? sign * 1.26 + row.matrix.elements[12] * 0.002
          : 0.5 * j + 0.5 + (sign < 0 ? 0.037 : 0)
        const basis = new T.Matrix4().makeRotationY(sign > 0 ? 0 : Math.PI)
        cars.push({ row, sign, centre, offset: phase, length, ride, track, basis, place: new T.Matrix4() })
      }
    }
  }
  return cars
}

function along({ row, sign, centre, offset, length }, t, travel) {
  return (
    centre +
    (row.rope
      ? 0.5 * Math.sin(0.021 * t + offset) * length
      : sign * (((offset + (travel * 34) / length) % 1) - 0.5) * length)
  )
}
export function moveTrams(cars, t, travel) {
  for (const car of cars) {
    const { row, ride, track, basis, place } = car
    place.multiplyMatrices(row.matrix, basis.setPosition(along(car, t, travel), ride, track))
  }
}

// A fixed observation point on the departure deck, then a camera on
// a parallel sling. Choose the nearer loaded car only on entry. The
// platform never snaps back when another consist comes out of the hall.
export function freightLens(cars, plan) {
  const tower = liftSurvey(plan)
  const escort = surveyCamera()
  const pier = pierCamera(plan)
  const bearing = pierCamera(plan, 'pin')
  const walk = pierCamera(plan, 'deck')
  const span = cars.filter((c) => !c.row.rope && c.sign === 1 && c.row.w === 1780)
  const incline = cars.find((c) => c.row.rope && c.sign === -1)
  const frame = new T.Matrix4()
  let eye = 0,
    begin = 0
  return function view(mode, port, time, travel, cam, target, look, tilt, scale, quiet, shadowFocus, service = travel, held = quiet, patrol) {
    if (!mode) {
      eye = 0
      return
    }
    const entry = mode !== eye
    if (entry) {
      eye = mode
      if (mode === 9) {
        const a = along(span[0], time, travel),
          b = along(span[1], time, travel)
        begin = Math.abs(a) < Math.abs(b) ? a : b
      } else if (mode === 10) begin = along(incline, time, travel)
    }
    const rack = mode === 9
    const gallery = mode === 13 ? walk : mode === 12 ? bearing : mode === 11 && pier
    let survey
    if (patrol) {
      survey = escort(patrol, frame, port, cam.position, target, held, entry, shadowFocus)
    } else if (tower && onTower(mode)) {
      survey = tower(mode, port, frame, cam.position, target, time, service, held, entry)
    } else if (gallery) {
      gallery(port, frame, cam.position, target, time, quiet, Math.abs(look) + Math.abs(tilt) > 0.001, entry)
    } else {
      const car = rack ? span[0] : incline
      const centre = car.track - car.sign * (rack ? 0 : 14.36)
      frame.multiplyMatrices(port, car.row.matrix)
      if (rack) {
        cam.position.set(begin + 131, car.ride + 44, centre + 86)
        target.set(begin + 21, car.ride + 17, centre)
      } else {
        const x = quiet ? begin : along(incline, time, travel)
        cam.position.set(x + 74, -26, centre - 93)
        target.set(x + 3, -5, centre)
      }
    }
    // Keep the light on the machinery when the pilot pans or zooms.
    // The final look-at vector below is only a metre long.
    if (!patrol) shadowFocus?.copy(target).applyMatrix4(frame)
    target.sub(cam.position)
    const yaw = Math.atan2(-target.x, -target.z) + look
    const pitch = T.MathUtils.clamp(Math.atan2(-target.y, Math.hypot(target.x, target.z)) + tilt, -1.39, 1.39)
    const r = Math.cos(pitch)
    target
      .set(-r * Math.sin(yaw), -Math.sin(pitch), -r * Math.cos(yaw))
      .add(cam.position)
      .applyMatrix4(frame)
    cam.position.applyMatrix4(frame)
    const fit = T.MathUtils.clamp(0.43 + 0.41 * cam.aspect, 0.61, 1)
    const field = survey ?? (mode === 13 ? 53 : mode === 12 ? 46 : gallery ? 42 : rack ? 45 : 53)
    return (
      ((Math.tan((cam.fov * Math.PI) / 360) / Math.tan((field * Math.PI) / 360)) * fit) /
      T.MathUtils.clamp(scale, 0.328, 1.4)
    )
  }
}

// One independent hood per track. A whole car can progress into deep
// shadow before the schedule wraps. Scale the x coordinate from the
// surveyed, fixed length, not the variable width of the bridge.
export function receivingBays(rows) {
  const hoods = [],
    openings = []
  for (const row of rows) {
    if (row.rope) continue
    const { centre, length } = haulLimits(row)
    const half = length / 2 + 54 - hoodLength
    const rail = 0.303 * row.h
    const origin = new T.Vector3(centre, rail, 0).applyMatrix4(row.matrix)
    openings.push(new T.Vector4(origin.x, origin.y, origin.z, half))
    for (const end of [-1, 1])
      for (const side of [-1, 1]) {
        const place = new T.Matrix4().makeRotationY(end > 0 ? 0 : Math.PI)
        place.setPosition(centre + half * end, rail, side * 0.194 * row.d).premultiply(row.matrix)
        hoods.push({ place })
      }
  }
  while (openings.length < 4) openings.push(new T.Vector4(0, -1e6, 0, 1))
  return { hoods, openings }
}

function assemble(cars, hoods, stock, mat) {
  let verts = 0,
    indices = 0
  for (const part of stock.values()) {
    verts += part.pos.length / 3
    indices += part.index.length
  }
  const visits = cars.map((car, i) => {
    const pieces = car.row.rope
      ? ['hanger', 'tank']
      : car.sign > 0
        ? ['chassis', 'cab', 'pan', 'ore']
        : ['chassis', 'cab', 'pan']
    const radius = (car.row.rope ? 840 : 734) + ((i * 79) % 171)
    const mounts = pieces.flatMap((name) =>
      order[name].map((x) => ({ name, offset: new T.Matrix4().makeTranslation(x, 0, 0) })),
    )
    return { car, mounts, radius, close: false }
  })
  for (const car of hoods)
    visits.push({ car, mounts: [{ name: 'hood', offset: new T.Matrix4() }], radius: 976, close: false })
  const mesh = new T.BatchedMesh(
    visits.reduce((n, v) => n + v.mounts.length, 0),
    verts,
    indices,
    mat,
  )
  mesh.name = 'A-01 / viaduct traffic'
  mesh.castShadow = mesh.receiveShadow = true
  // The train wraps behind the pier. An object-space bound computed at
  // the first position goes stale. Cull the individual moving mounts.
  mesh.sortObjects = mesh.frustumCulled = mesh.visible = false
  const ids = {}
  for (const [key, part] of stock) {
    const geo = castingGeometry(part)
    ids[key] = mesh.addGeometry(geo)
    geo.dispose()
  }
  for (const { mounts } of visits)
    for (const p of mounts) {
      p.near = ids[p.name]
      p.far = ids['far_' + p.name]
      p.id = mesh.addInstance(p.far)
    }
  const point = new T.Vector3(),
    m = new T.Matrix4()
  return {
    mesh,
    update(port, cam, zoom) {
      const scale = T.MathUtils.clamp(zoom, 1, 3)
      const eye = point.copy(cam.position).applyMatrix4(m.copy(port).invert())
      mesh.visible = false
      for (const item of visits) {
        const { place } = item.car
        const e = place.elements
        const range = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z) / scale
        const on = range < 13100
        if (on) mesh.visible = true
        if (on !== item.on) {
          item.on = on
          for (const p of item.mounts) mesh.setVisibleAt(p.id, on)
        }
        if (!on) continue
        const close = range < item.radius + (item.close ? 94 : 0)
        for (const p of item.mounts) {
          if (close !== item.close) mesh.setGeometryIdAt(p.id, close ? p.near : p.far)
          mesh.setMatrixAt(p.id, m.multiplyMatrices(place, p.offset))
        }
        item.close = close
      }
    },
  }
}

export function installTrams(root, rows, shared, proxy, plan) {
  const cars = lineSchedule(rows)
  const tracks = cars.filter((c) => !c.row.rope)
  const { hoods, openings } = receivingBays(rows)
  const mat = tramCoat(shared, openings)
  let service,
    closed = false
  const ready = loadTrams()
    .then((stock) => {
      if (closed) return false
      service = assemble(cars, hoods, stock, mat)
      root.add(service.mesh)
      return true
    })
    .catch(() => false)
  return {
    ready,
    view: freightLens(cars, plan),
    update(t, travel, port, eye, zoom) {
      proxy.mesh.visible = !service
      if (!service) return proxy.update(t, travel)
      moveTrams(cars, t, travel)
      shared.swRailRows.value = openings
      for (let i = 0; i < tracks.length; i++) {
        shared.swRoads.value[i >> 2].setComponent(i % 4, tracks[i].place.elements[12])
      }
      service.update(port, eye, zoom)
    },
    dispose() {
      closed = true
      proxy.dispose()
      if (service) {
        root.remove(service.mesh)
        service.mesh.dispose()
      }
      mat.dispose()
    },
  }
}
