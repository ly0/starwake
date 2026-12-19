import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { tracing } from '../web/timetable.js'
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1510, 910, 0)
    const data = () =>
      p.evaluate(() => [messages.scene.lines, Math.floor(messages.scene.sampled / 200)])
    await wait(
      () => document.querySelector('#services .packet-call') && messages.scene.lines.length,
    )
    await p.waitForTimeout(1400)
    await snapshot('track-service')
    await click('#services .packet-call')
    const read = () => p.locator('.packet-desk').getAttribute('data-focused')
    let live
    for (let i = 0; i < 60 && !live; i++) {
      const [schedule, tick] = await data()
      live = schedule
        .map((l) => ({ l, t: tracing(l, tick) }))
        .filter((e) => [2, 5].includes(e.t.stage) && e.t.left >= 29 && e.t.cross)
        .sort((a, b) => b.t.left - a.t.left)[0]
      if (!live) await p.waitForTimeout(300)
    }
    assert.ok(live)
    const code = live.l.code
    await click('.packet-manifest [data-line="' + code + '"]')
    assert.equal(await read(), code)
    await p.mouse.move(32, 24)
    await snapshot('track-table')
    await click('.packet-tools [data-go=map]')
    const tag = p.locator('.line-plot')
    await wait(() => document.querySelector('.line-plot[data-present="true"]'))
    assert.match(await tag.innerText(), new RegExp(code))
    await p.mouse.move(32, 24)
    const a = await tag.innerText()
    await p.waitForTimeout(930)
    await snapshot('track-orbit')
    const b = await tag.innerText()
    console.log(a, b)
    assert.notEqual(a, b)
    assert.equal(await p.locator('.orbit-ruler').isVisible(), true)
    await tag.click()
    assert.equal(await read(), code)
    const [, tick] = await data()
    const f = tracing(live.l, tick)
    const other = f.stage < 4 ? 3 : 0
    await p.locator('.packet-node').nth(other).click()
    await wait(() => document.querySelector('.line-plot[data-present="false"]'))
    await snapshot('track-other')
    await tag.click()
    assert.equal(await read(), code)
    await click('.packet-manifest [data-line="C000B"]')
    await click('.packet-tools [data-go=map]')
    await p.mouse.move(16, 14)
    await p.waitForTimeout(380)
    await snapshot('track-moon')
    assert.match(await tag.innerText(), /C000B/)
    await tag.click()
    assert.equal(await read(), 'C000B')
    console.log(
      'PASS current service, server phase on orbital chart, live plot, reverse lookup and direct moon route',
    )
  },
  { states: [{ Docked: true, Cargo: 12 }] },
)
