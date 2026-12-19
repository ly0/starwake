// A normal bridge and an independent observer on an isolated loopback world.
// Mine for one blueprint, restock exactly, manufacture, collect, sell and rejoin.
import { entryPair } from './fieldseat.mjs'
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { productionTrace } from '../web/oreplan.js'

await game(
  async (pilot, errors, companion) => {
    const { p, wait, click, action, open, close, snapshot } = await pilot(1550, 900, 0)
    const watch = await companion(1)
    const initial = await p.evaluate(() => ({ id: messages.self.id, cash: messages.self.credits }))
    const cuts = new Map(),
      snapshots = []
    const ore = '#assay'
    const choice = (s) => click(ore + ' ' + s)
    await p.evaluate(() => {
      window.testOnSnapshot = (q) => {
        const owner = q.owner || (q.type === 'self' ? q : null)
        if (owner?.mining?.result === 'quota' && !window.finished)
          window.finished = { energy: owner.energy, held: owner.mining.held }
      }
    })
    await click('#rows [data-select=o14-a3]')
    await p.keyboard.press('Shift+m')
    await wait(() => !document.querySelector('#assay').hidden)
    const rock = await p.getAttribute(ore, 'data-target')
    const before = watch.scene.entities.find((e) => e.id === rock).hp
    watch.onSnapshot = (q) => {
      if (q.type !== 'scene') return
      const ship = q.entities.find((e) => e.id === initial.id)
      const vein = q.entities.find((e) => e.id === rock)
      const cut = q.cuts?.find((c) => c.ship === initial.id)
      if (cut && !cuts.has(cut.at)) cuts.set(cut.at, { cut, stock: vein.hp, frame: q.frame })
      snapshots.push({
        frame: q.frame,
        cut,
        action: ship?.action,
        private: !!(ship?.mining || q.owner?.mining),
        stock: vein?.hp,
      })
    }
    await choice('[data-amount=amount]')
    await p.fill('#ore-goal', '900')
    assert.ok(await p.isDisabled(ore + ' [data-ore=start]'))
    await choice('[data-ore=max]')
    assert.equal(await p.inputValue('#ore-goal'), '120')
    await choice('[data-amount=recipe]')
    await p.fill('#ore-count', '26')
    assert.ok(await p.isDisabled(ore + ' [data-ore=start]'))
    await p.fill('#ore-count', '3')
    assert.equal(await p.textContent(ore + ' [data-ore=start]'), '采集 60 份')
    await snapshot('order')
    await choice('[data-ore=start]')
    await wait(() => messages.self.action === 'mine' && messages.self.mining?.goal === 60)
    const run = await p.evaluate(() => messages.self.mining.run)
    await p.keyboard.press('F2')
    await click('#banner [data-act=miningPower]')
    await wait(() => messages.self.mining?.high)
    await choice('[data-ore=power]')
    await wait(() => !messages.self.mining?.high)
    await click('#banner [data-act=miningPower]')
    await wait(() => messages.self.mining?.high)
    assert.deepEqual(await p.evaluate(() => [messages.self.mining.run, messages.self.mining.goal]), [run, 60])
    await wait(() => messages.self.sensors?.extracting, null, 39000)
    const { live, energy } = await p.evaluate(() => ({
      live: messages.self.mining,
      energy: messages.self.energy,
    }))
    assert.ok(live.taken >= 7 && live.taken < 60)
    assert.equal(live.cost, 12)
    const forecast = productionTrace(live, 60 - live.taken, energy)
    await wait(
      (n) => document.querySelector('.assay-readout').textContent.includes('电容 ' + n),
      forecast.energy,
    )
    await snapshot('two-beams')
    await wait(() => messages.self.mining?.result === 'quota', null, 19000)
    const result = await p.evaluate(() => ({
      job: messages.self.mining,
      action: messages.self.action,
      cargo: messages.self.cargo,
      energy: messages.self.energy,
    }))
    assert.equal(result.action, 'idle')
    assert.equal(result.job.taken, 60)
    assert.equal(result.job.last, 4)
    assert.equal(result.job.cost, 3)
    assert.equal(result.cargo, 60)
    assert.equal(forecast.energy, 41)
    assert.deepEqual(await p.evaluate(() => window.finished), { energy: forecast.energy, held: 60 })
    await snapshot('finished')
    await click('#banner [data-act=dock]')
    await wait(() => messages.self.docked && !!document.querySelector('[data-act=oreBlueprint]'), null, 39000)
    assert.ok(snapshots.some((q) => q.action === 'approach' && q.stock === before && !q.cut))
    assert.equal(
      snapshots.some((q) => q.private),
      false,
    )
    const records = [...cuts.values()]
    assert.equal(records.length, 9)
    let stock = before
    for (const [i, { cut, stock: observed, frame }] of records.entries()) {
      assert.equal(cut.rock, rock)
      assert.ok(frame >= cut.at && frame < cut.at + 5)
      assert.equal(!!cut.high, i < 8)
      assert.ok(Object.keys(cut).every((k) => ['ship', 'rock', 'high', 'at'].includes(k)))
      if (i) assert.equal(cut.at - records[i - 1].cut.at, 5)
      stock -= i === 8 ? 4 : 7
      assert.equal(observed, stock)
    }
    assert.equal(stock, before - 60)
    assert.equal(snapshots.at(-1).cut, undefined)
    assert.match(await p.textContent('[data-act=oreBlueprint]'), /原料已齐/)
    await p.reload()
    await wait(() => messages.self?.docked && !!document.querySelector('[data-act=oreBlueprint]'))
    await click('[data-act=oreBlueprint]')
    assert.equal(JSON.parse(await p.getAttribute('#content [data-do=produce]', 'data-packet')).value, 3)
    await snapshot('batches')
    await action('produce')
    await wait(
      () => messages.brief.career.jobs?.length === 1 && !document.querySelector('[data-act=oreBlueprint]'),
    )
    const job = await p.evaluate(() => messages.brief.career.jobs[0])
    assert.equal(job.count, 3)
    assert.equal(await p.evaluate(() => messages.self.cargo), 0)
    assert.equal(await p.evaluate(() => messages.self.credits), initial.cash - 840)
    await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 48000)
    await action('collect')
    await wait(() => messages.brief.career.items[6] === 15)
    await close()
    await open('market')
    await p.locator('.broker .shelf-item').nth(6).click()
    await p.fill('#quantity', '15')
    await snapshot('glass')
    await action('sell')
    await wait(() => messages.brief.career.items[6] === 0 && !messages.self.freight)
    const paid = await p.evaluate(() => messages.self.credits)
    assert.ok(paid > initial.cash - 840)
    await close()
    await p.reload()
    await wait(
      (n) => messages.self?.docked && messages.self.credits === n && messages.brief?.career.items[6] === 0,
      paid,
    )
    assert.equal(await p.locator('[data-act=oreBlueprint]').count(), 0)
    assert.equal(await p.evaluate(() => messages.self.id), initial.id)
    assert.deepEqual(errors, [])
    console.log(
      'PASS ordinary pilot, timed approach, observer public cuts, forecast, recipe restored, three batches, produce, collect, sell & rejoin',
      { before, stock, cuts: records.length, predicted: forecast.energy, initial: initial.cash, paid },
    )
  },
  { states: entryPair() },
)
