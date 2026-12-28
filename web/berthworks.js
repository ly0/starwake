import * as T from 'three'
import { unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { installScreen } from './vesselscreen.js'
import { berthPlan, coamings } from './berthplan.js'
import { berthFinish } from './berthfinish.js'

const skin = { hoist: 'rigging', drum: 'winding', shunt: 'teeth', office: 'recess', buffer: 'hoses' }
const fine = new Set([...Object.values(skin), 'gantry', 'throat', 'ratchet', 'cradle', 'chase', 'tender'])
const families = Object.fromEntries([...Object.keys(skin), ...fine].map((key) => [key, 1]))
const lamps = { office: 1, shunt: 2, hoist: 3, buffer: 4 }
const turning = (key) => key === 'drum' || key === 'winding' || key === 'ratchet'
const orders = new WeakMap()
let parts

export function readArrestors(bytes) {
  const set = unpackCastings(bytes, families)
  for (const [name, { pos }] of set) {
    const wheel = turning(name)
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i],
        y = pos[i + 1],
        z = pos[i + 2]
      if (name === 'cradle' && Math.abs(x) + 155 > 216) throw Error('Invalid service carriage')
      if (z > 0 || z < -48 || (wheel ? Math.hypot(x, y) > 89.1 : Math.abs(x) > 216 || Math.abs(y) > 140))
        throw Error('Invalid mooring arm clearance')
    }
  }
  return set
}
function order() {
  parts ??= modelRequest(new URL('./media/arrestors.bin', import.meta.url), async (r) =>
    readArrestors(await r.arrayBuffer()),
  ).catch((error) => {
    parts = undefined
    throw error
  })
  return parts
}
function shape({ pos, nrm, col, code, index }) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
  g.setAttribute('color', new T.BufferAttribute(col, 3, true))
  g.setAttribute('code', new T.BufferAttribute(code, 2))
  g.setIndex(new T.BufferAttribute(index, 1))
  return g
}

