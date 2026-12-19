import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const ice = process.argv.includes('--ice')
const way = ice ? 2 : 14,
  tag = ice ? 'ice' : 'iron',
  id = 'o' + way + '-t1'
await game(
  async (pilot, errors) => {
    const { p, snapshot, click, wait, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const still = (name) => snapshot('dredger-' + tag + '-' + name)
    const read = () =>
      p.evaluate((id) => {
        const e = messages.scene.entities.find((e) => e.id === id)
        const r = messages.scene.entities.find((r) => r.id === e.target)
        const distance = Math.hypot(r ? r.x - e.x : 0, r ? r.y - e.y : 0, (r?.z || 0) - (e.z || 0))
        return [e.variant, e.action, e.units || 0, e.target, r?.hp, distance, messages.self.action]
      }, id)
    await p.waitForTimeout(700)
    try {
      await click('#rows [data-select="' + id + '"]')
      await key('p')
      await wait(() => document.querySelector('.fieldguide .model-holder')?.dataset.model === '16')
      await p.waitForTimeout(850)
      await still('guide')
      assert.match(await p.locator('.fieldguide').innerText(), /礁鲸/)
      await close()
      await key('v')
      await wait(() =>
        performance.getEntriesByType('resource').some((e) => e.name.endsWith('/hulls/16.bin')),
      )
      await p.waitForTimeout(2150)
      console.log('tender', await read())
      await still('flight')
      await wait(
        (id) => messages.scene.entities.find((e) => e.id === id).action === 'mine',
        id,
        35000,
      )
      await p.waitForTimeout(390)
      const record = await read()
      console.log('strike', record)
      assert.equal(record[0], 2)
      assert.ok(Math.abs(record[5] - 2) < 0.023)
      assert.equal(record[6], 'idle')
      await still('mining')
      await key('h')
      await p.waitForTimeout(1200)
      await still('clear')
      const later = await read()
      assert.ok(later[2] > record[2])
      assert.equal(later[4] + later[2], record[2] + record[4])
      await wait((id) => messages.scene.entities.find((e) => e.id === id).units === 24, id)
      await p.waitForTimeout(1740)
      await still('full')
      await key('h')
      await wait((id) => messages.scene.entities.find((e) => e.id === id).units == null, id, 35000)
      const unloaded = await read()
      console.log('unloaded', unloaded)
      assert.equal(unloaded[2], 0)
      await still('gantry')
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(errors, await read())
      await still('failure')
      throw e
    }
  },
  { states: [{ Sector: 0, Orbit: way }] },
)
