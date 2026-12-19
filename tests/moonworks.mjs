import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    await a.wait(
      () => messages.self?.selene?.ray && document.querySelector('#deep-card [data-act=portVisit]'),
    )
    await a.p.waitForTimeout(1600)
    await a.snapshot('lift')
    const m = await a.read(() => messages.self.selene)
    console.log('Moon', m)
    assert.equal(m.units, 442368)
    const open = async (who) => {
      await who.click('#deep-card [data-act=portVisit]')
      await who.arrive('stead')
      await who.wait(() => messages.workshop?.pages.stead?.current?.item === 5344)
      await who.hit('postTab', '卫星采集')
      await who.wait(() => document.querySelector('.ct-moonworks'))
    }
    await open(a)
    await a.stable('release')
    await a.hit('pilot', '牵引全景')
    await a.wait(() => !document.querySelector('#dialog[open]'))
    await a.p.waitForTimeout(1650)
    await a.snapshot('follow')
    if (process.env.SW_WALK === 'light') {
      assert.deepEqual(errors, [])
      return
    }
    await open(a)
    const before = (await a.peek()).pages.stead
    assert.equal(before.moon.surveys.length, 2)
    assert.equal(before.moon.rig.life, 345600)
    await a.trade('yardCut')
    await a.wait(() => messages.self?.selene?.open > 0)
    await a.stable('broken')
    const b = await charter(pilot, 1)
    await b.wait(() => messages.self?.selene?.open > 0)
    await open(b)
    const other = (await b.peek()).pages.stead
    assert.equal(other.moon.surveys, undefined)
    assert.ok(other.moon.belt.beds.length)
    assert.equal(await b.qFor('yardCut').count(), 0)
    assert.equal(await b.qFor('yardMine').count(), 0)
    await b.stable('public')
    await b.close()
    await a.input('moonHours', 3)
    await a.input('moonMinutes', 10)
    const quote = await a.quote('yardMine')
    assert.equal(quote.wait, 6 * 86400 + 3 * 3600 + 600)
    await a.sign('yardMine')
    await a.wait(() => messages.self?.selene?.due && messages.self?.selene?.open)
    await a.stable('again')
    await a.trade('yardAbandon')
    for (const [width, height] of [
      [390, 844],
      [320, 640],
      [800, 570],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('works' + width)
    }
    await a.hit('lunaTouch', '测矿仪')
    await a.wait(() => document.querySelector('#assay:not([hidden]) .assay-chance:not([hidden])'))
    await a.click('[data-amount=amount]')
    await a.click('#assay [data-ore=max]')
    const reading = await a.read(() => messages.self.selene)
    assert.equal(+(await a.p.locator('#ore-goal').inputValue()), reading.room)
    await a.p.locator('#ore-goal').fill('2')
    await a.snapshot('ore')
    await a.click('#assay [data-ore=start]')
    await a.wait(() => messages.self?.mining?.lunar >= 7195)
    await a.wait(() => messages.self?.selene?.ore?.some((x) => x[1] === 2), null, 110000)
    await a.snapshot('amount')
    await a.p.keyboard.press('Shift+m')
    await a.p.waitForTimeout(500)
    await a.snapshot('harvested')
    await open(a)
    await a.wait(() => messages.workshop?.pages?.stead?.moon?.logs?.length === 1)
    const after = (await a.peek()).pages.stead.moon
    assert.equal(after.logs[0].units, 2)
    assert.equal(after.belt.beds[0].left, after.belt.beds[0].total - 2)
    await a.stable('tally')
    await open(b)
    assert.equal((await b.peek()).pages.stead.moon.logs, undefined)
    assert.deepEqual(errors, [])
    console.log('Lunar pulse, fragmentation, guest access, quota, ledger PASS')
  },
  await chartworld('moonworks'),
)
