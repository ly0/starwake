// Run only on a fresh random loopback port, never in a player's world.
// Requires the project dependencies, the installed game and Google Chrome.
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { chromium } from 'playwright'
import { openLobby } from './lobby.mjs'

process.umask(0o077)
const model = await openLobby(0)
const { origin, rooms, game } = model
const issues = []
let browser
try {
  const status = await (await fetch(origin + '/status')).json()
  assert.equal(status.scenarios, 26)
  assert.equal(status.workshops, 38)
  assert.equal(status.edition, '0.512.12')
  assert.deepEqual(game.catalog.map(x => x.plan.id), Array.from({length:26}, (_, i) => i + 1))
  browser = await chromium.launch({channel:'chrome', headless:true, args:['--enable-gpu','--enable-unsafe-swiftshader']})
  const c = await browser.newContext({locale:'zh-CN', serviceWorkers:'block', viewport:{width:1440,height:900}})
  const allowed = url => {
    const u = new URL(url)
    if (u.protocol === 'blob:' || u.protocol === 'data:') return true
    return u.origin === origin || [...rooms.values()].some(r => r.live?.origin === u.origin.replace('ws:', 'http:'))
  }
  c.on('request', req => { if (!allowed(req.url())) issues.push(req.method() + ' outside exercise') })
  c.on('response', res => { if (res.status() >= 400) issues.push(res.status() + ' ' + new URL(res.url()).pathname) })
  c.on('page', p => {
    p.on('pageerror', e => issues.push(e.message))
    p.on('websocket', ws => { if (!allowed(ws.url())) issues.push('outside socket') })
  })
  const link = n => origin + '/?plan=' + n
  async function selected(p, n) {
    await p.locator('#base:visible #roster button[aria-current=true][data-pick="' + n + '"]').waitFor()
    await p.waitForURL(link(n))
    assert.equal(await p.innerText('#name'), game.catalog[n-1].plan.name)
    assert.equal(await p.locator('#roster button').count(), 26)
    assert(await p.evaluate(() => !localStorage.swPilot && !sessionStorage.swGuest))
  }
  async function create(n) {
    const p = await c.newPage()
    await p.goto(link(n))
    await selected(p, n)
    return p
  }
  async function inFlight(p, n) {
    const area = p.locator('#arena:visible iframe')
    await area.waitFor()
    await p.waitForFunction(() => document.querySelector('#space iframe')?.src.includes('/training.html'))
    const f = await (await area.elementHandle()).contentFrame()
    await f.locator('#world').waitFor()
    await f.locator('.op-center').waitFor()
    assert(await f.evaluate(() => !!sessionStorage.swGuest && !localStorage.swPilot))
    assert.equal(p.url(), link(n))
    const room = [...rooms.values()].find(r => r.live?.origin === new URL(f.url()).origin)
    assert.equal(room.live.plan, n)
    assert.equal(room.live.wing.seats.length, game.catalog[n - 1].plan.team - 1)
    return room
  }
  async function leave(p) {
    await p.click('#back')
    await p.click('#leave')
    await p.locator('#base:visible #embark:enabled').waitFor()
    await p.click('#off')
    await p.waitForFunction(() => document.querySelector('#splash p').textContent.includes('已结束'))
    await p.close()
  }
  const a = await create(1)
  for (const {plan} of game.catalog) {
    await a.click('#roster [data-pick="' + plan.id + '"]')
    await selected(a, plan.id)
  }
  await a.reload()
  await selected(a, 26)
  assert.equal(rooms.size, 1)
  await a.click('#roster [data-pick="1"]')
  const b = await create(22)
  assert.equal(rooms.size, 2)
  assert([...rooms.values()].every(r => !r.live))
  await a.click('#embark')
  const solo = await inFlight(a, 1)
  await b.click('#embark')
  const fleet = await inFlight(b, 22)
  assert.notEqual(solo.live.origin, fleet.live.origin)
  const source = fleet.live
  await b.reload()
  assert.equal(await inFlight(b, 22), fleet)
  assert.equal(fleet.live, source)

  // The same public address in a fresh tab should never join a live seat.
  const other = await create(22)
  assert.equal(rooms.size, 3)
  const idle = [...rooms.values()].find(r => !r.live)
  await other.close()
  idle.last -= 13 * 60 * 1000
  await model.expire()
  assert.equal(rooms.size, 2)
  const tmp = solo.live.path
  await leave(a)
  await assert.rejects(stat(tmp), {code:'ENOENT'})
  assert.equal(rooms.size, 1)
  assert((await fetch(source.origin)).ok)
  const second = source.path
  await leave(b)
  assert.equal(rooms.size, 0)
  await assert.rejects(stat(second), {code:'ENOENT'})
  assert.deepEqual(issues, [])
  console.log('PASS', status.edition, browser.version(), '26 selections, two independent worlds, 15 wingmen, bookmarks, reload, idle expiry and cleanup')
} finally {
  await browser?.close()
  await model.close()
}
