import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    await a.shortcut('survey', 'x')
    await a.wait(() => messages.survey?.lunar?.orbits?.length > 0)
    await a.set('卫星勘探')
    await a.wait(() => document.getElementById('ct-lunarium')?.width > 300)
    const l = await a.read(() => messages.survey.lunar)
    console.log('Initial lunar survey', l)
    assert.equal(l.launcher, 7171)
    assert.equal(l.moon, 1)
    assert.equal(l.body, 1)
    assert.equal(l.inventory[2], 4)
    await a.pick('sample', 7174)
    await a.stable('aim')
    if (!l.aligned) await a.hit('signal', '对齐月面')
    await a.wait(() => messages.survey?.lunar?.aligned)
    await a.stable('aligned')
    await a.hit('signal', '释放探针')
    await a.wait(() => messages.survey?.lunar?.flights?.length === 1)
    const after = await a.read(() => messages.survey.lunar)
    assert.equal(after.inventory[2], 3)
    const f = after.flights[0]
    assert.equal(f.arrival - f.departure, 135)
    assert.equal(f.done, undefined)
    await a.stable('launched')
    for (const [width, height] of [
      [390, 844],
      [320, 628],
      [800, 580],
      [1440, 900],
    ]) {
      await a.p.setViewportSize({ width, height })
      await a.stable('lunar' + width)
    }
    const next = await a.ct('moonRoute').locator('option').nth(1).getAttribute('value')
    if (next) {
      await a.pick('moonRoute', next)
      await a.hit('signal', '跃迁至卫星')
      await a.wait(
        (x) => {
          const l = messages.survey?.lunar
          return l && l.body + '-' + l.moon === x
        },
        next,
        89000,
      )
      await a.stable('second')
    }
    console.log('Waiting for assay', f)
    await a.wait(() => messages.survey?.lunar?.flights?.some((f) => f.done), null, 157000)
    const result = await a.read(() => messages.survey.lunar.flights[0])
    assert.equal(
      result.samples.reduce((n, x) => n + x.parts, 0),
      10000,
    )
    assert.equal(result.moon, 1)
    await a.stable('report')
    await a.hit('moonCopy')
    await a.wait(() => /已复制|手动复制/.test(document.querySelector('.ct-moonlabs')?.innerText))
    await a.hit('signal', '清空报告')
    await a.click('#checkAction [data-do=yes]')
    await a.wait(() => !messages.survey?.lunar?.flights?.length)
    assert.deepEqual(errors, [])
    console.log('Live flight PASS', result)
  },
  await chartworld('lunascope'),
)
