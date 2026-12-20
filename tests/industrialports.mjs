// Verify the three construction sites and two refineries through the same registry and server used
// for play. Each run creates and removes its own isolated test directory.
import assert from 'node:assert/strict'
import { installationRadius } from '../web/stationgauge.js'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import registry from '../internal/sim/territory.json' with { type: 'json' }

import { harborLabel, hangarName, launchOnly, sizeRestriction } from '../web/berthspec.js'
import catalogue from '../internal/sim/catalog.json' with { type: 'json' }

const types = registry.articles.filter(a => ['works','foundry'].includes(a.branch) && a.role === a.branch)
assert.deepEqual(types.map(a=>a.id),[5341,5342,5343,5344,5345])
for (const model of types) {
  const seed = await chartworld('dock' + model.id)
  const port = Object.values(seed.universe.yards).find(x => x.item === model.id)
  const site = { variant: model.id, size:model.stats.size }
  const kind = model.id <= 5343 ? '工程坞' : '精炼厂'
  assert.equal(harborLabel(site),['','','M','L','XL'][site.size]+' '+kind)
  for (const [i,h] of catalogue.hulls.entries()) {
    const allowed = !h.capital || model.id===5343 && h.capital===1 || model.id===5345 && i>=152 && i<=155
    assert.equal(!sizeRestriction(site,h),allowed,model.id+' '+i)
    assert.equal(launchOnly(site,h),model.id===5343 && h.capital===2 || model.id===5342 && h.capital===1)
  }
  const id = 'yard-' + port.id.toString(16)
  await game(async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1600, 1000, 0)
    const berth = () =>
      wait(
        (site) =>
          messages.self?.docked &&
          messages.self.citadel === site.id &&
          document.querySelector('#services .sliphead strong')?.innerText === site.title,
        port,
      )
    await berth()
    const status = await p.locator('#services .sliphead').innerText()
    assert(status.includes(harborLabel(site)),status)
    assert(status.includes(hangarName(site.size,site)),status)
    await snapshot('inside-' + model.id)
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
    // Tether can engage before the independent berth transfer has cleared.
    await wait(() => !messages.self.docked && !messages.self.portClock?.hold)
    await row.click({ button: 'right' })
    await p.locator('#context [data-context=citadelDock]').click()
    await berth()
    await p.reload()
    await berth()
    assert.deepEqual(errors, [])
    console.log('PASS', model.id, port.title, check[1], 'm, undock, live art, link, view, clean lens and dock')
  }, seed)
}
