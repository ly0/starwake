import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { p, wait, click, close, stable, snapshot, read } = a
    const pair = () =>
      read(() => {
        const c = messages.brief.career
        return [c.active, c.equipment.ships[6], c.lockers[0].fit]
      })
    const open = async () => {
      await p.keyboard.press('i')
      await a.tab('fleet')
      await click('.shelf-track .shelf-item:has-text("琉璃塔")')
      await wait(() => document.querySelector('[data-reserve="6"]'))
      await snapshot('hold')
      await click('[data-reserve="6"] [data-go="skills"]')
      await a.arrive('clinic')
      await wait(() => document.querySelector('[data-saved-starter]')?.textContent.includes('琉璃塔'))
      await stable('custody')
    }
    await open()
    const [h, x, y] = await pair()
    assert.equal(h, 6)
    assert.notEqual(x, y)
    await a.trade('reclaimStarter')
    await wait((y) => messages.brief.career.equipment.ships[6] === y, y)
    assert.deepEqual(await pair(), [6, y, x])
    await stable('taken')
    await close()
    await open()
    await a.trade('reclaimStarter')
    await wait((x) => messages.brief.career.equipment.ships[6] === x, x)
    assert.deepEqual(await pair(), [6, x, y])
    assert.deepEqual(errors, [])
    console.log('PASS sister ships, both directions of exchange, fit and active hull preserved')
  },
  await chartworld('sisters'),
)
