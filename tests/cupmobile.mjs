import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const { p, action, snapshot, wait, click, close } = await pilot(393, 852, 0)
    const shot = async (name) => {
      await p.mouse.move(11, 170)
      await p.waitForTimeout(460)
      await snapshot('cupline-' + name)
    }
    await p.keyboard.press('Alt+y')
    await p.selectOption('.regatta [data-regatta]', '0')
    await action('regJoin')
    await wait(() => messages.brief.trial?.stage === 'waiting')
    await p.selectOption('.terminal-km', '23')
    await click('.route-summary .btn')
    await wait(() => messages.brief.trial?.stage === 'flying')
    const inline = p.locator('#itinerary .race-inline')
    await shot('start')
    assert.equal(await inline.isVisible(), true)
    assert.match(await inline.innerText(), /00:0[0-9]\.[0-9]/)
    await p.setViewportSize({ width: 1120, height: 616 })
    await shot('small')
    assert.equal(await inline.isVisible(), true)
    await p.setViewportSize({ width: 393, height: 852 })
    await inline.click()
    await click('.race-rules summary')
    await p.locator('.race-rules p').first().scrollIntoViewIfNeeded()
    await shot('rules')
    assert.equal(await p.locator('details.race-rules[open]').count(), 1)
    await close()
    await wait(
      () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
      null,
      24000,
    )
    const collapsed = p.locator('#mission.collapsed')
    await shot('edge')
    if (await collapsed.count()) await click('#mission .heading')
    await click('#raceReadout [data-act=viewLine]')
    await p.waitForTimeout(1150)
    await shot('watch')
    await click('#raceReadout [data-act=runNext]')
    await wait(() => messages.brief.trial.stage === 'finished')
    await shot('result')
    await click('#raceReadout [data-act=runDismiss]')
    await wait(() => !messages.brief.trial)
    assert.equal(await p.locator('#missionTitle').innerText(), '任务追踪')
    console.log('PASS narrow time strip, course instructions during flight, overhead and finish')
  },
  { states: [{}] },
)
