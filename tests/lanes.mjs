import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, groups } from '../web/galaxy.js'
import { frameGroup } from '../web/neighborhood.js'

await game(async (pilot) => {
  const { p, wait, click, open, snapshot } = await pilot(1650, 952)
  p.on('pageerror', (e) => console.log(e.message))
  const nav = (k, n) => click(`#planner [data-nav="${k}"]` + (n != null ? `[data-id="${n}"]` : ''))
  const action = (k, n) =>
    click(`.link-inspect [data-link="${k}"]` + (n != null ? `[data-side="${n}"]` : ''))
  const panel = p.locator('.link-inspect')
  const length = () => panel.locator('.link-leg strong').allInnerTexts()
  const shot = async (id) => {
    await p.mouse.move(3, 7)
    await p.waitForTimeout(585)
    await snapshot('lane-' + id)
  }
  const checkSize = async () => {
    const ext = await p.evaluate(() => {
      const q = (s) => document.querySelector(s)
      const c = q('.route-sky canvas')
      const issue = [
        ...document.querySelectorAll(
          '.twin-tools,.twin-nearest,.twin-card,.link-inspect,.link-view,.link-side,.link-title,.link-leg,.link-planning,.gate-comparison,.route-legend',
        ),
      ]
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className, n.scrollWidth, n.clientWidth])
      return { w: c.clientWidth, h: c.clientHeight, issue }
    })
    console.log('chart', p.viewportSize(), ext)
    assert.deepEqual(ext.issue, [])
    assert.ok(ext.w > 215 && ext.h > 118)
  }
  await open('map')
  await nav('filter', 2)
  await shot('trunks')
  await nav('filter', 2)
  await nav('scope', 'group')
  await p.waitForTimeout(650)
  const sky = p.locator('.route-sky canvas')
  const { width: w, height: h } = await sky.boundingBox()
  const G = frameGroup(groups[stars[0].group], (s) => [s.x, s.y], w, h),
    k = G.k
  const A = stars[0],
    B = stars[16]
  const midpoint = {
    x: w / 2 + ((A.x + B.x) * 0.5 - G.x) * k,
    y: h / 2 + ((A.y + B.y) * 0.5 - G.y) * k,
  }
  await sky.hover({ position: midpoint })
  await p.waitForTimeout(180)
  await snapshot('lane-hover')
  assert.match(await p.locator('.route-sky .sky-tip').innerText(), /门址间 0.8940 光年/)
  await sky.click({ position: midpoint })
  await panel.waitFor({ state: 'visible' })
  assert.deepEqual(await length(), ['11.55 AU', '31.94 AU'])
  assert.match(await panel.innerText(), /0.893900/)
  assert.match(await panel.innerText(), /0.894041/)
  await shot('main')
  await checkSize()
  await action('twins')
  const distances = await p.locator('.twin-nearest b').allInnerTexts()
  assert.deepEqual(distances, ['VI · 201,128 km', 'IX · 28,960 km'])
  await shot('pairs')
  await click('.twin-tools [data-fit=all]')
  await shot('full')
  await click('.twin-card[data-detail="1"]')
  await wait(() => document.querySelector('.orbit-target')?.textContent.includes('31.94 AU'))
  await click('#dialog [data-do=back]')
  await p.locator('.twin-view').waitFor({ state: 'visible' })
  assert.equal(await p.locator('.twin-tools [data-fit=all]').getAttribute('aria-pressed'), 'true')
  await click('.twin-tools [data-fit=local]')
  await action('near')
  await shot('nearest')
  await action('main')
  await click('.twin-tools [data-fit=hide]')
  assert.equal(await p.locator('.route-summary .btn').isDisabled(), true)
  await action('near')
  assert.deepEqual(await length(), ['9.50 AU', '30.29 AU'])
  await nav('orient')
  await shot('near')
  await action('swap')
  assert.deepEqual(await length(), ['30.29 AU', '9.50 AU'])
  await shot('swap')
  await action('chart', 0)
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '28')
  assert.match(await p.locator('.orbit-target').innerText(), /30.29 AU/)
  await shot('orbit')
  await click('#dialog [data-do=back]')
  await panel.waitFor({ state: 'visible' })
  assert.deepEqual(await length(), ['30.29 AU', '9.50 AU'])
  await action('swap')
  await panel.locator('[data-place="0"]').selectOption('18')
  await panel.locator('[data-place="1"]').selectOption('0')
  assert.equal((await length())[1], '31.94 AU')
  await shot('custom')
  await action('voyage')
  await wait(() => document.querySelector('dialog.voyage')?.dataset.render)
  await shot('voyage')
  await p.keyboard.press('Escape')
  await p.locator('dialog.voyage').waitFor({ state: 'detached' })
  assert.equal(await p.locator('.route-summary .btn').isDisabled(), true)
  await action('near')
  await action('plan')
  assert.equal(await p.locator('.landing-select select').inputValue(), '18')
  assert.match(await p.locator('.route-info').innerText(), /1 跳/)
  assert.equal(await panel.isVisible(), false)
  await shot('plan')
  const summary = await p.locator('.route-summary').innerText()
  await nav('corridor', 0)
  await action('main')
  await action('swap')
  await action('close')
  assert.equal(await p.locator('.landing-select select').inputValue(), '18')
  assert.equal(await p.locator('.route-summary').innerText(), summary)
  await nav('home')
  for (const [width, height] of [
    [1366, 768],
    [1040, 570],
    [880, 485],
    [820, 390],
    [390, 820],
    [320, 548],
    [1600, 982],
  ]) {
    await p.setViewportSize({ width, height })
    await nav('corridor', 16)
    await action('near')
    await action('twins')
    await shot('size-' + width)
    await checkSize()
    await action('main')
    await action('close')
  }
  for (const id of [1, 64, 224]) {
    await nav('corridor', id)
    await shot('gate-' + id)
    await action('twins')
    await shot('pairs-' + id)
    const text = await panel.innerText()
    assert.match(text, id === 1 ? /跨星域/ : id === 64 ? /跨星座/ : /39.71 AU/)
    await action('close')
  }
  await nav('scope', 'diagram')
  await p.waitForTimeout(230)
  await nav('corridor', 16)
  await action('twins')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.twin-view').count(), 0)
  assert.equal(await panel.isVisible(), true)
  await p.keyboard.press('Escape')
  assert.equal(await panel.isVisible(), false)
  await wait(() => document.querySelector('.galactic-scale')?.textContent.includes('航路示意图'))
  await nav('scope', 'group')
  await nav('measure')
  await nav('corridor', 16)
  assert.equal(await p.locator('.star-ruler').isVisible(), false)
  await action('close')
  assert.equal(await p.locator('.star-ruler').isVisible(), true)
  await nav('measure')
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
  console.log(
    'PASS picking, lane filters, nearest ports, orbit viewer, reversible tour and explicit route planning',
  )
})
