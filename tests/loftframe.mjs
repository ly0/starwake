import { stationDesignCount as yardCount } from '../web/harbours.js'
import { modelCount } from '../web/shipkeys.js'
// Independent, per-vertex checks of projected width at flight scale.
// These exercise the assembled models and camera axes, not just the labels.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { unpackCasting, template } from '../web/partsweep.js'
import { wovenForms } from '../web/vessels.js'
import { description, frame, face, manifest, poses } from '../web/loftframe.js'
import { createStation, createGate } from '../web/architecture.js'
import { mountGate } from '../web/gateaxis.js'
import { objectScale } from '../web/proportions.js'
import { createShip } from '../web/ship.js'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { stars, portList, gateType, gateDest } from '../web/galaxy.js'
import { installation } from '../web/installation.js'
import { portDesign } from '../web/dockplans.js'
import { KM_AU, leg } from '../web/astrometry.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const examples = new Map()
for (let id = 0; id < stars.length; id++) {
  const a = stars[id]
  const list = manifest(catalog, id)
  assert.equal(list.fleet.length, modelCount(catalog) + wovenForms.length)
  assert.equal(new Set(list.fleet.map(([code]) => code)).size, list.fleet.length)
  assert.equal(list.ports.length, portList(id).length)
  assert.equal(list.gates.length, a.gates.length)
  assert.ok(list.sample[0] && list.sample[1])
  const [from, to] = list.sample.map((s) => +s.slice(1))
  const au = leg(id, from, to).au
  assert(au > 0)
  assert(a.gates.every((g) => leg(id, from, g).au >= au))
  for (const w of [...portList(id), ...a.gates]) {
    const dest = gateDest(a, w)
    const key =
      dest == null
        ? 'p' + portDesign(a, w, installation(a, w, catalog).variant)
        : 'g' + gateType(a, stars[dest])
    if (!examples.has(key)) examples.set(key, description('p' + w, id, catalog))
  }
}
assert.equal(examples.size, yardCount + 3)
assert.deepEqual(manifest(catalog, 0, 0).sample, ['p0', 'p34'])
assert.deepEqual(manifest(catalog, 16, 28).sample, ['p18', 'p28'])
assert.equal(Math.round(leg(0, 0, 34).au * KM_AU), 1727292779)
console.log('Selected nearest port/gate in', stars.length, 'systems')
const all = [
  ...Array.from({ length: modelCount(catalog) }, (_, i) =>
    description('s' + i, 0, catalog),
  ),
  ...wovenForms.map((k) => description('s' + k, 0, catalog)),
  ...examples.values(),
]
const v = new T.Vector3()
const transform = new T.Matrix4()
const bearings = [
  ...Object.values(poses),
  ...Array.from({ length: 7 }, (_, i) => [0.31 + i * 0.689, -1.384 + (2.646 * i) / 7]),
]
let count = 0,
  maxErr = 0
for (const plate of all) {
  const { site, index } = plate
  let model
  if (site) {
    model = site.gate ? createGate(site.style) : createStation(site.style)
    if (site.gate) mountGate(model, site.axis)
    else model.rotation.y = site.yaw
    model.scale.setScalar(objectScale(site.e, site.style))
  } else if (wovenForms.includes(index)) {
    const bytes = new Uint8Array(readFileSync('web/art/soundings/' + index + '.bin'))
    const array = unpackCasting(bytes.buffer, index + 10000)
    model = new T.Group()
    for (const p of array.parts) model.add(new T.Mesh(template(p)))
    const bounds = new T.Box3().setFromObject(model, true)
    const factor = plate.span / (bounds.max.x - bounds.min.x)
    model.rotation.x = -Math.PI / 2
    model.position.x = -0.5 * factor * (bounds.max.x + bounds.min.x)
    model.scale.setScalar(factor)
    assert(Math.abs(face(plate.coords, 0, 0).w - plate.span) < 1e-7)
  } else {
    model = index ? new T.Group() : createShip()
    const bytes = new Uint8Array(
      readFileSync('web/media/' + (index ? 'hulls/' + index + '.bin' : 'keel.bin')),
    ).buffer
    const { layers } = decode(bytes, index ? null : model.children[0].geometry.attributes.position.count)
    for (const geo of layers) model.add(new T.Mesh(geo))
    calibrate(model)
    model.scale.setScalar(plate.span / 10)
    assert(Math.abs(face(plate.coords, 0, 0).w - plate.span) < 1e-7)
  }
  const rig = new T.Group()
  rig.add(model)
  for (const [yaw, pitch] of bearings) {
    const expected = face(plate.coords, yaw, pitch)
    rig.rotation.set(pitch, yaw, 0, 'XYZ')
    rig.updateMatrixWorld(true)
    const box = new T.Box3()
    rig.traverse((n) => {
      if (!n.isMesh || n.material.transparent || n.material.uniforms?.jetColor) return
      const p = n.geometry.attributes.position
      transform.copy(n.matrixWorld)
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(transform)
        box.expandByPoint(v)
      }
      count += p.count
    })
    const delta = Math.max(
      Math.abs(box.min.x - expected.x + expected.w / 2),
      Math.abs(box.max.x - expected.x - expected.w / 2),
      Math.abs(box.min.y - expected.y + expected.h / 2),
      Math.abs(box.max.y - expected.y - expected.h / 2),
    )
    maxErr = Math.max(maxErr, delta)
    assert(delta < 9e-7, [site?.key || index, delta, yaw, pitch].join(' '))
  }
}
let screens = 0
for (const [w, h] of [
  [1920, 880],
  [390, 665],
  [320, 280],
  [844, 245],
  [620, 148],
]) {
  for (const p of all)
    for (const q of all)
      for (const [yaw, pitch] of bearings.slice(0, 5)) {
        const s = frame(w, h, [p, q], yaw, pitch)
        assert(s.k > 0 && s.tick * s.k <= 120.1)
        for (const a of s.lanes) {
          assert(a.w * s.k <= w - 2 * s.margin + 1e-6)
          assert(a.cy + a.h * s.k * 0.5 <= a.base + 1e-6)
          assert(a.cy - a.h * s.k * 0.5 >= a.high - 1e-6)
          assert(a.base + s.foot <= h + 1e-5)
        }
        screens++
      }
}
console.log(
  'PASS',
  all.length,
  'assemblies,',
  count,
  'vertices projected, max error',
  maxErr * 1e6,
  'mm,',
  screens,
  'duals',
)
