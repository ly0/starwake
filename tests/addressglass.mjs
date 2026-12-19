import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, close } = await pilot(1680, 948, 0)
    const root = p.locator('#way-glass')
    const key = (k) => p.keyboard.press(k)
    const outbound = (code) => p.locator('#rows [data-hop="' + code + '"]').click()
    const address = (n) => p.locator('#rows [data-address="' + n + '"]').click()
    const sheet = (n) => click('[data-directory="' + n + '"]')
    const way = async (i, name = null) => {
      await wait(
        (i) => document.querySelector('#way-glass:not([hidden])')?.dataset.way === String(i),
        i,
      )
      assert.equal(await root.getAttribute('data-origin'), '0/0')
      const title = await root.locator('[data-glass=list]').innerText()
      if (name) assert.match(title, name)
      console.log(i, title.replaceAll('\n', ' '))
    }
    const gate = gateKey(0, 224)
    await outbound(gate)
    await key('Alt+n')
    await way(35, /39\.71 AU/)
    await key('ArrowDown')
    await wait(() => document.querySelector('#way-glass').dataset.pin === 'sky')
    await p.mouse.move(86, 700)
    await p.waitForTimeout(1600)
    await snapshot('address-far')
    await key('ArrowRight')
    await p.waitForTimeout(790)
    assert.notEqual(await root.getAttribute('data-way'), '35')
    // Explicitly choose that same gate again. Only a user action can
    // replace an optical choice, never the next overview update.
    await outbound(gate)
    await way(35)
    await click('#way-glass [data-glass=gates]')
    await outbound('o18-port')
    await way(18, /179,31[0-9] km/)
    assert.equal(await root.getAttribute('data-kind'), 'ports')
    await click('#tabs [data-filter=system]')
    await address(64)
    await way(33, /18\.22 AU/)
    await key('Escape')
    await root.waitFor({ state: 'hidden' })
    await sheet(1)
    await address(18)
    await click('#overview [data-act=wayGlass]')
    await way(18, /月面精炼所/)
    await key('ArrowDown')
    await p.mouse.move(88, 600)
    await p.waitForTimeout(1450)
    await snapshot('address-moon')
    await sheet(0)
    await address(224)
    await way(35, /39\.71 AU/)
    await click('#way-glass [data-glass=map]')
    await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('39.71 AU'))
    await snapshot('address-chart')
    await close()
    await way(35)
    await key('Escape')
    await sheet(1)
    await address(0)
    await key('Alt+n')
    await way(34, /11\.55 AU/)
    const state = await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.scene.entities.filter((e) => e.kind === 'gate').length,
      ['spool', 'cross'].includes(messages.self.action),
      !!messages.self.docked,
    ])
    assert.deepEqual(state, [0, 0, 0, false, false])
    assert.deepEqual(errors, [])
    console.log(
      'PASS overview and system directory → optical address → map, stable on frame updates, no helm commands',
    )
  },
  { states: [{ Sector: 0 }] },
)
