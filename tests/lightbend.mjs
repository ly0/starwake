import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot),
      b = await charter(pilot, 1, 1236, 802)
    const id = await a.read(() => messages.self.id)
    const selector = '#modules [data-flight="2"][data-gear-type="shade"]'
    const other = () => b.wait((k) => messages.scene.entities.some((x) => x.id === k), id)
    await other()
    await a.wait((q) => document.querySelector(q), selector)
    await a.snapshot('before')
    await a.click(selector)
    await a.wait(
      (q) =>
        messages.self.optics?.device === 7117 &&
        document.querySelector(q)?.getAttribute('aria-pressed') === 'true',
      selector,
    )
    await b.wait((k) => !messages.scene.entities.some((x) => x.id === k), id)
    await b.snapshot('empty')
    const x = await a.read(() => messages.self.optics)
    assert.equal(x.steady - x.since, 900000)
    await a.wait(() => messages.scene.entities.some((e) => e.id === messages.self.id))
    await a.wait(() => document.querySelector('canvas[data-light-bend=active]'))
    await a.wait((t) => messages.scene.frame > t + 10, await a.read(() => messages.scene.frame))
    await a.snapshot('hidden')
    await a.shortcut('survey', 'x')
    await a.wait(() => document.querySelector('.ct-survey')?.innerText.includes('解除光隐'))
    await a.stable('desk')
    await a.close()
    await a.p.keyboard.press('F3')
    await a.wait(() => !messages.self?.optics?.device && messages.self.optics?.calibrate > 0)
    await other()
    await a.wait(() => !document.querySelector('canvas[data-light-bend=active]'))
    await a.snapshot('cycle')
    await b.snapshot('named')
    const after = await a.read(() => messages.self.optics)
    assert.equal(after.ready - after.calibrate, 12000)
    await a.click(selector)
    await a.wait(() => messages.survey?.status?.includes('冷却'))
    await a.wait(() => !messages.self?.optics?.calibrate, 0, 23000)
    await a.snapshot('restart')
    await a.wait(() => !messages.self.optics, 0, 22000)
    await a.p.keyboard.press('F3')
    await a.wait(() => messages.self.optics?.device === 7117)
    await b.wait((k) => !messages.scene.entities.some((x) => x.id === k), id)
    await a.snapshot('back')
    assert.deepEqual(errors, [])
    console.log('PASS two observers, active shutter, 15 min, 18s, 30s, re-entry')
  },
  await chartworld('veil'),
)
