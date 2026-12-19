import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { finalApproach } from '../web/approachplan.js'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const list = flat ? [34] : small ? [34, 0, 18, 32] : [34, 18, 0, 33, 32, 35]
const states = list.map((Orbit) => {
  const plan = Orbit >= 32 ? finalApproach(0, Orbit, 'p1', {}) : null
  const pos = plan?.point(7.8)
  return { Sector: 0, Orbit, X: pos?.x || 0, Y: pos?.y || 0 }
})
await game(
  async (pilot, errors) => {
    for (const [index, way] of list.entries()) {
      const suffix = (flat ? 'flat' : small ? 'small' : 'wide') + '-' + way
      const { p, snapshot, wait, click } = await pilot(
        small ? 390 : 1920,
        small ? 844 : 1080,
        index,
      )
      const key = (k) => p.keyboard.press(k)
      const still = (name) => snapshot('world-' + suffix + '-' + name)
      await p.waitForTimeout(760)
      await key('Shift+v')
      if (flat) {
        await p.waitForTimeout(480)
        assert.equal(await p.locator('.local-pair:visible').count(), 0)
        assert.equal(await p.locator('body.tactical').count(), 1)
        console.log('PASS no WebGL')
        return
      }
      await wait(
        (way) =>
          document.querySelector('#world').dataset.pair === '0/' + way &&
          document.querySelector('#world').dataset.pairEye,
        way,
      )
      const measure = async (name) => {
        await p.waitForTimeout(1780)
        const attrs = await p.locator('#world').evaluate((e) => ({ ...e.dataset }))
        const [u, v, x, y] = attrs.pairAim.split(' ').map(Number)
        const [a, b] = attrs.pairEye.split(' ').map(Number)
        const delta = Math.hypot(a - x, b - y)
        const info = await p.locator('.local-pair').textContent()
        console.log(
          suffix,
          name,
          'delta',
          delta.toFixed(2),
          'mesh',
          Math.round(u),
          Math.round(v),
          'body',
          Math.round(a),
          Math.round(b),
          info,
        )
        await still(name)
        assert(delta < 5)
      }
      await measure('pilot')
      if (way === 34 || way === 18 || !small) {
        await key('h')
        await measure('clear')
        await key('h')
      }
      if (!index) {
        await click('.local-pair')
        await wait(() => !document.querySelector('#world').dataset.pair)
        if (small) await click('[data-act=collapseList]')
        await click('#subject [data-act=pair]')
        await wait(() => document.querySelector('#world').dataset.pair)
        await key('Escape')
        await wait(() => !document.querySelector('#world').dataset.pair)
      } else await key('Shift+v')
      const scene = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
        document.querySelector('#world').dataset.pair || '',
      ])
      assert.deepEqual(scene, [0, way, 'idle', ''])
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log('PASS local orbital camera and HUD')
  },
  { gpu: !flat, states },
)
