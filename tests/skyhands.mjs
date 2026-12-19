import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, groups } from '../web/galaxy.js'
import { skyEllipse } from '../web/hammer.js'
import { skyTable } from '../web/skytable.js'
import { fieldAt } from '../web/parallax.js'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(390, 844)
    const board = p.locator('#heavens')
    const screen = board.locator('.ht-images')
    const push = (k) => board.locator('[data-ht=' + k + ']').tap()
    const snap = async (id) => {
      await p.waitForTimeout(430)
      await snapshot('native-' + id)
    }
    const status = () => board.evaluate((e) => ({ ...e.dataset }))
    await p.keyboard.press(',')
    await click('.finder-group [data-star="16"]')
    await p.locator('[data-find=sphere]').tap()
    await wait(() => document.querySelector('#heavens[data-zoom]'))
    const client = await p.context().newCDPSession(p)
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [1230, 914],
    ]) {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(400)
      const b = await screen.boundingBox()
      const vertical = (await status()).axis === 'column'
      assert.equal(vertical, w < h)
      const table = skyTable(fieldAt(0, 0))
      const l = skyEllipse(table[16].yaw, vertical ? b.height : b.width)
      const center = l.project(table[16].n)
      const X = b.x + (vertical ? b.width - center.y : center.x)
      const Y = b.y + (vertical ? center.x : center.y)
      const pinch = (type, length) =>
        client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: !length
            ? []
            : [-1, 1].map((d, i) => ({ x: X + d * length, y: Y, id: i + 1 })),
        })
      await pinch('touchStart', 28)
      for (const length of [31, 37, 45, 53, 60, 72]) await pinch('touchMove', length)
      await pinch('touchEnd')
      await wait(() => Number(document.querySelector('#heavens')?.dataset.zoom) > 2.4)
      await snap('pinch-' + w)
      const after = await status()
      assert.equal(after.target, '16')
      assert.ok(Math.abs(+after.zoom - 72 / 28) < 0.03)
      await p.mouse.move(X, Y)
      await wait(() =>
        document.querySelector('#heavens [data-field=cursor]').textContent.includes('信风'),
      )
      await p.mouse.wheel(0, -153)
      await wait(() => Number(document.querySelector('#heavens').dataset.zoom) > 4.85)
      await p.mouse.move(X + 1, Y)
      await wait(() =>
        document.querySelector('#heavens [data-field=cursor]').textContent.includes('信风'),
      )
      await push('reset')
      await wait(() => document.querySelector('#heavens[data-zoom="1"]'))
      const goal = l.project(table[80].n)
      const x = b.x + (vertical ? b.width - goal.y : goal.x)
      const y = b.y + (vertical ? goal.x : goal.y)
      await p.touchscreen.tap(x, y)
      await wait(() => document.querySelector('#heavens[data-target="80"]'))
      await board.locator('select').selectOption('16')
      await wait(() => document.querySelector('#heavens[data-target="16"]'))
      console.log(w, h, after.axis, after.zoom, 'touch select, anchor')
    }
    await client.detach()
    await p.setViewportSize({ width: 1668, height: 984 })
    await p.waitForTimeout(470)
    const table = skyTable(fieldAt(0, 0)),
      b = await screen.boundingBox()
    const l = skyEllipse(table[16].yaw, b.width)
    const target = table.filter(
      (t) =>
        !t.cover &&
        stars[t.id].region !== 0 &&
        Math.abs(t.pitch) < 0.54 &&
        Math.abs(l.project(t.n).x - b.width / 2) < b.width * 0.35,
    )
    for (const t of target.reverse().slice(0, 20)) {
      const q = l.project(t.n)
      await p.mouse.move(b.x + q.x, b.y + q.y)
      await p.mouse.click(b.x + q.x, b.y + q.y)
      if (stars[+(await status()).target].region !== 0) break
    }
    const picked = +(await status()).target
    assert.notEqual(stars[picked].region, 0)
    await push('away')
    await snap('deep')
    const remote = await status()
    assert.equal(remote.mode, 'away')
    assert.ok(+remote.zoom > 1)
    assert.equal(
      await board.locator('select option').count(),
      groups[stars[picked].group].members.length,
    )
    console.log('remote star', picked, remote.zoom, remote.labels, 'markers')
    await push('plan')
    await wait(
      () => !document.querySelector('#heavens') && document.querySelector('.route-toolbar'),
    )
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await snap('plan')
    assert.deepEqual(errors, [])
    console.log(
      'PASS native pinch, anchor, portrait, landscape, primary selection, remote constellation and route handoff',
    )
  },
  { states: [{ Sector: 0, Orbit: 0 }], touch: true },
)
