import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { orbitalAddress } from '../web/reach.js'
import { stars } from '../web/galaxy.js'
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1536, 900)
    const op = (key) => click('#planet-desk [data-globe="' + key + '"]')
    const pick = (id) => click('#planet-desk [data-sphere="' + id + '"]')
    const desk = p.locator('#planet-desk')
    const sleep = (ms) => p.waitForTimeout(ms)
    await wait(() => messages.self && messages.scene && document.querySelector('[data-entity=port]'))
    await sleep(800)
    await snapshot('hud')
    await click('#planet-call')
    await pick(7)
    await sleep(850)
    const check = async () => {
      const view = await desk.evaluate((d) => [
        d.clientWidth,
        d.scrollWidth,
        d.clientHeight,
        d.scrollHeight,
        d.querySelector('canvas').hidden,
        d.querySelector('canvas').width,
      ])
      assert.ok(view[0] >= view[1] - 2 && view[2] >= view[3] - 2 && !view[4] && view[5] > 100, view.join(','))
    }
    await check()
    assert.match(await desk.locator('.pd-offset').innerText(), /距航标/)
    assert.match(await desk.locator('.pd-note').textContent(), /航标高度/)
    assert.equal(await desk.locator('[data-globe=descent]').isVisible(),false)
    await snapshot('ocean')
    await pick(18)
    await sleep(450)
    await snapshot('moon')
    await pick(8)
    await sleep(450)
    await snapshot('rings')
    await pick(4)
    await sleep(450)
    await snapshot('sun')
    const box = await desk.locator('canvas').boundingBox()
    await p.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width * 0.74, box.y + box.height * 0.6, { steps: 8 })
    await p.mouse.up()
    await op('reset')
    await p.setViewportSize({ width: 390, height: 774 })
    await sleep(320)
    await check()
    await snapshot('small')
    await p.setViewportSize({ width: 1536, height: 900 })
    await op('close')
    await p.keyboard.press('Shift+l')
    await pick(11)
    await sleep(600)
    await snapshot('temperate')
    const where = (host) => orbitalAddress(0, host)
    const arrival = async (host) => {
      await wait(
        (way) =>
          messages.scene.sector.orbit === way && messages.self.action === 'idle' && !messages.self.docked,
        where(host),
        46000,
      )
      await sleep(1650)
    }
    await desk.locator('select').selectOption('50')
    await op('travel')
    await wait(() => ['cross', 'spool'].includes(messages.self.action))
    await wait(() => messages.self.action === 'cross')
    await snapshot('crossing')
    await arrival(11)
    await snapshot('above')
    const initial = await p.evaluate(() => {
      const obj = messages.scene.entities.find((e) => e.id === messages.self.id)
      return [
        messages.scene.sector.name,
        messages.self.action,
        Math.hypot(obj.x, obj.y, obj.z || 0),
        document.querySelector('#skywatch .watch-subject').textContent,
      ]
    })
    console.log(initial)
    assert.ok(Math.abs(initial[2] - 50) < 0.5)
    assert.ok(initial[3].includes('VII'))
    await click('#planet-call')
    assert.equal(await desk.getAttribute('data-body'), '11')
    await pick(4)
    await op('align')
    await wait(() => messages.self.action === 'standby')
    await snapshot('aligned')
    await click('[data-act=commitFold]')
    await arrival(4)
    assert.equal(await p.locator('#deep-card [data-act=landingDesk]').count(),0)
    await snapshot('primary')
    await p.reload()
    await wait((way) => messages.self && messages.scene?.sector?.orbit === way, where(4))
    await click('#tabs [data-filter=system]')
    await click('[data-directory="2"]')
    assert.equal(await p.locator('#rows [data-address]').count(), stars[0].bodies.length + 1)
    const row = (n) => p.locator('#rows [data-address="' + n + '"]')
    await row(18).click({ button: 'right' })
    await snapshot('menu')
    await click('#context [data-flyto=above30]')
    await arrival(18)
    await snapshot('lunar')
    assert.match(await p.locator('#deep-card').innerText(),/临空导航/)
    await click('#tabs [data-filter=system]')
    await click('[data-directory="1"]')
    await row(0).click()
    await click('#commands [data-flyto="warp"]')
    await wait(
      () => !messages.scene.sector.orbit && !messages.self.docked && messages.self.action === 'idle',
      null,
      45000,
    )
    console.log(
      'PASS live survey preview, hover distances, warp at range, align, sun and moon travel, reconnect, return',
    )
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
