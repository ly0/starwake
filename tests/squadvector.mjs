import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const sent = []
async function prepare(p) {
  // Record orders on the wire without recording login or chat traffic.
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const c = JSON.parse(payload)
      if (
        (c.op === 'air' && c.mode !== 'query') ||
        ['move', 'cruise', 'stop', 'approach', 'slip', 'dock', 'jump', 'lock', 'attack'].includes(c.op)
      )
        sent.push(c)
    }),
  )
}
const row = (cmd, i) => '#flight-tubes [data-flight="' + cmd + '"]' + (i ? '[data-flight-id="' + i + '"]' : '')
const at = (e) => [e.x, e.y, e.z || 0]
const gap = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))

await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1440, 900, 0, 1, true)
    const base = new URL('/', p.url())
    const selected = (stage, id) =>
      wait(
        ([stage, id]) => {
          const d = document.querySelector('#viewport').dataset
          return (d.steering || '') === stage && (d.steeringFor || '') === (id || '')
        },
        [stage, id],
        5000,
      )
    const read = () =>
      p.evaluate(() => {
        const q = messages.wingStatus
        const u = q.crew[3]
        const e = messages.scene.entities.find((x) => x.id === u.vessel)
        const host = messages.scene.entities.find((x) => x.id === messages.self.id)
        return {
          self: messages.self.id,
          who: u.vessel,
          x: e?.x,
          y: e?.y,
          z: e?.z,
          gap: u.gap,
          host,
          separation: (host && e) ? window.testGap(host,e) : undefined,
          mode: u.order,
          run: u.flightId,
          point: u.destination,
          problem: q.problem,
          pilot: messages.self.action,
          count: q.load.tubes,
        }
      })
    await wait(
      () => messages.self?.class === 189 && !messages.self.docked && messages.wingStatus?.crew.length === 5,
    )
    const grip = '#flight-tubes [data-flight-grip]'
    const box = p.locator('#flight-tubes')
    const drag = async (x, y) => {
      const handle = await p.locator(grip).boundingBox()
      await p.mouse.move(handle.x + 7, handle.y + 16)
      await p.mouse.down()
      await p.mouse.move(x, y, { steps: 8 })
      await p.mouse.up()
      await wait(() => document.querySelector('[data-flight-grip]')?.getAttribute('aria-pressed') === 'true')
    }
    const homeBox = await box.boundingBox()
    await drag(1438, 896)
    await p.setViewportSize({ width: 1150, height: 710 })
    const inside = await box.boundingBox()
    assert(inside.x >= 8 && inside.y >= 8 && inside.x + inside.width <= 1143 && inside.y + inside.height <= 703)
    await p.setViewportSize({ width: 1440, height: 900 })
    await click(grip)
    assert.deepEqual(await box.boundingBox(), homeBox)
    await p.locator(grip).press('ArrowRight')
    assert.equal((await box.boundingBox()).x, homeBox.x + 8)
    await p.locator(grip).press('Home')
    assert.deepEqual(await box.boundingBox(), homeBox)
    await drag(437, 184)
    const placement = await box.boundingBox()
    assert(placement.x > 408 && placement.x < 445 && placement.y > 130 && placement.y < 187)
    await click(row('scramble'))
    await wait(() => messages.wingStatus?.crew.every((u) => u.vessel && u.flightId && !u.launchTicks))
    const start = await read()
    assert.equal(start.count, 5)
    const launch = await p.evaluate(() =>
      messages.wingStatus.crew.map((u) => [u.serial, u.tube, u.count, u.flightId, u.vessel]),
    )
    assert.equal(new Set(launch.map((u) => u[4])).size, 5)
    assert.deepEqual(
      launch.map((u) => u.slice(0, 3)),
      [
        [1, 1, 6],
        [2, 2, 6],
        [3, 3, 6],
        [4, 4, 12],
        [5, 5, 6],
      ],
    )
    assert(await p.locator(row('scramble')).isDisabled())
    console.log('PASS one order launched five independent formations at 36 members')
    await click(row('vector', 4))
    await selected('bearing', start.who)
    await p.keyboard.press('Escape')
    await selected('')
    await click(row('orders', 4))
    await click('#content [data-cmd="plotFlight"]')
    await selected('bearing', start.who)
    await p.mouse.click(838, 568, { button: 'right' })
    await selected('')
    await click(row('watch', 4))
    await wait(() => document.querySelector('canvas[data-squadron="12"]'))
    await p.waitForTimeout(1500)
    // Set a distant point, outside the automatic 2.5 km retrieval band.
    const x = 1080,
      y = 577
    await p.mouse.move(x, y)
    await p.mouse.wheel(0, 2230)
    await p.waitForTimeout(1500)
    const bearing = async () => {
      await p.keyboard.down('q')
      await selected('bearing', start.who)
      await p.mouse.click(x, y)
      await selected('tilt', start.who)
    }
    await bearing()
    await p.keyboard.up('q')
    await selected('')
    assert.deepEqual(
      sent.map((c) => c.mode || c.op),
      ['scramble'],
    )
    await bearing()
    await p.mouse.move(x, y - 147)
    await p.waitForTimeout(350)
    await snapshot('inclination')
    await p.mouse.click(x, y - 147)
    await p.keyboard.up('q')
    await selected('')
    await p.waitForTimeout(350)
    console.log(
      'orders',
      sent.map(({ op, mode, slot, x, y, z }) => [op, mode, slot, x, y, z]),
      await read(),
    )
    assert.deepEqual(
      sent.map((c) => [c.op, c.mode]),
      [
        ['air', 'scramble'],
        ['air', 'vector'],
      ],
    )
    assert.equal(sent[1].slot, 4)
    assert.equal(sent[1].runId, start.run)
    assert(sent[1].z > 0.1)
    await wait(() => messages.wingStatus?.crew[3]?.order === 'vector')
    const plan = await read()
    assert(plan.point?.length === 3)
    await snapshot('enroute')
    await wait(() => messages.wingStatus?.crew[3]?.order === 'hold', null, 90000)
    const end = await read()
    console.log('landing', end)
    assert.equal(end.pilot, start.pilot)
    assert.equal(end.run, start.run)
    assert(gap(at(end), plan.point) < 0.03)
    assert(gap(at(start), at(end)) > 1)
    // The endpoint is a centre vector. The wing instrument displays
    // surface clearance, including the carrier's launch envelope.
    assert(end.host?.rimM > 0)
    assert(gap(at(end), at(end.host)) > 2.5)
    assert(Math.abs(end.gap-end.separation)<0.02)
    assert(end.gap>2.5 && end.gap <= gap(at(end),at(end.host))-end.host.rimM/1000+0.02)
    assert(!end.point)
    console.log('PASS keyboard, both point buttons, cancellation, vertical vector on squadron 4 only')
    await snapshot('station')
    const context = p.context()
    const home = () => fetch(new URL('health', base)).then((r) => r.json())
    await p.close()
    for (let n = 0; n < 100 && (await home()).online; n++) await new Promise((r) => setTimeout(r, 80))
    assert.equal((await home()).online, 0)
    const next = await context.newPage()
    next.on('pageerror', (e) => errors.push(e.message))
    await prepare(next)
    next.setDefaultTimeout(11500)
    const joins = []
    next.on('websocket', (ws) =>
      ws.on('framereceived', ({ payload }) => {
        if (typeof payload !== 'string') return
        const m = JSON.parse(payload)
        if (m.type === 'welcome') joins.push(m.id)
      }),
    )
    await next.goto(new URL('?pilots=' + start.self, base).href)
    const chosen = next.locator('.pp-pilot.pp-target')
    assert.equal(await chosen.getAttribute('data-pilot'), start.self)
    assert.equal((await home()).online, 0)
    await chosen.click()
    await next.locator(row('link', 4)).waitFor()
    const restored = await next.locator('#flight-tubes').boundingBox()
    assert.equal(restored.x, placement.x)
    assert.equal(restored.y, placement.y)
    await next.locator(grip).click()
    assert.equal((await next.locator('#flight-tubes').boundingBox()).x, homeBox.x)
    console.log('PASS draggable panel, window clamp, keyboard, restore layout across tabs')
    await next.locator(row('link', 4)).click()
    await next.locator(row('recall', 4)).waitFor()
    assert.deepEqual(joins, [start.self])
    assert.equal((await home()).online, 1)
    console.log('PASS same pilot and one live connection, fourth squadron recovered')
    await next.locator(row('vector', 4)).click()
    await next.waitForSelector('#viewport[data-steering=bearing]', { state: 'attached' })
    await next.locator(row('recall', 4)).click()
    await next.waitForSelector('#viewport:not([data-steering])')
    await next.locator(row('recall', 4)).waitFor({ state: 'detached', timeout: 99000 })
    assert.deepEqual(
      sent.map((c) => c.mode || c.op),
      ['scramble', 'vector', 'link', 'recall'],
    )
    console.log('PASS original Chrome profile, selected same pilot, relink and physical landing after tab loss')
    assert.deepEqual(errors, [])
  },
  { ...(await chartworld('galleries')), prepare },
)
