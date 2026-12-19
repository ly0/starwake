import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { environment } from '../web/regions.js'
import { readFile } from 'node:fs/promises'
const catalog = JSON.parse(await readFile(new URL('../internal/sim/catalog.json', import.meta.url)))
for (let i = 0; i < 4096; i++)
  assert.equal(environment(i).globe, (catalog.sectors[i % 16].globe + Math.floor(i / 64)) % 4)

const items = Array(18).fill(0)
items[6] = 15
items[7] = 4
items[14] = 2
const states = [{ Docked: true, Credits: 100000, Career: { standing: 100, items } }]
const gpu = !process.env.SW_SURFACE_LOW
await game(
  async (pilot) => {
    const { p, wait, click, open, tab, action, snapshot } = await pilot(1500, 892, 0)
    const press = (selector, name) =>
      p
        .locator(selector + ' button')
        .filter({ hasText: name })
        .first()
        .click()
    const pane = (name) => press('.surfaceModes', name)
    const yes = () => click('#checkAction [data-do=yes]')
    await open('industry')
    await tab('surface')
    await wait(
      () => messages.planet?.details.length === 12 && document.querySelector('#surveySurface .geoPin'),
    )
    await p.waitForTimeout(850)
    await snapshot(gpu ? 'surface-ocean' : 'surface-safe')
    assert.equal(await p.locator('#surveySurface canvas').isVisible(), gpu)
    const viewport = await p.locator('#surveySurface').boundingBox()
    const first = await p.locator('.geoPin.chosen').boundingBox()
    await p.mouse.move(viewport.x + 70, viewport.y + 130)
    await p.mouse.down()
    await p.mouse.move(viewport.x + 154, viewport.y + 198, { steps: 12 })
    await p.mouse.up()
    await p.waitForTimeout(220)
    const rotated = await p.locator('.geoPin.chosen').boundingBox()
    assert.ok(Math.abs(rotated.x - first.x) > 32)
    await p.locator('.siteSelector button').nth(0).click()
    await wait(() => document.querySelector('.surveyTitle')?.innerText.includes('潮汐礁'))
    await action('buildPost')
    await yes()
    await wait(() => messages.brief.career.outposts?.[0].site === 0)
    assert.equal(await p.evaluate(() => messages.brief.career.items[6]), 10)
    await pane('设施管理')
    await press('.surfaceReadout', '扩建')
    await wait(
      () =>
        messages.brief.career.outposts[0].level[0] === 2 &&
        messages.planet.ref === messages.brief.career.outposts[0].ref,
    )
    await pane('仓库与能源')
    await press('.surfaceReadout', '充能')
    await wait(() => messages.brief.career.outposts[0].fuel === 12)
    await pane('生产线')
    await press('.geoCount', /^3$/)
    await press('.surfaceReadout', '启动作业')
    await wait(() => messages.brief.career.outposts[0].schedule.left === 3)
    await snapshot(gpu ? 'surface-running' : 'surface-running-safe')
    await tab('holdings')
    await wait(() => document.querySelector('.colonyAsset'))
    await snapshot('surface-bases')
    for (const idx of [2, 3, 1]) {
      await p.locator('.biomes button').nth(idx).click()
      await wait((i) => messages.planet.globe === i && document.querySelector('.geoPin.chosen'), idx)
      await p.waitForTimeout(700)
      await snapshot('surface-' + idx)
      await tab('holdings')
    }
    await press('.colonyAsset', '管理')
    await wait(() => document.querySelector('.geoRun'))
    await action('stopPost')
    await yes()
    await wait(() => !messages.brief.career.outposts[0].schedule.left)
    assert.equal(await p.evaluate(() => messages.brief.career.outposts[0].fuel), 11)
    await pane('设施管理')
    await action('retirePost')
    await yes()
    await wait(() => !messages.brief.career.outposts?.length)
    await wait(() => document.querySelector('[data-do=buildPost]'))
    await p.reload()
    await wait(() => messages.brief?.career?.items[6] === 10)
    assert.equal(await p.evaluate(() => messages.brief.career.outposts), undefined)
    console.log(
      'PASS 4096 worlds, globe rotation, construction, power, expansion, production, cancel and dismantle',
      gpu ? 'WebGL' : 'fallback',
    )
  },
  { gpu, states },
)
