// Complete a real chapter, redeem one item from the corresponding issuer.
// --wait finishes an unaccelerated skill queue and mounts this exact unit.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = process.env.SW_TOUCH === '1'
const slow = process.argv.includes('--wait')
const plan = starter({ catalog })
const states = [
  {
    Docked: true,
    Career: { achieved: catalog.campaign[0].qty, equipment: { ships: [pack(plan)], order: 1 } },
  },
]
await game(
  async (pilot, errors) => {
    const { p, open, tab, close, click, wait, snapshot } = await pilot(
      touch ? 390 : 1520,
      touch ? 844 : 942,
      0,
    )
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const pane = (k) => (touch ? hit(`.pm-mobile [data-key=${k}]`) : undefined)
    const action = (k) => hit(`#content [data-do=${k}]`)
    const yes = () => hit('#checkAction [data-do=yes]')
    const back = () => hit('#window [data-do=back]')
    const check = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.equipment.loyalty?.[0] || 0,
        messages.brief.parts?.[100] || 0,
        messages.brief.career.equipment.ships[0],
      ])
    await open('tasks')
    await tab('story')
    await snapshot('chapter')
    assert.match(await p.locator('.chapter-reward').innerText(), /120 LP/)
    await hit('#content [data-do=chapter],#content [data-air="0"]')
    await wait(() => messages.brief.career.chapter === 1)
    assert.deepEqual(await check(), [31100, 120, 0, pack(plan)])
    await close()
    await p.keyboard.press('b')
    await tab('parts')
    await wait(() => messages.parts?.item === 77)
    await pane('details')
    await hit('.pm-tabs [data-key=lp]')
    await hit('[data-do=pmCorp][data-corp="1"]')
    await wait(() => messages.parts?.item === 81)
    await pane('trade')
    assert(await p.locator('[data-mode=redeem]').isDisabled())
    await pane('details')
    await hit('.pm-offer[data-id="100"]')
    await wait(() => messages.parts?.item === 100)
    await snapshot('shop')
    await pane('trade')
    await hit('[data-mode=redeem]')
    const note = await p.locator('#checkAction').innerText()
    for (const k of ['鹞风', '120 LP', '19,100 CR', '谱线解码 I']) assert(note.includes(k), note)
    await snapshot('exchange')
    await yes()
    await wait(
      () =>
        messages.brief.parts?.[100] === 1 &&
        messages.parts.stock[100] === 1 &&
        messages.self.credits === 12000,
    )
    assert.deepEqual(await check(), [12000, 0, 1, pack(plan)])
    assert(await p.locator('[data-mode=redeem]').isDisabled())
    await pane('details')
    await hit('.pm-hero [data-do=pmSkill]')
    if (touch) await hit('.ed-mobile [data-name=queue]')
    await snapshot('requirements')
    await action('spApply')
    await yes()
    await wait(() => messages.brief.career.study?.[0]?.skill === 8)
    await back()
    await pane('details')
    await hit('.pm-bottom [data-do=pmFit]:visible,.pm-terminal [data-do=pmFit]:visible')
    await p.locator('.ft-submit').waitFor()
    assert(await p.locator('.ft-submit').isDisabled())
    if (touch) {
      await action('ftDismiss')
      await hit('.ft-mobile [data-name=report]')
    }
    await snapshot('pending')
    if (slow) {
      console.log('Waiting for real 80s course')
      await wait(
        () => messages.brief.career.ranks?.[8] === 1 && document.querySelector('.ft-submit:enabled'),
        null,
        114000,
      )
      const [paid, , available] = await check()
      assert.equal(available, 1)
      await action('ftApply')
      await snapshot('confirm')
      await yes()
      plan.slots[2] = 100
      await wait(
        (h) => messages.brief.career.equipment.ships[0] === h && !messages.brief.parts?.[100],
        pack(plan),
      )
      assert.deepEqual(await check(), [paid, 0, 0, pack(plan)])
      assert(await p.evaluate(() => !!(messages.brief.career.equipment.paid?.[0] & 4)))
      await snapshot('mounted')
      await p.reload()
      await wait(
        (h) => messages.self?.docked && messages.brief?.career?.equipment?.ships?.[0] === h,
        pack(plan),
      )
      assert.deepEqual(await check(), [paid, 0, 0, pack(plan)])
    }
    assert.deepEqual(errors, [])
    console.log('PASS chapter payout, issuer balance, exact price, redemption, required skill checks', {
      slow,
      touch,
    })
  },
  { states, touch, gpu: slow },
)
