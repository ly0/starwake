import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const { p, shortcut, set, trade, peek, wait, stable, close } = await charter(pilot)
    await shortcut('survey', 'x')
    const at = await peek()
    assert.ok(!at.docked && at.service && !at.service.blocked, JSON.stringify(at.service))
    await set('勘探装配')
    await wait(() => document.querySelectorAll('.ct-kitseat').length === 3)
    const mounted = await trade('rackMount', '从货舱')
    assert.equal(mounted.pages.instruments.slots[2], 7067)
    assert.equal(mounted.balance, at.balance)
    assert.ok(!mounted.cargo[7067])
    await stable('moor')
    assert.equal((await trade('rackLeave')).cargo[7067], 1)
    await close()
    await shortcut('wing', 'a')
    const crew = await trade('bayIn', '从货舱')
    assert.equal(crew.pages.wing.crew.length, 1)
    assert.equal(crew.pages.wing.crew[0].model, 6606)
    await stable('drones')
    const recovered = await trade('bayOut')
    assert.deepEqual(recovered.cargo, at.cargo)
    assert.equal(recovered.balance, at.balance)
    for (const width of [820, 320]) {
      await p.setViewportSize({ width, height: 830 })
      await stable('narrow' + width)
    }
    assert.deepEqual(errors, [])
    console.log('PASS depot instrument, bay, cargo and conservation')
  },
  await chartworld('depot'),
)
