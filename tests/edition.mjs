import assert from 'node:assert/strict'
import { game } from './harness.mjs'

let requests = 0
let target = ''
async function prepare(p) {
  await p.addInitScript(() => {
    const Real = window.WebSocket
    window.WebSocket = class extends Real {
      constructor(...args) {
        super(...args)
        window.testDisconnect = () => this.close()
      }

      send(data) {
        if (typeof data === 'string') {
          const message = JSON.parse(data)
          if (message.op === 'join') (window.joinBuilds ??= []).push(message.clientBuild)
        }
        super.send(data)
      }
    }
  })
  await p.route(/^http:\/\/127\.0\.0\.1:\d+\/$/, (route) => {
    if (route.request().isNavigationRequest()) return route.continue()
    requests++
    return route.fulfill({
      contentType: 'text/html',
      body: '<meta name="application-version" content="' + target + '" />',
    })
  })
}

await game(
  async (pilot, errors) => {
    const { p, wait, click, close, snapshot } = await pilot(1270, 810)
    const gear = '.tools [data-page=settings]'
    const action = '[data-do=refreshEdition]'
    const version = await p.locator('meta[name=application-version]').getAttribute('content')
    const started = await p.evaluate(() => performance.timeOrigin)
    target = version
    await click(gear)
    await wait(() => document.querySelector('#sw-render-info'))
    assert.equal(requests, 1)
    assert.equal(await p.locator(action).isVisible(), false)
    await close()
    target = '998.1.2'
    await p.evaluate(() => window.testDisconnect())
    await wait(() => document.querySelector('.tools .edition-ready'))
    assert.equal(requests, 2)
    const build = Number(version.split('.')[1])
    assert.deepEqual(await p.evaluate(() => window.joinBuilds), [build, build])
    await click(gear)
    await p.locator(action).waitFor({ state: 'visible' })
    await snapshot('available')
    assert.match(await p.locator(action).innerText(), /998\.1\.2/)
    assert.match(await p.locator('.render-check > span').first().innerText(), new RegExp(version))
    await click(action)
    await wait(() => document.querySelector('dialog[open] [role=alertdialog]'))
    await snapshot('confirm')
    await click('[data-do=no]')
    assert.equal(await p.evaluate(() => performance.timeOrigin), started)
    await p.setViewportSize({ width: 390, height: 800 })
    await snapshot('narrow')
    const rect = await p.locator(action).boundingBox()
    assert(rect && rect.x >= 0 && rect.x + rect.width <= 390)
    await click(action)
    await Promise.all([p.waitForEvent('load'), click('[data-do=yes]')])
    await wait(() => messages.self && messages.brief)
    assert.notEqual(await p.evaluate(() => performance.timeOrigin), started)
    assert.deepEqual(errors, [])
    console.log('PASS same version, reconnect detection, deferred update, narrow screen and explicit refresh')
  },
  { prepare },
)
