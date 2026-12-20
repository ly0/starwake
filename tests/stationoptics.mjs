import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { board, scenario, shot, fire, release, fit } from './watchbench.mjs'

await scenario('opticsRange', async (a, b) => {
  await board(a)
  const pick = async (n) => a.p.locator('[data-bp=rack]').nth(n).click()
  const text = () => a.p.locator('.bp-left').innerText()
  const rig = () => a.p.locator('[data-optic]')
  const spec = await a.read(() => messages.self.defenseDeck.spec)
  assert.deepEqual(spec.optics.items, [5469, 5470, 5485])
  assert.equal(spec.optics.boost.missileSpeedPct, 42)
  assert.equal(spec.distance, 490000)
  assert.equal(spec.resolution, 107)
  await fire(a, 'optics')
  await a.p.waitForSelector('[data-optic="5469"]')
  assert.equal(await rig().count(), 3)
  assert.match(await text(), /\+42%/)
  assert.match(await text(), /−30%|-30%/)
  await shot(a, 'plates')
  for (const [width, height] of [
    [1600, 1000],
    [1366, 768],
    [991, 680],
    [960, 742],
    [838, 700],
    [684, 397],
    [390, 844],
  ]) {
    await a.p.setViewportSize({ width, height })
    await fit(a, 'calibration' + width)
    assert.ok(await a.p.locator('.optic-console').isVisible())
    const issues = await a.read(() =>
      Array.from(
        document.querySelectorAll(
          '.optic-console,.optic-board,.optic-board header,.optic-console dl,.optic-totals',
        ),
      )
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
    )
    assert.deepEqual(issues, [])
    if (width === 390 || width === 1366) await shot(a, 'plates' + width)
  }
  await a.p.setViewportSize({ width: 1600, height: 1000 })
  await a.p.keyboard.press('Escape')
  assert.equal(await rig().count(), 0)
  await fire(a, 'lock')
  await a.wait(() => messages.self.defenseDeck.contacts.some((e) => e.left === 0), null, 29000)
  await pick(0)
  await a.wait(() => document.querySelector('.bp-left')?.innerText.includes('14,910'))
  assert.match(await text(), /142 m\/s/)
  await shot(a, 'flight')
  await fire(a, 'once')
  await a.wait(() =>
    messages.scene.hazards?.some((e) => e.weapon === 8325 && e.shape === 'batteryMissile'),
  )
  await pick(1)
  assert.match(await text(), /4,260 m\/s/)
  assert.match(await text(), /70 m/)
  await shot(a, 'radius')
  await pick(3)
  assert.match(await text(), /170.4 km/)
  assert.match(await text(), /522 GJ/)
  await shot(a, 'drain')
  await fire(a, 'once')
  await pick(4)
  assert.match(await text(), /127.8 km/)
  assert.match(await text(), /255.6 km/)
  assert.match(await text(), /279 GJ/)
  await fire(a, 'once')
  await b.wait(() => messages.self.waves?.in?.some((e) => e.effect === 'dampen'))
  await shot(a, 'pulse')
  await shot(b, 'incoming')
  await pick(6)
  assert.match(await text(), /3,060 GJ/)
  await release(a)
})
await scenario('opticsDock', async (a) => {
  await a.shortcut('stead', 'o')
  await a.wait(() => messages.workshop?.pages?.stead?.current?.admin)
  await a.hit('postTab', '装配')
  await a.hit('postSlot', '改装')
  const pick = async (id) => {
    await a.pick('part:select', id)
    await a.p.waitForSelector('.optic-preview')
  }
  const first = async () => a.p.locator('.ct-window .optic-preview').innerText()
  await pick(5469)
  assert.match(await first(), /0 → 150 \/ 400/)
  assert.match(await first(), /42%/)
  await a.stable('preview')
  const q = await a.quote('yardFit', '装配')
  assert.ok(q.warning?.includes('拆除即损毁'))
  await a.sign('yardFit')
  await pick(5486)
  assert.ok(await a.qFor('yardFit').first().isDisabled())
  await a.stable('duplicate')
  await pick(5470)
  await a.trade('yardFit', '装配')
  await pick(5468)
  assert.match(await first(), /450 \/ 400/)
  assert.ok(await a.qFor('yardFit').first().isDisabled())
  await a.stable('budget')
  await pick(5485)
  await a.trade('yardFit', '装配')
  await a.wait(
    () =>
      messages.workshop?.pages.stead.stats?.calibration === 400 &&
      document.querySelectorAll('.optic-mounted .optic-board').length === 3,
  )
  await a.stable('fitted')
  for (const [width, height] of [
    [1366, 768],
    [1080, 720],
    [968, 690],
  ]) {
    await a.p.setViewportSize({ width, height })
    await a.p.waitForTimeout(230)
    await a.stable('fitted' + width)
  }
})
if (!process.env.SW_WALL_CASE || process.env.SW_WALL_CASE === 'market')
  await game(
    async (pilot, errors) => {
      const a = await charter(pilot, 0, 1560, 978)
      await a.shortcut('market', 'r')
      await a.input('match', '驻防改装')
      await a.wait(() => document.querySelector('.ct-lot[data-id="5470"]'))
      assert.equal(await a.p.locator('.ct-lot').count(), 34)
      for (const [n, hint] of [
        [5455, '导弹爆炸速度'],
        [5463, '中和最佳射程'],
        [5469, '炸弹爆炸半径'],
        [5470, '电子战耗电'],
        [5484, '点防御'],
        [5472, '锁定通道'],
      ]) {
        await a.click('.ct-lot[data-id="' + n + '"]')
        await a.wait((i) => messages.workshop.item === i, n)
        await a.set('属性')
        const content = await a.p.locator('#content').innerText()
        assert.ok(content.includes(hint), content.slice(-900))
        assert.doesNotMatch(
          content,
          /NaN|undefined|SpeedPct|drainCost|signalReach|drainFall|RadiusPct|Extra|lockReach|bombSpeed|D0\d I/,
        )
        await shot(a, 'market' + n, n === 5470 ? 2100 : 850)
      }
      await a.set('买卖')
      await a.wait(() => document.querySelector('.ct-orders'))
      await a.input('units', 1)
      await a.trade('dealer')
      await a.wait(() => messages.workshop.stock?.[5472] === 1)
      assert.deepEqual(errors, [])
      console.log('PASS all rig lines, six instrument panels and purchase')
    },
    { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true, Credits: 1000000000 }] },
  )
