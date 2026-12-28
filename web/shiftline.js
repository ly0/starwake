// The mill's common clock is also used by the inexpensive distant drive.
// All dimensions below are metres in the processing pad's frame.
import * as T from 'three'
import { castingGeometry, unpackCastings } from './castingstock.js'
import { modelRequest } from './modelrequest.js'
import { machinePaint } from './machinepaint.js'

export const beltLength = 24
export const beltLane = (j) => 2.71 + 0.82 * j
export const deliveryX = (travel, i, lane) =>
  -11.5 + ((travel + i * (beltLength / 13) + 0.61 * lane) % beltLength)
export const shaftHeight = 11.94
const pivot = -16,
  throwArm = 3.87

// Symmetric vertex bounds at the machine origins. Never accept a model
// from a different catalogue just because it happens to have 20 pieces.
const stone = [0.5, 0.586, 0.29]
const gauge = {
  pedestal: [1.42, 1.38, 3.06],
  girder: [4.62, 1.55, 1],
  link: [0.37, 4.2, 0.421],
  piston: [0.421, 5.24, 0.451],
  pump: [0.82, 4.94, 0.75],
  skip: [0.53, 0.27, 0.31],
  ore0: stone,
  ore1: stone,
  ore2: stone,
  ore3: stone,
  ore4: stone,
  ore5: stone,
  beacon: [0.217, 0.33, 0.217],
  idler: [0.194, 0.194, 0.1],
  impeller: [0.919, 0.179, 0.919],
  guard: [1.076, 0.31, 1.076],
  chute: [1.1, 1.99, 1.45],
  jamb: [1.25, 0.681, 0.4],
  flue: [1.342, 15.79, 1.69],
  latch: [2.17, 0.63, 0.255],
}
export function readDrive(buffer) {
  const stock = unpackCastings(buffer, gauge)
  for (const [key, { pos, code }] of stock) {
    const bound = gauge[key]
    for (let j = 0; j < pos.length; j++) {
      if (Math.abs(pos[j]) > bound[j % 3]) throw Error('Outside ' + key + ' work envelope')
    }
    if (bound === stone) for (let k = 1; k < code.length; k += 2) code[k] = 1
  }
  return stock
}

let supply
function requestDrive() {
  supply ??= modelRequest(new URL('./media/camshaft.bin', import.meta.url), async (response) =>
    readDrive(await response.arrayBuffer()),
  ).catch((e) => {
    supply = undefined
    throw e
  })
  return supply
}

export function driveLayout([drill, belt, kiln, generator, store]) {
  const seats = []
  const fit = (name, x, y, z, index = 0, lane = 0) => seats.push({ name, x, y, z, index, lane })
  for (const s of [-1, 1]) fit('beacon', s * 3.5, 1.91, 5.12)
  if (drill) {
    for (const s of [-1, 1]) fit('beacon', -13.44, 10.91, 0.4 + s * 2.42)
    for (const name of ['pedestal', 'girder', 'link']) fit(name, pivot, shaftHeight, 0.4)
    fit('piston', pivot + throwArm, shaftHeight, 0.4)
    fit('pump', pivot + throwArm, 0, 0.4)
  }
  if (belt) {
    for (const x of [-11.5, 12.5]) fit('chute', x, 3.604, 3.53)
    for (let j = 0; j < 26; j++) fit('idler', -10.862 + j * 0.91, 1.71, beltLane(belt - 1) + 0.429)
  }
  for (let j = 0; j < belt; j++) {
    for (let i = 0; i < 13; i++) {
      fit('skip', 0, 2.062, beltLane(j), i, j)
      fit('ore' + ((i + j) % 6), 0, 2.062, beltLane(j), i, j)
    }
  }
  for (let j = 0; j < generator; j++) {
    const x = -10.8 + j * 2.2
    fit('impeller', x, 5.236, -2.94)
    fit('guard', x, 5.236, -2.94)
  }
  for (let j = 0; j < kiln; j++) {
    const x = -2.43 + j * 2.75
    fit('jamb', x, 3.42, 2.27)
    fit('flue', x, 0, -0.83)
    fit('beacon', x, 16.008, -0.83)
  }
  for (let j = 0; j < store; j++) fit('latch', 15.94, 1.31 + j * 1.32, 4.811)
  return seats
}

