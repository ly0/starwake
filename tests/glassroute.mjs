import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
import { glassIndex } from '../web/glassfield.js'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1670, 950, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const glass = p.locator('#way-glass')
    const key = (k) => p.keyboard.press(k)
    const op = (k) => click('#way-glass [data-glass=' + k + ']')
    const check = async (label, id, i, docked = false) => {
      const found = await p.evaluate(() => ({
        id: messages.scene.sector.id,
        i: messages.scene.sector.orbit || 0,
        docked: !!messages.self.docked,
        gates: messages.scene.entities.filter((e) => e.kind === 'gate').length,
        stations: messages.scene.entities.filter((e) => e.kind === 'station').length,
      }))
      console.log(label, found)
      const port = id === 0 && (i === 0 || i === 18)
      assert.deepEqual(found, { id, i, docked, gates: port ? 0 : 1, stations: port ? 1 : 0 })
      await snapshot('glassroute-' + label)
    }
    const ready = async (id, grid, i) => {
      await wait(
        ([id, grid, i]) => {
          const root = document.querySelector('#way-glass:not([hidden])')
          return root?.dataset.origin === id + '/' + grid && root.dataset.way === String(i)
        },
        [id, grid, i],
      )
      await p.mouse.move(3, 120)
      await p.waitForTimeout(360)
      return await glass.locator('[data-glass=list]').innerText()
    }
    const menu = p.locator('#sky-menu')
    const seen = (i) =>
      wait(
        (i) =>
          document.querySelector(
            '#sky-menu:not([hidden]) [data-sk-row="' + i + '"][aria-pressed=true]',
          ),
        i,
      )
    await key('Alt+n')
    await ready(0, 0, 34)
    await op('ports')
    await ready(0, 0, 18)
    await check('home', 0, 0)
    await op('center')
    await wait(() => document.querySelector('#way-glass').dataset.pin === 'sky')
    await p.waitForTimeout(1660)
    await glass.locator('.wg-active i').click({ button: 'right' })
    await seen(18)
    await check('selection', 0, 0)
    await key('Escape')
    await ready(0, 0, 18)
    await op('warp')
    await wait(() => messages.self.action === 'cross')
    await glass.waitFor({ state: 'hidden' })
    await wait(() => messages.self.docked && messages.scene.sector.orbit === 18, null, 30000)
    await wait(
      () => document.querySelector('[data-act=wayGlass]').getAttribute('aria-pressed') === 'false',
    )
    await check('berth', 0, 18, true)
    await key('Alt+n')
    assert.match(await ready(0, 18, 34), /11\.55 AU/)
    await check('leaving', 0, 18, true)
    await key('Escape')
    await glass.waitFor({ state: 'hidden' })
    await key('Alt+n')
    await ready(0, 18, 34)
    assert.match(await glass.locator('[data-glass=warp]').innerText(), /只到门前/)
    await op('warp')
    await wait(() => messages.self.action === 'cross')
    await glass.waitFor({ state: 'hidden' })
    await wait(
      () =>
        !messages.self.docked &&
        messages.scene.sector.orbit === 34 &&
        messages.self.action === 'idle',
      null,
      30000,
    )
    assert.match(await ready(0, 34, glassIndex(0, 34).ports[0].i), /9\.50 AU/)
    await check('high', 0, 34)
    await p.waitForTimeout(1120)
    assert.equal(await p.evaluate(() => messages.self.action), 'idle')
    await key('Escape')
    await key('Shift+F10')
    await menu.waitFor({ state: 'visible' })
    await click('#sky-menu [data-sk-tab=stars]')
    await click('#sky-menu [data-sk-row="16"]')
    await click('#sky-menu [data-sky-op=first]')
    assert.match(await menu.innerText(), /本舰距门/)
    await click('#sky-menu [data-sky-op=depart]')
    await wait(
      () => messages.scene.sector.id === 16 && messages.self.action === 'idle',
      null,
      22000,
    )
    const arrival = gateWay(16, 0)
    await key('Alt+n')
    assert.match(await ready(16, arrival, glassIndex(16, arrival).ports[0].i), /30\.29 AU/)
    await check('received', 16, arrival)
    await key('Escape')
    assert.deepEqual(errors, [])
    console.log(
      'PASS remote station, hangar toggles, stopped at the gate, independent jump, receiving grid',
    )
  },
  { states: [{ Sector: 0 }] },
)
