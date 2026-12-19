import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const { wait, set, read, hit, shortcut, stable } = a
    await shortcut('survey', 'x')
    await set('远征')
    await wait(() => document.querySelectorAll('.ct-track').length === 2)
    const q = await read(() => messages.survey)
    const t = q.paths.find((t) => t.sector === q.realm)
    assert.equal(t.jumps, 0)
    assert.equal(t.stage, 2)
    assert(q.paths.some((v) => v.low < 0.5 && v.jumps > 0))
    assert(q.paths.every((v) => !q.rows.some((r) => r.code === v.code)))
    await wait(() => document.querySelectorAll('.ct-stop').length > 1)
    assert.equal(await a.p.locator('.ct-top .ct-segments .selected').innerText(), '远征')
    await stable('journal')
    await set('预览航程')
    await wait(() => document.querySelectorAll('.ct-stop').length === 1)
    await hit('signal', '跃迁至线索')
    await wait(
      (id) => messages.survey?.room?.id === id && messages.scene?.sector?.orbit === messages.survey?.site,
      t.ref,
      123000,
    )
    await wait(() => document.querySelector('.ct-scene')?.innerText.includes('信使的遗书'))
    await stable('inlet')
    assert.deepEqual(errors, [])
  },
  await chartworld('trail'),
)
