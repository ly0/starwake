// Check local entity separation and resolved surfaces together under
// different sky conditions. Each saved pilot occupies just one grid.
import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'
import { fieldAt, angle } from '../web/parallax.js'
import { game } from './harness.mjs'

const visits = process.env.SW_CLOUDS
  ? process.env.SW_CLOUDS.split(',').map((x) => x.split('/').map(Number))
  : [
      [214, 0, 1],
      [1707, 20, 0],
      [3947, 9, 3],
      [0, 1, 0],
    ]
const states = visits.map(([Sector, Orbit, hull]) => {
  const gate = stars[Sector].gates.includes(Orbit)
  const point = gate ? finalApproach(Sector, Orbit, 'p1', {}).point(7.8) : { x: 0, y: 0, z: 0 }
  return {
    Sector,
    Orbit,
    X: point.x,
    Y: point.y,
    Z: point.z || 0,
    Career: { owned: 255, active: hull || 0 },
  }
})
const time = Number(process.env.SW_FRAME_SAMPLE || 0)
await game(
  async (pilot) => {
    for (const [index, [id, way]] of visits.entries()) {
      const { p, wait, snapshot } = await pilot(1920, 1080, index)
      const site = stars[id],
        field = fieldAt(id, way)
      const q = field.byKey.get(field.home)
      const target = q.terrain === 0 ? 'pelagos' : 'verdant'
      assert([0, 7].includes(q.terrain))
      await wait(
        ([id, way, target]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === way &&
          performance
            .getEntriesByType('resource')
            .some((e) => e.name.endsWith('/media/' + target + '.webp')),
        [id, way, target],
      )
      await p.waitForTimeout(1580)
      const sample = await p.evaluate(() => {
        const objects = messages.scene.entities
        return ['station', 'gate'].map((k) => objects.filter((o) => o.kind === k).length)
      })
      assert.deepEqual(sample, [Number(!!site.ways[way][5]), Number(site.gates.includes(way))])
      const tag = 'cloud-' + id + '-' + way
      await snapshot(tag)
      if (time > 0) {
        const timing = await p.evaluate(async (ms) => {
          const ticks = []
          await new Promise((resolve) => {
            function tick(t) {
              ticks.push(t)
              if (t >= ticks[0] + ms) resolve()
              else requestAnimationFrame(tick)
            }
            requestAnimationFrame(tick)
          })
          const dt = ticks
            .slice(1)
            .map((t, i) => t - ticks[i])
            .sort((a, b) => a - b)
          return {
            fps: Math.round((1e5 * (ticks.length - 1)) / (ticks.at(-1) - ticks[0])) / 100,
            p95: dt[Math.floor(0.95 * dt.length)],
          }
        }, time)
        console.log('RAF', tag, timing)
      }
      await p.keyboard.press('h')
      await p.waitForTimeout(620)
      await snapshot(tag + '-bare')
      console.log(tag, q.name, angle(2 * q.half), Math.round(q.distance - q.radius), 'km', sample)
      await p.close()
    }
    console.log('PASS pilot views of distinct habitable worlds, grids verified')
  },
  { states },
)
