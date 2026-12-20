// Real docking acceptance. Relocate a synthetic pilot within the ring
// before first login. Never modify a message or move the hull in flight.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const still = process.argv.includes('--still')
const titan = process.argv.includes('--titan')
const pod = process.argv.includes('--pod')
const small = process.argv.includes('--small')
const disabled = process.argv.includes('--off')
const stage = pod ? 'sunforgePod' : titan ? 'sunforgeTitan' : 'sunforge'
const seed = await chartworld(stage)
const owner = seed.states[0]
const port = Object.values(seed.universe.yards).find((x) => x.title === '白鹿天垒')
assert.equal(port.way, owner.Orbit)
const here = [owner.X, owner.Y, owner.Z].map((x, i) => (x || 0) - port.pad[i])
const k = 1 - (2.45 - 0.667) / Math.hypot(...here)
;[owner.X, owner.Y, owner.Z] = here.map((x, i) => port.pad[i] + k * x)
for (const part of seed.states) part.Law = {}
seed.prepare = async (page) => {
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((off) => {
    if (off) localStorage.swPortFilm = 'false'
    window.receipts = []
    window.testOnSnapshot = (message) => {
      const v = message.owner || message
      if (v.dockEntry) receipts.push({ id: v.id, ...v.dockEntry })
    }
    window.stages = []
    new MutationObserver(() => {
      const phase = document.querySelector('#world')?.dataset.mooring || ''
      if (phase !== (stages.at(-1)?.phase || '')) stages.push({ phase, at: performance.now() })
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-mooring'] })
  }, disabled)
}
await game(async (pilot, errors) => {
  const { p, click, wait, snapshot } = await pilot(...(small ? [390, 844] : [1600, 1000]), 0)
  const target = '#rows [data-select="yard-' + port.id.toString(16) + '"]'
  await wait(() => messages.self.tether?.active && messages.self.tether.gap === 667)
  if (small) await click('#overview [data-act=collapseList]')
  // The compact public grid is coarser than the private berth range.
  // Check the rendered readouts as well as the final server receipt.
  await p.locator(target).click()
  const plate = '.marker[data-entity="yard-' + port.id.toString(16) + '"] .tag small'
  await wait(() => document.querySelector('#subject')?.textContent.includes('白鹿天垒'))
  const parts = [target, '#subject']
  if (!small) parts.push(plate)
  await p.waitForTimeout(320)
  for (const selector of parts) assert.match(await p.locator(selector).textContent(), /667 m/, selector)
  await p.locator(target).click({ button: 'right' })
  await click('#context [data-context=citadelDock]')
  await wait(() => messages.self.docked && document.querySelector('[data-act=bay-memo]'))
  const read = () =>
    p.evaluate(() => ({
      note: document.querySelector('.dock-memo')?.innerText,
      receipts,
      stages,
      service: !!document.querySelector('#services [data-act=undock]:enabled'),
      hold: messages.self.portClock?.hold,
      docked: messages.self.docked,
      port: messages.self.dockName,
    }))
  const v = await read()
  console.log('entry', v)
  assert(v.docked && v.hold > 0 && !v.service)
  assert.equal(v.port, '白鹿天垒')
  assert.equal(v.receipts[0].id, seed.pilotIds[0])
  assert.equal(v.receipts[0].gap, 667)
  assert.equal(v.receipts[0].final, 667)
  assert(!v.receipts[0].automatic && v.receipts[0].citadel)
  assert(v.receipts[0].ticks <= 1)
  assert.match(v.note, /圈内接入/)
  const get = (phase) =>
    wait((phase) => document.querySelector('#world').dataset.mooring === phase, phase, 9000)
  if (!still && !disabled) {
    await get('guide')
    await snapshot('entry-' + stage + '-start')
  }
  if (small && !still && !disabled) {
    const rect = await p.locator('#services').boundingBox()
    assert(rect.y + rect.height < 0.44 * (await p.viewportSize()).height)
    await click('[data-act=bay-services]')
    assert(await p.locator('#services .slipServices').isVisible())
  }
  await click('[data-act=bay-memo]')
  const expanded = (await read()).note
  assert.match(expanded, /仅折航/)
  assert.match(expanded, /667 m/)
  if (!still && !disabled) {
    await get('brake')
    await snapshot('entry-' + stage + '-brake')
    await get('seat')
    await snapshot('entry-' + stage + '-seat')
    await wait(() => !document.querySelector('#world').dataset.mooring)
    assert.deepEqual(
      (await read()).stages.map((x) => x.phase),
      ['guide', 'brake', 'seat', ''],
    )
  } else {
    await p.waitForTimeout(800)
    assert.deepEqual((await read()).stages, [])
  }
  await snapshot('entry-' + stage + '-ready')
  assert.equal(await p.locator('[data-act=bay-replay]').count(), still ? 0 : 1)
  // Read the live acceptance through the hangar receipt, not a
  // synthetic journal. This includes an admission already in range.
  await click('#services [data-act=port-book]')
  await wait(() => messages.portbook?.book?.serial && document.querySelector('.visit-plot[data-mounted]'))
  const last = await p.evaluate(() => messages.portbook.book.entries[0])
  assert.equal(last.name, '白鹿天垒')
  assert.equal(last.kind, 'local')
  assert.equal(last.path.at(-1)[1], 667)
  assert.equal(last.ticks || 0, v.receipts[0].ticks || 0)
  await snapshot('entry-' + stage + '-ledger')
  await click('#dialog [data-do=close]')
  await wait(() => messages.self.docked && !document.querySelector('.visit-plot'))
  if (!still) {
    await click('[data-act=bay-replay]')
    await get('guide')
    assert((await read()).docked)
    if (!small) {
      await click('[data-act=bay-works]')
      await wait(() => !document.querySelector('#world').dataset.mooring)
    }
  }
  await wait(() => !messages.self.portClock?.hold && document.querySelector('#services [data-act=undock]:enabled'))
  assert((await read()).service)
  await p.reload()
  await wait(() => messages.self?.docked && document.querySelector('#services [data-act=undock]'))
  await p.waitForTimeout(1100)
  const again = await read()
  assert(!again.note && !again.stages.length && again.docked)
  if (!small && !still && !pod) {
    await click('.tools [data-page=settings]')
    const control = 'button[data-do=portFilm]'
    await click(control)
    assert.equal(await p.evaluate(() => localStorage.swPortFilm), disabled ? 'true' : 'false')
    await click(control)
    assert.equal(await p.evaluate(() => localStorage.swPortFilm), disabled ? 'false' : 'true')
  }
  assert.deepEqual(errors, [])
  console.log('PASS berth, ring clearance, controls, replay, reconnect', stage, { still, disabled, small })
}, seed)
