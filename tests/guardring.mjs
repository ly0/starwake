import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'

const rack = (a, index) => a.p.locator('[data-bp=rack]').nth(index).click()
const agree = async (a) => {
  await a.wait(() => document.querySelector('#gun-relief[open] [data-bp=authorize]'))
  await a.click('#gun-relief [data-bp=authorize]')
}
await scenario('flakHalf', async (a, b) => {
  await board(a)
  await a.wait(
    () =>
      document.querySelector('#world').dataset.bombs === 'perimeter' &&
      messages.self.defenseDeck.racks[0].exposed > 0,
  )
  await a.p.locator('.bp-list button').filter({ hasText: '聆潮' }).click()
  assert.ok(
    await a.read(
      () =>
        messages.self.defenseDeck.spec.energy > 165600 && messages.self.defenseDeck.spec.energy < 200000,
    ),
  )
  const prior = await b.read(() => messages.self.shield + messages.self.hull)
  await fit(a, 'ring')
  await shot(a, 'ring', 1200)
  await a.p.keyboard.press('F1')
  await a.wait(() => document.querySelector('#gun-relief[open] [data-bp=authorize]'))
  await shot(a, 'warn')
  await a.p.keyboard.press('Escape')
  await a.wait(() => !document.querySelector('#gun-relief').open)
  assert.equal(await a.read(() => messages.self.defenseDeck.racks[0].clip.units), 1000)
  await fire(a, 'repeat')
  await agree(a)
  await a.wait(
    () =>
      messages.self.defenseDeck.racks[0].clip.units === 800 &&
      document.querySelector('#world').dataset.bombs === 'flak',
  )
  await shot(a, 'burst', 125)
  await b.wait((prev) => messages.self.shield + messages.self.hull < prev, prior)
  await fire(a, 'halt')
  await a.wait(() => !messages.self.defenseDeck.racks[0].target)
  await shot(a, 'spent')
  await rack(a, 1)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((c) => c.left === 0), null, 48000)
  await shot(a, 'neutral', 500)
  const before = await b.read(() => messages.self.energy)
  await fire(a, 'once')
  await a.wait(() => messages.self.defenseDeck.racks[1].next > 0)
  await b.wait((v) => messages.self.energy < v, before)
  await Promise.all([shot(a, 'drain'), shot(b, 'low')])
  await rack(a, 2)
  await a.p.keyboard.press('Shift+F3')
  await a.wait(() => messages.self.defenseDeck.racks[2].target)
  await a.p.keyboard.press('x')
  await a.wait(() => !messages.self.defenseDeck.racks.some((r) => r.target))
  await rack(a, 0)
  await shot(a, 'cool')
  await release(a)
  await board(a)
  await a.wait(() => messages.self.defenseDeck.racks[0].clip.units === 800)
  assert.equal(
    await a.read(() => messages.self.defenseDeck.contacts.filter((c) => c.left >= 0).length),
    0,
  )
  assert.equal(await b.read(() => messages.self.defenseDeck?.stock), undefined)
  await release(a)
})
await scenario('flakStore', async (a) => {
  await board(a)
  await shot(a, 'empty')
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await fire(a, 'load')
  await a.wait(() => messages.self.defenseDeck.racks[0].loading > 0)
  assert.equal(await a.read(() => messages.self.defenseDeck.stock[8332]), 1300)
  assert.ok(await a.p.locator('[data-bp=unload]').isDisabled())
  await shot(a, 'loading')
  for (const [width, height] of [
    [1366, 768],
    [986, 740],
    [832, 700],
    [390, 844],
    [684, 397],
  ]) {
    await a.p.setViewportSize({ width, height })
    if (width === 832) await fire(a, 'mag')
    await shot(a, 'ring' + width)
    await fit(a, 'ring' + width)
    await rack(a, 1)
    await fit(a, 'neutral' + width)
    await rack(a, 0)
  }
  await release(a)
})
await scenario('flakSafe', async (a) => {
  await board(a)
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  assert.ok(await a.p.locator('[data-bp=load]').isDisabled())
  await a.wait(() => document.querySelector('.bp-clip').textContent.includes('高安'))
  await shot(a, 'secure')
  await release(a)
})
await scenario('flakDry', async (a) => {
  await board(a)
  await a.wait(() => document.querySelector('.bp-bank.bad'))
  assert.ok(await a.p.locator('[data-bp=once]').isDisabled())
  await shot(a, 'dry')
  await release(a)
})

if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market') {
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1500, 940)
      await a.shortcut('market', 'r')
      await a.input('match', '近防工程')
      await a.wait(() => document.querySelector('.ct-lot[data-id="8332"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 16)
      await a.click('.ct-lot[data-id="8332"]')
      await a.wait(() => messages.workshop.item === 8332 && !!document.querySelector('.ct-orders'))
      await a.input('units', 600)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[8332] === 600)
      for (const [id, sample] of [
        [8332, '200 发'],
        [5385, '自外缘延伸'],
        [5377, '15,000 m'],
        [5381, '-12%'],
        [5374, '62,500 GJ'],
      ]) {
        if (id !== 8332) await a.click('.ct-lot[data-id="' + id + '"]')
        await a.wait((n) => messages.workshop.item === n, id)
        await a.set('属性')
        const label = await a.p.locator('#content').innerText()
        assert.ok(label.includes(sample), label.slice(-1050))
        assert.doesNotMatch(label, /NaN|undefined/)
        await shot(a, 'store' + id, id === 8332 ? 2600 : 900)
      }
      assert.deepEqual(errors, [])
      console.log('PASS engineering catalog, cross-links, charge purchase')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000000 }] },
  )
}
