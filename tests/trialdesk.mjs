import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const tag = flat ? 'compact' : small ? 'touch' : 'bridge'
const expected = {
  start: ['2.6 s', '3.4 s'],
  coast: ['3.24 km', '4.28 km'],
  surge: ['3,292 m/s', '2,815 m/s'],
  reverse: ['3.8 s', '5.0 s'],
  corner: ['4.6 s', '6.0 s'],
}
const orders = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload === 'string') {
        const c = JSON.parse(payload)
        if (['stop', 'cruise', 'move', 'device', 'install', 'boost', 'undock', 'dock'].includes(c.op))
          orders.push(c.op)
      }
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, open, wait, snapshot } = await pilot(
      ...(flat ? [335, 650] : small ? [390, 844] : [1728, 1024]),
      0,
    )
    await wait(() => messages.brief?.stats?.drive)
    const key = (k) => p.keyboard.press(k)
    const read = () =>
      p.evaluate(() => [messages.self.credits, messages.self.action, messages.brief.career.installed[0]])
    const start = await read()
    const pointer = async (sel) => (small ? p.locator(sel).tap() : p.locator(sel).click())
    await open('ship')
    await p.locator('.paneTabs [data-tab=fitting]').click()
    await p.locator('.yard .shelf-item').nth(4).click()
    await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '3.4')
    const root = p.locator('#trial-desk')
    await pointer('.db-open')
    await root.waitFor({ timeout: 4000 })
    const frame = async () => Number(await root.getAttribute('data-frame'))
    const metrics = () => root.locator('.db-summary b').allTextContents()
    const snap = async (id) => {
      assert.deepEqual(errors, [])
      const issues = await root.evaluate((element) =>
        [
          element,
          ...element.querySelectorAll(
            '.db-figure, article,button, .db-summary,.db-craft,.db-cells,.db-play,td,th',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [
            el.tagName,
            el.className,
            el.clientWidth,
            el.scrollWidth,
            el.innerText.slice(0, 30),
          ]),
      )
      if (issues.length) console.log('overflow', issues)
      await snapshot('trial-' + tag + '-' + id)
      assert.deepEqual(issues, [])
    }
    for (const mode of Object.keys(expected)) {
      await pointer('#trial-desk button[data-mode="' + mode + '"]')
      assert.deepEqual(await metrics(), expected[mode], mode)
      const k = await frame()
      assert(k > 0)
      await snap(mode)
      await key('ArrowLeft')
      assert.equal(await frame(), k - 1)
      await key('Home')
      assert.equal(await frame(), 0)
      await key('Shift+ArrowRight')
      assert.equal(await frame(), 5)
      console.log('PASS', mode, expected[mode], k / 5)
    }
    await pointer('[data-lab=rate]')
    await pointer('[data-lab=rate]')
    await key('Space')
    await wait(() => Number(document.querySelector('#trial-desk').dataset.frame) > 8)
    await key('Space')
    const count = await frame()
    assert(count > 8)
    const plot = await root.locator('.db-plot').boundingBox()
    if (small) await p.touchscreen.tap(plot.x + plot.width / 2, plot.y + plot.height * 0.2)
    else {
      await p.mouse.move(plot.x + plot.width * 0.6, plot.y + 18)
      await p.mouse.down()
      await p.mouse.move(plot.x + plot.width * 0.38, plot.y + plot.height - 24)
      await p.mouse.up()
    }
    assert((await frame()) !== count, 'scrub along turn')
    await key('Escape')
    await root.waitFor({ state: 'hidden' })
    assert(await p.locator('#dialog').isVisible())
    await p.locator('.yard .shelf-item').nth(16).click()
    await pointer('.db-open')
    await pointer('#trial-desk button[data-mode=start]')
    assert.deepEqual(await metrics(), ['2.6 s', '2.2 s'])
    await snap('fin')
    await pointer('[data-lab=close]')
    assert.deepEqual(await read(), start)
    assert.deepEqual(orders, [])
    assert.deepEqual(errors, [])
    console.log('PASS comparison, no flight commands or spend', tag)
  },
  { states: [{}], gpu: !flat, touch: small, prepare },
)
