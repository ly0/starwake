import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const a = await charter(pilot),
      { p, click, shortcut, stable, wait, trade, peek, hit, arrive, pick, close, set } = a
    await shortcut('course', 'k')
    await click('.ct-lesson[data-course="25"]')
    await wait(() => messages.workshop?.request.course === 25)
    await trade('dealer')
    await trade('inject')
    await trade('award')
    await close()
    await shortcut('wing', 'a')
    await stable('empty')
    await hit('jump', '巡弋无人机')
    await arrive('market')
    await wait(() => messages.workshop?.item === 6606)
    await a.input('units', 2)
    await trade('dealer')
    await hit('jump', '无人机舱')
    await arrive('wing')
    await a.input('airCount', 2)
    await pick('newWing', 2)
    const q = (await trade('bayIn')).pages.wing
    assert.equal(q.crew.length, 2)
    assert.equal(q.crew[0].wing, 2)
    assert.equal(q.load.room, 10)
    await stable('full')
    await pick('group2', 1)
    const m = await trade('bayGroup')
    assert.equal(m.pages.wing.crew[1].wing, 1)
    for (const width of [850, 375, 320, 1440]) {
      await p.setViewportSize({ width, height: 857 })
      await stable('bay' + width)
    }
    await hit('castoff')
    await wait(() => messages.self && !messages.self.docked)
    if (!(await a.cmd('wing').count())) await shortcut('wing', 'a')
    await wait(() => messages.workshop?.docked === false)
    await hit('wing', /^放飞/)
    await wait(() => messages.wingStatus?.load.air === 1)
    await wait(
      () =>
        document.querySelector('.ct-sorties button small.ct-good') &&
        document.querySelector('.ct-wing [data-cmd="pilot"]'),
    )
    await stable('active')
    await hit('pilot', '跟随镜头')
    await wait(() => document.querySelector('canvas[data-casting="6606"]'))
    await p.waitForTimeout(1150)
    await a.snapshot('fly')
    await shortcut('wing', 'a')
    await hit('wing', /^待命/)
    await wait(() => messages.wingStatus?.crew?.some((u) => u.order === 'hold'))
    await hit('wing', /^环绕/)
    await wait(() => messages.wingStatus?.crew?.some((u) => u.order === 'circle'))
    await hit('wing', '全体召回')
    await wait(() => messages.wingStatus?.load.air === 0)
    assert.equal((await p.evaluate(() => messages.wingStatus)).load.band, 0)
    await stable('home')
    console.log('PASS bay staging purchase, load, regroup, launch, hold, circle, recall')
  },
  { states: [{ Docked: true, Credits: 1000000000 }] },
)
