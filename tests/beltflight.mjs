import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click } = await pilot(1580, 944)
    const press = (key) => p.keyboard.press(key)
    const show = async (name) => {
      console.log(
        name,
        await p.evaluate(() => [
          messages.scene.sector.orbit || 0,
          messages.self.action,
          messages.self.docked,
          messages.self.cargo,
          document.querySelector('#rows .active')?.innerText,
          document.querySelector('#subject')?.innerText,
          messages.scene.entities.map((e) => e.id),
        ]),
      )
      await snapshot(name)
    }
    try {
      const checkHome = async () => {
        const kinds = await p.evaluate(() => messages.scene.entities.map((e) => e.kind))
        assert(kinds.includes('station') && kinds.includes('guard'))
        assert(!kinds.some((k) => ['asteroid', 'pirate', 'raider', 'warden', 'gate'].includes(k)))
      }
      await checkHome()
      if (await p.evaluate(() => messages.self.docked)) {
        await press('d')
        await wait(() => !messages.self.docked)
      }
      await show('port')
      await press('F2')
      await wait(() => document.querySelector('#rows [data-hop="way-30"].active'))
      assert.equal(await p.locator('#rows [data-select]').count(), 0)
      assert.equal(await p.locator('#rows [data-hop]').count(), 3)
      assert.match(await p.locator('#subject small').innerText(), /静区矿带/)
      assert.match(await p.locator('#subject').getAttribute('title'), /没有随机矿匪/)
      await show('directory')
      await press('s')
      await wait(() => messages.self.action === 'cross')
      await show('cross')
      await wait(() => messages.scene.sector.orbit === 30 && messages.self.action === 'idle', null, 50000)
      await wait(() => document.querySelectorAll('#rows .asteroid[data-select]').length === 12)
      assert.equal(
        await p.evaluate(
          () => messages.scene.entities.filter((e) => ['pirate', 'station', 'gate'].includes(e.kind)).length,
        ),
        0,
      )
      await show('ore')
      await press('F2')
      await wait(() => messages.self.action === 'mine' && messages.self.speed > 0)
      await show('mine')
      await wait(() => messages.self.cargo >= 20, null, 52000)
      await show('yield')
      await press('5')
      await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, 60000)
      await checkHome()
      await show('home')
      assert.deepEqual(errors, [])
      console.log('PASS settled port → actual orbital belt → lock and approach → cargo → berth')
    } catch (e) {
      await show('error')
      console.error(errors)
      throw e
    }
  },
  { gpu: process.env.FLAT !== '1' },
)
