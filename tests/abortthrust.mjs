// A cancelled drag cannot turn into an engine order, including when
// a native range emits change on the mouse-up after blur or Escape.
import { game } from './harness.mjs'
import { markerAngle } from '../web/flightdial.js'
import assert from 'node:assert/strict'

const orders = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const { op, value } = JSON.parse(payload)
      if (['stop', 'cruise', 'trim'].includes(op)) orders.push(op === 'stop' ? 0 : value)
    }),
  )
await game(
  async (pilot) => {
    const { p, wait, click } = await pilot(1600, 964, 0)
    await click('#drive-tab')
    await click('[data-forecast]')
    await p.waitForTimeout(510)
    const bar = p.locator('#drive-slider')
    const ring = p.locator('.speed')
    const slider = await bar.boundingBox()
    const gauge = await ring.boundingBox()
    const at = async (to, n, steps = 1) => {
      const angle = ((markerAngle(n) - 90) * Math.PI) / 180
      const point =
        to === 'bar'
          ? [slider.x + 3 + ((slider.width - 6) * n) / 100, slider.y + slider.height / 2]
          : [
              gauge.x + gauge.width * (0.5 + 0.4125 * Math.cos(angle)),
              gauge.y + gauge.height * (0.5 + 0.4125 * Math.sin(angle)),
            ]
      await p.mouse.move(...point, { steps })
    }
    const hold = async (to) => {
      await at(to, 35)
      await p.mouse.down()
      if (to === 'bar') await at(to, 100, 8)
      else for (let n = 40; n <= 95; n += 5) await at(to, n)
      await wait(() => document.querySelector('[data-helm=setting]').textContent.includes('试调'))
    }
    const release = async (to) => {
      await at(to, 85, 3)
      await p.mouse.up()
      await p.waitForTimeout(330)
      assert(await bar.isVisible())
      assert(!(await p.locator('[data-helm=setting]').textContent()).includes('试调'))
    }
    const expected = []
    for (const to of ['bar', 'dial']) {
      await click('[data-thrust="25"]')
      await wait(() => messages.self.action === 'cruise' && messages.self.target === '25')
      expected.push(25)
      for (const event of ['Escape', 'blur']) {
        await hold(to)
        if (event === 'Escape') await p.keyboard.press(event)
        else await p.evaluate(() => window.dispatchEvent(new Event('blur')))
        await release(to)
        assert.deepEqual(orders, expected, to + ' ' + event + ' emitted a command')
        assert.equal(await bar.inputValue(), '25')
      }
      await hold(to)
      await p.keyboard.press('Control+Space')
      await release(to)
      expected.push(0)
      assert.deepEqual(orders, expected)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      assert.equal(await bar.inputValue(), '0')
      await hold(to)
      await p.mouse.up()
      await wait(() => messages.self.action === 'cruise' && +messages.self.target >= 94)
      expected.push(orders.at(-1))
      assert.deepEqual(orders, expected)
      console.log(to, 'cancel, stop and start again', orders)
    }
    // Cancel a range drag, then use ordinary keyboard controls on the slider.
    await hold('bar')
    await p.keyboard.press('Escape')
    await release('bar')
    await bar.press('End')
    await wait(() => messages.self.target === '100')
    await bar.press('Home')
    await wait(() => messages.self.action === 'idle')
    expected.push(100, 0)
    assert.deepEqual(orders, expected)
    await p.keyboard.press('Escape')
    assert(await bar.isHidden())
    console.log('PASS keyboard range after cancellation', orders)
  },
  { states: [{ X: 14, Y: -55, Face: [10400, 0] }], prepare },
)
