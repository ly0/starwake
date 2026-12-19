// Independently project the survey cut through real gates. The ruler
// pixel length alone would be wrong after the pilot drags the lens.
import assert from 'node:assert/strict'
import * as T from 'three'
import { gatePlacements, receiverLens } from '../web/receiving.js'
import { gateRange } from '../web/gaterange.js'
import { structure } from '../web/dimensions.js'
import { jumpRange, reception } from '../web/fastest.js'
import { readFile } from 'node:fs/promises'
const catalog = JSON.parse(await readFile('internal/sim/catalog.json', 'utf8'))
const origin = { id: 'G', kind: 'gate', x: -7.8, y: 10.4 }
const eye = new T.PerspectiveCamera()
const center = new T.Vector3(origin.x, 0, -origin.y)
const mark = new T.Vector3()
let poses = 0,
  points = 0,
  maxError = 0
for (const [id, way] of [
  [0, 34],
  [0, 33],
  [0, 32],
  [403, 33],
]) {
  const gate = structure(id, way, {})
  const throat = Math.max(2.65, ...gate.points.map((v) => Math.hypot(...v)))
  for (let j = 0; j <= 48; j++) {
    const z = (j - 24) * 0.5
    const d = Math.sqrt(reception * reception - z * z),
      a = j * 2.39996323
    const q = {
      x: origin.x + d * Math.cos(a),
      y: origin.y + d * Math.sin(a),
      z,
      kind: 'player',
      id: 'u1',
      class: j % 8,
    }
    const field = gatePlacements({ entities: [q], catalog }, origin)
    const pilot = field.items[0]
    for (const [w, h, left, right, top, bottom] of [
      [1920, 1080, 344, 1490, 84, 882],
      [844, 390, 258, 661, 88, 276],
      [390, 844, 10, 380, 318, 629],
      [320, 568, 11, 309, 285, 396],
    ])
      for (const [yaw, pitch] of [
        [Math.atan2(-pilot.y, pilot.x), 0],
        [a + 0.81, 0.73],
        [a - 0.51, -0.89],
      ]) {
        eye.fov = w < 900 ? 65 : 51
        const screen = {
          focal: (h * 0.5) / Math.tan((eye.fov * Math.PI) / 360),
          left,
          right,
          top,
          bottom,
        }
        const res = receiverLens(field, screen, { yaw, pitch }, 'u1', throat)
        const pivot = new T.Vector3(res.x, res.y, res.z)
        eye.setViewOffset(w, h, w * 0.5 - res.ox, h * 0.5 - res.oy, w, h)
        eye.position.setFromSphericalCoords(res.range, Math.PI / 2 - pitch, -yaw).add(pivot)
        eye.lookAt(pivot)
        eye.updateProjectionMatrix()
        eye.updateMatrixWorld()
        function project(x, y, z) {
          mark.set(x, y, z)
          const dist = mark.distanceTo(center)
          mark.project(eye)
          const sx = w * 0.5 * (mark.x + 1),
            sy = h * 0.5 * (1 - mark.y)
          assert.ok(sx >= left && sx <= right && sy >= top && sy <= bottom && Math.abs(mark.z) < 1)
          points++
          return { x: sx, y: sy, dist }
        }
        const { r, gateside, end, edge, disc, ticks } = gateRange(origin, pilot, project)
        assert.ok(Math.abs(r - reception) < 1e-12)
        assert.equal(gateside.dist, 0)
        assert.equal(ticks.length, 11)
        const err = (q, a) => {
          maxError = Math.max(maxError, Math.abs(q.dist - a))
        }
        err(end, r)
        for (const v of [edge, ...disc]) err(v, jumpRange)
        for (const { i, p } of ticks) err(p, i)
        // The measured line passes through the actual gate and arrival.
        const side = project(q.x, q.z, -q.y)
        assert.ok(Math.hypot(side.x - end.x, side.y - end.y) < 1e-10)
        const length = Math.hypot(end.x - gateside.x, end.y - gateside.y)
        if (!pitch) {
          const offset = Math.hypot(edge.x - gateside.x, edge.y - gateside.y)
          assert.ok(Math.abs(offset / length - jumpRange / reception) < 1e-9)
        }
        for (const [x, south, y] of gate.points) project(origin.x + x, y, -origin.y + south)
        poses++
      }
  }
}
assert.ok(maxError < 1e-10)
console.log(
  'PASS',
  poses,
  'poses',
  points,
  'points, poles, actual installed bounds, maximum km error',
  maxError,
)
