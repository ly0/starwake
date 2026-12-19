import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const states = [
  [4002, 16],
  [1, 0],
  [2000, 5],
].map(([Sector, Orbit]) => ({ Sector, Orbit, Docked: true }))
await game(
  async (pilot) => {
    for (const [index, { Sector: id, Orbit: way }] of states.entries()) {
      const { p, click, wait, snapshot } = await pilot(1580, 900, index)
      await wait(() => messages.self.docked && document.querySelector('.bay-line'))
      await click('[data-act=bay-porthole]')
      await p.waitForTimeout(2250)
      const meter = p.locator('#port-meter')
      const read = async (x, y, body, kind, plate) => {
        if (x) await p.mouse.click(x, y)
        else await click('[data-act=bay-probe]')
        await meter.waitFor()
        assert.equal(await meter.getAttribute('data-point'), body)
        assert.equal(await meter.getAttribute('data-surface'), kind)
        const value = await meter.locator('[data-pm=body] strong').innerText()
        console.log(id, way, x, y, body, kind, value)
        await snapshot('port-' + plate)
        return value
      }
      if (id === 4002) {
        const p1 = await read(817, 232, 'b8', '云顶', 'far')
        assert.match(p1, /^[34]\d\d,\d\d\d km$/)
        await click('[data-pm=close]')
        const p2 = await read(771, 499, 'b16', '表面', 'near')
        assert.match(p2, /^[12],\d\d\d km$/)
        await click('[data-pm=close]')
        // A ray aimed through an opaque rib must not reach a planet.
        await p.mouse.click(1074, 159)
        await p.waitForTimeout(360)
        assert.equal(await meter.isVisible(), false)
        await read(null, null, 'b16', '表面', 'window')
        await p.mouse.move(381, 322)
        await p.mouse.down()
        await p.mouse.move(409, 563, { steps: 7 })
        await p.mouse.up()
        await p.waitForTimeout(1530)
        await meter.waitFor({ state: 'hidden' })
        await click('[data-act=bay-probe]')
        await meter.waitFor()
        await p.waitForTimeout(1700)
        assert.ok(await meter.isVisible())
      } else if (id === 1) {
        const value = await read(null, null, 'b8', '星环', 'bands')
        assert.equal(value, '11,790 km')
        await click('[data-pm=body]')
        await wait(() => document.querySelector('#observatory[open] .ob-rings[aria-pressed=true]'))
        await p.waitForTimeout(1210)
        await snapshot('port-band-scope')
        await p.keyboard.press('/')
      } else {
        const lit = await read(637, 347, 'sun', '光球', 'partial')
        assert.match(lit, /AU/)
        await click('[data-pm=close]')
        assert.match(await read(637, 401, 'b5', '表面', 'eclipse'), /km/)
      }
      assert.equal(await p.evaluate(() => messages.scene.sector.id), id)
      assert.ok(await p.evaluate(() => messages.self.docked))
      await p.close()
    }
    console.log(
      'PASS dragging, recenter, bulkhead, projected ring and foreground moon, solar eclipse visible vs covered',
    )
  },
  { states },
)
