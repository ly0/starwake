// A real pilot cuts thrust, then drifts without any further commands.
// Client predictions have access only to the regular scene and owner data.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const mobile = process.argv.includes('--small')
const states = [
  { Face: [31040, 2510], X: 13, Y: -36, Z: -42 },
  { Face: [4500, 2150], X: 301.5, Y: 301, Z: 27 },
  { Face: [26417, -3650], X: -26, Y: -27, Z: -21 },
]
const trials = mobile ? [1] : [0, 1, 2]
await game(
  async (pilot, errors) => {
    await Promise.all(
      trials.map(async (index) => {
        const { p, click, snapshot, wait } = await pilot(...(mobile ? [393, 852] : [1520, 948]), index)
        await wait(() => messages.brief.stats?.drive && !document.querySelector('#drive-tab')?.hidden)
        await p.evaluate(async () => {
          window.stopPlan = (await import('/coast.js')).coastEnd
        })
        const hot = index > 0
        const edge = index === 1
        const name = (mobile ? 'touch-' : '') + ['bank', 'boundary', 'boost'][index]
        const read = () =>
          p.evaluate(() => {
            const { self, scene, brief } = messages
            const ship = scene.entities.find((a) => a.id === self.id)
            const prediction = window.stopPlan(brief.stats.drive, ship, self.helm?.motion, self.boostTicks)
            return {
              cmd: self.action,
              f: scene.frame,
              pos: [ship.x, ship.y, ship.z || 0],
              pulse: self.boostTicks || 0,
              speed: self.speed,
              prediction,
              text: document.querySelector('[data-helm="distance"]').textContent,
            }
          })
        if (mobile) await p.tap('#drive-tab')
        else await p.keyboard.press('Alt+a')
        const toggle = p.locator('#drive-console [data-coast]')
        assert.equal(await toggle.getAttribute('aria-pressed'), 'true')
        await toggle.click()
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false')
        await toggle.click()
        await click('[data-thrust="100"]')
        if (hot) await click('#modules [data-act=boost]')
        await wait((hot) => messages.self.speed > (hot ? 1730 : 1320), hot)
        const before = await read()
        await click('[data-thrust="0"]')
        await wait(() => messages.self.action === 'idle' && messages.self.speed > 500)
        const cut = await read()
        console.log(name, JSON.stringify({ before, cut }))
        assert.equal(cut.pulse > 0, hot)
        assert.equal(cut.prediction.boundary, edge)
        assert(cut.prediction.metres > 500)
        assert(cut.prediction.vertices.length >= (edge ? 2 : 1))
        const tag = 'drift-' + name
        await snapshot(tag)
        if (!mobile) await p.keyboard.press('t')
        await p.waitForTimeout(460)
        await snapshot(tag + '-map')
        await wait(() => messages.self.speed === 0, null, 34000)
        const still = await read()
        const dest = cut.prediction.end
        const delta = Math.hypot(...still.pos.map((x, i) => x - [dest.x, dest.y, dest.z][i])) * 1000
        const error = (still.f - cut.f) / 5 - cut.prediction.time
        console.log(name, JSON.stringify({ still, metres: delta, seconds: error }))
        assert(delta < 0.2, JSON.stringify({ name, still, cut, delta }))
        assert(Math.abs(error) < 0.201)
        assert.equal(still.prediction, null)
        assert.equal(still.cmd, 'idle')
        if (edge) {
          assert.equal(still.pos[0], 304)
          assert.equal(still.pos[1], 304)
        }
      }),
    )
    assert.deepEqual(errors, [])
    console.log('PASS coast and cut, boundary and pulse expiry on visible scene data')
  },
  { states, gpu: true, touch: mobile },
)
