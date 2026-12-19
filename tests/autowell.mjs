import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot),
      b = await charter(pilot, 1)
    for (const who of [a, b]) {
      await who.shortcut('stead', 'o')
      await who.wait(() => messages.workshop?.pages?.stead?.list?.some((x) => x.item === 5348))
      const { list, current } = (await who.peek()).pages.stead
      if (current?.item !== 5348) await who.pick('chooseYard', list.find((x) => x.item === 5348).id)
      await who.wait(() => messages.workshop?.pages?.stead?.current?.item === 5348)
      await who.hit('postTab', '自动月井')
      await who.wait(() => document.querySelector('.ct-autowell'))
    }
    const before = (await a.peek()).pages.stead
    assert.equal(before.well.turns, 2)
    assert.equal(before.well.gas, 3600)
    assert.equal(before.settings.fuel, 1590)
    assert.equal(before.well.cycles, 18)
    assert.equal(before.settings.pump, undefined)
    const who = (await b.peek()).pages.stead
    assert.ok(who.current.allowed && !who.current.admin)
    assert.deepEqual(who.well.bin, before.well.bin)
    assert.equal(who.settings.pump, undefined)
    assert.equal(who.settings.fuel, 0)
    assert.equal(who.well.gas, undefined)
    assert.equal(who.well.cycles, undefined)
    assert.equal(who.well.turns, undefined)
    for (const k of ['yardGas', 'yardStopWell', 'yardSetSalt', 'yardVent', 'yardFuel'])
      assert.equal(await b.qFor(k).count(), 0, k)
    await a.stable('automatic')
    await b.stable('shared')
    const id = +Object.keys(who.well.bin)[0]
    await b.input('well' + id, 9)
    await b.trade('yardSalt')
    assert.equal((await b.peek()).stock[id], 9)
    await a.hit('refresh')
    await a.wait(
      ([k, count]) => messages.workshop?.pages?.stead?.well?.bin?.[k] === count,
      [id, who.well.bin[id] - 9],
    )
    await a.trade('yardSetSalt', '停收')
    assert.equal((await a.peek()).pages.stead.well.select[id], 1)
    await a.trade('yardSetSalt', '恢复回收')
    await a.trade('yardGas')
    assert.equal((await a.peek()).pages.stead.well.gas, 3800)
    await a.trade('yardVent')
    assert.equal((await a.peek()).pages.stead.well.gas, 3600)
    await a.trade('yardStopWell')
    assert.ok(!(await a.peek()).pages.stead.current.warm)
    await a.stable('off')
    await a.trade('yardStartWell')
    assert.equal((await a.peek()).pages.stead.settings.fuel, 590)
    await a.input('wellBlocks', 2)
    await a.trade('yardDrain')
    await a.trade('yardFuel')
    assert.equal((await a.peek()).pages.stead.settings.fuel, 590)
    for (const [width, height] of [
      [390, 844],
      [320, 640],
      [800, 570],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('well' + width)
    }
    assert.deepEqual(errors, [])
    console.log('Automatic extraction, forecast, supplies, authorization, handoff PASS', who.well.bin)
  },
  await chartworld('autowell'),
)
