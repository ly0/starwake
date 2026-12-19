// The phone bay uses one distance button. Switching to the exterior
// should move the same measure to the corner, without undocking.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p, wait, click, close, snapshot } = await pilot(320, 620, 0)
    const tray = p.locator('#services .bay-route')
    const corner = p.locator('#near-route')
    await tray.waitFor({ state: 'visible' })
    const check = async (tag, button) => {
      assert.equal(await button.getAttribute('data-way'), '34')
      assert.match(await button.innerText(), /11\.55 AU/)
      await snapshot('console-' + tag)
      await button.click()
      await wait(() => document.querySelector('.orbit-ruler')?.innerText?.includes('11.55 AU'))
      await close()
      assert(await p.evaluate(() => messages.self.docked && messages.scene.sector.orbit === 18))
    }
    assert(await corner.isHidden())
    await check('berth', tray)
    await click('#services [data-act=bay-collapse]')
    await check('stowed', tray)
    await click('#services [data-act=exterior]')
    await wait(() => document.body.classList.contains('exterior'))
    await check('outer', corner)
    await p.setViewportSize({ width: 1500, height: 910 })
    await check('wide', corner)
    assert.deepEqual(errors, [])
    console.log('PASS mobile docked, compact, exterior and desktop rulers from the same moon')
  },
  { states: [{ Sector: 0, Orbit: 18, Docked: true }] },
)
