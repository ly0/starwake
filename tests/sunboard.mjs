import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { alternatives } from '../web/daybook.js'
import { fluxLabel } from '../web/solarflux.js'
import { separation } from '../web/astrometry.js'
await game(async (pilot) => {
  const { p, click, wait, snapshot } = await pilot(1610, 970)
  await p.keyboard.press('.')
  await click('.orbit-target [data-sunview="0"][data-station="0"]')
  await wait(() => document.querySelector('#observatory[open] .sun-sites[data-order]'))
  let from = 0
  const sort = async (mode) => {
    await click(`[data-sun-order="${mode}"]`)
    await wait((m) => document.querySelector('.sun-sites').dataset.order === m, mode)
    const list = await p
      .locator('.sun-sites [data-switch-sun]')
      .evaluateAll((items) =>
        items.map((el) => [
          Number(el.dataset.switchSun),
          ...[...el.querySelectorAll('em')].map((e) => e.innerText),
        ]),
      )
    const q = alternatives(0, from)
      .filter((q) => q.way !== from)
      .sort((a, b) => (a[mode] - b[mode]) * (mode === 'direct' ? -1 : 1))
    assert.deepEqual(
      list,
      q.map((p) => [p.way, separation(p.au), separation(p.range), fluxLabel(p.direct) + ' 倍']),
    )
    return list
  }
  const board = async (key) => {
    await p.evaluate(() => {
      const item = document.querySelector('.sun-sites p')
      item.scrollIntoView({ block: 'start' })
    })
    await p.mouse.move(1, 4)
    await p.waitForTimeout(240)
    const overflow = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.sun-flux,.sun-sort,.sun-sort button,.sun-sites,.sun-sites p,.sun-sites button,.sun-sites button em',
        ),
      ]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => [e.nodeName, e.className, e.scrollWidth, e.clientWidth]),
    )
    console.log(key, overflow)
    await snapshot('sunlist-' + key)
    assert.deepEqual(overflow, [])
  }
  await sort('au')
  await board('course')
  await sort('range')
  await board('radius')
  const rows = await sort('direct')
  assert.equal(rows.at(-1).at(-1), '0 倍')
  await board('power')
  from = 35
  await click('[data-switch-sun="35"]')
  await wait(() => document.querySelector('#observatory')?.dataset.way === '35')
  assert.equal(await p.locator('.sun-sites').getAttribute('data-order'), 'direct')
  await p.waitForTimeout(580)
  await snapshot('sunlist-far')
  await sort('direct')
  await board('from-gate')
  for (const [width, height] of [
    [1090, 695],
    [852, 385],
    [390, 844],
    [320, 597],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(380)
    if (!(await p.locator('.sun-sites').isVisible())) await click('.ob-target [data-opt=readout]')
    await sort('range')
    await board(width)
  }
  assert.deepEqual(
    await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
    ]),
    [0, 0, 'idle'],
  )
  console.log(
    'PASS comparing anchor separation, primary distance and irradiance from two viewpoints',
  )
})
