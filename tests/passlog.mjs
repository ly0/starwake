import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const id = 16
const states = [{ Sector: 0, Orbit: gateWay(0, id), X: -6.6, Y: 8.8 }]
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1698, 948, 0)
    const here = async () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.self.action,
      ])
    const log = async () => click('[data-channel=log]')
    const key = (k) => p.keyboard.press(k)
    await log()
    assert.equal(await p.locator('.jump-receipt').count(), 0)
    await click('#rows [data-select="' + gateKey(0, id) + '"]')
    await key('d')
    await wait(() => messages.scene.sector.id === 16)
    const receipt = p.locator('.jump-receipt')
    await receipt.waitFor()
    await p.waitForTimeout(2840)
    const text = await receipt.innerText()
    console.log(text)
    assert.match(text, /0\.893900 光年/)
    assert.match(text, /0\.894041 光年/)
    assert.match(text, /9\.50 AU/)
    assert.match(text, /30\.29 AU/)
    await snapshot('path-log')
    for (const [a, km, name] of [
      [0, '9.50 AU', '曙光星系 IV-1'],
      [16, '30.29 AU', '信风 IV-1'],
    ]) {
      await click('[data-gate-log="' + a + '"]')
      await p.waitForTimeout(450)
      await snapshot('path-chart-' + a)
      const q = await p.locator('.orbit-ruler').innerText()
      const heading = await p.locator('.orbit-target h3').innerText()
      console.log('chart', q.replaceAll('\n', ' '), heading)
      assert.ok(q.includes(km))
      assert.ok(heading.includes(name))
      await key('Escape')
      assert.deepEqual(await here(), [16, gateWay(16, 0), 'idle'])
    }
    assert.ok(await p.evaluate(() => messages.scene.reception?.[messages.self.id]))
    await p.reload()
    await wait(() => messages.scene?.sector.id === 16 && document.querySelector('#dossier button'))
    await log()
    assert.equal(await receipt.count(), 0)
    console.log(
      'PASS gate receipt, real geometry, opposite nearest ports, return to the receiver and no rejoin entry',
    )
  },
  { states },
)
