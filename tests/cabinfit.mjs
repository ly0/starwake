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
const flight = '[data-sound=flyby]'
await game(
  async (pilot, errors) => {
    const { click, wait, p, snapshot } = await pilot(390, 844, 0)
    for (const [width, height] of switches) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(350)
      await p.keyboard.press('Shift+t')
      await wait(() => document.querySelector('#soundings:not([hidden])'))
      await click(flight)
      await p.waitForTimeout(290)
      await snapshot('fit-' + width)
      const collision = () =>
        p.evaluate(() => {
          const near = document.querySelector('#soundings')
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
              failure.push(b.dataset.sound)
          }
          return failure
        })
      const clipped = await collision()
      console.log('overlaps', width, clipped)
      assert.deepEqual(clipped, [])
      await click('[data-sound=fold]')
      await p.waitForTimeout(150)
      assert.deepEqual(await collision(), [])
      await snapshot('fit-fold-' + width)
      await click('[data-sound=exit]')
    }
    assert.deepEqual(errors, [])
  },
  { states },
)
