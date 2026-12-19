// Three unrelated clients. Public legal identity, actual incoming activity
// and the privately running scan are three different facts.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const [a, b, c] = await Promise.all([pilot(1382, 846, 0), pilot(1570, 933, 1), pilot(1220, 822, 2)])
    const { p, wait } = a
    const [ship, target] = await Promise.all([a, b].map((u) => u.p.evaluate(() => messages.self.id)))
    const locate = (who, id) => who.p.locator('#rows [data-select="' + id + '"]')
    const row = locate(b, ship)
    const silent = () =>
      c.p.evaluate(
        () =>
          !messages.self.incoming &&
          !document.querySelector('#rows [data-pressure]') &&
          messages.scene.entities.every((e) => !e.incoming && !e.sensors && !e.law),
      )
    const check = async (stage) => {
      await b.wait(
        ({ ship, stage }) =>
          document.querySelector('#rows [data-select="' + ship + '"]')?.dataset.pressure === stage &&
          (document.querySelector('.local-pair:not([hidden])')?.dataset.pressure === stage ||
            document.querySelector('#markers [data-entity="' + ship + '"]')?.dataset.pressure === stage),
        { ship, stage },
      )
      assert.ok(await silent())
      assert.equal(await row.locator('.attention-pin').count(), 1)
    }
    try {
      await row.click()
      await b.p.keyboard.press('Shift+v')
      await locate(a, target).click()
      await p.keyboard.press('l')
      await wait(() => messages.self.sensors?.tracks.some((t) => t.left > 0))
      assert.ok(await silent())
      assert.equal(await row.getAttribute('data-pressure'), null)
      await a.snapshot('acquiring')
      await check('lock')
      assert.equal(await row.getAttribute('data-seal'), null)
      assert.match(await row.getAttribute('title'), /已锁定本舰/)
      if (!process.argv.includes('--flat')) {
        await b.wait(() =>
          document.querySelector('.local-pair:not([hidden]) strong')?.textContent.includes('已锁定本舰'),
        )
      }
      await b.snapshot('locked')
      await p.keyboard.press('F1')
      await wait(() => document.querySelector('#consequences').open)
      await check('lock')
      await a.click('[data-verdict=yes]')
      await check('active')
      await c.wait(() => document.querySelector('#rows [data-seal="刑事"]'))
      assert.equal(await row.getAttribute('data-seal'), '刑事')
      assert.match(await row.getAttribute('title'), /正在攻击本舰/)
      assert.ok(await b.p.evaluate(() => !messages.self.law && !messages.self.sensors))
      await b.snapshot('engaged')
      await p.keyboard.press('F1')
      await check('lock')
      assert.equal(await row.getAttribute('data-seal'), '刑事')
      await p.keyboard.press('l')
      await b.wait(() => !messages.self.incoming && !document.querySelector('#rows [data-pressure]'))
      assert.equal(await row.getAttribute('data-seal'), '刑事')
      assert.ok(await silent())
      await c.snapshot('third-party')
      assert.deepEqual(errors, [])
      console.log(
        'PASS private acquisition → locked → active → cease → unlock, public criminal flag persists',
      )
    } catch (e) {
      console.log(
        errors,
        await b.p.evaluate(() => [
          messages.self.incoming,
          document.querySelector('#rows [data-pressure]')?.outerHTML,
        ]),
      )
      await b.snapshot('error')
      await a.snapshot('sender-error')
      throw e
    }
  },
  {
    gpu: !process.argv.includes('--flat'),
    states: [
      { X: -18, Y: -18, Safety: 2 },
      { X: -13, Y: -18 },
      { X: -12, Y: -11 },
    ],
    pilotNames: ['青砚', '见川', '夏岛'],
  },
)
