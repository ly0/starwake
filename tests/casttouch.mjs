import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1490, 948),
      p = a.p
    await a.shortcut('market', 'r')
    let attempts = 0
    await p.route('**/art/mill/5358.bin', async (route) => {
      attempts++
      if (attempts > 1) return route.continue()
      const data = Buffer.from(await (await route.fetch()).body())
      data[data.length - 1] ^= 1
      await route.fulfill({ body: data, contentType: 'application/octet-stream' })
    })
    await a.input('match', 5358)
    await a.click('.ct-lot[data-id="5358"]')
    await a.wait(() => messages.workshop?.item === 5358)
    await a.hit('inspectArt')
    const preview = p.locator('.ct-casting'),
      canvas = preview.locator('canvas')
    await p.getByText('重新载入', { exact: true }).waitFor()
    assert(await preview.locator('img').isVisible())
    await a.stable('retry')
    assert.equal(attempts, 1)
    await p.getByText('重新载入', { exact: true }).click()
    await a.wait(() => document.querySelectorAll('.ct-inspect .ct-segments button').length === 14)
    await a.set('拆分组件')
    await p.waitForTimeout(950)
    const bounds = await canvas.boundingBox()
    const coords = (x, y) => [bounds.x + bounds.width * x, bounds.y + bounds.height * y]
    const hover = preview.locator('.ct-pointer span')
    let role, x, y
    for (const [u, v] of [
      [0.5, 0.35],
      [0.5, 0.32],
      [0.45, 0.38],
      [0.42, 0.35],
      [0.51, 0.69],
    ]) {
      ;[x, y] = coords(u, v)
      await p.mouse.move(x, y)
      await p.waitForTimeout(140)
      if (await hover.isVisible()) {
        role = await hover.textContent()
        break
      }
    }
    assert.ok(role)
    await a.stable('pointer')
    await p.mouse.click(x, y)
    await a.wait((k) => document.querySelector('.ct-casting')?.dataset.role === k, role)
    assert.equal(await p.locator('.ct-inspect .ct-segments .selected').textContent(), role)
    await a.stable('chosen')
    await p.mouse.move(...coords(0.12, 0.81))
    await p.mouse.down()
    await p.mouse.move(...coords(0.54, 0.63), { steps: 8 })
    await p.mouse.up()
    assert.equal(await preview.getAttribute('data-role'), role)
    await a.set('单独显示')
    await a.wait(() => document.querySelector('.ct-casting').dataset.solo === '1')
    await a.stable('alone')
    await a.set('整机')
    await a.wait(() => document.querySelector('.ct-casting').dataset.solo === '0')
    await p.locator('.ct-inspect .ct-segments .btn').last().click()
    await a.wait(() => document.querySelector('.ct-casting').dataset.role)
    await p.mouse.click(...coords(0.045, 0.09))
    await a.wait(() => document.querySelector('.ct-casting').dataset.role === '')
    await a.set('重置视角')
    for (const [width, height] of [
      [1212, 761],
      [976, 720],
      [685, 698],
      [390, 798],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(350)
      await a.stable('pane' + width)
      assert.equal(await p.locator('.ct-inspect').evaluate((e) => e.scrollWidth - e.clientWidth), 0)
    }
    assert.equal(attempts, 2)
    await a.set('返回商品')
    await a.wait(() => !document.querySelector('.ct-casting'))
    assert.deepEqual(errors, [])
    console.log('PASS pick, drag, isolate, retry and resize', role)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
