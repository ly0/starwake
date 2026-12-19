import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1594, 917, 0)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    const key = (k) => p.keyboard.press(k)
    const viewer = p.locator('dialog.voyage')
    const tour = (k) => click('[data-tour="' + k + '"]')
    const stage = (n) => click('dialog.voyage [data-stage="' + n + '"]')
    const plan = async (term) => {
      const find = p.locator('.route-find input')
      await find.fill(term)
      await find.press('Enter')
    }
    const start = async () => {
      await click('[data-nav=voyage]')
      await wait(() => document.querySelector('.voyage')?.dataset.render)
    }
    const end = async () => {
      await key('Escape')
      await viewer.waitFor({ state: 'detached' })
    }
    const shot = async (n) => {
      await p.mouse.move(53, 19)
      await p.waitForTimeout(280)
      await snapshot('itinerary-' + n)
    }
    await key('m')
    for (const width of [1594, 1330, 1040, 900, 820, 770, 580, 390, 320]) {
      await p.setViewportSize({ width, height: width === 1594 ? 917 : 796 })
      await p.waitForTimeout(205)
      const size = await p.locator('.route-legend').evaluate((d) => [d.clientWidth, d.scrollWidth])
      assert.ok(size[1] <= size[0] + 1, JSON.stringify([width, ...size]))
    }
    await p.setViewportSize({ width: 1594, height: 917 })
    await start()
    assert.match(await viewer.locator('.voyage-head').innerText(), /航程预览/)
    await end()
    await plan('南方站')
    await shot('map')
    await start()
    assert.equal(await viewer.locator('[data-kind=link]').count(), 2)
    await stage(4)
    await wait(() => document.querySelector('.voyage')?.dataset.step === '4')
    assert.match(await viewer.locator('.voyage-value').innerText(), /10 km/)
    assert.match(await viewer.innerText(), /自动导航落点距门/)
    await shot('auto')
    await stage(8)
    await shot('handover')
    assert.match(await viewer.locator('.voyage-path').innerText(), /门间折航/)
    assert.match(await viewer.locator('h2').textContent(), /星门 → 通往.*星门/)
    await tour('side')
    await key('Shift+ArrowLeft')
    await key('ArrowRight')
    await key('ArrowLeft')
    await key('Space')
    await wait(
      () =>
        document.querySelector('.voyage [data-tour=play]').getAttribute('aria-pressed') === 'true',
    )
    await key('Space')
    await wait(
      () =>
        document.querySelector('.voyage [data-tour=play]').getAttribute('aria-pressed') === 'false',
    )
    await stage(5)
    const meter = viewer.locator('.voyage-meter span')
    const z = viewer.locator('.voyage-zoom button')
    for (const [i, s] of ['1 光年', '100 AU', '1 AU', '10,000 km', '10 km'].entries()) {
      await z.nth(i).click()
      await wait((t) => document.querySelector('.voyage-meter span').innerText === '视野宽 ' + t, s)
      await shot('level-' + i)
      assert.ok(+(await viewer.getAttribute('data-visible')) > 0, s)
    }
    const slide = viewer.getByRole('slider')
    const r = await slide.boundingBox()
    await p.mouse.move(r.x + r.width / 2, r.y + r.height * 0.92)
    await p.mouse.down()
    await p.mouse.move(r.x + r.width / 2, r.y + r.height * 0.39, { steps: 23 })
    await p.mouse.up()
    assert.equal(await slide.getAttribute('aria-valuenow'), '39')
    await slide.focus()
    await key('Home')
    await wait(() => document.querySelector('.zoom-line').getAttribute('aria-valuenow') === '0')
    const value = await meter.innerText()
    console.log('range', value)
    await key('End')
    await wait(() => document.querySelector('.zoom-line').getAttribute('aria-valuenow') === '100')
    await tour('reset')
    await stage(15)
    await shot('comparison')
    assert.match(await viewer.locator('.voyage-chapter').innerText(), /到港参考/)
    await tour('plan')
    await viewer.waitFor({ state: 'detached' })
    assert.equal(await p.locator('.landing-select select').inputValue(), '0')
    await start()
    await stage(15)
    assert.doesNotMatch(await viewer.locator('.voyage-chapter').innerText(), /到港参考/)
    assert.equal(await viewer.locator('[data-tour=plan]').isVisible(), false)
    await stage(8)
    await tour('inspect')
    await wait(() => document.querySelector('.local-sky canvas'))
    await shot('chart')
    assert.ok(await p.locator('.orbit-ruler').isVisible())
    await key('Escape')
    const st = await p.evaluate(() => [
      messages.self.docked,
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
    ])
    assert.deepEqual(st, [true, 0, 0])
    console.log(
      'PASS two hops, controls, continuous zoom, destination choice and inspecting the real inter-gate leg',
    )
  },
  { states: [{ Docked: true }] },
)
