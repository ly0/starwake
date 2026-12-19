import { stationDesignCount as yardCount } from '../web/harbours.js'
import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, portList } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { finalApproach } from '../web/approachplan.js'
import { landingPose, laneEndpoint, frameOffset } from '../web/flyby.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const camera = new T.PerspectiveCamera()
const v = new T.Vector3()
const kinds = new Set()
let n = 0,
  count = 0
const crop = [1, 0, 1, 0]
// Keep the original inclined routes, then fill any newly commissioned
// designs straight from the public chart.
const sites = new Set([0, 1, 3, 4, 16, 54, 148, 403, 705, 841, 1971, 2642, 4095])
const present = new Set()
for (const id of [...sites, ...stars.map(s=>s.id)]) {
  for (const way of [...portList(id), ...stars[id].gates]) {
    const { key } = structure(id, way, catalog)
    if (!present.has(key)) sites.add(id)
    present.add(key)
  }
  if (present.size === yardCount + 3) break
}
for (const id of sites) {
  for (const way of [...portList(id), ...stars[id].gates]) {
    const { points, key } = structure(id, way, catalog)
    kinds.add(key)
    const from = id === 1971 && way === 15 ? 3 : id === 2642 && way === 24 ? 2 : way ? 0 : 5
    for (const side of [1, 2, 3, 4]) {
      const plan = finalApproach(id, way, 'Orbit', catalog, from, side)
      for (const km of [plan.min, 3, 5, 10, plan.max]) {
        const site = laneEndpoint(id, way, 'Orbit', catalog, null, km, from, side)
        for (const [w, h] of [
          [1920, 1080],
          [1200, 800],
          [980, 855],
          [390, 844],
          [320, 570],
        ]) {
          const small = w / h < 1.15,
            fov = small ? 65 : 51
          const cx = w * (small ? 0.505 : 0.463),
            cy = h * (small ? 0.523 : 0.626)
          for (const length of [0.125, 0.164, 0.56]) {
            const ratio = (length / 0.164) * (small ? Math.max(1, (0.88 * h) / w) : 1)
            const pose = landingPose(site, { ratio, w, h, cx, cy, fov, points })
            const { yaw, pitch, range } = pose
            assert(Math.abs(pitch) <= 1.51 && Number.isFinite(yaw) && range > 0)
            camera.aspect = w / h
            camera.fov = fov
            camera.setViewOffset(
              w,
              h,
              w * 0.5 - cx,
              h * 0.5 - cy + frameOffset(w, h, pose.shoulder || 0),
              w,
              h,
            )
            camera.position
              .set(
                -Math.sin(yaw) * Math.cos(pitch),
                Math.sin(pitch),
                Math.cos(yaw) * Math.cos(pitch),
              )
              .multiplyScalar(range * ratio)
            camera.lookAt(0, 0, 0)
            camera.updateProjectionMatrix()
            camera.updateMatrixWorld()
            const [x, y, z] = site.delta
            for (const [a, b, c] of points) {
              v.set(a + x, c + y, b + z).project(camera)
              const u = 0.5 + 0.5 * v.x,
                t = 0.5 - 0.5 * v.y
              if (!(
                u >= 0.0679 &&
                u < (small ? 0.941 : 0.774) &&
                t > 0.0879 &&
                t < 0.8481 &&
                Math.abs(v.z) < 1
              ))
                throw Error(
                  JSON.stringify({
                    id,
                    way,
                    from,
                    side,
                    km,
                    w,
                    h,
                    length,
                    u,
                    t,
                    depth: v.z,
                    yaw,
                    pitch,
                    range,
                  }),
                )
              crop[0] = Math.min(crop[0], u)
              crop[1] = Math.max(crop[1], u)
              crop[2] = Math.min(crop[2], t)
              crop[3] = Math.max(crop[3], t)
              count++
            }
            n++
          }
        }
      }
    }
  }
}
assert.equal(kinds.size, yardCount + 3)
console.log(kinds.size, Array.from(kinds), crop)
console.log('PASS', n, 'inclined arrival cameras,', count, 'envelope samples within viewport')
