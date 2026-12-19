// Compare the measured convex silhouette against the true Three.js
// camera at the three extrema of an idling hull. No renderer overrides.
import { strict as assert } from 'node:assert'
import * as T from 'three'
import { stars, portList } from '../web/galaxy.js'
import { installation } from '../web/installation.js'
import { portDesign, silhouettes } from '../web/dockplans.js'
import { shipModel } from '../web/shipkeys.js'
import { frameOffset, localFrame } from '../web/flyby.js'
import { portraitWeight } from '../web/skyframe.js'
import { silhouette } from '../web/passoutline.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const ports = new Map()
for (const star of stars) {
  for (const way of portList(star.id)) {
    const port = installation(star, way, catalog),
      type = portDesign(star, way, port.variant)
    if (!ports.has(type)) ports.set(type, { id: star.id, way, port })
  }
  if (ports.size === silhouettes.length) break
}
assert.deepEqual([...ports.keys()].sort((a, b) => a - b), silhouettes.map((_, i) => i))
const cam = new T.PerspectiveCamera()
const eye = new T.Matrix4(),
  ship = new T.Matrix4(),
  m = new T.Matrix4()
const sizes = [
  [320, 745],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1024, 768],
  [1150, 1000],
  [1440, 900],
  [1920, 1080],
  [3440, 1440],
]
let count = 0,
  edge = 1,
  minimum = 1,
  hulls = 0
for (const [i, hull] of catalog.hulls.entries()) {
  if (hull.length < 875) continue
  const model = shipModel(i)
  hulls++
  for (const [type, { id, way, port }] of ports) {
    const rimM = Math.ceil((hull.radiusMM || 0) / 1000)
    if (!rimM) continue
    const bearing = Math.atan2(-port.x, -port.y) + 0.39 * Math.sin(type + i)
    const climb = [0, 1.35, -1.2, 0.14, -0.16][(type + i) % 5]
    const offset = (rimM / 1000 + 0.58) * Math.cos(climb)
    const face = [
      Math.round(((bearing + 2 * Math.PI) * 18000) / Math.PI) % 36000 || 36000,
      Math.round((climb * 18000) / Math.PI),
    ]
    const me = {
      x: port.x + offset * Math.sin(bearing),
      y: port.y + offset * Math.cos(bearing),
      z: (rimM / 1000 + 0.58) * Math.sin(climb),
      face,
      rimM,
    }
    const frame = localFrame({ catalog, id: 'p1', self: { class: i }, me }, id, way)
    assert.ok(frame?.apron)
    for (const [w, h] of sizes) {
      const narrow = w / h < 1.15,
        cx = w * (narrow ? 0.505 : 0.463),
        cy = h * (narrow ? 0.523 : 0.626)
      const fov = narrow ? 65 + 16 * portraitWeight(w, h) : 51
      const ratio = (hull.length / 164) * (narrow ? Math.max(1, (0.88 * h) / w) : 1)
      const { range, yaw, pitch, slide, shoulder } = frame.pose({ w, h, cx, cy, fov, ratio, hull: model })
      cam.fov = fov
      cam.aspect = w / h
      cam.position
        .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(range * ratio)
      cam.lookAt(0, 0, 0)
      cam.setViewOffset(w, h, w / 2 - cx - slide * h, h / 2 - cy + frameOffset(w, h, shoulder), w, h)
      cam.updateMatrixWorld()
      eye.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      for (const sway of [-1, 0, 1]) {
        ship.makeRotationFromEuler(new T.Euler(0.16 + 0.024 * sway, Math.PI / 2 - bearing, climb, 'YZX'))
        ship.scale(new T.Vector3().setScalar(hull.length / 10000))
        ship.setPosition(0, 0.001 * sway, 0)
        const box = silhouette(model, m.multiplyMatrices(eye, ship).elements, w, h, 0, true)
        assert.ok(box, JSON.stringify({ w, h, i, type, range, yaw, pitch, slide, shoulder }))
        const slack = Math.min(box.left / w, 1 - box.right / w, box.top / h, 1 - box.bottom / h)
        assert(
          slack > 0.035 && (narrow || box.right / w < 0.79) && box.bottom / h < 0.81,
          JSON.stringify({ w, h, i, type, box, slack }),
        )
        edge = Math.min(edge, slack)
        minimum = Math.min(minimum, Math.max(box.right - box.left, box.bottom - box.top) / Math.min(w, h))
        count++
      }
    }
  }
}
console.log('PASS apron views', { hulls, ports: ports.size, count, edge, minimum })
