import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const sizes = [
  [1580, 900],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [844, 390],
  [390, 844],
  [360, 640],
  [320, 568],
  [667, 375],
  [640, 360],
  [568, 320],
  [740, 514],
  [900, 580],
  [1196, 745],
  [810, 781],
  [390, 830],
]
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(...sizes[0], 0)
    await wait(() => messages.self.docked && document.querySelector('.bay-line'))
    await click('[data-act=bay-porthole]')
    await p.waitForTimeout(1740)
    await click('[data-act=bay-probe]')
    await wait(() => !!document.querySelector('#port-meter:not([hidden])'))
    const readout = p.locator('#port-meter')
    const shown = async () =>
      await wait(() => !!document.querySelector('#port-meter:not([hidden])'))
    const sight = async (op, key) => {
      await click('[data-pm=' + op + ']')
      const scope = p.locator('#observatory[open]')
      await scope.waitFor()
      assert.equal(await scope.getAttribute('data-way'), '0')
      assert.equal(await scope.getAttribute('data-system'), '0')
      assert.equal(await scope.getAttribute('data-object'), key)
      await p.waitForTimeout(320)
      if (op === 'body')
        assert.equal(await scope.locator('[data-port-hit]').innerText(), '34,480 km')
      else assert.equal(await scope.locator('[data-port-hit]').count(), 0)
      await snapshot('port-scope-' + op)
      if (op === 'body') {
        await scope.locator('.ob-origin select').selectOption('18')
        await wait(() => document.getElementById('observatory').dataset.way === '18')
        assert.equal(await scope.locator('[data-port-hit]').count(), 0)
      }
      await p.keyboard.press('/')
      await scope.waitFor({ state: 'hidden' })
      await shown()
      console.log(op, key)
    }
    assert.equal(await readout.getAttribute('data-point'), 'b7')
    const report = await readout.innerText()
    for (const v of [
      '34,480 km',
      '11.55 AU',
      '0.8939 光年',
      '偏 16.9°',
      '偏 51.5°',
      '信风门',
      '信风主星',
      '风筝座',
    ])
      assert.ok(report.includes(v), v)
    await snapshot('port-probe')
    await sight('body', 'b7')
    await sight('gate', 'w34')
    await sight('star', 'r16')
    await p.keyboard.press('h')
    await readout.waitFor({ state: 'hidden' })
    await p.keyboard.press('h')
    await shown()
    await p.keyboard.press('Escape')
    await readout.waitFor({ state: 'hidden' })
    await p.waitForTimeout(1020)
    await p.mouse.click(701, 248)
    await shown()
    console.log('open', await readout.innerText())
    assert.equal(await readout.getAttribute('data-point'), 'sky')
    await snapshot('port-empty')
    await click('[data-pm=close]')
    await p.mouse.click(605, 532)
    await shown()
    assert.equal(await readout.getAttribute('data-point'), 'b7')
    const alt = await readout.locator('[data-pm=body] strong').innerText()
    assert.ok(parseInt(alt.replaceAll(',', '')) >= 32100 && alt !== '34,480 km', alt)
    await snapshot('port-surface')
    await p.mouse.move(477, 455)
    await p.mouse.wheel(0, -200)
    await p.waitForTimeout(1050)
    assert.equal(await readout.locator('[data-pm=body] strong').innerText(), alt)
    await click('[data-act=bay-works]')
    await readout.waitFor({ state: 'hidden' })
    await click('[data-act=bay-porthole]')
    await click('[data-act=bay-probe]')
    await shown()
    await p.waitForTimeout(1730)
    assert.equal((await readout.innerText()).replace('近景遮挡', '本站测距'), report)
    const missing = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      if (width <= 740 && !(await p.locator('.sliphead.stowed').count()))
        await click('[data-act=bay-collapse]')
      await p.waitForTimeout(340)
      const issues = await p.evaluate(() => {
        const root = document.getElementById('port-meter')
        const { x, y, width, height } = root.getBoundingClientRect()
        const bad = []
        for (const n of document.querySelectorAll(
          '#port-meter button,.bay-probe,.bay-lens button',
        )) {
          const r = n.getBoundingClientRect()
          const top = document
            .elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            ?.closest('button')
          if (top !== n) bad.push([n.dataset.pm || n.dataset.act, top?.className])
        }
        return [x, y, width, height, bad]
      })
      console.log(width, height, JSON.stringify(issues))
      if (issues[4].length || !issues[2]) missing.push([width, height, ...issues])
      await snapshot('port-measure-' + width)
    }
    await p.touchscreen.tap(188, 394)
    await p.waitForTimeout(390)
    assert.equal(await readout.getAttribute('data-point'), 'sky')
    assert.match(await readout.innerText(), /视线未与天体相交/)
    await snapshot('port-touch')
    await click('[data-act=bay-ship]')
    await readout.waitFor({ state: 'hidden' })
    await wait(
      () => messages.self.docked && messages.scene.sector.id === 0 && !messages.scene.sector.orbit,
    )
    assert.deepEqual(missing, [])
    console.log('PASS station, gate and stellar scope, real ray, portrait and landscape, no action')
  },
  { states: [{ Docked: true }], touch: true },
)
