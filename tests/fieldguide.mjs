import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { wovenForms, vesselID, vesselInfo } from '../web/vessels.js'
import { readFile, stat } from 'node:fs/promises'

const catalog = JSON.parse(await readFile('internal/sim/catalog.json', 'utf8'))
const manifest = JSON.parse(await readFile('web/media/hulls/manifest.json', 'utf8'))
const roster = [
  { kind: 'warden' },
  { kind: 'guard' },
  { kind: 'trader' },
  { kind: 'pirate', id: 'p1' },
  { kind: 'pirate', id: 'p2' },
  ...[1, 2, 3].map((variant) => ({ kind: 'raider', variant })),
  { kind: 'trader', variant: 2 },
  { kind: 'trader', variant: 3 },
  { kind: 'trader', variant: 4 },
  ...['sentry', 'marshal', 'police'].map((flag) => ({ kind: 'guard', flag })),
]
for (const [offset, item] of roster.entries()) {
  const index = vesselID(item),
    info = vesselInfo(index, catalog)
  assert.equal(index, offset + 8)
  assert(info.length > 100 && info.code && info.tactic)
  assert(manifest[index].proxy > 0 && manifest[index].triangles > manifest[index].proxy)
  assert((await stat('tools/ship/hangar/' + info.art + '.blend')).size > 30000)
  assert((await stat('web/media/hulls/' + index + '.webp')).size > 4096)
}
assert.equal(vesselID({ kind: 'station' }), -1)
assert.equal(vesselID({ kind: 'player', class: 3 }), 3)
const gpu = !process.env.SW_GUIDE_LOW
await game(
  async (pilot) => {
    const { p, wait, click, open, tab, close, snapshot } = await pilot()
    const warnings = []
    p.on('console', (m) => {
      if (/Using horizon/.test(m.text())) warnings.push(m.text())
    })
    const press = (key) => p.keyboard.press(key)
    const select = (id) => click('#rows [data-select="' + id + '"]')
    const check = async (id) => {
      await wait(
        (n) => Number(document.querySelector('#dialog[open] .model-holder')?.dataset.model) === n,
        id,
      )
      assert.equal(await p.locator('.fieldguide .yard-heading h3').innerText(), vesselInfo(id, catalog).name)
      assert.equal(await p.locator('.fieldguide .model-holder canvas').count(), gpu ? 1 : 0)
      assert.equal(await p.locator('.size-line').count(), 2)
      assert.equal(await p.locator('.fieldguide .shelf-item').count(), roster.length + wovenForms.length)
      assert.match(
        await p.locator('.fieldguide').innerText(),
        new RegExp('/ ' + (roster.length + wovenForms.length) + '\\s*在轨'),
      )
    }
    await select('t1')
    await press('p')
    await check(10)
    assert.match(await p.locator('.vessel-signal[data-key="echo-t1"]').innerText(), /80 \/ 130/)
    await close()
    assert.equal(await p.locator('#rows .pirate[data-select]').count(), 0)
    // Use a second observer on a low-security belt. The high-security
    // station should never need a permanently hostile ship for this test.
    const patrol = await pilot(1320, 844, 0)
    await patrol.p.locator('#rows [data-select="o13-p2"]').first().click({ button: 'right' })
    await patrol.click('#context [data-context=inspect]')
    await patrol.wait(() => document.querySelector('#dialog[open] .model-holder')?.dataset.model === '12')
    await patrol.snapshot('hunter')
    await patrol.p.close()
    await select('g1')
    await click('#commands [data-act=inspect]')
    await check(9)
    if (gpu) {
      const box = await p.locator('.fieldguide canvas').boundingBox()
      await p.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.6)
      await p.mouse.down()
      await p.mouse.move(box.x + box.width * 0.61, box.y + box.height * 0.5, { steps: 8 })
      await p.mouse.up()
      await p.mouse.wheel(0, -128)
      await p.mouse.dblclick(box.x + box.width * 0.6, box.y + box.height * 0.55)
      await click('.vessel-signal .btn')
      await wait(
        () => !document.querySelector('#dialog').open && document.body.classList.contains('exterior'),
      )
      await press('r')
    } else await close()
    await open('scan')
    await tab('signals')
    for (const [i, id] of [9, 19, 20, 21, 10, 16, 17, 18, 11, 12, 13, 14, 15, 8, ...wovenForms].entries()) {
      await p.locator('.fieldguide .shelf-item').nth(i).click()
      await check(id)
      if (gpu)
        await wait(
          (i) =>
            performance
              .getEntriesByType('resource')
              .some((e) => e.name.endsWith((i >= 7615 ? '/soundings/' : '/hulls/') + i + '.bin')),
          id,
        )
      if (gpu && id >= 7615) {
        await p.waitForTimeout(525)
        await snapshot('woven-' + id)
      }
    }
    if (gpu) {
      const result = await p.evaluate(async () => {
        const { hull } = await import('/hulls.js')
        let visible = []
        for (let id = 8; id <= 21; id++) {
          const model = hull(id, true)
          const far = await model.userData.detail
          const detail = await model.userData.inspect()
          visible.push(far && detail && model.children[0].children.length >= 2)
          model.userData.release()
        }
        return visible
      })
      assert.deepEqual(result, Array(roster.length).fill(true))
    }
    if (gpu) {
      await click('.open-loft')
      await wait(() => document.querySelector('dialog.loft')?.dataset.ready?.startsWith('s7618 s'))
      await p.waitForTimeout(360)
      await snapshot('loom-scale')
      await click('[data-bench=close]')
      await wait(() => !document.querySelector('dialog.loft'))
    }
    await p
      .locator('.fieldguide .shelf-item')
      .nth(roster.length - 1)
      .click()
    await check(8)
    await snapshot('threshold-' + (gpu ? 'gpu' : 'low'))
    await click('.fieldguide [data-do=tab][data-tab=rift]')
    await wait(() => document.querySelector('#dialog').dataset.tab === 'rift')
    assert.deepEqual(warnings, [])
    console.log(
      'PASS 18 NPC vessels, 3 entry points, relative scale, real-time telemetry, ' +
        (gpu ? 'orbit, LOD, focus' : 'no-WebGL') +
        ', rift',
    )
  },
  { gpu, states: [{ Sector: 1, Orbit: 13, X: 46, Y: 19 }] },
)
