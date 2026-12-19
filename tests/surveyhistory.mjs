// A gate formerly clear at 8 km above its reference plane is now
// eclipsed. File the old exposure, reconnect, and reopen the old plate.
import { game } from './harness.mjs'
import { award, restorePair } from '../web/triangulation.js'
import assert from 'node:assert/strict'
const record = { system: 28, star: 204, a: [36, 0, 0, 800], b: [1, 100, 0] }
const states = [
  { Sector: 28, Docked: true, Career: { serial: 5, exposure: { ...record, ref: 5 } } },
]
assert.equal(restorePair({ ...record, revised: true }).mask, 1)
await game(
  async (pilot) => {
    const { p, wait, action, click, snapshot } = await pilot(1600, 956, 0)
    const desk = async () => p.keyboard.press('Alt+t')
    const panel = p.locator('.ps-office')
    const verify = async (kind) => {
      await wait((k) => document.querySelector('.ps-office')?.dataset.record === k, kind)
      await wait(() => document.querySelector('.ps-film canvas')?.dataset.rendered === 'map')
      const body = await panel.innerText()
      assert.equal(await panel.getAttribute('data-quality'), '4')
      assert.match(body, /114\.875″/)
      assert.match(body, /原址/)
      await snapshot('interchange-historic-' + kind)
    }
    const balance = await p.evaluate(() => messages.self.credits)
    await desk()
    await verify('ready')
    await click('.ps-site[data-point=A] [data-do=psLens]')
    await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'r204')
    assert.match(await p.locator('#observatory').innerText(), /原址实测/)
    await snapshot('interchange-history-lens')
    await p.keyboard.press('Escape')
    await verify('ready')
    await action('psFile')
    await verify('archive')
    await p.reload()
    await wait(
      () =>
        messages.brief?.career?.plates?.length === 1 &&
        messages.self?.docked &&
        document.querySelector('#services button'),
    )
    const state = await p.evaluate(() => [messages.self.credits, messages.brief.career.plates[0]])
    assert.equal(state[0], balance + award(28, 4))
    assert.deepEqual(state[1], record)
    await desk()
    await click('.ps-ops button:first-child')
    await click('.ps-file')
    await verify('archive')
    console.log('PASS historical plate and award after a gate moved behind a planet')
  },
  { states, gpu: false },
)
