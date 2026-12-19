// Commands run in Chrome against a real server, using two isolated accounts.
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
const stage = await chartworld('drifters')
await game(async (pilot, errors) => {
  const [a, b] = await Promise.all([charter(pilot), charter(pilot, 1, 1280, 800)])
  const { p, wait, read, click, stable, hit } = a
  await Promise.all([a, b].map((d) => d.wait(() => messages.survey?.recovery?.entries?.length >= 2)))
  const entry = await read(() => messages.survey.recovery.entries.find((x) => x.serial === 1))
  const foreign = await b.read(() => messages.survey.recovery.entries.find((x) => x.serial === 1))
  console.log('same wreck', entry.name, entry.gap, foreign.gap)
  assert.equal(foreign.target, entry.target)
  assert.equal(entry.access, 'own')
  assert(!entry.inside && !entry.cargo)
  assert(foreign.inside && foreign.cargo && foreign.access === 'other')
  const crew = await read(() => messages.survey.recovery.tools)
  assert.equal(crew[0].chance, 35)
  // Open from the overview, not a synthetic signal command.
  const line = '#rows [data-select="' + entry.target + '"]'
  await click(line)
  await p.keyboard.press('a')
  await wait(() => document.querySelector('.ct-hulk-choice.selected'))
  await stable('inspect')
  const chosen = async (d) =>
    d.read(() => JSON.parse(document.querySelector('.ct-hulk-choice.selected').dataset.meta).id)
  assert.equal(await chosen(a), entry.target)
  if (process.env.SW_INSPECT) {
    await hit('pilot', '跟随镜头')
    await wait(() => document.querySelector('#world').dataset.casting === '7619')
    await p.waitForTimeout(1100)
    await a.snapshot('scrapping')
    await p.keyboard.press('r')
    if (process.env.SW_SHORT) {
      assert.deepEqual(errors, [])
      return
    }
    await click(line)
    await p.keyboard.press('a')
  }
  await hit('siteAction', '锁定残骸')
  await wait(() => document.querySelector('.ct-salvage-aim').innerText.includes('锁定中'))
  await wait(() => messages.survey.recovery.entries.some((x) => x.serial === 1 && x.locked))
  await a.close()
  const slot = '#modules [data-gear-type="reclaimer"]'
  await p.keyboard.press('F3')
  await wait(() => messages.self.reclaim?.some((r) => r.slot === 2 && r.left <= 40))
  assert.equal(await p.locator(slot).getAttribute('aria-pressed'), 'true')
  assert(!(await b.read(() => messages.self.reclaim)))
  await a.snapshot('f3')
  await click(slot)
  await wait(() => !messages.self.reclaim)
  await p.keyboard.press('a')
  await hit('signal', '启动打捞')
  await wait(() => messages.survey.recovery.tools[0].seconds > 0)
  await stable('stripping')
  await b.shortcut('survey', 'x')
  await b.set('残骸')
  const pickOne = async (d, id) =>
    d.p
      .locator('.ct-hulk-choice')
      .filter({ has: d.p.locator('.ct-hulk-row>span:first-child').filter({ hasText: '0' + id }) })
      .first()
      .click()
  await pickOne(b, 1)
  assert.equal(await chosen(b), entry.target)
  await b.stable('foreign')
  await b.hit('signal', '确认取货')
  await b.click('#checkAction [data-do=no]')
  await b.wait(() => !document.querySelector('#checkAction [data-do=yes]')?.offsetWidth)
  await wait(() => messages.survey.recovery.entries.some((x) => x.serial === 1 && x.packed), null, 220000)
  const box = await read(() => messages.survey.recovery.entries.find((x) => x.serial === 1))
  assert.equal(await chosen(a), box.target)
  assert(box.packed && box.full && box.access === 'own')
  await b.wait(() => messages.survey.recovery.entries.some((x) => x.serial === 1 && x.packed))
  assert.equal(await chosen(b), box.target)
  await b.stable('crate')
  await hit('signal', '放弃货权')
  await click('#checkAction [data-do=yes]')
  await b.wait(() => messages.survey.recovery.entries.some((x) => x.serial === 1 && x.access === 'shared'))
  await b.hit('signal', '全部取走')
  await b.wait(() => !messages.survey.recovery.entries.some((x) => x.serial === 1))
  await wait(() => !messages.survey.recovery.entries.some((x) => x.serial === 1))
  assert.equal(await p.locator('.ct-hulk-choice.selected').count(), 0)
  assert.equal(await b.p.locator('.ct-hulk-choice.selected').count(), 0)
  console.log('recovered', entry.target, box.target, Object.keys(foreign.cargo))
  assert.deepEqual(errors, [])
}, stage)
