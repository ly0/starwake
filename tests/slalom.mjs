import { game } from './harness.mjs'
import { leg } from '../web/astrometry.js'
import assert from 'node:assert/strict'

await game(
  async (pilot) => {
    const { p, wait, action, snapshot, click, close } = await pilot(1680, 947, 0)
    const shot = async (tag) => {
      await p.mouse.move(15, 83)
      await p.waitForTimeout(300)
      await snapshot('slalom-' + tag)
    }
    p.on('pageerror', (e) => console.error(e.message))
    const desk = () => p.keyboard.press('Alt+y')
    const enter = () => click('[data-do="regSelect"][data-cup="2"]')
    await desk()
    await enter()
    await action('regJoin')
    await wait(() => messages.brief.trial?.stage === 'waiting')
    assert.equal(await p.locator('.terminal-km').inputValue(), '3')
    await shot('start')
    await close()
    await wait(() => document.querySelector('#raceReadout [data-act=runNext]'))
    await shot('ready')
    const legs = [18, 34, 35, 0]
    const durations=legs.map((way,i)=>Math.round(5*leg(0,legs[i-1]??0,way).time))
    for (const [i, way] of legs.entries()) {
      await click('#raceReadout [data-act=runNext]')
      await wait(() => messages.self.action === 'cross')
      if (i > 0 && i < 3) await shot('cross-' + i)
      await wait(
        ([i, way]) =>
          (messages.scene.sector.orbit || 0) === way && messages.brief.trial?.count === i + 1,
        [i, way],
        200*durations[i]+5000,
      )
      await shot('arrive-' + i)
      console.log(i, way, await p.evaluate(() => messages.brief.trial.split))
      assert.equal(await p.evaluate(() => messages.self.docked || false), false)
    }
    const r = await p.evaluate(() => messages.brief.trial)
    assert.equal(r.stage, 'finished')
    const flight=durations.reduce((a,b)=>a+b,0)
    assert.equal(flight,435)
    assert.ok(r.ticks>=flight && r.ticks<flight+30)
    for (const [i,time] of durations.entries()){
      const elapsed=r.split[i]-(r.split[i-1]||0)
      assert.ok(elapsed>=time && elapsed<=time+10)
    }
    assert.equal(r.folds, 4)
    assert.equal(r.jumps, 0)
    assert.ok(r.earned >= 4800)
    assert.equal(r.split[0], durations[0])
    await desk()
    await wait(() => !!document.querySelector('.ranking.self'))
    await shot('results')
    await action('regJoin')
    await wait(() => messages.brief.trial?.stage === 'waiting')
    await close()
    await click('#raceReadout [data-act=runNext]')
    await wait(() => messages.self.action === 'cross')
    await p.reload()
    await wait(() => messages.self && messages.brief?.career?.times?.[2])
    assert.equal(await p.evaluate(() => !!messages.brief.trial), false)
    assert.equal(await p.evaluate(() => messages.brief.career.times[2].ticks), r.ticks)
    await desk()
    await enter()
    await p.waitForTimeout(550)
    await shot('resume')
    console.log(
      'PASS moon refinery, two gates and home by readout controls, disconnect preserves PB only',
    )
  },
  { states: [{}] },
)
