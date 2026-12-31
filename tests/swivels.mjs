// Exercise the same bronze, bearings and real hull mesh that fly in Chrome.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import products from '../internal/sim/territory.json' with { type: 'json' }
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { shipModel } from '../web/shipkeys.js'
import { pack, emptyFit } from '../web/fitdata.js'
import { unpackCasting } from '../web/partsweep.js'
import { swivel, flightModels } from '../web/gunmount.js'
import { createShip } from '../web/ship.js'
import { stations } from '../web/gunplan.js'
import { stationary } from '../tools/ship/fixed.mjs'
import { turret, mouths, fieldPivot, parkRise, mountScale } from '../web/trunnion.js'
import { batteries } from '../web/batteries.js'
import { surfaceOf } from '../web/hardpoints.js'
import { battery, gunMap } from '../web/gunstock.js'

const load = async (path) => {
  const b = await readFile(new URL('../web' + path, import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const bin = (id) => '/art/mill/' + id + '.bin'
const weapons = products.articles.filter(battery)
assert.equal(weapons.length, 92)
// Count physical apertures independently from the item family. A
// centreline through a multi-barrel gap must never pass as a muzzle.
const counts = {
  lasPulse: 2,
  lasBeam: 2,
  lasQuad: 4,
  gunAuto: 6,
  gunArty: 4,
  gunQuad: 4,
  ionClose: 1,
  ionRail: 2,
  ionTri: 3,
  tideGun: 1,
  torpXL: 4,
  cruiseXL: 6,
  torpRapid: 9,
}
const sight = new T.Raycaster()
const probe = new T.Mesh(undefined, new T.MeshBasicMaterial({ side: T.DoubleSide }))
const forward = new T.Vector3(0, 0, 1)
const back = forward.clone().negate()
function outlets(ports, count, geo) {
  assert.equal(ports.length, count)
  probe.geometry = geo
  for (const [i, p] of ports.entries()) {
    assert(p.toArray().every(Number.isFinite))
    for (const b of ports.slice(0, i)) assert(Math.hypot(p.x - b.x, p.y - b.y) > 0.1)
    const from = p.clone().addScaledVector(forward, 0.0003)
    sight.set(from, forward)
    assert.equal(sight.intersectObject(probe).length, 0)
    sight.set(from, back)
    const [hit] = sight.intersectObject(probe)
    assert(hit && hit.distance < 0.102, 'muzzle outside its terminal ring')
  }
}
for (let i = 1; i <= 4; i++)
  for (const detailed of [false, true]) {
    const g = turret(i, detailed)
    outlets(mouths[i], [0, 2, 1, 4, 3][i], g)
    assert(g.attributes.stock.count === g.attributes.position.count)
    g.dispose()
  }
const stowed = mouths.slice(1).map((ports, i) => ({ id: i + 21, axis: fieldPivot, ports }))
let apertures = 0
let tris = 0,
  wide = 0
for (const w of weapons) {
  const stock = unpackCasting(await load(bin(w.id)), 10000 + w.id)
  const cast = swivel(stock)
  outlets(cast.ports, counts[w.role], cast.pieces[2])
  apertures += cast.ports.length
  stowed.push({ id: w.id, ships: w.flight.ships, ports: cast.ports, axis: cast.axis })
  assert(cast.length > 1 && cast.length < 6)
  assert(cast.axis > 1 && cast.axis < 1.5)
  let faces = 0
  assert.equal(cast.pieces.length, 3)
  for (const part of cast.pieces) {
    const index = part.getIndex()
    const { position, normal, color } = part.attributes
    assert(position.count > 150 && position.count === normal.count && position.count === color.count)
    assert(index.count > 150 && index.count % 3 === 0 && index.array.every((x) => x < position.count))
    if (position.count > 65535) {
      assert(index.array instanceof Uint32Array && index.array.some((x) => x > 65535))
      wide++
    }
    assert(normal.normalized && normal.array.some((x) => x))
    assert(position.array.every(Number.isFinite))
    assert(color.array.every((x) => Number.isFinite(x) && x >= 0) && color.array.some((x) => x > 0.02))
    assert(part.boundingSphere.radius > 0 && part.boundingSphere.radius < 6)
    faces += index.count
    part.dispose()
  }
  assert.equal(
    faces,
    stock.parts.reduce((n, p) => n + p.faces.length, 0),
  )
  tris += faces / 3
}
assert.equal(apertures, 329)
console.log('PASS 329 physical apertures and 4 standard mounts at both detail levels')
assert(wide > 0)
console.log('PASS swivel castings', weapons.length, 'triangles', tris, '32-bit buffers', wide)

// Regress the opposite bank through a low pass. Even a masked half must
// keep its entire tube outside the hull between acquisition and stowage.
let turning = 0
function checkTravel(art, skin, id, slots, km) {
  art.userData.artwork = shipModel(id)
  art.scale.setScalar(km / 10)
  const scene = new T.Scene()
  const rack = batteries(scene)
  const studio = { km, sockets: Array(slots).fill(22).join(',') }
  const s = { catalog, id: 'a', self: { class: id }, impacts: [] }
  const mark = { position: new T.Vector3() }
  const matrix = new T.Matrix4()
  const reach = mouths[2][0].z
  for (let frame = 0; frame < 96; frame++) {
    const t = frame / 60
    const lon = frame * 2.399963
    mark.position.set(Math.cos(lon), 0.043 * Math.sin(frame), Math.sin(lon)).multiplyScalar(km * 3)
    s.self.fire = frame % 16 < 12 ? 'b' : null
    s.impacts =
      frame % 2 || !s.self.fire
        ? []
        : [{ victim: 'b', source: 'a', effect: 'prism', seq: frame + 1, start: t, bank: (1 << slots) - 1 }]
    rack.draw(s, art, () => mark, t, false, art, studio)
    const guns = scene.getObjectByName('Fitted ordnance 2')
    assert.equal(guns.count, slots * 2)
    for (let j = 0; j < guns.count; j++) {
      guns.getMatrixAt(j, matrix)
      const pivot = new T.Vector3().setFromMatrixPosition(matrix).divideScalar(km)
      const bore = new T.Vector3(0, 0, 1).transformDirection(matrix)
      const wall = skin.intercept(pivot, bore)
      assert(
        !wall || wall.point.distanceTo(pivot) > reach * mountScale(false, km) - 1e-6,
        'tracking into hull ' + [id, frame, j],
      )
      turning++
    }
  }
  rack.dispose()
}

// A clear camera can still hide a gun penetrating a ledge. Check the
// segment inside each tube against the rigid hull, separately from the
// generator's conservative slices. Include the belly and every high slot.
let settled = 0
for (const [id, stats] of catalog.hulls.entries()) {
  const slots = Math.min(8, catalog.frames[id].slots[0])
  if (!slots) continue
  const model = shipModel(id)
  const art = model ? new T.Group() : createShip()
  const file = model ? '/media/hulls/' + model + '.bin' : '/media/keel.bin'
  const { layers } = decode(
    await load(file),
    model ? null : art.children[0].geometry.attributes.position.count,
  )
  stationary(layers, model)
  art.add(
    new T.Mesh(layers[0], new T.MeshStandardMaterial()),
    new T.Mesh(layers[1], new T.MeshBasicMaterial()),
  )
  calibrate(art)
  const skin = surfaceOf(art)
  if ([1, 95, 194].includes(id)) checkTravel(art, skin, id, slots, stats.length / 1000)
  const profiles = stowed.filter((w) => !w.ships || w.ships.includes(id))
  for (let slot = 0; slot < slots; slot++)
    for (const side of [1, -1]) {
      const plan = stations[model]
      const pad = skin.mount(slot, side, plan)
      const i = 4 * slot + (side === 1 ? 0 : 2)
      assert(Math.abs(pad.point.x - plan[i] / 400) < 1e-6 && Math.abs(pad.point.z - plan[i + 1] / 400) < 1e-6)
      const dir = new T.Vector3(1, 0, 0)
        .projectOnPlane(pad.normal)
        .normalize()
        .addScaledVector(pad.normal, parkRise)
        .normalize()
      const right = new T.Vector3().crossVectors(pad.normal, dir).normalize()
      const top = new T.Vector3().crossVectors(dir, right)
      for (const weapon of profiles) {
        const unit = mountScale(!!weapon.ships, stats.length / 1000)
        const swivel = pad.point.clone().addScaledVector(pad.normal, unit * weapon.axis)
        for (const tip of weapon.ports) {
          const axis = swivel
            .clone()
            .addScaledVector(right, unit * tip.x)
            .addScaledVector(top, unit * tip.y)
          const wall = skin.intercept(axis, dir)
          assert(
            !wall || axis.distanceTo(wall.point) > unit * tip.z,
            'blocked bore ' + [id, slot, side, weapon.id],
          )
          settled++
        }
      }
    }
}
assert(turning > 3000)
console.log('PASS clear during tracking and return', turning)
assert(settled > 60000)
console.log('PASS unobstructed parked bores', settled)

// Each renderer owns a lease. A delayed response for a discarded ship
// cannot replace a mount on a newly boarded ship, even with the same ID.
const old = globalThis.fetch
const frames = []
globalThis.fetch = (url, options) =>
  new Promise((resolve) => frames.push({ url, resolve, signal: options.signal }))
const releases = []
const cache = flightModels((key) => releases.push(key))
const fill = async (i) => {
  const f = frames[i]
  f.resolve(new Response(await load(f.url)))
  await new Promise((r) => setImmediate(r))
}
assert(!cache.get(7792))
assert(!cache.get(7792))
assert.equal(frames.length, 1)
cache.reset([7815])
assert(frames[0].signal.aborted)
assert(!cache.get(7792))
await fill(0)
assert(!cache.get(7792))
assert.equal(frames.length, 2)
await fill(1)
assert(cache.get(7792))
let disposed = 0
for (const p of cache.get(7792).pieces) p.addEventListener('dispose', () => disposed++)
cache.reset()
cache.reset()
assert.deepEqual(releases, [4 * 7792, 4 * 7792 + 1, 4 * 7792 + 2])
assert.equal(disposed, 3)
frames.length = 0

const hull = 156
const { layers } = decode(await load('/media/hulls/' + shipModel(hull) + '.bin'), null)
const ship = new T.Group()
ship.add(
  new T.Mesh(layers[0], new T.MeshStandardMaterial({ side: T.DoubleSide })),
  new T.Mesh(layers[1], new T.MeshBasicMaterial()),
)
calibrate(ship)
ship.userData.artwork = shipModel(hull)
const km = catalog.hulls[hull].length / 1000
ship.scale.setScalar(km / 10)
ship.position.set(15, 13, -1)
const plan = emptyFit(hull)
const kit = { ships: { [hull]: pack(plan) }, instruments: { [hull]: [7766, 7792, -7815, 7792] } }
const s = {
  id: 'pilot',
  catalog,
  products,
  self: { class: hull, systems: { runs: [] } },
  brief: { career: { equipment: kit } },
  impacts: [],
}
const scene = new T.Scene(),
  rack = batteries(scene)
const mark = { position: ship.position.clone().add(new T.Vector3(-2, 10, 4)) }
const draw = (t) => rack.draw(s, ship, (id) => (id === 'mark' ? mark : null), t, false, ship)
const parts = (id, k = 0) => scene.getObjectByName('Fitted ordnance ' + (4 * id + k))
const matrix = (id, k = 0, j = 0) => {
  const m = new T.Matrix4()
  parts(id, k).getMatrixAt(j, m)
  assert(m.elements.every(Number.isFinite) && m.determinant() > 0)
  return m
}
const barrels = () => rack.muzzles('', 255).map((v) => v.clone())
rack.draw(s, ship, () => null, 0, false, ship, null, 0.6 / km)
assert.equal(frames.length, 0)
assert.equal(barrels().length, 3)
draw(0)
draw(0.1)
assert.deepEqual(
  frames.map((f) => f.url),
  [7766, 7792, 7815].map(bin),
)
await Promise.all(frames.map((_, i) => fill(i)))
draw(0.2)
assert.equal(parts(7766).count, 2)
assert.equal(parts(7792, 1).count, 4)
assert.equal(parts(7815, 2).count, 2)
assert.equal(rack.muzzles('', 4).length, 0)
assert.equal(barrels().length, 3)
// Check the director in the upper slide frame of a moving gun. The
// selected exit must remain on the same barrel throughout the receipt.
function checkTip(key, slot, seq, expected) {
  const tip = rack.muzzles('', 1 << slot, seq)[0]
  const d = []
  for (let j = 0; j < parts(key, 2).count; j++) {
    const local = tip.clone().applyMatrix4(matrix(key, 2, j).invert())
    d.push(local.distanceTo(expected[seq % expected.length]))
  }
  assert(Math.min(...d) < 1e-4, [key, slot, seq, d])
}
const firstCast = swivel(unpackCasting(await load(bin(7766)), 17766))
function checkPair() {
  for (let seq = 0; seq < 6; seq++) checkTip(7766, 0, seq, firstCast.ports)
}
checkPair()
const fairings = scene.getObjectByName('Deck fairings')
assert(fairings.visible)
assert.equal(fairings.scale.x, km)
assert(fairings.geometry.attributes.position.array.every(Number.isFinite))
const base = matrix(7766),
  initial = matrix(7766, 2)
s.self.systems.runs = [{ slot: 0, target: 'mark' }]
for (let i = 3; i <= 15; i++) draw(0.1 * i)
assert(base.equals(matrix(7766)))
assert(!initial.equals(matrix(7766, 2)))
const ready = barrels()
s.impacts = [{ source: s.id, bank: 1, effect: 'prism', victim: 'mark', start: 1.5 }]
draw(1.644)
checkPair()
const after = barrels()
const dist = after.map((p, i) => p.distanceTo(ready[i]))
assert(
  Math.abs(dist[0] - 0.28 * Math.min(0.016 * km, 0.085)) < 0.00001 && dist[1] < 1e-7 && dist[2] < 1e-7,
  JSON.stringify(dist),
)
assert(base.equals(matrix(7766)))
draw(1.9)
assert(barrels()[0].distanceTo(ready[0]) < 1e-7)
kit.instruments[hull] = [0, 7792, 0]
draw(2)
assert(!parts(7766) && !parts(7815))
assert.equal(parts(7792, 1).count, 2)
rack.draw(s, ship, () => null, 2.1, false, ship, null, 0.6 / km)
assert(!parts(7792).visible)
draw(2.4)
assert(parts(7792).visible)
const display = { sockets: plan.slots.slice(0, 8).join(','), swivels: gunMap(s, hull), seat: 1, km }
rack.inspect(ship, display, 3)
assert(parts(7792, 1).instanceColor.getY(0) > 2)
assert.equal(frames.length, 3)
rack.inspect(ship, undefined, 4)
assert(!parts(7792))
assert.equal(barrels().length, 0)

// Drive each installed casting through every real exit, in a rotating
// ship frame. These are geometry fixtures, not a licence to fit every
// article on this class. Hull and launcher legality is tested separately.
const skin = surfaceOf(ship)
let aimed = 0,
  ejected = 0
const samplePoint = new T.Vector3()
const inverse = new T.Quaternion()
const direction = new T.Vector3()
const localOrigin = new T.Vector3()
function readAxis(key, tip, exit) {
  for (let i = 0; i < 2; i++) {
    const move = matrix(key, 2, i)
    samplePoint.copy(exit).applyMatrix4(move)
    if (samplePoint.distanceTo(tip) < 1e-5) return direction.set(0, 0, 1).transformDirection(move)
  }
  assert.fail('wrong barrel on ' + key)
}
const gunTime = (n) => 10 + n * 1.4
let index = 0
for (const item of weapons) {
  const unit = item.id
  const c = swivel(unpackCasting(await load(bin(unit)), 10000 + unit))
  kit.instruments[hull] = [unit]
  s.self.systems.runs = [{ slot: 0, id: unit, target: 'mark' }]
  s.impacts = []
  s.scene = { frame: 1, signals: [] }
  const request = frames.length
  draw(gunTime(index))
  assert.equal(frames.length, request + 1)
  await fill(request)
  const launcher = item.branch === 'xlRack'
  const n = c.ports.length
  for (let j = 0; j < n; j++) {
    const seq = 3 * n + j
    const time = gunTime(++index)
    const tick = index * 15
    ship.rotation.set(0.61 * Math.sin(time), time * 0.71, 0.9 * Math.cos(time))
    inverse.copy(ship.quaternion).invert()
    mark.position
      .set(0.41 + 0.23 * Math.cos(time), j % 2 ? -0.98 : 0.98, -0.32)
      .normalize()
      .applyQuaternion(ship.quaternion)
      .multiplyScalar(km * 4)
      .add(ship.position)
    s.scene = { frame: tick, signals: [] }
    draw(time - 0.2)
    if (launcher) {
      s.self.systems.runs[0].launch = seq
      s.scene = {
        frame: tick + 1,
        signals: [{ seq, unit, ship: s.id, mark: 'mark', start: tick, end: tick + 19 }],
      }
    } else s.impacts = [{ seq, source: s.id, bank: 1, effect: 'prism', victim: 'mark', start: time }]
    draw(time + 0.113)
    const [tip] = rack.muzzles('', 1, seq)
    assert(tip && rack.clear(tip))
    const bore = readAxis(unit, tip, c.ports[j])
    assert(bore.angleTo(mark.position.clone().sub(tip)) < 0.00001, 'direction ' + unit)
    localOrigin.subVectors(tip, ship.position).applyQuaternion(inverse).divideScalar(km)
    assert(!skin.intercept(localOrigin, bore.applyQuaternion(inverse)), 'masked firing tube ' + unit)
    aimed++
    if (launcher) {
      const release = rack.release(seq)
      assert(release && release.origin.distanceTo(tip) < 1e-6)
      assert.equal(release.tube, j)
      const { uv, vacant } = parts(unit, 2).geometry.attributes
      assert.deepEqual(
        [vacant.getX(0), vacant.getX(1)].sort((a, b) => a - b),
        [0, j + 1],
      )
      assert(uv.array.some((v, k) => !(k % 2) && v === j + 1 && uv.array[k + 1] === 255))
      const start = release.origin.clone()
      ship.position.z += 0.74
      s.scene.frame = tick + 5
      draw(time + 0.86)
      assert.equal(rack.release(seq), release)
      assert(start.equals(release.origin))
      assert.equal(vacant.getX(0) + vacant.getX(1), 0)
      s.scene.signals = []
      draw(time + 0.91)
      assert.equal(rack.release(seq), undefined)
      // A later snapshot of an older in-flight round has no new launch.
      s.scene.signals = [{ seq, unit, ship: s.id, mark: 'mark', start: tick, end: tick + 19 }]
      draw(time + 1)
      assert.equal(rack.release(seq), undefined)
      ship.position.z -= 0.74
      ejected++
    }
  }
  for (const part of c.pieces) part.dispose()
}
assert.equal(aimed, 329)
assert(ejected > 100)
console.log(
  'PASS directed shots through all',
  aimed,
  'moving apertures, including',
  ejected,
  'launcher cells',
)

// In a low pass some bearings are masked by both decks. Never substitute
// an arbitrary hull point, or jump across the ship during a sustained beam.
const studio = { sockets: '22,22,22,22,22,0,0,0', km, close: true, seat: 0, side: 1 }
const rayCam = new T.PerspectiveCamera(30, 1, 0.003, 175)
let masked = 0,
  unmasked = 0
s.self.systems.runs = []
s.scene = { signals: [] }
for (let step = 0; step < 30; step++) {
  const clock = gunTime(index + step + 1)
  const angle = step * 2.399963
  mark.position
    .set(Math.cos(angle), 0.025 * Math.sin(step * 0.26), Math.sin(angle))
    .applyQuaternion(ship.quaternion)
    .multiplyScalar(km * 4)
    .add(ship.position)
  const hit = { seq: step + 1, source: s.id, victim: 'mark', bank: 31, effect: 'prism', start: clock }
  s.impacts = [hit]
  rack.draw(s, ship, () => mark, clock + 0.14, false, ship, studio)
  const points = rack.muzzles('prism', 31, hit.seq)
  assert.equal(points.length, 5)
  const firing = points.map((p) => rack.clear(p))
  for (const [k, tip] of points.entries()) {
    if (!firing[k]) {
      masked++
      continue
    }
    direction.subVectors(mark.position, tip).applyQuaternion(inverse).normalize()
    localOrigin.subVectors(tip, ship.position).applyQuaternion(inverse).divideScalar(km)
    assert(!skin.intercept(localOrigin, direction))
    unmasked++
  }
  mark.position.sub(ship.position).negate().add(ship.position)
  rack.draw(s, ship, () => mark, clock + 0.31, false, ship, studio)
  const next = rack.muzzles('prism', 31, hit.seq)
  for (const [k, tip] of points.entries()) if (firing[k]) assert.equal(next[k], tip)
}
assert(masked > 0 && unmasked > 0)
rack.inspect(ship, studio, 610)
for (const side of [1, -1]) {
  studio.side = side
  assert(rack.frameGun(ship, studio, rayCam, 0.63, 0.33, 1))
  assert(rayCam.position.toArray().every(Number.isFinite))
}
const contactMesh = scene.getObjectByName('Deck fairings')
let dropped = 0
contactMesh.geometry.addEventListener('dispose', () => dropped++)
rack.inspect(ship, null, 611)
assert.equal(dropped, 1)
assert.equal(rack.muzzles('', 255).length, 0)
console.log('PASS paired field mounts with', masked, 'masked and', unmasked, 'exposed sight lines')
rack.dispose()
assert.equal(scene.children.length, 0)
globalThis.fetch = old
console.log(
  'PASS live gun mounts, paired sockets, aim, recoil, magazine changes, studio highlight and expiry',
)
