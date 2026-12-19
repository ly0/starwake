// Read back the 3D centre vectors independently of UI projection or range text.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'

const key = gateKey(0, 16)
const orbit = gateWay(0, 16)
const row = '#rows [data-select="' + key + '"]'
const field = '#slipRange'
const states = [
  { Orbit: orbit, X: -7.8, Y: 10.4, Z: 166.333 },
  { Orbit: orbit, X: -7.8, Y: 10.4, Z: -180 },
  { X: 5, Y: 7 },
]
const traces = new Map()
const prepare = async (p) => {
  const orders = []
  traces.set(p, orders)
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op, rangeKm, origin, item, target, value } = JSON.parse(payload)
      if (['slip', 'jump', 'transferOrbit', 'arrivalOrbit', 'dock', 'approach'].includes(op))
        orders.push({ op, rangeKm, origin, item, target, value })
    }),
  )
  // Capture the actual transition packet. A Playwright round trip after
  // landing can be another simulation tick later, during inertial braking.
  await p.addInitScript((orbit) => {
    let flying = false, crossing
    window.testOnSnapshot = (q) => {
      if (q.type !== 'scene' || !q.owner) return
      if (['cross', 'slip'].includes(q.owner.action)) flying = true
      if (q.owner.action === 'cross') crossing = q.frame
      if (!flying || q.owner.action !== 'idle' || q.sector.orbit !== orbit) return
      const a = q.entities.find((e) => e.id === q.owner.id)
      const b = q.entities.find((e) => e.kind === 'gate')
      if (!a || !b) return
      flying = false
      window.firstLanding = [
        Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)),
        b.rimM / 1000, window.testGap(a, b), q.sector.id, !!q.owner.docked,
        crossing == null ? 0 : q.frame - crossing, q.owner.speed,
      ]
    }
  }, orbit)
}
const landed = async ({ p, wait }, requested, intergrid = false) => {
  await wait(() => window.firstLanding, null, 24000)
  const [centre, rim, gap, sector, docked, frames, speed] = await p.evaluate(() => window.firstLanding)
  // Inter-grid transfers commit after frame N is published. The first
  // visible fix has already coasted for N+1 at the fixture's 1.8 s time
  // constant. Local slip exits are published in the exit frame itself.
  assert.equal(frames,intergrid ? 1 : 0)
  const drag = Math.exp(-frames * 0.2 / 1.8)
  if (intergrid) assert.equal(speed,Math.round(100 * drag))
  const expected = requested - 0.1 * 1.8 * (1 - drag)
  assert.ok(
    rim > 0 && Math.abs(gap - expected) < 0.016 && Math.abs(centre - expected - rim) < 0.016,
    JSON.stringify({ centre, rim, gap, expected }),
  )
  assert.equal(sector, 0)
  assert.equal(docked, false)
  console.log('PASS arrival', { centre, rim, gap, expected })
}
await game(
  async (pilot, errors) => {
    const distance = async ({ p, click }, name) => {
      await p.locator(name).first().click({ button: 'right' })
      await click('#context [data-context=distance]')
      await p.locator(field).waitFor({ state: 'visible' })
    }
    const save = async ({ p, click }, km) => {
      await p.fill(field, km)
      await click('form[data-form=slipRange] button')
      await p.locator('#dialog').waitFor({ state: 'hidden' })
      assert.equal(await p.evaluate(() => localStorage.getItem('swSlipRange')), km || null)
    }
    for (let i = 0; i < 2; i++) {
      const u = await pilot(1490, 930, i)
      const { p, wait, click, snapshot } = u
      const press = (key) => p.keyboard.press(key)
      await click(row)
      await distance(u, row)
      assert.equal(await p.inputValue(field), '')
      for (const invalid of ['1', '101', '3.5']) {
        await p.fill(field, invalid)
        assert.equal(await p.locator(field).evaluate((el) => el.checkValidity()), false)
      }
      await p.fill(field, '36')
      if (!i) await snapshot('settings')
      await save(u, '36')
      assert.deepEqual(traces.get(p), [])
      await press('Backquote')
      await press('s')
      const dial = p.locator('#helm-rose')
      assert.equal(await dial.getAttribute('data-km'), '36')
      assert.match(await dial.locator('.cr-detail').innerText(), /33.5 km/)
      for (const k of ['Shift+ArrowDown', 'ArrowDown']) await press(k)
      assert.equal(await dial.getAttribute('data-km'), '30')
      assert.deepEqual(traces.get(p), [])
      if (!i) await snapshot('manual')
      if (i) {
        await press('Escape')
        await press('s')
      } else await press('Enter')
      const km = i ? 36 : 30
      await wait((n) => messages.self.action === 'align' && messages.self.orbitKm === n, km, 4000)
      assert.equal(await p.evaluate(() => localStorage.swSlipRange), '36')
      assert.equal(await p.evaluate(() => messages.self.energy), 100)
      await wait((n) => messages.self.action === 'slip' && messages.self.orbitKm === n, km, 5000)
      if (!i) await snapshot('in-flight')
      await landed(u, km)
      assert.deepEqual(
        traces.get(p).map(({ op, target, origin, item, rangeKm }) => [op, target, origin, item, rangeKm]),
        [['slip', key, 1, orbit, km]],
      )
      await distance(u, row)
      await save(u, '')
      await p.close()
    }
    const u = await pilot(1512, 964, 2)
    const { p, click, wait, snapshot } = u
    const dial = p.locator('#helm-rose')
    await distance(u, '#rows [data-select=port]')
    await save(u, '27')
    const remote = p.locator('#rows [data-hop="' + key + '"]')
    await remote.scrollIntoViewIfNeeded()
    const r = await remote.boundingBox()
    await p.mouse.move(Math.round(r.x + 112), Math.round(r.y + r.height / 2))
    await p.mouse.down()
    await dial.waitFor({ state: 'visible', timeout: 4000 })
    assert.equal(await dial.getAttribute('data-target'), 'way-' + orbit)
    await p.keyboard.press('Escape')
    await p.mouse.up()
    await p.waitForTimeout(210)
    assert.equal(await remote.evaluate((n) => n.classList.contains('selected')), false)
    await click('#tabs [data-filter=system]')
    await click('[data-directory="0"]')
    await click('#rows [data-address="16"]')
    await click('#rose-open')
    await click('#helm-rose [data-op=nearGate]')
    assert.equal(await dial.getAttribute('data-km'), '27')
    await p.keyboard.press('Shift+ArrowUp')
    assert.equal(await dial.getAttribute('data-km'), '32')
    await snapshot('remote')
    assert.deepEqual(traces.get(p), [])
    await click('#helm-rose .cr-confirm')
    await wait(() => messages.self.action === 'cross', null, 7600)
    await landed(u, 32, true)
    assert.equal(await p.evaluate(() => localStorage.swSlipRange), '27')
    assert.deepEqual(
      traces.get(p).map(({ op, origin, value, rangeKm }) => [op, origin, value, rangeKm]),
      [['arrivalOrbit', 1, orbit, 32]],
    )
    assert.deepEqual(errors, [])
    await snapshot('arrival')
    console.log(
      'PASS local gate, default range and override, navigation entry and cross-grid stop before gate',
    )
  },
  { gpu: process.argv.includes('--gpu'), states, prepare },
)
