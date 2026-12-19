import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { bench, ctl } from './pressdesk.mjs'

const touch = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
await game(
  async (pilot) => {
    const seat = await pilot(...(touch ? [373, 784] : [1480, 900]))
    const { p, wait, snapshot, close, dock, tab } = seat
    const { point, act, desk, state, enabled, submit, open, finish } = bench(seat, touch)
    const credits = () => p.evaluate(() => messages.self.credits)
    if (!(await p.evaluate(() => messages.self.docked))) await dock()
    const opening = await credits()
    await open()
    assert.equal((await enabled('buy')).quote.cost, 3500)
    if (gpu) await wait(() => document.querySelector('.pb-bed[data-mounted="1"] canvas'))
    await snapshot('press-market')
    await act('inspect')
    if (gpu) {
      await wait(() => document.querySelectorAll('[data-task=role]').length > 2)
      await point('.pb-bearings button:nth-child(2)')
      await act('solo')
      await wait(() => document.querySelector('.pb-bed[data-solo="1"]'))
      await act('reset')
    }
    await act('unfold')
    await p.waitForTimeout(650)
    await snapshot('press-view')
    await act('inspect')
    await submit('buy', (note) => assert.match(note, /3,500/))
    const d = await state('make', 77)
    assert.match(d.quote.blocked, /备料不足/)
    assert.equal(d.ledger.blueprints[0].runs || 0, 0)
    await wait((n) => messages.self.credits === n, opening - 3500)
    const input = p.locator('[data-pb=batch]')
    for (const text of ['', '0', '-1', '26', '1.5']) {
      await input.fill(text)
      assert.ok(await p.locator(ctl('sign')).isDisabled(), 'invalid batch ' + text)
    }
    await input.fill('2')
    await act('more')
    assert.equal(await input.inputValue(), '3')
    await act('less')
    await act('buyMissing')
    const bill = await enabled('make')
    assert.deepEqual(
      bill.quote.lines.map((row) => [row.need, row.local]),
      [
        [20, 20],
        [4, 4],
        [2, 2],
      ],
    )
    assert.equal(bill.quote.fee, 260)
    const before = await credits()
    await point(ctl('sign', 'make'))
    await p.locator('#checkAction .pb-invoice').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('#checkAction').waitFor({ state: 'hidden' })
    assert.equal(await credits(), before)
    await submit('make', async (note) => {
      assert.match(note, /2 件/)
      assert.match(note, /供应 20/)
      await snapshot('press-pay')
    })
    const after = await state('deliver')
    assert.deepEqual(after.ledger.jobs[0].inputs, bill.quote.lines)
    assert.equal(after.ledger.jobs[0].paid, bill.quote.cost)
    await wait((n) => messages.self.credits === n, before - bill.quote.cost)
    assert.ok(await p.locator(ctl('sign')).isDisabled(), 'no early delivery')
    await wait(() => messages.brief.production?.[0]?.item === 77)
    if (gpu) await wait(() => document.querySelector('.pb-bed[data-mounted="1"] canvas'))
    await snapshot('press-assembly')
    await close()
    await p.keyboard.press('u')
    await tab('jobs')
    await p.locator('.job').filter({ hasText: '导流' }).first().waitFor()
    assert.match(await p.locator('#content').innerText(), /1 \/ 3/)
    await close()
    await wait(() => document.querySelector('nav [data-page=industry]').dataset.badge === '1', null, 39500)
    await p.keyboard.press('u')
    await tab('jobs')
    await point('.job button')
    await state('deliver', 77)
    const text = await finish()
    assert.match(text, /2 件/)
    await wait(() => messages.brief.parts?.[77] === 2 && !messages.brief.production?.length)
    assert.match(text, new RegExp(bill.quote.cost.toLocaleString('en-US')))
    assert.equal(await credits(), before - bill.quote.cost)
    await snapshot('press-collect')
    await act('resale')
    await wait(() => messages.parts?.item === 77 && messages.parts.stock?.[77] === 2)
    assert.equal(await p.locator('#pm-count').inputValue(), '2')
    await p.locator('#pm-limit').fill('2750')
    await point('[data-do=pmOrder][data-mode=ask]')
    await p.locator('#checkAction:not([hidden])').waitFor()
    assert.match(await p.locator('#checkAction').innerText(), /5,500/)
    await point('#checkAction [data-do=yes]')
    await wait(
      () =>
        !messages.brief.parts?.[77] &&
        messages.parts?.open?.some(
          (o) => o.item === 77 && o.mine && o.units === 2 && o.price === 2750 && o.side === 'sell',
        ),
    )
    await snapshot('press-listed')
    if (touch) await point('[data-do=pmPane][data-key=details]')
    await point('[data-do=pmPress]')
    await state('make', 77)
    assert.equal((await desk()).ledger.blueprints.length, 1)
    console.log(
      'PASS new pilot bought original, checked real inventory, confirmed batch, claimed two units, re-listed, market back to original',
      { opening, paid: bill.quote.cost, touch, gpu },
    )
  },
  { gpu, touch },
)
