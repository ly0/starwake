// No profile fixture, time scaling, compensating credit, or free LP.
// Start a brand new browser pilot. Earn, spend, fit, and fly from the UI.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack, unpack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const full = process.argv.includes('--wait'),
  gpu = !process.argv.includes('--flat')
const ship = pack(starter({ catalog }))
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, close, dock } = await pilot(1556, 932)
    const key = (k) => p.keyboard.press(k)
    const snap = async (k) => {
      await snapshot(k)
      console.log(
        k,
        await p.evaluate(() => [
          messages.self.credits,
          messages.brief.career.ranks[3],
          messages.brief.career.equipment.loyalty?.[1] || 0,
          messages.brief.career.task?.count || 0,
        ]),
      )
    }
    const yes = () => click('#checkAction [data-do=yes]')
    const desk = async () => {
      await key('Alt+w')
      await click('[data-issuer="2"]')
      await click('[data-lp-item="87"]')
      await wait(() => document.querySelector('.lp-inspect')?.dataset.lpItemId === '87')
    }
    const evidence = () =>
      p.evaluate(() => {
        const c = messages.brief.career
        return [
          messages.self.credits,
          c.ranks[3],
          c.equipment.loyalty?.[1] || 0,
          messages.brief.parts?.[87] || 0,
          c.equipment.ships[0],
        ]
      })
    await dock()
    assert.deepEqual(await evidence(), [28500, 0, 0, 0, ship])
    await desk()
    await snap('new')
    await click('.lp-eligibility .lp-visit')
    await click('[data-do=spApply]')
    await yes()
    await wait(() => messages.brief.career.study?.length === 2)
    assert.deepEqual(
      await p.evaluate(() => messages.brief.career.study.map((j) => [j.skill, j.rank, j.end - j.start])),
      [
        [3, 1, 70],
        [3, 2, 280],
      ],
    )
    await snap('train')
    await close()
    await desk()
    await click('.lp-job .lp-visit')
    await click('[data-do=contract]:enabled')
    await wait(() => messages.brief.career.task.event === 'mine')
    const required = await p.evaluate(() => messages.brief.career.task.required)
    assert.ok([60, 80, 100].includes(required))
    await snap('job')
    await close()
    await click('#services [data-act=undock]')
    await wait(() => !messages.self.docked && messages.self.action === 'idle', null, 34000)
    await key('2')
    await p.locator('#rows [data-hop="way-30"].active').waitFor()
    await key('s')
    await wait(() => messages.self.action === 'cross', null, 26000)
    await wait(() => messages.scene?.sector.orbit === 30 && messages.self.action === 'idle', null, 46000)
    await click('#rows [data-select=o30-a9]')
    await key('2')
    await wait(() => messages.self.action === 'mine' && document.querySelector('#locks [data-acquiring]'))
    await wait(() => messages.self.sensors?.extracting && messages.self.cargo > 0, null, 66000)
    await snap('extraction')
    await wait((n) => messages.brief.career.task.count >= n, required, 160000)
    await snap('enough')
    await key('5')
    await wait(() => messages.self.docked && document.querySelector('#services button'), null, 67000)
    await desk()
    await click('.lp-job .lp-visit')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'active')
    await click('[data-do=deliver]:enabled')
    await wait(() => messages.brief.career.equipment.loyalty?.[1] === 160 && messages.self.credits === 31900)
    await snap('payment')
    await close()
    await desk()
    assert.match(await p.locator('.lp-budget').innerText(), /余额可兑 1 件/)
    await click('.lp-links .lp-primary')
    await wait(() => messages.parts?.item === 87)
    await click('.pm-terminal [data-mode=redeem]:enabled')
    await yes()
    await wait(
      () =>
        messages.brief.parts?.[87] === 1 &&
        (messages.brief.career.equipment.loyalty?.[1] || 0) === 0 &&
        messages.self.credits === 9400,
    )
    await snap('receipt')
    assert.equal((await evidence())[4], ship)
    console.log(
      'PASS real new pilot with no LP, trained while completing mining assignment, actual ore',
      required,
      '160 LP + 3400 CR earned, 160 LP + 22500 CR spent',
    )
    if (full) {
      await p.reload()
      await wait(() => messages.self?.docked && messages.brief?.parts?.[87] === 1)
      await desk()
      await wait(() => messages.brief.career.ranks[3] === 2, null, 360000)
      await wait(() => document.querySelector('.lp-eligibility')?.textContent.includes('已满足'))
      await snap('qualified')
      await click('.lp-links .lp-primary')
      await wait(() => messages.parts?.item === 87)
      await click('.pm-terminal [data-do=pmFit]:visible')
      const draft = await p.locator('.outfit.simulation').getAttribute('data-code')
      const fit = unpack({ catalog }, draft)
      assert.ok(fit.slots.slice(16, 19).includes(87))
      await snap('plan')
      await click('.ft-submit:enabled')
      await yes()
      await wait(
        (code) => messages.brief.career.equipment.ships[0] === code && !messages.brief.parts?.[87],
        draft,
      )
      assert.deepEqual(await evidence(), [9400, 2, 0, 0, draft])
      await snap('equipped')
      await close()
      await click('#services [data-act=undock]')
      await wait(() => !messages.self.docked && messages.brief?.stats?.drive?.mass === 1515000, null, 30000)
      await snap('after')
      console.log(
        'PASS real 350 s of training, reconnected, fitted earned faction plate and departed at 1515000 kg',
      )
    }
    assert.deepEqual(errors, [])
  },
  { gpu },
)
