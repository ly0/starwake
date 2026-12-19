import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
const gpu = !process.argv.includes('--flat')
await game(
  async (pilot, errors) => {
    const { p, wait } = await pilot(1536, 922, 0)
    const key = (k) => p.keyboard.press(k)
    const menu = p.locator('#context')
    const remote = p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]')
    const station = p.locator('#rows [data-select=port]')
    const glass = p.locator('#way-glass')
    let point
    const status = () =>
      p.evaluate(() => {
        const e = messages.scene.entities.find((e) => e.id === messages.self.id)
        return [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
          e.x,
          e.y,
          e.z || 0,
        ]
      })
    const before = await status()
    if (gpu) {
      await key('Alt+n')
      await glass.waitFor({ state: 'visible' })
      await remote.click({ button: 'right' })
      await menu.waitFor({ state: 'visible' })
      await key('Escape')
      await menu.waitFor({ state: 'hidden' })
      assert(await glass.isVisible())
      await key('Escape')
      await glass.waitFor({ state: 'hidden' })
      await key('t')
    }
    await wait(() => document.body.classList.contains('tactical'))
    const empty = async (same = false) => {
      if (!same)
        point = await p.evaluate(() => {
          for (const y of [533, 401, 362, 630, 219, 686])
            for (const x of [550, 320, 1090, 465, 923]) {
              const el = document.elementFromPoint(x, y)
              if (el.closest('#viewport') && !el.closest('button')) return [x, y]
            }
        })
      assert(point, 'expected empty space beside popup')
      await p.mouse.click(...point)
    }
    const dismiss = async (popup, label) => {
      await popup.waitFor({ state: 'visible' })
      await empty()
      await popup.waitFor({ state: 'hidden' })
      await p.waitForTimeout(580)
      assert.deepEqual(await status(), before, label)
      console.log('dismiss', label, await status())
    }
    await remote.click({ button: 'right' })
    await dismiss(menu, 'remote')
    await station.click({ button: 'right' })
    await dismiss(menu, 'station')
    await key('Shift+F10')
    await dismiss(p.locator('#sky-menu'), 'sky')
    await empty(true)
    await wait(() => messages.self.action === 'move')
    await wait(() =>
      messages.scene.entities.some((e) => e.id === messages.self.id && Math.hypot(e.x, e.y) > 0.2),
    )
    assert.notDeepEqual(await status(), before)
    console.log('moving', await status())
    assert.deepEqual(errors, [])
    console.log('PASS context dismissals do not issue a movement; normal next tactical click does')
  },
  { gpu, states: [{ Sector: 0 }] },
)
