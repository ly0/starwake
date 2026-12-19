import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { daylightAt } from '../web/daybook.js'
import { fluxLabel } from '../web/solarflux.js'
import { fieldAt } from '../web/parallax.js'
const small = process.argv.includes('--touch')
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(...(small ? [390, 844] : [1920, 1080]), 0)
    const snap = async (k) => {
      await p.mouse.move(4, 7)
      await p.waitForTimeout(350)
      await snapshot('sunpair-' + (small ? 'touch-' : '') + k)
      const issues = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.sh-choices,.sh-sites,.sh-bar,.sh-values,.sh-values dd,.sh-section,.sh-foot,.ob-data,.sh-open,.sh-precise div',
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => [el.className || el.innerText, el.scrollWidth, el.clientWidth]),
      )
      console.log(k, issues)
      assert.deepEqual(issues, [])
    }
    const key = (k) => p.keyboard.press(k)
    const at = (way) =>
      wait(
        (w) =>
          document.querySelector('#observatory')?.dataset.object === 'sun' &&
          +document.querySelector('#observatory').dataset.way === w,
        way,
      )
    const cover = async () => {
      if (!(await p.locator('.ob-right').isVisible())) await click('.ob-target [data-opt=readout]')
    }
    const choose = async (n) => {
      await cover()
      await click(`[data-sh-pick="${n}"]`)
      await at(n)
    }
    const change = async (n) => {
      await click((small ? '.sh-bar' : '.ob-right') + ` [data-sh-way="${n}"]`)
      await at(n)
    }
    const zoom = () => p.locator('.ob-zoom input').inputValue()
    await key('.')
    await click('.orbit-target [data-sunview="0"][data-station="18"]')
    await at(18)
    await snap('start')
    await key('c')
    await wait(() => document.querySelector('.sh-section'))
    const baseline = await zoom()
    await choose(35)
    assert.equal(await zoom(), baseline)
    await snap('gate')
    await cover()
    await snap('read')
    const values = await p.locator('[data-solar-read] dd').allInnerTexts()
    assert.deepEqual(
      values,
      [18, 35].map((n) => fluxLabel(daylightAt(0, n).direct) + ' 倍'),
    )
    assert.match(await p.locator('.sh-legend').innerText(), /1178 倍/)
    const radii = await p
      .locator('[data-sh-radius]')
      .evaluateAll((e) => e.map((n) => +n.dataset.shRadius))
    const ratio = (n) => Math.tan(fieldAt(0, n).light.half)
    assert(Math.abs(radii[1] / radii[0] - ratio(35) / ratio(18)) < 1e-10)
    if (small) await click('.ob-target [data-opt=readout]')
    await change(18)
    await snap('near')
    await change(35)
    await key('r')
    await snap('fit')
    assert.notEqual(await zoom(), baseline)
    await change(18)
    await key('r')
    await choose(5)
    await cover()
    await snap('partial')
    assert.match(await p.locator('[data-solar-open]').innerText(), /5\.61%/)
    assert((await p.locator('.sh-discs path[fill="#07111d"]').count()) >= 1)
    await choose(12)
    await cover()
    await snap('shadow')
    assert.equal(await p.locator('[data-solar-open] dd').last().innerText(), '0%')
    await choose(35)
    await cover()
    if (small) {
      await p.setViewportSize({ width: 320, height: 610 })
      await snap('narrow')
    }
    await click('[data-opt=shine-route]')
    await wait(() => document.querySelector('.orbit-ruler')?.textContent.includes('39.71 AU'))
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.self.action,
      ]),
      [0, 18, 'idle'],
    )
    console.log('PASS stellar comparator', radii, values, small)
  },
  { states: [{ Orbit: 18 }], touch: small },
)
