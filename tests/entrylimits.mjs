import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot) => {
    const { p, wait, close, action, click, snapshot } = await pilot(1576, 918, 0)
    const desk = async () => {
      await p.keyboard.press('Alt+y')
      await p.locator('.regatta').waitFor()
    }
    const cup = async (i) => p.locator('.race-menu [data-cup="' + i + '"]').click()
    await desk()
    await cup(7)
    assert.match(await p.locator('[data-do=regStart]').innerText(), /规划至起点/)
    assert.equal(await p.locator('[data-do=regJoin]').count(), 0)
    await action('regStart')
    await p.locator('.route-summary').waitFor()
    await snapshot('entry-away')
    assert.match(await p.locator('#content').innerText(), /凝霜冰库/)
    await close()
    await desk()
    await cup(0)
    await action('regJoin')
    await wait(() => messages.brief.trial?.stage === 'waiting')
    await close()
    await desk()
    await cup(2)
    await click('.race-cta [data-do=regSelect]')
    await action('regExit')
    await snapshot('entry-exit')
    await click('[role=alertdialog] [data-do=no]')
    assert.equal(await p.evaluate(() => messages.brief.trial.stage), 'waiting')
    await action('regExit')
    await click('[role=alertdialog] [data-do=yes]')
    await wait(() => !messages.brief.trial)
    await action('regJoin')
    await wait(() => messages.brief.trial?.stage === 'waiting')
    await click('.route-summary .btn')
    await wait(() => messages.brief.trial?.stage === 'flying')
    await desk()
    await action('regExit')
    await click('[role=alertdialog] [data-do=yes]')
    await wait(() => !messages.brief.trial)
    await close()
    await wait(
      () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
      null,
      24000,
    )
    assert.equal(await p.evaluate(() => !!messages.brief.career.times?.[0]), false)
    await desk()
    assert.match(await p.locator('[data-do=regStart]').innerText(), /规划至起点/)
    await snapshot('entry-reenter')
    console.log(
      'PASS off-site eligibility, active course navigation, both cancel choices and uninterrupted trip after withdrawal',
    )
  },
  { states: [{}] },
)
