import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { setTimeout as pause } from 'node:timers/promises'
await game(async (pilot) => {
  const a = await pilot(1500, 884),
    b = await pilot(1280, 768)
  await Promise.all([a.dock(), b.dock()])
  await a.click('#services .dock-convoy[data-tab=convoy]')
  const btn = a.p.locator('#content [data-do=convoy]')
  await a.p.locator('.convoys .shelf-item').last().click()
  assert(await btn.isDisabled())
  await a.p.locator('.convoys .shelf-item').first().click()
  await a.p.waitForTimeout(1800)
  await a.snapshot('convoy')
  await a.action('convoy')
  await a.wait(() => messages.scene.convoy?.phase === 'ready')
  await b.p.keyboard.press('o')
  for (const p of [a, b]) {
    await p.wait(() => document.querySelector('.escort-live'))
    await p.action('sign')
    await p.wait(
      () => messages.self.action === 'escort' && !messages.self.docked && messages.self.duty?.joined,
    )
  }
  await a.wait(() => document.querySelector('.convoy-hud .convoy-log'))
  await a.p.keyboard.press('v')
  await a.p.waitForTimeout(3100)
  await a.snapshot('escort-assembly')
  await a.p.keyboard.press('r')
  const status = async (client) =>
    client.p.evaluate(() => ({
      phase: messages.scene.convoy?.phase,
      score: messages.self.duty?.points,
      leg: messages.scene.convoy?.leg,
      target: messages.self.fire,
      escort: messages.self.action,
      wave: messages.scene.convoy?.wave,
      shield: document.querySelector('.convoy-hud [data-act=shieldConvoy]')?.disabled === false,
      moves: document.querySelector('.convoy-hud [data-act=intercept]')?.disabled === false,
    }))
  let fired = 0,
    links = 0,
    displayed = false,
    done = false,
    last = '',
    reached = new Set()
  const start = Date.now()
  for (;;) {
    const [ac, bc] = await Promise.all([status(a), status(b)])
    if (Date.now() - start > 180000) throw Error('escort timeout')
    const key = ac.phase + '-' + ac.leg
    if (key !== last) {
      console.log('live', key, ac.score, bc.score)
      last = key
    }
    if (ac.phase === 'safe') {
      done = true
      break
    }
    assert(ac.phase && ac.phase !== 'lost')
    assert.equal(ac.escort, 'escort')
    if (ac.moves && !ac.target) {
      if (fired++ === 0) await a.click('.convoy-hud [data-act=intercept]')
      else await a.p.keyboard.press('z')
    }
    if (bc.shield) {
      if (links++ === 0) await b.click('.convoy-hud [data-act=shieldConvoy]')
      else await b.p.keyboard.press('c')
    }
    if (!displayed && ac.score > 0 && bc.score > 0 && ac.phase === 'defend') {
      displayed = true
      await a.snapshot('escort-cockpit')
      await b.p.keyboard.press('o')
      await b.wait(() => document.querySelector('#dialog[open] .escort-live'))
      await b.snapshot('escort-chart')
      await b.close()
    }
    if (ac.phase === 'defend' && !reached.has(ac.wave)) {
      reached.add(ac.wave)
      if (ac.wave === 3) {
        await a.p.keyboard.press('v')
        await a.p.waitForTimeout(2080)
        await a.snapshot('escort-action')
        await a.p.keyboard.press('r')
      }
    }
    await pause(215)
  }
  assert(done && displayed && reached.size === 3 && links >= 1 && fired >= 4)
  for (const p of [a, b]) {
    await p.wait(() => messages.brief.career.history.convoys === 1 && messages.self.duty?.paid > 0)
    await p.click('#incident button[data-act=convoy]')
    await p.wait(() => document.querySelector('#content').innerText.includes('本次护航到账'))
    await p.snapshot('escort-success-' + (p === a ? 'a' : 'b'))
  }
  console.log(
    'PASS two-browser convoy: full route, 3 waves, hotkeys and buttons, repair, live map, settlement.',
  )
})
