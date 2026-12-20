import assert from 'node:assert/strict'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'
const state = (a) => a.read(() => messages.self.defenseDeck?.hangar)
const open = async (a) => {
  await board(a)
  await fire(a, 'hangar')
  await a.wait(() => document.querySelector('.fw-console'))
  assert.equal(await a.p.locator('.fw-tube').count(), (await state(a)).limit[0])
}
const press = async (a, mode, zone = '.fw-console') => {
  const q = a.p.locator(zone + ' [data-bp="tube' + mode + '"]').first()
  await q.click({ timeout: 5400 })
}
const check = async (a, idx, k, val, timeout = 8100) =>
  a.wait(
    ([i, key, n]) => (messages.self.defenseDeck?.hangar?.tubes[i]?.[key] || 0) === n,
    [idx, k, val],
    timeout,
  )
async function screens(a, name) {
  for (const [width, height] of [
    [1600, 1000],
    [1366, 768],
    [984, 740],
    [840, 720],
    [696, 408],
    [390, 844],
    [320, 740],
  ]) {
    await a.p.setViewportSize({ width, height })
    await fit(a, name + width)
    const extra = await a.read(() =>
      Array.from(
        document.querySelectorAll(
          '.fw-console,.fw-joint,.fw-limit,.fw-queue,.fw-target,.fw-unit,.fw-way,.fw-line',
        ),
      )
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
    )
    assert.deepEqual(extra, [], name + width)
    if (name === 'flight') {
      const commands = a.p.locator('.fw-console')
      assert.equal(await commands.isVisible(), width > 960)
      if (width === 390) {
        const switcher = a.p.locator('[data-bp=wingControls]')
        assert.equal(await switcher.getAttribute('aria-expanded'), 'false')
        await switcher.click()
        assert(await commands.isVisible())
        assert.equal(await switcher.getAttribute('aria-expanded'), 'true')
        await switcher.click()
        assert(!(await commands.isVisible()))
        assert(await a.p.locator('.fw-tube').first().isVisible())
        assert(await a.p.locator('.bp-fire [data-bp=tubeRecall]').isVisible())
      }
    }
    if ([1366, 390].includes(width)) await shot(a, name + width)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
}
await scenario('wingCombat', async (a, b) => {
  await open(a)
  const first = await state(a)
  assert.equal(first.capacity, 400000)
  assert.equal(first.reserve[6721], 14)
  await shot(a, 'tube-bank')
  await screens(a, 'bank')
  await fire(a, 'fwLess')
  await press(a, 'Load')
  await check(a, 0, 'count', 5)
  await press(a, 'Load')
  await check(a, 0, 'count', 6)
  assert.equal((await state(a)).reserve[6721], 8)
  await press(a, 'Unload')
  await check(a, 0, 'count', 0)
  assert.equal((await state(a)).reserve[6721], 14)
  await press(a, 'Load')
  await check(a, 0, 'count', 6)
  await a.p.keyboard.press('F2')
  await a.click('[data-bp=fwCraft][data-id="6794"]')
  await press(a, 'Load')
  await check(a, 1, 'count', 3)
  await a.p.keyboard.press('F3')
  await a.click('[data-bp=fwCraft][data-id="6751"]')
  await press(a, 'Load')
  await check(a, 2, 'count', 12)
  await a.p.keyboard.press('F1')
  await press(a, 'All')
  await a.wait(() => messages.self.defenseDeck.hangar.tubes.filter((u) => u.live).length === 3)
  assert.equal((await state(a)).used, first.used)
  assert.ok(await a.p.locator('[data-bp=tubeEngage]').isDisabled())
  await a.p.locator('.bp-track [data-bp=lock]').click()
  await a.wait(() => messages.self.defenseDeck.contacts.some((e) => e.left > 0))
  await fire(a, 'fwLook')
  await shot(a, 'launch', 850)
  await screens(a, 'flight')
  await fire(a, 'fwPlot')
  await fire(a, 'fwTurn')
  await a.click('[data-bp=fwLeg][data-n="5"]')
  await a.click('[data-bp=fwRise][data-n="45"]')
  await shot(a, 'flyplot')
  await press(a, 'Move')
  await check(a, 0, 'mode', 'vector')
  await press(a, 'Hold')
  await check(a, 0, 'mode', 'hold')
  await press(a, 'Orbit')
  await check(a, 0, 'mode', 'circle')
  await a.wait(() => messages.self.defenseDeck.contacts.some((e) => e.left === 0), null, 32000)
  const before = await b.read(() => messages.self.shield)
  await press(a, 'Engage', '.bp-fire')
  await check(a, 0, 'mode', 'engage')
  await a.wait(() => document.querySelector('[data-bp=tubeSpecial]:enabled'), null, 24000)
  const u = (await state(a)).tubes[0]
  await press(a, 'Special')
  await a.wait(() => messages.self.defenseDeck.hangar.tubes[0].reload > 0)
  assert.equal((await state(a)).tubes[0].rounds || 0, u.rounds - 1)
  await b.wait((n) => messages.self.shield < n, before)
  await shot(a, 'fight', 580)
  await shot(b, 'onsite', 300)
  await press(a, 'Burst')
  await a.wait(() => messages.self.defenseDeck.hangar.tubes[0].drive > 0)
  await a.p.keyboard.press('x')
  await check(a, 0, 'mode', 'circle')
  await a.p.keyboard.press('r')
  await a.wait(
    () =>
      messages.self.defenseDeck.hangar.tubes[0].mode === 'recall' ||
      !messages.self.defenseDeck.hangar.tubes[0].live,
  )
  await press(a, 'RecallAll')
  await a.wait(() => !messages.self.defenseDeck.hangar.tubes.some((e) => e.live), null, 36000)
  await shot(a, 'rest')
  await release(a)
})
await scenario('wingDepot', async (a) => {
  await a.shortcut('stead', 'o')
  await a.wait(() => messages.workshop?.pages?.stead?.current?.admin)
  await a.hit('postTab', '城防机库')
  await a.p.waitForSelector('[data-key=wingDepot]')
  const rows = a.p.locator('[data-key=wingTypes] button')
  assert.equal(await rows.count(), 3)
  await a.input('transferCount', 6)
  await shot(a, 'depot')
  const q = await a.quote('yardWingIn')
  assert.equal(q.charge, 5400)
  assert.match(q.warning, /建筑管理/)
  await shot(a, 'sign')
  await a.sign('yardWingIn')
  const reserve = async () => (await a.peek()).pages.stead.settings.hangar?.reserve
  assert.equal((await reserve())[6721], 6)
  await a.set('公共储罐')
  await a.input('transferCount', 3)
  await a.click('[data-key=wingType6791]')
  await a.trade('yardWingIn')
  assert.equal((await reserve())[6791], 3)
  await a.click('[data-key=wingType6721]')
  await a.trade('yardWingOut')
  assert.equal((await reserve())[6721], 3)
  assert.equal((await a.peek()).pages.stead.locker[6721], 3)
  await a.set('全部')
  assert.equal(await rows.count(), 41)
  assert.equal(await a.p.locator('[data-key=wingType6713]').count(), 0)
  await shot(a, 'stores')
  await a.stable('wingstore')
})
await scenario('wingCivil', async (a) => {
  await open(a)
  await press(a, 'Load')
  await check(a, 0, 'count', 6)
  await press(a, 'Launch')
  await check(a, 0, 'mode', 'circle')
  await a.p.locator('.bp-track [data-bp=lock]').click()
  await a.wait(() => messages.self.defenseDeck.contacts.some((e) => e.left > 0))
  const time = await a.read(() => messages.self.defenseDeck.contacts.find((e) => e.left > 0).total)
  assert.equal(time, 170)
  await a.wait(
    () => messages.self.defenseDeck.contacts.some((e) => e.left === 0),
    null,
    time * 200 + 7000,
  )
  const c = a.p.locator('[data-bp=tubeEngage]')
  assert.ok(await c.isDisabled())
  assert.match(await c.getAttribute('title'), /保护|许可/)
  await shot(a, 'protected')
  await release(a)
})
await scenario('wingRelief', async (a, b) => {
  await b.wait(() => messages.self.defenseDeck?.post)
  await b.shortcut('stead', 'o')
  await b.wait(() => messages.workshop?.pages?.stead?.current)
  assert.equal(await b.read(() => messages.workshop.pages.stead.settings?.hangar), undefined)
  assert.equal(await b.cmd('postTab').filter({ hasText: '城防机库' }).count(), 0)
  await b.close()
  await open(b)
  await press(b, 'Load')
  await check(b, 0, 'count', 6)
  await press(b, 'Launch')
  await check(b, 0, 'mode', 'circle')
  await fire(b, 'fwLook')
  await shot(b, 'operator')
  await a.click('#services [data-act=gunPost]')
  await fire(a, 'relieve')
  await a.wait(() => messages.self.defenseDeck?.session)
  await b.wait(() => !messages.self.defenseDeck?.session && document.querySelector('#gunpost').hidden)
  assert.equal(await state(b), undefined)
  await a.p.keyboard.press('g')
  await a.wait(() => document.querySelector('.fw-console'))
  await a.wait(() => !messages.self.defenseDeck.hangar.tubes[0].live, null, 19000)
  assert.equal((await state(a)).tubes[0].count, 6)
  assert.equal((await state(a)).reserve[6721], 8)
  await shot(a, 'return')
  await release(a)
})
