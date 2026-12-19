// A full ship swaps its old cargo for a two-input recipe. Transferring
// ingredients, starting production and accepting the result are separate.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const touch = process.argv.includes('--touch')
const state = { Docked: true, Cargo: 30, Career: { items: [0, 78, 12, ...Array(15).fill(0)] } }
await game(
  async (pilot, errors) => {
    const { p, open, click, action, close, snapshot, wait } = await pilot(
      touch ? 390 : 1520,
      touch ? 844 : 912,
      0,
    )
    const use = (sel) => (touch ? p.locator(sel).tap() : click(sel))
    const enter = (page) => (touch ? use('nav [data-page=' + page + ']') : open(page))
    const photo = (name) => snapshot('prep-' + (touch ? 'touch-' : '') + name)
    const modal = '#holdConfirm'
    const see = () => p.locator(modal + '[open]').waitFor({ state: 'visible' })
    const apply = () => use(modal + ' [type=submit]')
    const cancel = () => use(modal + ' footer [data-cancel]')
    await enter('cargo')
    await wait(() => messages.stores?.used === 120)
    await use('[data-store=multi]')
    for (const id of [0, 2]) await use('.hold-stack[data-item="' + id + '"]')
    await use('[data-store=move]')
    await see()
    await apply()
    await wait(() => messages.stores.used === 78 && messages.brief.career.items[2] === 0)
    await close()
    await enter('market')
    await p.locator('.broker .shelf-item').nth(1).click()
    await p.fill('#quantity', '42')
    await action('buy')
    await wait(() => messages.brief.career.items[1] === 120 && messages.self.freight === 120)
    const cash = await p.evaluate(() => messages.self.credits)
    await close()
    if (touch) {
      await use('#services [data-page=industry]')
    } else await enter('industry')
    await p.locator('#content .shelf-item').nth(6).click()
    await p.fill('#batch', '3')
    await action('loadRecipe')
    await see()
    assert.match(await p.innerText(modal), /原料不足/)
    assert.ok(await p.locator(modal + ' [type=submit]').isDisabled())
    await photo('missing')
    await cancel()
    await p.fill('#batch', '2')
    await action('loadRecipe')
    await see()
    assert.match(await p.innerText(modal), /还需 42 m³/)
    assert.ok(await p.locator(modal + ' [type=submit]').isDisabled())
    await use('#returnSurplus')
    assert.equal(await p.locator('.hold-lines>div').count(), 4)
    assert.ok(await p.locator(modal + ' [type=submit]').isEnabled())
    await photo('swap')
    await cancel()
    assert.equal(await p.evaluate(() => messages.stores.used), 120)
    await action('loadRecipe')
    await see()
    assert.ok(!(await p.isChecked('#returnSurplus')))
    await use('#returnSurplus')
    await apply()
    await wait(
      () =>
        messages.stores?.used === 42 &&
        messages.stores.vault[1] === 120 &&
        messages.self.cargo === 30 &&
        messages.brief.career.items[2] === 12 &&
        !document.querySelector('[data-do=produce]').disabled,
    )
    assert.equal(await p.evaluate(() => messages.self.credits), cash)
    assert.equal(await p.inputValue('#batch'), '2')
    assert.equal(await p.evaluate(() => messages.brief.career.jobs?.length || 0), 0)
    if (!touch) {
      await p.keyboard.press('Alt+Shift+c')
      await p.locator('#holdWindow[open]').waitFor()
    }
    await photo('ready')
    await action('produce')
    await wait(() => messages.brief.career.jobs?.[0]?.recipe === 6)
    assert.equal(await p.evaluate(() => messages.self.credits), cash - 560)
    assert.equal(await p.evaluate(() => messages.brief.career.jobs[0].count), 2)
    await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 38000)
    await action('collect')
    await wait(() => messages.brief.career.items[14] === 12)
    await close()
    await enter('cargo')
    await wait(() => messages.stores?.ship[14] === 12 && messages.stores.vault[1] === 120)
    await photo('complete')
    const result = await p.evaluate(() => ({ a: messages.stores.ship, b: messages.stores.vault }))
    assert.deepEqual(
      result.a,
      Array.from({ length: 18 }, (_, i) => (i === 14 ? 12 : 0)),
    )
    assert.deepEqual(
      result.b,
      Array.from({ length: 18 }, (_, i) => (i === 1 ? 120 : 0)),
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      touch ? 'touch' : 'desktop',
      'shortage, no silent unload, cancel, full ship swap, no implicit charge, two batches, fee, 12 cells collected, 120 titanium stored',
    )
  },
  { touch, states: [state], gpu: !process.argv.includes('--flat') },
)
