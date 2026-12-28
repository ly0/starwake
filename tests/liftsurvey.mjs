// Inspect each camera in the terminal's design frame, then run the same
// lens through a rotated port as it would be mounted on the planet.
import assert from 'node:assert/strict'
import * as T from 'three'
import { chartworld } from './chartworld.mjs'
import { onTower, towerStart, towerViews, patrolStart } from '../web/factorymark.js'
import { liftSurvey } from '../web/liftsurvey.js'
import { freightLens } from '../web/oretram.js'
import { shuttleAngle } from '../web/ringway.js'
import { guideFrame, liftTravel } from '../web/risers.js'

const { chart } = await chartworld('cameraProof/terminal')
const plan = chart.terminal
const parts = plan.parts
assert(!liftSurvey())
for (const kind of ['shaft', 'crown']) assert(!liftSurvey({ parts: parts.filter(p => p.kind !== kind) }))
assert(!onTower(towerStart - 1))
assert(!onTower(towerStart + towerViews.length))
const boxes = parts.map(({ center, size, turn = 0, lean = 0, round, kind }) => {
  const inverse = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, turn, lean, 'YZX'))
  inverse.setPosition(...center).invert()
  return { inverse, extent: new T.Vector3(...size).multiplyScalar(.5), round, kind }
})
const origin = new T.Matrix4().makeRotationFromEuler(new T.Euler(.531, 1.23, -.42)).setPosition(375, -854, 1049)
const reverse = origin.clone().invert()
const view = freightLens([], plan)
const camera = new T.PerspectiveCamera(60, 16 / 9)
const aim = new T.Vector3(), light = new T.Vector3(), eye = new T.Vector3(), local = new T.Vector3()
const shaft = new T.Vector3(...parts.find(p => p.kind === 'shaft').center)
const fin = parts.find(p => p.kind === 'fin')
const rack = guideFrame(new T.Matrix4().makeRotationY(fin.turn).setPosition(...fin.center), -1).invert()
const report = []
// The faster airborne routes are swept independently in surveycraft.mjs.
for (const [v, name] of towerViews.slice(0, patrolStart - towerStart).entries()) {
  const mode = v + towerStart
  assert(onTower(mode))
  const old = new T.Vector3()
  let gap = Infinity, speed = 0, nearest
  // Include a complete lap of the working train and an entire
  // return trip on the hoist. Repeat the pause tests at t = 100.
  for (let i = 0; i <= (v === 4 ? 2720 : 2000); i++) {
    const t = i / 20
    const clock = t + 55
    const zoom = view(mode, origin, t, 0, camera, aim, 0, 0, 1, false, light, clock, false)
    assert(zoom > 1 && zoom < 1.42)
    assert(Math.abs(aim.distanceTo(camera.position) - 1) < 1e-8)
    assert(aim.sub(camera.position).normalize().dot(light.sub(camera.position).normalize()) > .99999)
    eye.copy(camera.position).applyMatrix4(reverse)
    if (i > 0) speed = Math.max(speed, eye.distanceTo(old) * 20)
    old.copy(eye)
    for (const { inverse, extent, round, kind } of boxes) {
      const p = local.copy(eye).applyMatrix4(inverse)
      const d = Math.hypot(
        Math.max(0, (round ? Math.hypot(p.x, p.z) : Math.abs(p.x)) - extent.x),
        Math.max(0, Math.abs(p.y) - extent.y),
        round ? 0 : Math.max(0, Math.abs(p.z) - extent.z),
      )
      if (d < gap) { gap = d; nearest = kind }
    }
    if (v === 4) {
      const at = local.copy(eye).applyMatrix4(rack)
      assert(at.z > 26 && at.z < 33)
      assert(Math.abs(at.y - liftTravel(0, clock).x) < 4.17)
    }
    if (!v) {
      // This camera should follow the same powered car, never the ore tram.
      const angle = Math.atan2(eye.x - shaft.x, eye.z - shaft.z)
      assert([0, 1, 2].some(n => Math.cos(angle - shuttleAngle(2, n, 2, clock)) > .995))
    }
  }
  assert(gap > 6, name + ' ' + nearest + ' ' + gap)
  assert(speed > 1 && speed < 35, name + ' ' + speed)
  report.push([name, nearest, gap.toFixed(2), speed.toFixed(2)])

  // Holding the camera or requesting reduced motion does not stop the clock.
  const run = (t, stop) => view(mode, origin, t, 0, camera, aim, 0, 0, 1, stop, light, t + 55, stop)
  if (v === 4) run(100, false)
  const held = camera.position.clone()
  run(100.1, true)
  run(141, true)
  assert(held.distanceTo(camera.position) < 1e-8)
  run(141.1, false)
  assert(held.distanceTo(camera.position) < 1e-8)
  const back = camera.position.clone()
  run(141.22, false)
  assert(back.distanceTo(camera.position) > 0)
  if (v === 4) {
    // An end-to-end move can take place while looking around. Resume
    // just before a reversal, then pause again while catching up.
    let now = 149
    for (const gap of [68, 11, 55]) {
      run(now, true)
      const pt = camera.position.clone()
      now += gap
      run(now, false)
      assert(camera.position.distanceTo(pt) < 1e-7)
      for (let j = 1; j <= (gap === 68 ? 54 : 670); j++) {
        pt.copy(camera.position)
        run(now += .05, false)
        assert(camera.position.distanceTo(pt) < 1.78)
        const p = local.copy(camera.position).applyMatrix4(reverse).applyMatrix4(rack)
        assert(p.y < 177.1 && p.y > -231.5)
      }
    }
  }
  if (!v) {
    // Resume twice before catching up. Neither release should teleport
    // to another side of the shaft or cut through a gallery.
    for (const start of [144, 163]) {
      const before = camera.position.clone()
      run(start, true)
      run(start + 12, false)
      assert(before.distanceTo(camera.position) < 1e-8)
      for (let i = 1; i <= (start === 144 ? 80 : 800); i++) {
        const previous = camera.position.clone()
        run(start + 12 + i / 60, false)
        assert(previous.distanceTo(camera.position) < 1.2)
        const p = local.copy(camera.position).applyMatrix4(reverse).sub(shaft)
        assert(Math.hypot(p.x, p.z) > 275)
      }
    }
  }
  view(0)
  run(200, true)
  const still = camera.position.clone()
  run(202, true)
  assert(still.equals(camera.position))
  view(0)
}
// With a disconnected drive there must be no accumulated phase drift.
// Changing the wall clock leaves the train and its tracking shot aligned.
const shot = liftSurvey(plan)
const frame = new T.Matrix4()
function track(t, entry) {
  shot(towerStart, origin, frame, eye, aim, t, 0, false, entry)
  return eye.clone()
}
const parked = track(0, true)
for (let i = 1; i <= 360; i++) track(i / 10, false)
assert(eye.distanceTo(parked) < 1e-7)
assert(track(1, false).distanceTo(parked) < 1e-7)
console.log('PASS tower views, nearest clearance (m), peak speed (m/s)', report)
