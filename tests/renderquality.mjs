import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { renderScale } from '../web/displaybudget.js'
import { shipModel } from '../web/shipkeys.js'

for (const [w, h] of [
  [320, 580],
  [1366, 768],
  [1440, 900],
  [3840, 2160],
  [6016, 3384],
  [10240, 1440],
]) {
  for (const d of [0.8, 1, 1.25, 2, 3, 4]) {
    for (const saver of [true, false])
      for (const crisp of [true, false]) {
        const ratio = renderScale(w, h, d, saver, crisp)
        assert(ratio > 0 && ratio <= 3)
        assert(Math.max(w, h) * ratio <= 8192.001)
        assert(w * h * ratio ** 2 < (crisp && !saver ? 12582913 : 8847361))
        if (saver) assert(ratio <= 1)
      }
  }
}
const id = 192
const model = shipModel(id)
const fleet = Array(6).fill(0)
fleet[(id - 8) >> 5] = 2 ** ((id - 8) % 32)
const states = [
  {
    Sector: 1,
    Orbit: 0,
    Docked: true,
    Hull: catalog.hulls[id].armor,
    Shield: catalog.hulls[id].shield,
    Career: { chapter: 3, owned: 254, active: id, fleet },
  },
]
let requests = 0
async function prepare(p) {
  // The first body has a valid transport status but cannot decode.
  // A fresh request should replace the placeholder without a reload.
  await p.route('**/media/hulls/' + model + '.bin', (route) => {
    if (++requests === 1)
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'partial' })
    return route.continue()
  })
}
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1200, 760, 0, 2)
    const display = async (scale, mode = '精细模型') => {
      await wait(
        ([scale, mode]) => {
          const canvas = document.getElementById('world')
          const line = document.getElementById('sw-render-info')?.innerText || ''
          return (
            canvas.width === Math.floor(innerWidth * scale) &&
            canvas.height === Math.floor(innerHeight * scale) &&
            line.includes(mode) &&
            line.includes(canvas.width + ' × ' + canvas.height)
          )
        },
        [scale, mode],
        24000,
      )
      const metrics = await p.evaluate(() => [
        devicePixelRatio,
        document.querySelector('#sw-render-info').textContent,
        document.querySelector('#world')?.dataset.hull,
      ])
      assert.equal(metrics[0], 2)
      assert.equal(metrics[2], String(model))
      console.log(metrics.join(' '))
      return metrics[1]
    }
    await wait((n) => messages.self.docked && messages.self.class === n, id)
    const settings = async () => {
      await click('.tools [data-page=settings]')
      await wait(() => document.getElementById('sw-render-info'))
    }
    await settings()
    assert.match(await display(2), /MSAA/)
    assert.equal(requests, 2)
    await snapshot('quality-default')
    await click('[data-do=crisp]')
    assert.match(await display(3), /边缘抗锯齿/)
    await snapshot('quality-high')
    assert.equal(await p.evaluate(() => localStorage.swSupersample), 'true')
    await click('[data-do=saver]')
    await display(1)
    assert.deepEqual(await p.evaluate(() => [localStorage.swSupersample, localStorage.swSaver]), [
      'false',
      'true',
    ])
    await click('[data-do=crisp]')
    await display(3)
    assert.deepEqual(await p.evaluate(() => [localStorage.swSupersample, localStorage.swSaver]), [
      'true',
      'false',
    ])
    await p.reload()
    await wait(() => messages.self?.docked)
    if (!(await p.locator('#sw-render-info').isVisible())) await settings()
    await display(3)
    await click('[data-do=crisp]')
    await display(2)
    await p.setViewportSize({ width: 1440, height: 900 })
    assert.match(await display(2), /边缘抗锯齿/)
    await snapshot('quality-retina')
    await p.setViewportSize({ width: 390, height: 844 })
    await display(2)
    await snapshot('quality-phone')
    assert.deepEqual(errors, [])
    console.log(
      'PASS real DPR 2, transient hull loss, detail recovery, AA, supersampling, saver, reload, resize',
    )
  },
  { states, prepare },
)
