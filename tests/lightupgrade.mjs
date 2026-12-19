// Optional old executable serves the current cockpit over an older protocol.
// Only disposable, synthetic pilot rows are loaded by this harness.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
const prev = process.env.SW_EARLIER_LIGHTS
const state = {
  Docked: true,
  Credits: 32100,
  Blueprints: 9,
  Fit: 3,
  Career: {
    devices: 1 << 3,
    installed: [[3]],
    nextDesign: 1,
    designs: [{ name: '教学用', code: 'SW1-00-HJ3000-01', id: 1 }],
  },
}
await game(
  async (pilot, errors, companion, upgrade) => {
    if (prev) {
      const old = await pilot(1280, 800, 0)
      await old.wait(() => messages.self.docked)
      assert.equal(await old.p.locator('#services [data-act=lightDesk]').count(), 0)
      assert.equal(await old.p.locator('[data-lights]').evaluate((b) => b.hidden), true)
      await old.p.keyboard.press('Alt+u')
      assert.equal(await old.p.locator('#light-desk').isVisible(), false)
      await old.p.close()
      const [s] = await upgrade()
      assert.equal(s.Credits, 32100)
      assert.equal(s.Career.installed[0][0], 3)
      assert.equal(s.Career.designs[0].name, '教学用')
      assert.equal(s.Career.lightsBook, undefined)
    }
    const seat = await pilot(1280, 800, 0)
    const { p, wait, click } = seat
    await wait(() => messages.self.docked)
    await click('#services [data-act=lightDesk]')
    const go = p.locator('[data-lamp=go]')
    assert.equal(await go.innerText(), '离港')
    await go.click()
    await wait(() => !messages.self.docked && !messages.self.speed && messages.self.action === 'idle')
    await wait(() => document.querySelector('[data-lamp=go]')?.innerText?.includes('全推力'))
    // Escape in the same task as departure. No server update has yet
    // supplied an attempt id. It must not leave a powered ship behind.
    const frame = await p.evaluate(() => {
      const frame = messages.scene.frame
      document.querySelector('[data-lamp=go]').click()
      document.querySelector('[data-lamp=exit]').click()
      return frame
    })
    await wait((f) => messages.scene.frame >= f + 4, frame)
    assert.deepEqual(
      await p.evaluate(() => [
        messages.self.action,
        !!messages.self.lightRun,
        document.querySelector('#light-desk').hidden,
        !!document.body.querySelector('[inert]#drive-console'),
      ]),
      ['idle', false, true, false],
    )
    await p.keyboard.press('Alt+u')
    await wait(() => !document.querySelector('[data-lamp=go]').disabled)
    await go.click()
    await wait(() => messages.self.lightRun?.steps >= 5)
    await click('[data-lamp=exit]')
    await wait(() => messages.self.action === 'idle' && !messages.self.lightRun)
    const stopped = await p.evaluate(() => [
      messages.self.speed,
      messages.self.credits,
      !!messages.brief.career.lightsBook,
      messages.brief.career.designs[0].name,
    ])
    assert.ok(stopped[0] > 10)
    assert.deepEqual(stopped.slice(1), [32100, false, '教学用'])
    await p.close()
    const other = await pilot(1180, 780, 0)
    await other.wait(() => messages.self.action === 'idle')
    assert.deepEqual(
      await other.p.evaluate(() => [
        !!messages.self.lightRun,
        !!messages.brief.career.lightsBook,
        messages.brief.career.designs[0].name,
        messages.self.credits,
      ]),
      [false, false, '教学用', 32100],
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      prev ? 'old protocol / signed profile / upgraded server' : 'legacy profile',
      'undock, cancel before owner, coast after exit and reload',
      stopped,
    )
  },
  { gpu: false, states: [state], serverBinary: prev ? resolve(prev) : undefined },
)
