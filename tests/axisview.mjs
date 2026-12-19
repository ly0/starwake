import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { finalApproach } from '../web/approachplan.js'
const phone = process.argv.includes('--phone')
const slug = phone ? 'axis-phone' : 'axis'
const visits = [35, 32, 33, 34]
const states = visits.map((i) => {
  const p = finalApproach(0, i, 'p1', {}).point(7.8)
  return { Sector: 0, Orbit: i, X: p.x, Y: p.y, Z: p.z || 0 }
})
await game(
  async (pilot, errors) => {
    for (const [index, way] of visits.entries()) {
      const { p, wait, click, action, close, snapshot } = await pilot(
        ...(phone ? [390, 844] : [1720, 980]),
        index,
      )
      const key = (k) => p.keyboard.press(k)
      const tag = slug + '-' + way
      p.on('pageerror', (e) => console.log(e.stack))
      p.on('console', (m) => {
        if (m.type() === 'error') console.log(m.text())
      })
      const ready = () => p.evaluate(() => !!document.querySelector('#world')?.dataset.axisLight)
      await p.waitForTimeout(750)
      if (!phone) await key('h')
      await p.waitForTimeout(950)
      console.log(tag, await ready(), errors.length)
      await snapshot(tag)
      assert.equal(await ready(), way !== 34)
      if (!phone) await key('h')
      if (index === 0) {
        await p.emulateMedia({ reducedMotion: 'reduce' })
        await wait(() => !document.querySelector('#world').dataset.axisLight)
        await p.waitForTimeout(380)
        await snapshot(tag + '-quiet')
        await p.emulateMedia({ reducedMotion: 'no-preference' })
        await wait(() => !!document.querySelector('#world').dataset.axisLight)
        if (phone) {
          await click('#pilot')
          await click('#content [data-go=settings]')
        } else await click('[data-page=settings]')
        await action('saver')
        await close()
        await wait(() => !document.querySelector('#world').dataset.axisLight)
        assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 35)
      }
      await p.close()
      assert.deepEqual(errors, [])
    }
    console.log('PASS local aperture, independent of client motion and optional effects')
  },
  { states, touch: phone },
)