function equip(station, design, shell, stock, motion) {
  const { units, seats, scale } = berthPlan(station, design)
  const { geometry, material } = shell
  const open = material.userData.armWindows
  const axis = geometry.getAttribute('swAxis')
  const timer = { value: 0 }
  const paint = berthFinish(material, scale, timer)
  const rig = new T.LOD()
  rig.name = 'Berth / Arrestors'
  rig.raycast = () => {}
  const rows = new Map()
  function add(name, row) {
    if (!rows.has(name)) rows.set(name, [])
    rows.get(name).push(row)
  }
  for (const unit of units) {
    const { name, id } = unit
    unit.sector = (id + design * 7) % 16
    unit.seed = ((id * 73 + design * 177 + 1) % 211) / 211
    unit.bank = lamps[name]
    add(name, unit)
    add(skin[name], unit)
    add('gantry', unit)
    if (name === 'office') add('tender', unit)
    if (name === 'hoist') {
      const shaft = unit.rig.clone().multiply(new T.Matrix4().makeTranslation(-72, 0, 0))
      const rotor = { ...unit, bank: 0, shaft, rig: shaft.clone() }
      add('chase', unit)
      add('cradle', { ...unit, bank: 5, rig: unit.rig.clone() })
      add('throat', unit)
      add('ratchet', rotor)
      add('drum', rotor)
      add('winding', rotor)
    }
  }
  function casting(g, key, count) {
    const labels = new T.InstancedBufferAttribute(new Float32Array(4 * count), 4)
    labels.setUsage(T.DynamicDrawUsage)
    g.setAttribute('fitting', labels)
    const mesh = new T.InstancedMesh(g, paint, count)
    mesh.name = 'Arrestor / ' + key
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.raycast = () => {}
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.count = 0
    rig.add(mesh)
    return mesh
  }
  const rim = casting(coamings(seats), 'casing', 1)
  rim.setMatrixAt(0, new T.Matrix4().makeScale(1 / scale, 1 / scale, 1 / scale))
  rim.geometry.attributes.fitting.setXYZ(0, 0.32, -1, 0)
  const batches = Array.from(rows, ([key, items]) => {
    const count = items.length
    const mesh = casting(shape(stock.get(key)), key, count)
    return {
      items,
      mesh,
      turn: turning(key) || key === 'cradle',
      close: fine.has(key),
      last: new Int32Array(count).fill(-1),
    }
  })
  installScreen(rig)
  const previous = station.userData.animate

  station.userData.animate = (time, ...args) => {
    previous(time, ...args)
    if (!motion.matches) timer.value = time
  }
  const eye = new T.Vector3(),
    project = new T.Matrix4(),
    rotation = new T.Matrix4()
  const view = new T.Frustum()
  rig.update = (cam) => {
    project.copy(rig.matrixWorld).invert()
    eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(project)
    project.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(rig.matrixWorld)
    view.setFromProjectionMatrix(project)
    const resolution = Math.abs(cam.projectionMatrix.elements[5])
    const range = ((open.value ? 32700 : 29400) * resolution) / scale
    // One draw list for all visible mechanisms. Keep each backing plate
    // in the same set as its moving parts, including during a camera cut.
    let active = false
    for (const row of units) {
      const sphere = row.bounds
      row.distance = sphere.center.distanceTo(eye)
      row.visible = view.intersectsSphere(sphere)
      if (row.visible && row.distance < range) active = true
    }
    rim.visible = active
    open.value = rim.count = Number(active)
    const phase = timer.value
    const drums = rows.get('drum') || []
    if (active)
      for (const wheel of drums) {
        const speed = (wheel.id % 2 ? -1 : 1) * (0.074 + 0.087 * wheel.seed)
        const angle = phase * speed + 6.28 * wheel.seed
        units[wheel.id].angle = angle
        wheel.rig.multiplyMatrices(wheel.shaft, rotation.makeRotationZ(angle))
      }
    if (active)
      for (const car of rows.get('cradle') || []) {
        const perch = units[car.id]
        const x = 155 * Math.sin(0.0314 * phase + 6.28 * car.seed)
        car.rig.multiplyMatrices(perch.rig, rotation.makeTranslation(x, 0, 0))
      }
    for (const { items, mesh, turn, close, last } of batches) {
      const tag = mesh.geometry.attributes.fitting
      let count = 0,
        changed = false,
        spinning = false
      if (active)
        for (const item of items) {
          const row = units[item.id]
          if (!row.visible || (close && row.distance > row.bounds.radius * 28 * resolution)) continue
          if (last[count] !== row.id) {
            tag.setXYZW(count, item.seed, item.bank, item.sector, row.angle || 0)
            mesh.setMatrixAt(count, item.rig)
            last[count] = row.id
            changed = true
          } else if (turn) mesh.setMatrixAt(count, item.rig)
          if (row.angle !== undefined) {
            tag.setW(count, row.angle)
            spinning = true
          }
          count++
        }
      mesh.count = count
      mesh.visible = count > 0
      if (changed || spinning) tag.needsUpdate = true
      if (changed || (turn && count)) mesh.instanceMatrix.needsUpdate = true
    }
  }

  // The cap's continuous UV chart overrides the original up-vector in
  // press(). Use a value outside [-1,1] to mark only the selected lids.
  const keep = new Int8Array(seats.length * 12)
  for (const [j, { face }] of seats.entries())
    for (let k = 0; k < 12; k++) {
      keep[j * 12 + k] = axis.getX(face + k)
      axis.setX(face + k, 2)
    }
  axis.needsUpdate = true
  shell.add(rig)
  return () => {
    open.value = 0
    station.userData.animate = previous
    rig.removeFromParent()
    for (const [j, { face }] of seats.entries())
      for (let k = 0; k < 12; k++) axis.setX(face + k, keep[j * 12 + k])
    axis.needsUpdate = true
    for (const mesh of rig.children) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    paint.dispose()
  }
}

// Only the local flight scene installs the kit. In case of a missing
// model, leave the original hull sealed. An evicted port may be gone
// before the same in-flight request resolves for its replacement.
export function armBerth(station, design, motion = { matches: false }) {
  const request = orders.get(station)
  if (request) return request
  const shell = station.children[0].children[0]
  const skin = shell.material
  let live = true,
    release
  function retire() {
    live = false
    skin.removeEventListener('dispose', retire)
    orders.delete(station)
    release?.()
  }
  skin.addEventListener('dispose', retire)
  const result = order()
    .then((stock) => {
      if (!live) return false
      release = equip(station, design, shell, stock, motion)
      return true
    })
    .catch(() => false)
  orders.set(station, result)
  return result
}