export function drivePose(out, { name, x, y, z, index, lane }, angle, load, fan) {
  if (name === 'girder') return out.makeRotationZ(angle).setPosition(x, y, z)
  if (name === 'link' || name === 'piston') {
    // The top pin follows the beam's arc. Only the lower pin travels
    // straight down. Solve the rigid link instead of stretching the ram.
    const dx = throwArm * (1 - Math.cos(angle))
    const drop = Math.sqrt(3.95 * 3.95 - dx * dx)
    const pin = y + throwArm * Math.sin(angle)
    if (name === 'link') return out.makeRotationZ(Math.atan2(dx, drop)).setPosition(x + throwArm - dx, pin, z)
    return out.identity().setPosition(x, pin - drop, z)
  }
  if (name === 'impeller') return out.makeRotationY(fan).setPosition(x, y, z)
  if (name === 'skip' || name.startsWith('ore')) {
    const reverse = name !== 'skip' && index % 2
    return out.makeRotationY(reverse ? Math.PI : 0).setPosition(deliveryX(load, index, lane), y, z)
  }
  return out.identity().setPosition(x, y, z)
}

function assemble(stock, seats, material) {
  let points = 0,
    indices = 0
  const ids = new Map()
  for (const { name } of seats) {
    if (ids.has(name)) continue
    ids.set(name, 0)
    const part = stock.get(name)
    points += part.pos.length / 3
    indices += part.index.length
  }
  const mesh = new T.BatchedMesh(seats.length, points, indices, material)
  mesh.name = 'Mill / working parts'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = mesh.sortObjects = false
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 7, 0), 27)
  for (const name of ids.keys()) {
    const geo = castingGeometry(stock.get(name))
    ids.set(name, mesh.addGeometry(geo))
    geo.dispose()
  }
  const matrix = new T.Matrix4()
  const ram = [],
    belt = [],
    fans = []
  for (const seat of seats) {
    const id = mesh.addInstance(ids.get(seat.name))
    const pose = (a, t, f) => mesh.setMatrixAt(id, drivePose(matrix, seat, a, t, f))
    if (['girder', 'link', 'piston'].includes(seat.name)) ram.push(pose)
    else if (seat.name === 'skip' || seat.name.startsWith('ore')) belt.push(pose)
    else if (seat.name === 'impeller') fans.push(pose)
    else pose(0, 0, 0)
  }
  let lastAngle, lastLoad, lastFan
  return {
    mesh,
    tick(angle, load, fan) {
      if (lastAngle !== angle) for (const pose of ram) pose(angle, load, fan)
      if (lastLoad !== load) for (const pose of belt) pose(angle, load, fan)
      if (lastFan !== fan) for (const pose of fans) pose(angle, load, fan)
      lastAngle = angle
      lastLoad = load
      lastFan = fan
    },
  }
}

export function fitDrive(parent, levels, light) {
  const seats = driveLayout(levels)
  const material = machinePaint(light, levels[1] > 0)
  let unit,
    closed = false
  const ready = requestDrive()
    .then((parts) => {
      if (closed) return false
      unit = assemble(parts, seats, material)
      parent.add(unit.mesh)
      return true
    })
    .catch(() => false)
  return {
    ready,
    update(range, angle, load, fan) {
      if (!unit) return false
      const { mesh } = unit
      mesh.visible = range < (mesh.visible ? 279 : 221)
      if (mesh.visible) unit.tick(angle, load, fan)
      return mesh.visible
    },
    dispose() {
      closed = true
      unit?.mesh.removeFromParent()
      unit?.mesh.dispose()
      material.dispose()
    },
  }
}
