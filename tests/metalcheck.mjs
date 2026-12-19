import { stationDesignCount as yardCount } from '../web/harbours.js'
// Read the physical server's sample stream. Use native (not packed)
// meshes, the live installation functions, and Three's own distance
// routine to catch an axis swap, a scaled hole or an interpolation leak.
import * as T from 'three'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createStation, createGate } from '../web/architecture.js'
import { stars, gateType, gateDest } from '../web/galaxy.js'
import { installation } from '../web/installation.js'
import { portDesign } from '../web/dockplans.js'
import { installedYaw, objectScale, modelOffset } from '../web/proportions.js'
import { linkAxis, mountGate } from '../web/gateaxis.js'
import { flightPaths } from '../web/motion.js'
import { coastFor } from '../web/coast.js'
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const input = readFileSync(0, 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
const factor = 1e-6
const from = ([x, y, z]) => new T.Vector3(x * factor, z * factor, -y * factor)
const round = (x) => (Math.sign(x) * Math.round(Math.abs(x) * 100)) / 100
const parent = new T.Group()
function install(id, way, k) {
  const a = stars[id]
  const hub = installation(a, way, catalog)
  hub.x = round(hub.x)
  hub.y = round(hub.y)
  const gate = hub.kind === 'gate'
  const design = gate ? gateType(a, stars[gateDest(a, way)]) : portDesign(a, way, hub.variant)
  assert.equal(k, gate ? yardCount + design : design, 'wrong model at ' + id + '/' + way)
  parent.position.set(hub.x, 0, -hub.y).add(new T.Vector3(...modelOffset(hub,design)))
  if (gate) mountGate(parent, linkAxis(id, way))
  else parent.rotation.set(0, installedYaw(hub, id, way), 0)
  parent.scale.setScalar(objectScale(hub, design))
  parent.updateMatrixWorld()
}
const geometry = new Map()
function surface(k) {
  if (geometry.has(k)) return geometry.get(k)
  const root = k < yardCount ? createStation(k) : createGate(k - yardCount)
  parent.add(root)
  parent.updateMatrixWorld(true)
  const triangles = []
  root.traverse((o) => {
    if (!o.isMesh || !o.material?.isMeshStandardMaterial) return
    const g = o.geometry
    const v = (i) =>
      new T.Vector3()
        .fromBufferAttribute(g.attributes.position, g.index ? g.index.getX(i) : i)
        .applyMatrix4(o.matrixWorld)
    for (let i = 0; i < (g.index || g.attributes.position).count; i += 3) {
      const t = new T.Triangle(v(i), v(i + 1), v(i + 2))
      triangles.push([t, new T.Box3().setFromPoints([t.a, t.b, t.c])])
    }
  })
  parent.remove(root)
  const point = new T.Vector3()
  const distance = (p, cap = 10) => {
    let min = cap
    for (const [t, box] of triangles) {
      if (
        p.x < box.min.x - min ||
        p.x > box.max.x + min ||
        p.y < box.min.y - min ||
        p.y > box.max.y + min ||
        p.z < box.min.z - min ||
        p.z > box.max.z + min
      )
        continue
      t.closestPointToPoint(p, point)
      min = Math.min(min, p.distanceTo(point))
    }
    return min
  }
  // Keep the replay model. All other models are visited in order.
  if (k !== 0) for (const id of geometry.keys()) if (id !== 0) geometry.delete(id)
  geometry.set(k, distance)
  return distance
}
let count = 0,
  rays = 0,
  miss = 0,
  drive,
  radius
const samples = []
for (const [type, ...data] of input) {
  if (type === 'drive') {
    ;[drive, radius] = data
    continue
  }
  if (type === 'frame') {
    samples.push(data)
    continue
  }
  const [id, way, k, a, b, ...axes] = data
  install(id, way, k)
  if (type === 'axes') {
    count++
    assert(Math.abs(parent.scale.x - a) < 1e-8)
    assert(from(b).distanceTo(parent.position) < 0.000001, 'centre ' + id + '/' + way)
    for (const [i, xyz] of axes.entries()) {
      const axis = new T.Vector3().setComponent(i, 1).applyQuaternion(parent.quaternion)
      assert(from(xyz).distanceTo(axis) < 0.000001, 'basis ' + id + '/' + way + ' ' + i)
    }
  } else {
    const gap = surface(k)(from(a))
    miss = Math.max(miss, Math.abs(gap - b))
    const quantisation = k < yardCount ? Math.sqrt(3)*parent.scale.x/(2*32760) + 2e-6 : .000301
    assert(Math.abs(gap - b) < quantisation, 'site ' + id + '/' + way + ' gap ' + gap + ' expected ' + b)
    rays++
  }
}
const clearance = geometry.get(0)
const [first] = samples[0]
const end = coastFor(drive, {}, { helm: first })
assert(end.contact)
assert.equal(end.time, (samples.length - 1) * 0.2)
assert.deepEqual(
  [end.end.x, end.end.y, end.end.z],
  samples.at(-1)[0].position.map((n) => n * factor),
)
let closest = Infinity,
  frames = 0
let trace,
  minimum = Infinity
const inspect = (v, ...key) => {
  const gap = clearance(v, 0.105)
  if (gap < minimum) {
    minimum = gap
    trace = [
      ...key,
      v
        .toArray()
        .map((x) => x.toFixed(5))
        .join(' '),
    ]
  }
  closest = Math.min(closest, gap)
  frames++
}
for (const [h] of samples) {
  inspect(from(h.position))
  if (h.contact) inspect(from(h.contact))
}
console.log('authoritative', minimum * 1000, trace)
for (const stride of [1, 2, 5]) {
  minimum = Infinity
  const paths = flightPaths()
  const selected = samples
    .map(([helm, speed], i) => ({ helm, speed, i, ms: i * 200 + [13, 25, 39, 11, 94, 41, 62, 31][i % 8] }))
    .filter(({ i, helm }) => !(i % stride) || helm.contact || i === samples.length - 1)
  for (const [n, { i, helm, speed, ms }] of selected.entries()) {
    const [x, y, z] = helm.position.map((n) => n * factor)
    const ship = { kind: 'player', id: 'p', action: 'idle', x, y, z }
    const owner = { id: 'p', action: 'idle', speed, helm }
    paths.receive({ frame: i, sector: { id: 0 }, entities: [ship], owner }, ms, owner, drive)
    const next = selected[n + 1]?.ms || ms + 800
    for (let at = ms; at < next; at += 1000 / 90) {
      const p = paths.at(ship, at)
      inspect(new T.Vector3(p.x, p.z || 0, -p.y), stride, i, (at - ms).toFixed(1))
    }
  }
  console.log('screen', minimum * 1000, trace)
}
assert(count === 26294 && rays === 4 * (yardCount + 3))
console.log(
  'sampled',
  count,
  'installed bodies,',
  rays,
  'casts, max mesh error',
  miss * 1000,
  'm;',
  frames,
  'positions, min skin distance',
  closest * 1000,
  'm radius',
  radius * 1000,
  'm',
)
assert(closest >= radius)
