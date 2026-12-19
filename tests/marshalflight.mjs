// The pilot being chased by the regional patrol is not necessarily an
// open target. Test both sides of the public threshold in ordinary space.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const outlaw = process.argv.includes('--outlaw')
const batch = process.argv.includes('--travel')
const standing = outlaw ? -500 : -250
await game(
  async (pilot, errors) => {
    const a = await pilot(1500, 850, 0),
      b = await pilot(1420, 870, 1)
    const { p, wait, snapshot } = a
    const key = (k) => p.keyboard.press(k)
    const warning = () => wait(() => document.querySelector('#consequences').open)
    const app = await p.evaluate(() => messages.self.id)
    try {
      await key('d')
      await warning()
      const content = await p.locator('#consequences').innerText()
      assert.match(content, outlaw ? /其他玩家可以交战/ : /不会授予其他/)
      assert.match(content, /巡缉/)
      await snapshot('review')
      await key('Escape')
      await wait(() => !document.querySelector('#consequences').open && messages.self.docked)
      if (batch) {
        await key('F2')
        await wait(() => document.querySelector('#rows [data-hop="way-30"].active'))
        await key('s')
        await warning()
        await snapshot('navigation')
        await key('Escape')
        await wait((f) => messages.scene.frame >= f + 4, await p.evaluate(() => messages.scene.frame))
        assert.ok(await p.evaluate(() => messages.self.docked && !messages.scene.sector.orbit))
        await key('s')
        await warning()
        await a.click('[data-verdict=yes]')
        await wait(() => !messages.self.docked && messages.self.action === 'spool')
        await wait(() => messages.self.action === 'cross')
        await wait(() => messages.scene.sector.orbit === 30, null, 49000)
        assert.deepEqual(errors, [])
        console.log('PASS docked navigation cancel and confirmed paired orders')
        return
      }
      await key('d')
      await warning()
      await a.click('[data-verdict=yes]')
      await wait(() => !messages.self.docked)
      await b.wait(
        (id) => messages.scene.entities.some((e) => e.target === id && e.flag === 'marshal'),
        app,
        18000,
      )
      const node = b.p.locator('#rows [data-select="' + app + '"]')
      const seal = await node.getAttribute('data-seal')
      assert.equal(seal, outlaw ? '通缉' : null)
      assert.ok(
        await b.p.evaluate(
          () => !messages.scene.entities.some((e) => e.flag === 'police' || e.law || e.rack || e.standing),
        ),
      )
      assert.ok(await b.p.locator('#rows [data-seal="巡缉"]').count())
      await node.click()
      await b.snapshot('inspection')
      await b.p.keyboard.press('F1')
      if (outlaw) {
        await b.wait(() => messages.self.sensors?.fire)
        assert.ok(!(await b.p.locator('#consequences').evaluate((el) => el.open)))
        await b.p.keyboard.press('F1')
      } else {
        const panel = b.p.locator('#safety-settings')
        await panel.waitFor({ state: 'visible' })
        assert.match(await panel.innerText(), /已拦截交战/)
        assert.match(await panel.innerText(), /观潮.+刑事/)
        await b.snapshot('intercepted')
        await b.click('#safety-settings label[data-level="red"]')
        await b.click('#safety-settings [data-safety-apply]')
        await b.wait(() => messages.self.safety === 2 && !document.querySelector('#safety-settings').open)
        assert.ok(await b.p.evaluate(() => !messages.self.sensors?.fire && !messages.self.fire && !messages.self.law))
        await b.p.keyboard.press('F1')
        await b.wait(() => document.querySelector('#consequences').open)
        assert.match(await b.p.locator('#consequences').innerText(), /受保护/)
        await b.p.keyboard.press('Escape')
      }
      await key('F5')
      if (outlaw) {
        await wait((f) => messages.scene.frame >= f + 3, await p.evaluate(() => messages.scene.frame))
        assert.ok(await p.evaluate(() => !messages.self.docked && messages.self.action !== 'dock'))
      } else await wait(() => messages.self.action === 'dock' || messages.self.docked)
      assert.deepEqual(errors, [])
      console.log(
        'PASS regional pursuit',
        standing,
        'public status',
        seal,
        'docking order',
        outlaw ? 'held' : 'accepted',
      )
    } catch (e) {
      console.log(
        errors,
        await p.evaluate(() => [
          messages.self.action,
          messages.self.law,
          document.querySelector('#subject')?.innerText,
        ]),
      )
      await snapshot('error')
      await b.snapshot('observer-error')
      throw e
    }
  },
  {
    gpu: !batch,
    states: [
      { Docked: true, Law: { standing } },
      { X: 2, Y: 4 },
    ],
    pilotNames: ['观潮', '星弦'],
  },
)
