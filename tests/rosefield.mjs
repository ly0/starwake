import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const states = [true, false].map((miner) => {
  const ship = starter({ catalog })
  if (!miner) ship.slots[1] = 0
  return { Orbit: miner ? 0 : 14, Career: { equipment: { order: 1, ships: [pack(ship)] } } }
})
const gpu = !process.argv.includes('--flat')
const requests = new Map()
const prepare = (p) => {
  const sent = []
  requests.set(p, sent)
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op, target, value, rangeKm } = JSON.parse(payload)
      if (
        [
          'standby',
          'mine',
          'mineTo',
          'lock',
          'orbit',
          'approach',
          'transferOrbit',
          'arrivalOrbit',
          'dock',
          'jump',
          'slip',
        ].includes(op)
      )
        sent.push([op, target, value, rangeKm])
    }),
  )
}

await game(
  async (pilot, errors) => {
    const first = await pilot(1512, 945, 0)
    const { p, click, wait, snapshot } = first
    const sent = requests.get(p)
    const tab = '#tabs [data-filter=asteroid]'
    const target = '#rows [data-hop=way-2]'
    const wheel = '#helm-rose'
    const key = (k) => p.keyboard.press(k)
    const active = (op) =>
      p.locator(`${wheel}[data-active="${op}"]`).waitFor({ state: 'visible', timeout: 2800 })
    const inspect = async (op, el) => {
      await click('#rose-open')
      await click(wheel + ' [data-op=' + op + ']')
      await p.locator(el).waitFor({ state: 'visible', timeout: 3200 })
      await key('Escape')
      await p.locator(el).waitFor({ state: 'hidden', timeout: 3200 })
      assert.deepEqual(sent, [])
    }
    await click(tab)
    await click(target)
    await inspect('energy', '#drive-check[open]')
    await inspect('course', 'dialog.courser[open]')
    await inspect('longwave', '#longwave[open]')
    await key('Backquote')
    await key('v')
    await active('locateSky')
    await key('s')
    await active('depart')
    assert.equal(await p.locator(wheel + ' [data-op=depart]').getAttribute('aria-keyshortcuts'), 'D S')
    assert.equal(await p.locator(wheel).getAttribute('data-target'), 'way-2')
    assert.deepEqual(sent, [])
    await snapshot('belt-route')
    await key('Enter')
    await wait(() => messages.scene.sector.orbit === 2 && messages.self.action === 'idle', null, 33000)
    assert.deepEqual(sent, [['transferOrbit', undefined, 2, undefined]])
    await click(tab)
    const id = await p.locator('#rows .asteroid[data-select]').first().getAttribute('data-select')
    await click(`#rows [data-select="${id}"]`)
    await key('Backquote')
    await key('d')
    await active('mine')
    await p.waitForTimeout(460)
    assert.equal(sent.length, 1)
    await snapshot('ore')
    await key('Enter')
    await wait((n) => messages.self.action === 'mine' && messages.self.target === n, id)
    assert.deepEqual(
      sent.map(([op, target]) => [op, target]),
      [
        ['transferOrbit', undefined],
        ['mine', id],
      ],
    )
    await snapshot('extract')
    await p.close()
    const u = await pilot(1280, 800, 1)
    await u.click(tab)
    await u.click('#rows [data-select=o14-a5]')
    await u.click('#rose-open')
    const mine = u.p.locator(wheel + ' [data-op=mine]')
    assert.equal(await mine.getAttribute('aria-disabled'), 'true')
    await u.p.keyboard.press('d')
    await u.p.keyboard.press('Enter')
    assert.match(await u.p.locator('.cr-detail').innerText(), /采矿器/)
    await u.snapshot('no-equipment')
    await u.p.keyboard.press('Escape')
    await u.p.waitForTimeout(230)
    assert.deepEqual(requests.get(u.p), [])
    assert.deepEqual(errors, [])
    console.log('PASS course and power previews, 3.44 AU fold, contextual mining and missing miner guard', {
      gpu,
    })
  },
  { states, prepare, gpu },
)
