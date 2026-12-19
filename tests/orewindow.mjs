import { strict as assert } from 'node:assert'
import * as T from 'three'
import { frameMiners, chooseSide, industrialWindow } from '../web/orevista.js'
import { surveyPulse } from '../web/orescan.js'
import { oreSamples } from '../web/oresamples.js'
const sizes = [
  [320, 568],
  [390, 844],
  [640, 360],
  [844, 390],
  [899, 675],
  [900, 610],
  [1024, 768],
  [1366, 768],
  [1680, 970],
  [1920, 1080],
  [3840, 1600],
]
let count = 0,
  worst = -Infinity
const tmp = new T.Vector3(),
  cam = new T.PerspectiveCamera()
for (const [w, h] of sizes) {
  for (const clean of [true, false]) {
    const box = industrialWindow(w, h, clean)
    const fov = w / h < 1.15 ? 79 : 51
    const f = (0.5 * h) / Math.tan((fov * Math.PI) / 360)
    for (let n = 1; n <= 12; n++) {
      for (const above of [0, 0.69, 1.483, -1.549]) {
        const items = [{ x: 0, y: 0, z: 0, r: 0.65 }]
        for (let i = 0; i < n; i++) {
          const theta = (i * 2 * Math.PI) / n + above
          const radius = i > 1 ? 1.55 : 1.3
          const lat = above * Math.cos(theta * 0.7 + i * 0.6)
          const p = {
            x: radius * Math.sin(theta) * Math.cos(lat),
            y: radius * Math.sin(lat),
            z: -radius * Math.cos(theta) * Math.cos(lat),
            r: 0.084 + (i % 6) * 0.065,
          }
          if (i) items.push(p)
          else items.unshift(p)
        }
        const { yaw, pitch } = chooseSide(items, box, f)
        const fit = frameMiners(items, box, f, yaw, pitch)
        const target = new T.Vector3(fit.x, fit.y, fit.z)
        cam.fov = fov
        cam.aspect = w / h
        cam.near = 0.003
        cam.position
          .set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
          .multiplyScalar(-fit.range)
          .add(target)
        cam.lookAt(target)
        cam.setViewOffset(w, h, w / 2 - box.x, h / 2 - box.y, w, h)
        cam.updateMatrixWorld(true)
        const frustum = new T.Frustum().setFromProjectionMatrix(
          new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
        )
        for (const obj of items) {
          tmp.set(obj.x, obj.y, obj.z)
          assert.ok(frustum.planes.every((plane) => plane.distanceToPoint(tmp) > obj.r))
          tmp.project(cam)
          assert.ok(Math.abs((tmp.x + 1) * 0.5 * w - box.x - obj.u) < 0.00001)
          assert.ok(Math.abs((1 - tmp.y) * 0.5 * h - box.y + obj.v) < 0.00001)
          // Check the actual inner window as well as the full camera.
          for (let j = 0; j < 64; j++) {
            const phi = j * 2.3999632297,
              height = (j + 0.5) / 32 - 1,
              r = Math.sqrt(1 - height * height)
            tmp
              .set(
                obj.x + obj.r * r * Math.cos(phi),
                obj.y + obj.r * height,
                obj.z + obj.r * r * Math.sin(phi),
              )
              .project(cam)
            worst = Math.max(
              worst,
              Math.abs((tmp.x + 1) * 0.5 * w - box.x) - box.halfW,
              Math.abs((1 - tmp.y) * 0.5 * h - box.y) - box.halfH,
            )
            count++
          }
        }
      }
    }
  }
}
assert.ok(worst < 0)
console.log('PASS perspective fits at eleven sizes, two HUD states, four inclinations, 1-12 miners', {
  count,
  worst,
})
const sensor = surveyPulse(),
  pilot = { x: 1, y: 2, z: 4 }
sensor.begin(pilot, 9)
pilot.x = -8
assert.equal(sensor.at(8.9), null)
assert.equal(sensor.at(9).radius, 0)
assert.equal(sensor.at(10).x, 1)
assert.ok(sensor.at(11).radius > 24)
assert.equal(sensor.at(14), null)
sensor.begin(pilot, 15)
sensor.clear()
assert.equal(sensor.at(15), null)
const record = oreSamples()
const ore = {
  id: 'a',
  action: 'mine',
  energy: 88,
  mining: { target: 'a1', run: 12, rounds: 1, boosted: 1, cost: 12, taken: 7, held: 7, peak: 7, last: 7 },
}
record.sample(ore, '0/0')
ore.action = 'idle'
Object.assign(ore.mining, {
  rounds: 3,
  boosted: 2,
  taken: 16,
  held: 16,
  goal: 16,
  last: 2,
  cost: 3,
  result: 'quota',
})
record.sample(ore, '0/0')
const saved = record.forTarget('a1', 16)
assert.equal(saved.lines.length, 0)
assert.equal(saved.spent, 27)
assert.equal(saved.count, 16)
assert.equal(record.forTarget('a2', 16), null)
record.sample({ action: 'idle' }, '1/0')
assert.equal(record.forTarget('a1', 16), null)
console.log('PASS fixed survey origin and incomplete cycle history')
