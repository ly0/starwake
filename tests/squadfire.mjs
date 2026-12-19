// Two independent browsers share a disposable live grid. A partner kills
// the subject while the observer is inspecting another intact contact.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const field = await chartworld('operation-3')
const partner = structuredClone(field.states[0])
partner.X += 2.4
await game(
  async (pilot, errors) => {
    const a = await pilot(1460, 900, 0)
    const b = await pilot(1340, 880, 1)
    const { p, wait, snapshot } = a
    p.setDefaultTimeout(7500)
    try {
      await wait(() => document.querySelector('#incident .op-who'))
      const [one, two] = await p.evaluate(() =>
        messages.scene.rift.objective.marks
          .filter((m) => m.role === 'node')
          .map((m) => m.id)
          .sort(),
      )
      await b.wait((id) => document.querySelector('#incident .op-who')?.dataset.opTarget === id, one)
      const crew = await p.evaluate(
        () => messages.scene.entities.find((e) => e.kind === 'player' && e.name === '折光')?.id,
      )
      assert(crew, 'companion must be present on this grid')
      const row = (id) => p.locator('#rows .row[data-select="' + id + '"]')
      const journal = () => p.evaluate(() => window.combatOrders)
      await p.evaluate(() => {
        window.combatOrders = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (data) {
          const op = JSON.parse(data).op
          if (['lock', 'unlock', 'attack', 'cycle', 'cease', 'approach', 'orbit', 'hold'].includes(op))
            window.combatOrders.push(op)
          return send.call(this, data)
        }
      })
      await p.keyboard.press('F1')
      await wait(() => document.body.hasAttribute('data-assigning'))
      await row(crew).click()
      assert.equal(await p.locator('[data-gun-cancel]').count(), 0)
      assert.match(await p.locator('.gun-pick').innerText(), /已取消待命/)
      assert.deepEqual(await journal(), [])
      await row(one).click()
      await p.keyboard.press('l')
      await wait((id) => document.querySelector('#locks [data-directed]')?.dataset.contact === id, one)
      await row(two).click()
      await wait((id) => document.querySelector('#incident .op-who')?.dataset.opTarget === id, two)
      await b.click('#incident .op-quick [data-op-action=attack]')
      await b.wait((id) => messages.self.sensors?.fire === id, one)
      const lost = p.locator('#locks [data-contact="' + one + '"]')
      await lost.locator('.subject').hover()
      await wait(() => document.querySelector('#locks [data-linked]'))
      await snapshot('partner')
      await wait((id) => !messages.scene.rift.objective.marks.some((m) => m.id === id), one, 48000)
      await wait(() => !document.querySelector('#locks [data-contact],#incident [data-gun-focus]'))
      await wait(() => !document.querySelector('[data-linked]'))
      assert.equal(await p.locator('#incident .op-who').getAttribute('data-op-target'), two)
      await p.keyboard.press('F1')
      await wait(() => document.body.hasAttribute('data-assigning'))
      assert.deepEqual(await journal(), ['lock'])
      await snapshot('lost')
      // A queued, unassigned group expires, even with a valid target on
      // screen. The next plain click must only select that target.
      await wait(() => !document.body.hasAttribute('data-assigning'), null, 18500)
      await row(two).click()
      await p.waitForTimeout(450)
      assert.deepEqual(await journal(), ['lock'])
      assert.deepEqual(errors, [])
      console.log('PASS two pilots, player exclusion, loss to teammate, no transfer and standby timeout')
    } catch (e) {
      await snapshot('failed')
      console.error(
        await p.evaluate(() => [
          document.querySelector('#incident')?.innerText,
          document.querySelector('#toasts')?.innerText,
          window.combatOrders,
        ]),
      )
      throw e
    }
  },
  {
    ...field,
    states: [...field.states, partner],
    pilotNames: ['临潮', '折光'],
    gpu: false,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
