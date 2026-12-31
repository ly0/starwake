// Render the nine orbital cities through the same registry and server used
// for play. Each run creates and removes its own isolated test directory.
import assert from 'node:assert/strict'
import { installationRadius } from '../web/stationgauge.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import registry from '../internal/sim/territory.json' with { type: 'json' }

const fixture = await chartworld('shore')
const types = registry.articles.filter((a) => a.role === 'haven' && a.branch === 'haven')
assert.equal(types.length, 9)
for (const model of types) {
  const seed = structuredClone(fixture)
  const port = Object.values(seed.universe.yards).find((x) => x.title === '鹭岛')
  const core = registry.articles.find((x) => x.branch === 'heart' && x.stats.key === model.stats.key)
  if (model.stats.size === 2) {
    // No large trading service in a medium harbour.
    delete port.parts
    delete port.paid
    port.fuel = 0
  }
  port.item = model.id
  port.kernel = core.id
  port.title = model.name.split(' · ')[0]
  // Put the frigate in the certified berth so even the medium model is
  // entered and left by a pilot in a compatible ship.
  Object.assign(seed.states[0], { Docked: true, citadel: port.id, X: 0, Y: 0, Z: 0 })
  const id = 'yard-' + port.id.toString(16)
  await game(async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1600, 1000, 0)
    const berth = () =>
      wait(
        (site) =>
          messages.self.docked &&
          messages.self.citadel === site.id &&
          document.querySelector('#services .sliphead strong')?.innerText === site.title,
        port,
      )
    await berth()
    const loaded = p.waitForResponse((r) => r.url().endsWith('/art/mill/' + model.id + '.bin') && r.ok(), {
      timeout: 18000,
    })
    await p.keyboard.press('d')
    await loaded
    await wait(
      (x) =>
        messages.self?.tether?.source === x &&
        messages.self.tether.active &&
        document.querySelector('#world')?.dataset.shore === '1',
      id,
    )
    const check = await p.evaluate((x) => {
      const yard = messages.scene.entities.find((e) => e.id === x)
      return [yard.variant, yard.rimM, yard.name, messages.self.tether.gap]
    }, id)
    assert.deepEqual(check.slice(0, 3), [model.id, installationRadius(model.id), port.title])
    assert(check[3] >= 500 && check[3] <= 750)
    const row = p.locator('#rows [data-select="' + id + '"]').first()
    await row.click()
    await p.keyboard.press('v')
    await p.mouse.move(768, 323)
    await p.waitForTimeout(1730)
    await snapshot('view-' + model.id)
    await p.keyboard.press('Control+F9')
    await wait(() => document.body.classList.contains('clean-view'))
    await p.waitForTimeout(340)
    assert(!(await p.locator('#shore-link').isVisible()))
    await snapshot('city-' + model.id)
    await p.keyboard.press('Control+F9')
    // Launching close to the hull puts the ship inside the docking ring.
    // Wait for the actual handoff, even if both views finished loading early.
    await wait(() => !messages.self.portClock?.hold)
    await row.click({ button: 'right' })
    await p.locator('#context [data-context=citadelDock]').click()
    await berth()
    assert.deepEqual(errors, [])
    console.log('PASS', model.id, port.title, check[1], 'm, undock, live art, link, view, clean lens and dock')
  }, seed)
}
