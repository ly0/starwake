// Exercise actual links from the read-only index. After mounting each
// panel, check the destination *and* make sure no order was sent.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const legacy = process.argv.indexOf('--legacy')
const options = { gpu: false, states: [{ Sector: 0, Orbit: 0, Docked: true }] }
if (legacy > 0) options.serverBinary = process.argv[legacy + 1]
await game(async (pilot, errors) => {
  const { p, wait } = await pilot(1404, 850, 0)
  p.on('pageerror', (e) => console.error(e.message, e.stack?.slice(0, 320)))
  const dirs = await p.evaluate(async () => {
    const api = await import('/panels.js')
    const { library } = await import('/docksearch.js')
    const catalog = await (await fetch('/catalog.json')).json()
    const local = {
      catalog,
      scene: messages.scene,
      self: messages.self,
      brief: messages.brief,
      features: messages.features || {},
    }
    // Test even those tabs that an earlier server should keep hidden.
    local.features = {
      ...window.testPanelFeatures,
      pilotage: true,
      inertia: true,
      wing: true,
      rescue: true,
      relaySurvey: true,
    }
    const rows = library(local, api.panelDirectory(local))
    const raw = WebSocket.prototype.send
    window.namesSent = new Set()
    WebSocket.prototype.send = function (message) {
      if (typeof message === 'string') namesSent.add(JSON.parse(message).op)
      return raw.call(this, message)
    }
    return rows.filter((r) => r.target?.page).map((r) => [r.key, r.name, r.target.page, r.target.opts.tab])
  })
  const click = (q) => p.locator(q).first().click({ timeout: 2100 })
  const blocked = []
  const permitted = [],
    started = performance.now()
  for (const [k, name, page, tab] of dirs) {
    await p.keyboard.press('Control+k')
    await p.locator('#pan-search[open]').waitFor({ timeout: 1400 })
    await p.locator('#pan-query').fill(name)
    await wait((word) => {
      const input = document.querySelector('#pan-query')
      return input.value === word && document.querySelector('#pan-search [data-pan="clear"]:not([hidden])')
    }, name)
    const row = p.locator('.pan-result[data-code="' + k + '"]')
    if (!(await row.count())) {
      blocked.push([k, name])
      await p.keyboard.press('Escape')
      continue
    }
    await row.click({ timeout: 2300 })
    assert.equal(await p.locator('.pan-copy h3').innerText(), name)
    await click('[data-action-index="0"]')
    await wait(
      ([page, tab]) => {
        const d = document.querySelector('#dialog')
        return (
          d.open &&
          d.dataset.page === page &&
          d.dataset.tab === tab &&
          !!d.querySelector('#content')?.innerText
        )
      },
      [page, tab],
      3500,
    ).catch((err) => {
      throw Error('Missing destination ' + k + ' ' + name + ' ' + err.message)
    })
    const content = await p.locator('#content').innerText()
    assert.ok(
      !/undefined|NaN|\[object Object\]/.test(content),
      'bad content ' + name + ' ' + content.slice(0, 112),
    )
    await p.keyboard.press('Escape')
    permitted.push(k)
    if (errors.length) throw Error(name + ' ' + errors[0])
    if (permitted.length % 20 === 0)
      console.log('reached', permitted.length, k, Math.round(performance.now() - started))
  }
  const check = await p.evaluate(() => [messages.self.docked, messages.self.credits, [...namesSent]])
  console.log('visible', permitted.length, 'not shown', blocked, 'ops', check)
  if (legacy < 0) assert.deepEqual(blocked, [])
  else
    assert.ok(
      blocked.every(([name]) => ['p-tasks-rescue', 'p-tasks-relaySurvey', 'p-fleet-wing'].includes(name)),
    )
  assert.ok(permitted.length > 180)
  assert.ok(check[0])
  assert.equal(check[1], 28500)
  assert.deepEqual(
    check[2].filter((k) => !['ping', 'brief', 'roster'].includes(k)),
    [],
  )
  console.log('PASS reachable panel links', permitted.length, 'mounted with no action orders')
}, options)
