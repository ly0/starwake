import { game } from './harness.mjs'
import { compareFlights } from '../web/fastest.js'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const players = await Promise.all([pilot(1610, 944, 0), pilot(1536, 900, 1)])
    const both = (f) => Promise.all(players.map(f))
    await both(async ({ p, action, wait, snapshot }, i) => {
      p.on('pageerror', (e) => console.error('error', e.message))
      await p.keyboard.press('Alt+y')
      await action('regJoin')
      await wait(() => messages.brief?.trial?.stage === 'waiting')
      await p.locator('.route-controls input[type=checkbox]').check()
      await p.locator(`[data-nav=policy][data-id=${i ? 'quick' : 'short'}]`).click()
      if (!i) await p.locator('.terminal-km').selectOption('8')
      await p.mouse.move(4, 832)
      await p.waitForTimeout(640)
      await snapshot('meet-route-' + i)
    })
    await both(async ({ p, click, wait, snapshot }, i) => {
      await click('.route-summary .btn')
      await p.mouse.move(4, 887)
      await wait(() => messages.brief?.trial?.stage === 'flying')
      await wait((n) => messages.scene.sector.id === n, i ? 48 : 80, 43000)
      await p.waitForTimeout(3300)
      await snapshot('meet-half-' + i)
      assert.equal(await p.evaluate(() => messages.brief.trial.count), 0)
      await wait(() => messages.brief.trial.stage === 'finished', null, 45000)
      await p.waitForTimeout(1000)
      await snapshot('meet-finish-' + i)
      const state = await p.evaluate(() => ({
        result: messages.brief.trial,
        balance: messages.self.credits,
        door: messages.scene.sector.orbit,
        protected: !!messages.scene.reception?.[messages.self.id],
      }))
      const r = state.result
      console.log(i, state)
      assert.equal(state.door, 32)
      assert.equal(r.jumps, i ? 2 : 1)
      assert.equal(r.folds, 2)
      assert.equal(state.protected, !!i)
      // The faster arrival enters the target grid through its receiving
      // gate. The single-jump route needs a 36 second final crossing.
      const drive=await p.evaluate(()=>messages.brief.stats.drive)
      const options=compareFlights(0,0,[80],{safe:true,drive,arrival:{orbit:32,rangeKm:i?3:8}})
      const predicted=5*(i?options.quick:options.short).time.seconds
      assert.equal(predicted,i?313:347)
      assert.ok(Math.abs(r.ticks - predicted) <= 6)
      assert.equal(r.earned, i ? 4800 : 3600)
      assert.equal(state.balance, 28500 + r.earned)
    })
    await both(async ({ p, wait, snapshot, action, close }, i) => {
      await p.keyboard.press('Alt+y')
      await wait(() => document.querySelectorAll('.ranking').length === 2)
      const rows = p.locator('.ranking')
      assert.match(await rows.first().innerText(), /试航员-2/)
      assert.match(await rows.last().innerText(), /试航员-1/)
      assert.match(await p.locator('.ranking.self').innerText(), i ? /试航员-2/ : /试航员-1/)
      assert.equal(await p.evaluate(() => Object.keys(messages.brief.career.times).length), 1)
      await p.waitForTimeout(500)
      await snapshot('meet-board-' + i)
      await action('regExit')
      await wait(() => !messages.brief.trial)
      await close()
      assert.equal(await p.locator('#raceReadout').innerText(), '')
    })
    console.log(
      'PASS two pilots, time to a common gate, ranked in finish order, independent awards, neither docked',
    )
  },
  { states: [{}, {}] },
)
