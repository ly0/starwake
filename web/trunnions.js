// Machine-shop modules from tools/ship/castings.py. Coordinates in metres.
// Keep HTTP, decoding and culling separate so that a slow download never
// hides a collision surface, and high-detail bearings never cross a planet.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'
import { fitFooting } from './footing.js'
import { kingpinCoat } from './kingpin.js'
import { anchorLevel, pinSeat } from './pinseat.js'
import { bridgeSeat } from './shipway.js'
import { collarSeats, galleryLimit, gallerySize, walkSeats, walkOrder } from './shiftwalk.js'
import { fitHaulers } from './haulers.js'
import { tenders } from './yardtenders.js'

import { castingGeometry, unpackCastings } from './castingstock.js'

const limits = { clevis: 16, trestle: 26, riser: 21, shoe: 42, tender: 22 }
export const readCastings = (data) => unpackCastings(data, limits, 'clevis')

// These precision parts sit on the large carriers. Losing the file or
// leaving the port during decoding must not hide the structural span.
const saddles = { strap: 28, ferrule: 16, arrestor: 34, walk: 8, cradle: 16, bearing: 12, collet: 20 }
export const readSaddles = (data) => unpackCastings(data, saddles)

let request, fastenings
function pressShop() {
  fastenings ??= modelRequest(new URL('./media/saddles.bin', import.meta.url), async (r) =>
    readSaddles(await r.arrayBuffer()),
  ).catch((err) => {
    fastenings = undefined
    throw err
  })
  return fastenings
}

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
  const slots = Object.fromEntries(Object.keys({ ...limits, ...saddles }).map((k) => [k, []]))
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
    if (kind === 'head') {
      for (let i = 0; i < 12; i++)
        fit('bearing', 0, h * 0.4475 + 6.72, 0, 1, 1, 1, (i * Math.PI) / 6, -Math.PI / 2)
    }
    if (kind === 'lift') {
      for (let i = 0; i < 20; i++)
        fit('collet', 0, h * (i / 20 - 0.485), 0, 1, 1, 1, (i * Math.PI) / 16, -Math.PI / 2)
    } else if (kind === 'span') {
      const n = Math.ceil(w / 155),
        step = w / n
      for (let i = 0; i < n; i++) {
        const x = step * (i + 0.5 - n / 2)
        fit('trestle', x, 0, 0, step / 146, h / 154, d / 171)
        for (const s of [-1, 1])
          fit(
            'strap',
            x,
            (36 * h) / 154,
            (s * 81.1 * d) / 171,
            step / 146,
            h / 154,
            d / 171,
            s > 0 ? 0 : Math.PI,
          )
      }
    } else if (kind === 'shore' || kind === 'fin' || kind === 'rail') {
      const { scale: g, pitch, recess, thick, shift } = pinSeat(kind, w, d)
      const across = Math.sign(center[0]) * shift
      for (const s of [-1, 1]) {
        const a = s === 1 ? 0 : Math.PI
        for (const v of pitch) {
          if (kind === 'shore' && v > 0)
            fit('clevis', s * (w * 0.5 - recess), v * h, 0, g, g, thick, (s * Math.PI) / 2)
          else fit('clevis', across, v * h, s * (d * 0.5 - recess), g, g, thick, a)
        }
        fit('riser', 0, 0, s * (d * 0.5 - 37 * g), g, h / 540, 0.73 * g, a)
        if (kind === 'shore')
          for (let v = -1; v <= 1; v++)
            fit(
              'riser',
              s * (w * 0.5 - (v === 0 ? 45 : 11)),
              v * h * 0.31,
              0,
              0.94,
              h / 1036,
              0.53,
              (s * Math.PI) / 2,
            )
      }
    } else if (['silo', 'mill', 'foot', 'anchor', 'abutment', 'gantry'].includes(kind)) {
      const pin = pinSeat(kind, w, d)
      for (const s of [-1, 1]) {
        const a = s === 1 ? 0 : Math.PI
        if (kind === 'silo') {
          const lip = d * 0.5 - 0.61
          fit('walk', 0, h * 0.5 - 216, s * lip, w / 348, 1, 1, a)
          for (const t of [-1, 1])
            fit('cradle', (t * 72.31 * w) / 348, h * 0.5 - 216, s * lip, w / 348, 1, 1, a)
          // Rotate the two wings, rather than changing the winding order
          // of one face. Each plate stays inside the server's corner.
          for (const t of [-1, 1]) {
            const sx = w / 348,
              sz = d / 420
            fit(
              'ferrule',
              s * (w * 0.5 - 0.62),
              h * 0.5 - 188,
              t * (d * 0.5 - 0.62),
              s === t ? sx : sz,
              1,
              s === t ? sz : sx,
              s === t ? a : (s * Math.PI) / 2,
            )
          }
        }
        const drop = kind === 'abutment' ? (bridgeSeat(plan.parts, center, h)?.drop ?? 0) : 0
        const count =
          kind === 'foot' ? 1 : kind === 'anchor' ? 5 : kind === 'mill' || kind === 'abutment' ? 2 : 3
        for (let v = 0; v < count; v++) {
          const y = h * 0.5 - drop - 152 - v * 306
          for (const e of [-1, 1]) {
            fit(
              'riser',
              e * w * 0.289,
              y,
              s * (d * 0.5 - (kind === 'silo' ? 21 : 14)),
              Math.min(w / 411, 1.52),
              1,
              0.63,
              a,
            )
            fit(
              'riser',
              s * (w * 0.5 - 14),
              y,
              e * d * pin.duct,
              Math.min(d / 390, 1.52),
              1,
              0.61,
              (s * Math.PI) / 2,
            )
          }
        }
        if (kind !== 'foot') {
          const radial = kind === 'anchor' || kind === 'mill'
          fit(
            'clevis',
            radial ? 0 : s * (w * 0.5 - pin.recess),
            kind === 'anchor' ? anchorLevel - center[1] : h * 0.5 - drop - pin.drop,
            radial ? s * (d * 0.5 - pin.recess) : 0,
            pin.scale,
            pin.scale,
            pin.thick,
            radial ? a : (s * Math.PI) / 2,
          )
        }
      }
    } else if (['bell', 'head', 'drum', 'crown', 'shaft', 'kiln'].includes(kind)) {
      const n = kind === 'kiln' ? 10 : kind === 'head' ? 12 : 24
      const profile = kind === 'kiln' || kind === 'shaft' ? null : collarSeats(w * 0.5, n)
      for (let i = 0; i < n; i++) {
        if (kind !== 'kiln') {
          const angle = (i * Math.PI * 2) / n
          const radius = 0.5 * w * (n === 12 ? 0.97 : 0.979)
          fit(
            'arrestor',
            radius * Math.sin(angle),
            // On the orbital lift the compensators sit between the
            // transfer decks. Alternate their upper and lower seats.
            kind === 'shaft' ? (i % 2 ? 1 : -1) * h * 0.246 - 18.8 : 0,
            radius * Math.cos(angle),
            (w * Math.PI) / (n * 198),
            kind === 'shaft' ? 0.343 : h / 314,
            w / 1430,
            angle,
          )
        }
        // On the shaft the return pipes and intake braces take
        // the remaining two seats between each pair of cooling shoes.
        if (kind === 'shaft' && i % 4 >= 2) continue
        const a = ((i + 0.5) * Math.PI * 2) / n
        const k = Math.min(1.33, (w * Math.PI) / n / 136)
        const r = w * 0.5 - 23 * k
        fit(
          'shoe',
          Math.sin(a) * r,
          kind === 'shaft' ? 0 : -0.064 * h,
          Math.cos(a) * r,
          profile?.shoe ?? k,
          kind === 'shaft' ? 0.281 : Math.min(1.5, h / 285),
          k,
          a,
        )
        if (kind === 'bell' || kind === 'crown') {
          // On the shoulder, the ventilation plenums occupy the inner
          // annulus. Seat the return pipes outside their crossheads.
          const radial = kind === 'crown' ? 595 : w * 0.341
          fit(
            'shoe',
            Math.sin(a) * radial,
            -h * 0.5 + 13,
            Math.cos(a) * radial,
            1.08,
            kind === 'crown' ? 0.75 : 1.43,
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

// Static cladding, walkways and moving maintenance baskets share one
// multi-draw. On devices without the extension the renderer loops over
// only the pieces that passed both the range and frustum checks.
const serviceRadius = { ferrule: 2540, walk: 1360, cradle: 910, bearing: 2390, collet: 1870 }
function serviceLine(stock, slots, material, root) {
  const keys = Object.keys(serviceRadius)
  const n = keys.reduce((sum, k) => sum + slots[k].length, 0)
  if (!n) return
  const vertices = keys.reduce((sum, k) => sum + stock.get(k).pos.length / 3, 0)
  const faces = keys.reduce((sum, k) => sum + stock.get(k).index.length, 0)
  const capacity = Math.min(slots.gallery.length, galleryLimit.gallery)
  const line = new T.BatchedMesh(
    n + capacity,
    vertices + (capacity ? gallerySize.vertices : 0),
    faces + (capacity ? gallerySize.indices : 0),
    material,
  )
  line.name = 'Housed / service line'
  line.frustumCulled = line.perObjectFrustumCulled = line.sortObjects = false
  line.visible = false
  line.castShadow = line.receiveShadow = true
  const objects = []
  for (const key of keys) {
    const geometry = castingGeometry(stock.get(key))
    if (key === 'walk') {
      const tag = geometry.attributes.plate
      for (let i = 0; i < tag.count; i++) tag.setY(i, 1)
    }
    geometry.computeBoundingSphere()
    const id = line.addGeometry(geometry)
    for (const [i, matrix] of slots[key].entries()) {
      const instance = line.addInstance(id)
      line.setMatrixAt(instance, matrix)
      line.setVisibleAt(instance, false)
      const shape = geometry.boundingSphere.clone().applyMatrix4(matrix)
      const lift = key === 'cradle' && {
        phase: 2.119 * i + 0.87,
        rate: 0.014 + 0.002 * (i % 3),
        center: shape.center.y,
        deck: matrix.elements[13],
      }
      objects.push({ matrix, shape, lift, instance, range: serviceRadius[key] ** 2 })
    }
    geometry.dispose()
  }
  root.add(line)
  let galleries
  return {
    installGallery(part) {
      if (!capacity) return
      const geometry = castingGeometry(part)
      geometry.computeBoundingSphere()
      const id = line.addGeometry(geometry)
      const seats = slots.gallery.map((matrix) => ({
        matrix,
        shape: geometry.boundingSphere.clone().applyMatrix4(matrix),
        d: 0,
      }))
      const slotsUsed = Array.from({ length: capacity }, () => {
        const index = line.addInstance(id)
        line.setVisibleAt(index, false)
        return { index, last: null }
      })
      geometry.dispose()
      galleries = { seats, slotsUsed }
    },
    update(bays, zoom, clock) {
      let any = false
      for (const { matrix, shape, lift, instance, range } of objects) {
        if (lift) {
          // About one metre a second, easing to a stop at both landings.
          const y = 60 + 52 * Math.sin(lift.phase + (clock || 0) * lift.rate)
          shape.center.y = lift.center + y
          matrix.elements[13] = lift.deck + y
        }
        const visible =
          shape.center.distanceToSquared(bays.camera) < range * zoom * zoom && bays.visible(shape)
        if (lift && visible) line.setMatrixAt(instance, matrix)
        line.setVisibleAt(instance, visible)
        if (visible) any = true
      }
      if (galleries) {
        const { seats, slotsUsed } = galleries
        const limit = (917 * zoom) ** 2
        let count = 0
        for (const item of seats) {
          const d = item.shape.center.distanceToSquared(bays.camera)
          item.d = d < limit && bays.visible(item.shape) ? d : Infinity
          if (item.d < limit) count++
        }
        if (count) seats.sort((a, b) => a.d - b.d)
        for (let i = 0; i < slotsUsed.length; i++) {
          const slot = slotsUsed[i]
          if (i < count && slot.last !== seats[i]) {
            slot.last = seats[i]
            line.setMatrixAt(slot.index, slot.last.matrix)
          }
          line.setVisibleAt(slot.index, i < count)
        }
        if (count) any = true
      }
      line.visible = any
    },
    dispose() {
      root.remove(line)
      line.dispose()
    },
  }
}

export function machineShop(c, { mat: material, shared }, root) {
  const plan = c.chart.terminal
  let fleet, access, order
  const batches = []
  let closed = false
  const key = material.customProgramCacheKey()
  const mat = material.clone()
  mat.vertexColors = true
  mat.defines.SW_CASTING = 1
  mat.onBeforeCompile = material.onBeforeCompile
  mat.customProgramCacheKey = () => key + '-machined'
  const { mat: pin, attach: illuminate } = kingpinCoat(shared)
  const rising = fitHaulers(plan, mat, root)
  const slots = { ...castingSeats(plan), ...walkSeats(plan) }
  function attach(stock, caps, label) {
    if (closed) return

    if (stock.has('walk')) access = serviceLine(stock, slots, mat, root)
    for (const [name, part] of stock) {
      const mobile = name === 'tender'
      if (Object.hasOwn(serviceRadius, name) || (!mobile && !slots[name].length)) continue
      const geo = castingGeometry(part)
      if (name === 'clevis') {
        illuminate(geo, part.revision)
        // Prefetch on approach. Fine details have no collision role and
        // should never delay entry, including on a broken connection.
        order = () => fitFooting(part.revision, slots.clevis, pin, root, batches, () => !closed)
      }
      const mesh = new T.InstancedMesh(
        geo,
        name === 'clevis' ? pin : mat,
        mobile ? caps[name] : Math.min(slots[name].length, caps[name]),
      )
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.name = mobile ? 'K-8 / tenders' : label + name
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      mesh.visible = false
      mesh.count = 0
      if (mobile) {
        root.add(mesh)
        fleet = tenders(c, mesh, root, shared)
        continue
      }
      geo.computeBoundingSphere()
      const items = slots[name].map((matrix) => ({
        matrix,
        shape: geo.boundingSphere.clone().applyMatrix4(matrix),
        d: 0,
      }))
      const radius =
        name === 'strap'
          ? 1570
          : name === 'arrestor'
            ? 2330
            : name === 'trestle'
              ? 1910
              : name === 'shoe'
                ? 1720
                : 1520
      batches.push({ items, mesh, radius: name === 'gallery' ? 917 : radius })
      root.add(mesh)
    }
    return mat
  }
  const service = pressShop()
    .then((stock) => attach(stock, saddles, 'Housed / '))
    .catch(() => null)
  const ready = Promise.all([
    stockroom()
      // The optional close-up kit can stream in during flight.
      // A missing kit must not hold the ground approach open for retries.
      .then((stock) => attach(stock, limits, 'Machined / '))
      .catch(() => null),
    service,
    rising?.ready ?? true,
    slots.gallery.length
      ? Promise.all([service, walkOrder()])
          .then(([, stock]) => {
            if (closed) return
            if (!access) return attach(stock, galleryLimit, 'Pier / ')
            access.installGallery(stock.get('gallery'))
            return mat
          })
          .catch(() => null)
      : true,
  ])
  return {
    ready,
    get patrols() { return fleet?.patrols },
    update(bays, zoom, time) {
      const eye = bays.camera
      fleet?.update(time, eye, zoom)
      const up = Math.max(1, Math.min(3, zoom))
      access?.update(bays, up, time)
      rising?.update(bays, up, time)
      for (const { items, mesh, radius } of batches) {
        const maxSq = (radius * up) ** 2
        for (const r of items) r.d = bays.visible(r.shape) ? r.shape.center.distanceToSquared(eye) : Infinity
        items.sort((a, b) => a.d - b.d)
        let count = 0
        for (const r of items) {
          if (count === mesh.instanceMatrix.count || r.d >= maxSq) break
          mesh.setMatrixAt(count++, r.matrix)
        }
        if (order && mesh.material === pin && count && items[0].d < (690 * up) ** 2) {
          pin.userData.footing = order().catch(() => null)
          order = null
        }
        mesh.visible = count > 0
        mesh.count = count
        if (count) mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      closed = true
      order = null
      fleet?.dispose()
      access?.dispose()
      rising?.dispose()
      for (const { mesh } of batches) {
        root.remove(mesh)
        mesh.dispose()
        mesh.geometry.dispose()
      }
      pin.dispose()
      mat.dispose()
    },
  }
}
