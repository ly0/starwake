import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const touch = process.env.SW_TOUCH === '1'
const gpu = process.env.SW_GPU === '1'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, dock, close } = await pilot(touch ? 390 : 1504, touch ? 844 : 928)
    p.on('pageerror', (e) => console.error(e.stack?.slice(0, 550)))
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const pane = (k) => (touch ? hit(`[data-do=pmPane][data-key=${k}]`) : undefined)
    const tab = (k) => hit(`.pm-tabs [data-do=pmTab][data-key=${k}]`)
    const step = (mode) => hit(`.pm-terminal [data-do=pmOrder][data-mode=${mode}]`)
    const confirm = () => hit('#checkAction [data-do=yes]')
    const back = () => hit('#window [data-do=back]')
    const read = () =>
      p.evaluate(() => [
        messages.self.credits,
        messages.brief.career.equipment.order,
        messages.brief.career.equipment.ships[0],
        messages.self.freight || 0,
      ])
    await dock()
    const before = await read()
    await p.keyboard.press('b')
    await hit('.paneTabs [data-tab=parts]')
    await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
    if (gpu) await wait(() => document.querySelector('.pm-art .fit-specimen[data-mounted] canvas'))
    await snapshot('market')
    await hit('[data-do=pmExplode]')
    await tab('compare')
    await p.waitForTimeout(470)
    await snapshot('family')
    assert.equal(await p.locator('button.pm-alt').count(), 7)
    await hit('.pm-alt[data-id="80"]')
    await wait(() => messages.parts?.item === 80)
    assert.match(await p.locator('.pm-skill').first().innerText(), /喷注调校 IV/)
    await tab('trial')
    await snapshot('effects')
    await hit('.pm-hero [data-do=pmSkill]')
    await p.locator('.sp-goal,.sp-forecast,.sp-desk,#sp-plans,.studyplan,.academy').first().waitFor()
    await wait(() => document.querySelector('#dialog').dataset.tab === 'plans')
    assert.match(await p.locator('#content').innerText(), /喷注调校/)
    await snapshot('plan')
    await back()
    await wait(() => document.querySelector('.pm-hero h2')?.textContent.includes('燃烧器 II'))
    await hit('.pm-body [data-do=pmFit]')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'outfit')
    await snapshot('simulation')
    assert(await p.locator('.ft-submit').isDisabled())
    await back()
    await tab('lp')
    await snapshot('loyalty')
    await hit('[data-do=pmCorp][data-corp="6"]')
    assert.equal(await p.locator('.pm-offer').count(), 2)
    await pane('trade')
    assert(await p.locator('.pm-terminal [data-mode=redeem]').isDisabled())
    await pane('catalog')
    await hit('[data-do=pmClear]')
    await p.locator('#pm-find').fill('加力燃烧器')
    await snapshot('catalog')
    await hit('.pm-part[data-id="80"]')
    await pane('details')
    await tab('data')
    await pane('trade')
    await wait(() => messages.parts?.item === 80)
    await step('buy')
    assert.match(await p.locator('#checkAction').innerText(), /8,700 CR/)
    await snapshot('confirm')
    await hit('#checkAction [data-do=no]')
    assert.deepEqual(await read(), before)
    await step('buy')
    await confirm()
    await wait(
      (credits) =>
        messages.brief.parts?.[80] === 1 &&
        messages.parts.stock[80] === 1 &&
        messages.self.credits === credits,
      before[0] - 8700,
    )
    assert.deepEqual(await read(), [before[0] - 8700, before[1] + 1, before[2], before[3]])
    await step('pack')
    await confirm()
    await wait(
      () =>
        messages.brief.career.equipment.cargo?.[80] === 1 &&
        messages.parts.stock[80] === 0 &&
        messages.self.freight === 5,
    )
    await snapshot('packed')
    assert.equal((await read())[3], before[3] + 5)
    await step('unpack')
    await confirm()
    await wait(
      () =>
        messages.brief.parts?.[80] === 1 &&
        messages.parts.stock[80] === 1 &&
        messages.parts.order === messages.brief.career.equipment.order,
    )
    await pane('details')
    await tab('assets')
    await snapshot('hangar')
    await tab('history')
    await snapshot('receipt')
    await pane('trade')
    await step('sell')
    await confirm()
    await wait(
      (credits) =>
        messages.self.credits === credits &&
        messages.parts.stock[80] === 0 &&
        messages.brief.career.equipment.order === messages.parts.order,
      before[0] - 8700 + 3915,
    )
    assert.equal((await read())[0], before[0] - 8700 + 3915)
    await close()
    await p.keyboard.press('Alt+f')
    if (touch) await hit('.ft-mobile [data-name=browser]')
    await hit('.ft-products [data-do=ftAdd][data-id="17"]')
    await hit('[data-do=ftCart]')
    await wait(() => document.querySelector('.pm-cartfoot'))
    await snapshot('cart')
    await hit('.pm-cartfoot [data-mode=bulk]')
    await confirm()
    await wait(() => messages.parts.stock[17] === 1 && messages.brief.parts?.[17] === 1)
    await hit('[data-do=pmBack]')
    await wait(() => document.querySelector('.ft-total b')?.textContent === '0 CR')
    await snapshot('local')
    await hit('[data-do=ftApply]')
    await confirm()
    const final = starter({ catalog })
    final.slots[17] = 17
    await wait((code) => messages.brief.career.equipment.ships[0] === code, pack(final))
    assert.equal((await read())[0], before[0] - 8700 + 3915 - 3600)
    assert.deepEqual(errors, [])
    console.log(
      'PASS component catalogue, skill route, trial, buying without skills, transfer, resale, bulk and physical installation',
      { touch, gpu },
    )
  },
  { touch, gpu },
)
