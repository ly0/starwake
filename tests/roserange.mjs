// A station with address zero must support both automatic pilotage
// and a one-off stand-off, independently of the account's S shortcut.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const traces = new Map()
const prepare = (p) => {
  const trace = []
  traces.set(p, trace)
  p.on('websocket', (w) =>
    w.on('framesent', ({ payload }) => {
      const { op, item, origin, rangeKm, value } = JSON.parse(payload)
      if (['arrivalOrbit', 'transferOrbit', 'slip', 'approach', 'dock', 'jump'].includes(op))
        trace.push([op, origin, item, value, rangeKm || 0])
    }),
  )
}
const states = Array.from({ length: 3 }, () => ({ Orbit: 2 }))
await game(
  async (pilot, errors) => {
    for (let scenario = 0; scenario < 3; scenario++) {
      const { p, wait, click, snapshot } = await pilot(1430, 888, scenario)
      const sent = traces.get(p)
      const key = (k) => p.keyboard.press(k)
      const dial = p.locator('#helm-rose')
      const pick = async () => {
        await click('#tabs [data-filter=system]')
        await click('[data-directory="1"]')
        await click('#rows [data-address="0"]')
        await key('Backquote')
        await key('s')
        assert.equal(await dial.getAttribute('data-active'), 'nearGate')
        assert.equal(await dial.getAttribute('data-target'), 'way-0')
      }
      if (scenario) {
        await click('#tabs [data-filter=asteroid]')
        await p.locator('#rows .asteroid[data-select]').first().click({ button: 'right' })
        await click('#context [data-context=distance]')
        await p.fill('#slipRange', '29')
        await click('form[data-form=slipRange] button')
        await p.locator('#dialog').waitFor({ state: 'hidden' })
        await p.reload()
        await wait(() => messages.scene?.sector.orbit === 2 && messages.self?.action === 'idle')
      }
      await pick()
      const saved = scenario ? 29 : 0
      assert.equal(await dial.getAttribute('data-km'), String(saved))
      if (!scenario) assert.match(await dial.locator('.cr-detail').innerText(), /引航/)
      if (scenario === 1) {
        await key('Home')
        assert.match(await dial.locator('.cr-detail').innerText(), /引航/)
        await key('ArrowUp')
        assert.equal(await dial.getAttribute('data-km'), '1')
        assert.match(await dial.locator('.cr-detail').innerText(), /信标/)
        await key('End')
        assert.equal(await dial.getAttribute('data-km'), '100')
        await key('Shift+ArrowDown')
        await key('Shift+ArrowDown')
      }
      const km = scenario === 1 ? 90 : saved
      await snapshot('port-' + km)
      assert.deepEqual(sent, [])
      if (scenario === 2) {
        await key('Escape')
        await key('s')
      } else await key('Enter')
      await wait(() => messages.self.action === 'cross', null, 9700)
      await wait(
        () => messages.self.action === 'idle' && !messages.self.docked && !messages.scene.sector.orbit,
        null,
        24000,
      )
      assert.deepEqual(sent, [[km ? 'arrivalOrbit' : 'transferOrbit', 1, 2, 0, km]])
      const gap = await p.evaluate(() => {
        const { self, scene } = messages
        return window.testGap(
          scene.entities.find((e) => e.id === self.id),
          scene.entities.find((e) => e.kind === 'station'),
        )
      })
      assert.equal(await p.evaluate(() => Number(localStorage.swSlipRange || 0)), saved)
      if (km) assert.ok(Math.abs(km - gap) < 0.05, 'station arrival ' + gap)
      else assert.ok(Number.isFinite(gap) && gap >= 0)
      await snapshot('arrival-' + km)
      await p.close()
      console.log('PASS station 0 without docking', { km, gap, saved })
    }
    assert.deepEqual(errors, [])
  },
  { states, gpu: !process.argv.includes('--flat'), prepare },
)
