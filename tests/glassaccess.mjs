import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p, wait } = await pilot(390, 815, 0)
    await p.keyboard.press('Alt+n')
    await wait(() => document.querySelector('#overview.is-system:not(.collapsed)'))
    assert(await p.locator('#way-glass').isHidden())
    assert.match(await p.locator('#overview').innerText(), /11\.55 AU/)
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ]),
      [0, 0, 'idle'],
    )
    assert.deepEqual(errors, [])
    console.log('PASS alternate system directory without WebGL')
  },
  { gpu: false, states: [{ Sector: 0 }] },
)
