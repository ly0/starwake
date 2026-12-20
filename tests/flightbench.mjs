import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 0, 1490, 948),
      p = a.p
    let loads = 0
    p.on('response', (r) => {
      if (r.url().endsWith('/art/mill/6721.bin') && r.ok()) loads++
    })
    await a.shortcut('market', 'r')
    await a.input('match', 6721)
    await a.click('.ct-lot[data-id="6721"]')
    await a.wait(() => messages.workshop?.item === 6721)
    await a.hit('inspectArt')
    const frame = p.locator('.ct-casting'),
      canvas = frame.locator('canvas')
    const enter = () => a.set('编队预览')
    const size = (n) => a.wait((k) => +document.querySelector('.ct-casting')?.dataset.flying === k, n)
    await a.wait(() => document.querySelector('.ct-switchwing'))
    const { ref, balance } = await a.peek()
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await enter()
    await size(6)
    await a.stable('six')
    assert((await p.locator('.ct-inspect').textContent()).includes('21,600 m³'))
    assert(await p.getByText('增加一架', { exact: true }).isDisabled())
    assert(await p.getByText('满编', { exact: true }).isDisabled())
    await a.set('收油')
    await a.wait(() => document.querySelector('.ct-casting').dataset.burn === 'coast')
    for (let n = 5; n >= 1; n--) {
      await a.set('减少一架')
      await size(n)
    }
    assert(await p.getByText('减少一架', { exact: true }).isDisabled())
    assert((await p.locator('.ct-inspect').textContent()).includes('3,600 m³'))
    await a.set('加力')
    await a.wait(() => document.querySelector('.ct-casting').dataset.burn === 'full')
    await a.set('增加一架')
    await size(2)
    const bounds = await canvas.boundingBox()
    const at = (x, y) => [bounds.x + bounds.width * x, bounds.y + bounds.height * y]
    await p.mouse.move(...at(0.81, 0.54))
    await p.mouse.down()
    await p.mouse.move(...at(0.44, 0.68), { steps: 9 })
    await p.mouse.up()
    await p.waitForTimeout(230)
    await size(2)
    await a.stable('burn')
    await a.set('重置视角')
    await a.set('满编')
    await size(6)
    await p.waitForTimeout(230)
    let ok = false
    for (const [x, y] of [
      [0.52, 0.6],
      [0.5, 0.4],
      [0.47, 0.56],
      [0.48, 0.63],
      [0.53, 0.35],
      [0.71, 0.52],
      [0.73, 0.47],
      [0.29, 0.56],
    ]) {
      await p.mouse.move(...at(x, y))
      await p.waitForTimeout(216)
      if (await frame.locator('.ct-pointer span').isVisible()) {
        assert.match(await frame.locator('.ct-pointer span').textContent(), /机 · 查看单机/)
        await a.stable('hover')
        await p.mouse.click(...at(x, y))
        ok = true
        break
      }
    }
    assert.ok(ok, 'member under pointer')
    await a.wait(
      () =>
        document.querySelector('.ct-casting').dataset.formation === '0' &&
        !document.querySelector('.ct-casting').dataset.flying,
    )
    await a.set('拆分组件')
    await p.locator('.ct-inspect .ct-segments button').nth(2).click()
    await a.set('单独显示')
    const role = await frame.getAttribute('data-role')
    assert(role)
    await enter()
    await size(6)
    await a.set('转向')
    await a.wait(() => document.querySelector('.ct-casting').dataset.burn === 'turn')
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    await p.waitForTimeout(660)
    await a.stable('turn')
    for (const [width, height] of [
      [1280, 740],
      [979, 720],
      [710, 730],
      [390, 799],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(420)
      await a.stable('turn' + width)
      assert.equal(await p.locator('.ct-inspect').evaluate((e) => e.scrollWidth - e.clientWidth), 0)
      assert.equal(await frame.locator('canvas').count(), 1)
      assert.equal(await frame.locator('.ct-pointer').count(), 1)
      await size(6)
    }
    await a.set('查看单机')
    await a.wait(
      () =>
        document.querySelector('.ct-casting').dataset.solo === '1' &&
        !document.querySelector('.ct-casting').dataset.flying,
    )
    assert.equal(await frame.getAttribute('data-role'), role)
    assert.equal(loads, 1)
    assert.equal((await a.peek()).ref, ref)
    assert.equal((await a.peek()).balance, balance)
    await a.set('返回商品')
    await a.wait(() => !document.querySelector('.ct-casting'))
    assert.deepEqual(errors, [])
    console.log(
      'PASS 1 to 6 fighters, thrust angle, ship pointer, reduced motion, drag, selector, single binary, no ledger mutations, 4 layouts',
    )
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER, states: [{ Docked: true }] },
)
