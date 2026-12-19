import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'

const switches = [
  [320, 654],
  [390, 844],
  [768, 1024],
  [900, 650],
  [1024, 768],
  [1280, 720],
  [1536, 864],
  [1856, 1160],
]
const states = [{ Sector: 0, Orbit: gateWay(0, 16), X: -7.8, Y: 10.4, Z: -8 }]
const flight = '[data-act=elevation]'
await game(
  async (pilot, errors) => {
    const { click, wait, p, snapshot } = await pilot(390, 844, 0)
    for (const [width, height] of switches) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(350)
      console.log('toggle', width, await p.locator(flight).boundingBox())
      if (!(await p.locator(flight).isVisible())) {
        await snapshot('level-' + width)
        assert.fail('toggle is hidden at ' + width)
      }
      await click(flight)
      await wait(() => document.querySelector('#inclination:not([hidden])'))
      await p.waitForTimeout(320)
      await snapshot('level-' + width)
      const collision = () =>
        p.evaluate(() => {
          const near = document.querySelector('#inclination')
          const r = near.getBoundingClientRect()
          const failure = []
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)
            failure.push('outside')
          for (const sel of [
            '#radio',
            '#overview',
            '#mission',
            '.vitals',
            '.viewtools',
            '.radar',
          ]) {
            const other = document.querySelector(sel)?.getBoundingClientRect()
            if (!other?.width || !other?.height) continue
            const x = Math.min(r.right, other.right) - Math.max(r.left, other.left)
            const y = Math.min(r.bottom, other.bottom) - Math.max(r.top, other.top)
            if (x > 0 && y > 0) failure.push([sel, Math.round(x), Math.round(y)])
          }
          for (const b of near.querySelectorAll('button')) {
            const rect = b.getBoundingClientRect()
            if (
              rect.width &&
              document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) !== b
            )
              failure.push(b.dataset.lift)
          }
          return failure
        })
      const clipped = await collision()
      console.log('overlaps', width, clipped)
      assert.deepEqual(clipped, [])
      await click('[data-lift=radial]')
      assert.deepEqual(await collision(), [])
      await click('[data-lift=size]')
      await wait(() => document.querySelector('#inclination.level-compact'))
      await snapshot('level-radial-' + width)
      assert.deepEqual(await collision(), [])
      assert(await p.locator('.lift-alt b').isVisible())
      assert.equal(await p.locator('#inclination [data-leg=run]').isVisible(), false)
      assert.match(await p.locator('.lift-alt b').innerText(), /^164,\d{3}\.\d{2}$/)
      await click('[data-lift=size]')
      await click('[data-lift=radial]')
      if (width === 390) {
        await click('[data-lift=up]')
        await wait(
          () =>
            messages.self.action === 'idle' &&
            messages.scene.entities.find((e) => e.id === messages.self.id).z === -3,
        )
      } else await click('[data-lift=size]')
      await wait(() => document.querySelector('#inclination.level-compact'))
      assert.deepEqual(await collision(), [])
      await snapshot('level-mini-' + width)
      await click('[data-lift=size]')
      assert.ok(await p.locator('#inclination canvas').isVisible())
      await click('[data-lift=close]')
    }
    assert.deepEqual(errors, [])
  },
  { states },
)
