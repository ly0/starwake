// Real checkpoint. A close inspection needs to outlive its observed NPC;
// in duel mode a new selection may interrupt the hold without firing.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const seed = await chartworld('operation-3')
await game(
  async (pilot) => {
    const { p, click, snapshot, wait } = await pilot(1680, 990, 0)
    await wait(
      () => document.querySelector('#incident .op-hud') && messages.scene.rift?.objective?.plan === 3,
    )
    const rows = await p.evaluate(() => messages.scene.rift.objective.marks)
    const medic = rows.find((m) => m.role === 'medic')
    const nodes = rows.filter((m) => m.role === 'node')
    const attack = async (m, close) => {
      await p.keyboard.press('Shift+y')
      const key = (op) =>
        '.op-local [data-op-action="' + op + '"][data-op-target="' + m.id + '"]:enabled'
      await click(key('attack'))
      await wait((id) => messages.self?.sensors?.tracks?.some((t) => t.id === id), m.id)
      if (close) {
        if (!(await p.locator('.op-local').isVisible())) await p.keyboard.press('Shift+y')
        await click(key('view'))
        await wait((id) => document.querySelector('#world').dataset.operationFocus === id, m.id)
      } else {
        await click('#incident [data-op-camera=duel]')
        await wait((id) => document.querySelector('#world').dataset.encounterSubject === id, m.id)
      }
      await p.waitForTimeout(1650)
      await snapshot(m.role + '-tracking')
      const mode = m.role === 'node' ? 'node' : 'ship'
      await wait(
        (q) =>
          !messages.scene.rift.objective.marks.some((t) => t.id === q.id) &&
          document.querySelector('#world').dataset.rupture === q.mode,
        { id: m.id, mode },
        45000,
      )
      const state = await p.evaluate((id) => {
        const w = document.querySelector('#world').dataset
        return {
          receipt: messages.scene.effects?.some((q) => q.victim === id && q.effect === 'shatter'),
          remains: messages.scene.entities.some((e) => e.kind === 'wreck'),
          lock: !!messages.self.sensors?.tracks?.some((t) => t.id === id),
          retired: !w.encounterSubject && !w.operationFocus,
        }
      }, m.id)
      assert.deepEqual(state, { receipt: true, remains: true, lock: false, retired: true })
    }
    await attack(medic, true)
    await p.waitForTimeout(246)
    await snapshot('medic-dispersal')
    await wait(() => !document.querySelector('#world').dataset.rupture)
    await attack(nodes[0], false)
    await click('#incident .op-pins [data-op-target="' + nodes[1].id + '"]:not(.op-cycle)')
    await wait(
      (id) => {
        const world = document.querySelector('#world').dataset
        return world.encounterSubject === id && !messages.self.fire && !messages.self.sensors?.fire
      },
      nodes[1].id,
      2800,
    )
    assert(
      !(await p.evaluate((id) => messages.self.sensors?.tracks?.some((t) => t.id === id), nodes[1].id)),
    )
    await wait(() => !document.querySelector('#world').dataset.rupture)
    await snapshot('new-selection')
    console.log('PASS Chrome server losses, inspection, duel, no stale locks, live hand-off')
  },
  { ...seed, pilotNames: ['临潮'], gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
