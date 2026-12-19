import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(async (pilot) => {
  const { p, open, click, snapshot } = await pilot(1660, 965)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const input = p.locator('.route-find input')
  const stop = p.locator('.landing-select select')
  const range = p.locator('.terminal-km')
  const find = async (term) => {
    await input.fill(term)
    await input.press('Enter')
  }
  const shot = async (tag) => {
    await p.mouse.move(22, 59)
    await p.waitForTimeout(450)
    await snapshot('endpoint-' + tag)
  }
  const link = (what, side) => click(`.link-inspect [data-link="${what}"][data-side="${side}"]`)
  const ensure = async () => {
    const issues = await p.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          '.landing-select,.terminal-leg,.route-berth,.flight-options,.route-summary,.route-search,.link-leg,.link-leg button,.link-side,.gate-comparison,.route-edit',
        ),
      )
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.dataset.link || '', n.clientWidth, n.scrollWidth]),
    )
    console.log(p.viewportSize(), issues)
    assert.deepEqual(issues, [])
  }
  await open('map')
  const lane = async () => click('#planner [data-nav=corridor][data-id="16"]')
  await lane()
  await shot('choices')
  await link('gate', 0)
  assert.equal(await stop.inputValue(), 'o34')
  await range.selectOption('2')
  assert.match(await p.locator('.terminal-leg button').innerText(), /11.55 AU/)
  await shot('home')
  await lane()
  await link('gate', 1)
  assert.equal(await stop.inputValue(), 'o28')
  assert.equal(await range.count(), 0)
  assert.match(await p.locator('.terminal-leg button').innerText(), /12 km/)
  await shot('direct')
  await click('#planner [data-nav=home]')
  await lane()
  await p.selectOption('[data-place="0"]', '18')
  await link('quay', 0)
  assert.equal(await stop.inputValue(), 'o18')
  await range.selectOption('1')
  await lane()
  await link('quay', 1)
  assert.equal(await stop.inputValue(), 'o0')
  await range.selectOption('14')
  await shot('external')
  await click('#planner [data-nav=home]')
  for (const [width, height] of [
    [1366, 768],
    [960, 603],
    [845, 500],
    [800, 390],
    [390, 810],
    [320, 548],
    [1660, 965],
  ]) {
    await p.setViewportSize({ width, height })
    await lane()
    await ensure()
    await link('gate', 0)
    assert.equal(await stop.inputValue(), 'o34')
    await find('曙光 → 长夜之冠')
    assert.equal(await stop.inputValue(), 'o35')
    await find('#0080 → #48')
    assert.equal(await stop.inputValue(), 'o32')
    await range.selectOption('23')
    await ensure()
    await range.scrollIntoViewIfNeeded()
    await shot(width)
    await click('#planner [data-nav=policy][data-id="quick"]')
    assert.equal(await range.count(), 0)
    await click('#planner [data-nav=policy][data-id="short"]')
    assert.equal(await range.inputValue(), '23')
    await click('#planner [data-nav=home]')
  }
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  console.log(
    'PASS four endpoint shortcuts, itinerary changes, manual drop restored after toggling fastest path',
  )
})
