import assert from 'node:assert/strict'
import * as T from 'three'
import { structure } from '../web/dimensions.js'
import { gateFraming } from '../web/gateframing.js'
import { finalApproach } from '../web/approachplan.js'
import { game } from './harness.mjs'

const stats = { views: 0, points: 0, changed: 0, minTop: 1, minBottom: 1 }
const camera = new T.PerspectiveCamera()
const vertex = new T.Vector3()
const cases = []
for (const [id, way] of [
  [0, 34],
  [0, 33],
  [0, 32],
  [403, 33],
]) {
  const { points } = structure(id, way, {})
  for (const lane of ['p1', '', String.fromCodePoint(996)]) {
    const plan = finalApproach(id, way, lane, {})
    for (const km of [2, 3, 4, 5, 6, 7, 7.8, 8, 9]) {
      const ship = plan.point(km)
      if (lane === 'p1' && ((km === 2 && id === 0) || (km === 5 && id === 403)))
        cases.push({ Sector: id, Orbit: way, X: ship.x, Y: ship.y })
      const x = plan.hub.x - ship.x,
        z = ship.y - plan.hub.y
      const close = 1 - T.MathUtils.smoothstep(km, 2, 6)
      const yaw = Math.atan2(x, -z) + 0.143 * close
      const pitch = 0.187 - close * 0.02
      for (const [w, h] of [
        [1920, 1080],
        [1366, 768],
        [1170, 940],
        [768, 1024],
        [390, 844],
        [320, 680],
      ]) {
        const small = w / h < 1.15,
          fov = small ? 65 : 51
        const cx = w * (small ? 0.505 : 0.463),
          cy = h * (small ? 0.523 : 0.626)
        for (const length of [0.125, 0.164, 0.56]) {
          const r =
            (length / 0.164) * (small ? Math.max(1, (0.88 * h) / w) : 1) * (0.385 + 0.61 * close)
          const fit = gateFraming({
            points,
            delta: [x, 0, z],
            yaw,
            pitch,
            range: r,
            w,
            h,
            cx,
            cy,
            fov,
          })
          stats.views++
          if (fit.pitch !== pitch || fit.range !== r) stats.changed++
          camera.aspect = w / h
          camera.fov = fov
          camera.setViewOffset(w, h, w * 0.5 - cx, h * 0.5 - cy, w, h)
          camera.position
            .set(
              -Math.sin(yaw) * Math.cos(fit.pitch),
              Math.sin(fit.pitch),
              Math.cos(yaw) * Math.cos(fit.pitch),
            )
            .multiplyScalar(fit.range)
          camera.lookAt(0, 0, 0)
          camera.updateProjectionMatrix()
          camera.updateMatrixWorld()
          for (const [a, b, c] of points) {
            vertex.set(a + x, c, b + z).project(camera)
            const u = 0.5 + 0.5 * vertex.x,
              v = 0.5 - 0.5 * vertex.y
            assert(
              u >= 0.0679 &&
                u < (small ? 0.941 : 0.774) &&
                v > 0.0879 &&
                v < 0.8481 &&
                Math.abs(vertex.z) < 1,
            )
            stats.minTop = Math.min(stats.minTop, v)
            stats.minBottom = Math.min(stats.minBottom, 1 - v)
            stats.points++
          }
        }
      }
    }
  }
}
console.log('PASS independent camera projection bounds', stats)

if (!process.argv.includes('--unit'))
  await game(
    async (pilot) => {
      for (const [i, entry] of cases.entries()) {
        const w = i === 2 ? 390 : 1640
        const { p, snapshot, wait } = await pilot(w, w === 390 ? 844 : 925, i)
        await wait((x) => messages.scene.sector.orbit === x, entry.Orbit)
        const items = await p.evaluate(() => {
          const e = messages.scene.entities,
            g = e.filter((e) => e.kind === 'gate'),
            s = e.find((a) => a.id === messages.self.id)
          return [
            e.filter((v) => v.kind === 'station').length,
            g.length,
            window.testGap(g[0], s),
          ]
        })
        assert.equal(items[0], 0)
        assert.equal(items[1], 1)
        assert(Math.abs(items[2] - (entry.Sector ? 5 : 2)) < 0.018)
        const label = 'framegate-' + entry.Sector + '-' + entry.Orbit
        await p.waitForTimeout(1980)
        await snapshot(label)
        await p.keyboard.press('h')
        await p.waitForTimeout(360)
        await snapshot(label + '-clear')
        await p.close()
      }
      console.log('PASS three gate types and the 5 km receiver on real pilots')
    },
    { states: cases },
  )
