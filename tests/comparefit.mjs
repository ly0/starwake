import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack, unpack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

// A fitting-in-progress can contain modules that are neither owned nor
// unlocked. Entering comparison from a socket must not replace the draft
// with the live ship, re-enable unrelated parts or spend anything.
const touch = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
const live = pack(starter({ catalog }))
const state = { Docked: true, Career: { equipment: { ships: [live], order: 1 } } }
const draft = starter({ catalog })
draft.slots[8] = 77
draft.slots[17] = 85
const sent = []
const prepare = (p) =>
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op } = JSON.parse(payload)
      if (
        [
          'parts',
          'equip',
          'outfit',
          'refit',
          'partTrade',
          'fit',
          'trade',
          'study',
          'inject',
          'book',
          'training',
          'order',
        ].includes(op)
      )
        sent.push(op)
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, snapshot, wait } = await pilot(touch ? 390 : 1480, touch ? 844 : 908, 0)
    const hit = (q) => {
      const el = p.locator(q + ':visible').first()
      return touch ? el.tap() : el.click()
    }
    const back = () => hit('#window [data-do=back]')
    const check = async (plan) => {
      await p.locator('.outfit.simulation').waitFor()
      const ship = unpack({ catalog }, await p.locator('.outfit').getAttribute('data-code'))
      assert.equal(pack(ship), pack(plan))
      assert.equal(ship.slots[17], 85)
    }
    const compare = async (i) => {
      if (touch && (await p.locator('.ft-mobile [data-name=desk]:visible').count()))
        await hit('.ft-mobile [data-name=desk]')
      const socket = p.locator(`.ft-socket[data-pos="${i}"]`)
      if (touch) await socket.tap()
      else await socket.click({ button: 'right' })
      const button = '.ft-pop [data-do=ftCompare]'
      await p.locator(button).waitFor()
      await snapshot('detail-' + i)
      await hit(button)
      await wait(() => document.querySelector('.mc-panel tr.chosen') && messages.parts?.asks)
      assert.match(await p.locator('.mc-ship').innerText(), /试装/)
      assert.equal(+(await p.locator('.mc-seats button.active').getAttribute('data-option')), i)
      assert.equal(+(await p.locator('.mc-panel tr.chosen').getAttribute('data-part')), draft.slots[i])
    }
    await p.keyboard.press('Alt+f')
    await hit('.outfit [data-do=ftShare]')
    await p.locator('#ftPaste').fill(pack(draft))
    await hit('.outfit [data-do=ftImport]')
    await check(draft)
    await compare(8)
    const pick = (id) => hit(`.mc-panel tr[data-part="${id}"] .mc-name`)
    await pick(80)
    await snapshot('paired')
    assert.equal(
      await p.locator('.mc-panel tr.chosen td[data-col=mass]').evaluate((n) => n.firstChild.textContent),
      '1,410',
    )
    await hit('.mc-panel [data-key=fit]')
    const upgraded = structuredClone(draft)
    upgraded.slots[8] = 80
    await check(upgraded)
    await snapshot('proposal')
    await back()
    await p.locator('.mc-panel tr.chosen[data-part="80"]').waitFor()
    await back()
    await check(draft)
    await compare(17)
    await hit('.mc-panel [data-key=fit]')
    await check(draft)
    await back()
    await back()
    await check(draft)
    assert.deepEqual(
      await p.evaluate(() => {
        const e = messages.brief.career.equipment
        return [messages.self.credits, e.order, e.ships[0]]
      }),
      [28500, 1, live],
    )
    assert.deepEqual(sent, [])
    assert.deepEqual(errors, [])
    console.log('PASS two simulation sockets, 1,410 t retained, trial and history are side effect free', {
      touch,
      gpu,
    })
  },
  { states: [state], prepare, gpu, touch },
)
