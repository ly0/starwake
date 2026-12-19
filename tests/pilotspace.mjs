import assert from 'node:assert/strict'
import * as T from 'three'
import { createGate } from '../web/architecture.js'
import { gateDest, gateType, stars } from '../web/galaxy.js'
import { linkAxis, mountGate } from '../web/gateaxis.js'
import {
  axes,
  cruiseTime,
  intercept,
  oblique,
  slant,
  plumb,
  previewFrame,
  staging,
  toWorld,
  viewport,
} from '../web/pilotspace.js'
import { objectScale, modelOffset } from '../web/proportions.js'
import { range3 } from '../web/spatial.js'
const count = [0, 0, 0],
  model = count.map((_, i) => createGate(i))
const check = { norm: 0, projection: 0, floor: 0, vertical: 0, hood: 0, examples: 0, aspect: 0 }
const sector = { kind: 'gate', x: -7.8, y: 10.4 }
const sample = { ...sector, z: 8 }
const v = new T.Vector3()
for (const star of stars)
  for (const index of star.gates) {
    const tier = gateType(star, stars[gateDest(star, index)])
    const axis = linkAxis(star.id, index)
    const predicted = axis.n
    const mesh = model[tier]
    const center = toWorld(sector)
    mesh.position.fromArray(center).add(new T.Vector3(...modelOffset(sector)))
    mesh.scale.setScalar(objectScale(sector, tier))
    mountGate(mesh, axis)
    mesh.updateMatrixWorld(true)
    mesh.userData.aperture.getWorldPosition(v)
    assert.ok(
      v.distanceTo(new T.Vector3(...center)) < 1e-10,
      'aperture must coincide with gate ' + star.id + '/' + index,
    )
    mesh.userData.aperture.getWorldDirection(v)
    // A two-sided disk can look correct even when the angle is inverted.
    const actual = v.dot(new T.Vector3(...predicted))
    check.norm = Math.max(check.norm, Math.abs(actual - 1))
    const site = { gate: true, axis }
    const az = oblique(site, sector, sample)
    const f = axes(az, slant(site)).forward
    const incidence = Math.abs(v.dot(new T.Vector3(...f)))
    assert(incidence > 0.92, JSON.stringify({ tier, az, incidence, predicted, actual }))
    count[tier]++
  }
console.log('apertures', count, check.norm)
assert(check.norm < 1e-10)
assert.equal(cruiseTime({ x: 0, y: 0 }, { x: 0, y: 0, z: 7.2 }, 1800), 4)
assert.equal(cruiseTime({ x: 0, y: 0 }, { x: 0, y: 0, z: -8 }, 1800), 4.6000000000000005)
const dimensions = [
  [320, 654],
  [390, 844],
  [428, 926],
  [768, 1024],
  [900, 650],
  [1024, 760],
  [1240, 768],
  [1680, 1050],
  [1920, 1080],
  [2560, 1440],
]
const offset = { point: toWorld(sector), r: 2.08 }
let clipped = 0
for (const [w, h] of dimensions) {
  const fov = w < 900 ? 54 : 45
  const cam = new T.PerspectiveCamera(fov, w / h, 0.045, 1400)
  const screen = viewport(w, h, fov)
  cam.setViewOffset(w, h, w * 0.5 - screen.cx, h * 0.5 - screen.cy, w, h)
  const a = new T.Vector3()
  for (const me of [sample, { x: 0, y: 0 }, { x: 10, y: -20, z: -21 }, { x: -48, y: 48, z: -48 }]) {
    for (const draft of [
      null,
      { x: -7.8, y: 10.4, z: 0 },
      { x: 4.7, y: 9.16, z: 3.8 },
      { x: 48, y: -48, z: 48 },
    ]) {
      for (const pitch of [0.128, 0.43, 1.514])
        for (let i = 0; i < 16; i++) {
          const yaw = (Math.PI * i) / 8
          const vol = staging(sector, me, draft, offset, { yaw, pitch, zoom: 1 }, screen)
          const frame = previewFrame(vol)
          cam.position.fromArray(frame.eye)
          cam.lookAt(a.fromArray(vol.focus))
          cam.updateMatrixWorld(true)
          check.examples++
          for (const target of [sector, me, draft].filter(Boolean)) {
            const p = toWorld(target)
            a.fromArray(p).project(cam)
            const image = frame.image(p)
            assert(image)
            check.projection = Math.max(
              check.projection,
              Math.abs(image.x - (1 + a.x) * w * 0.5),
              Math.abs(image.y - (1 - a.y) * h * 0.5),
            )
            const error = Math.max(
              Math.abs(image.x - screen.cx) / screen.halfWidth,
              Math.abs(image.y - screen.cy) / screen.halfHeight,
            )
            check.aspect = Math.max(check.aspect, error)
            if (error > 1.00001 || a.z > 1) clipped++
            const floor = image && intercept(frame, image.x, image.y, target.z || 0)
            if (floor) check.floor = Math.max(check.floor, range3(target, floor))
            else check.hood++
            const top = plumb(frame, { x: target.x, y: target.y }, image.y)
            check.vertical = Math.max(check.vertical, Math.abs(top - (target.z || 0)))
          }
        }
    }
  }
}
console.log('frames', check, 'clipped', clipped)
assert(check.projection < 1e-6 && check.floor < 1e-6)
assert.equal(clipped, 0)
assert(check.vertical < 1e-5 && check.hood === 0)
