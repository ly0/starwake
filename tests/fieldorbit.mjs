// Start an isolated server from a real deployment in a disposable world.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import registry from '../internal/sim/territory.json' with { type: 'json' }

for (const id of [5006, 5020, 5009, 5048, 5056, 5042]) {
  const fixture = await chartworld(id === 5020 ? 'leap' : 'depot')
  const post = Object.values(fixture.universe.yards).find((x) => x.item === (id === 5020 ? 5020 : 5006))
  const item = registry.articles.find((x) => x.id === id)
  // Test other shapes at this same location, including those with very
  // different security conditions. This does not exercise placement rules.
  if (post.item !== id) {
    post.item = id
    post.title = item.name
    post.born = Math.min(post.born, post.finish - item.placement.wait)
  }
  await game(
    async (pilot, errors) => {
      const { p, wait, snapshot } = await pilot(1490, 930, 0)
      await wait((k) => messages.scene?.entities.some((e) => e.kind === 'depot' && e.variant === k), id)
      const entity = await p.evaluate(
        (k) => messages.scene.entities.find((e) => e.kind === 'depot' && e.variant === k),
        id,
      )
      const row = p.locator('#rows [data-select="' + entity.id + '"]').first()
      await row.click({ timeout: 9000 })
      await p.keyboard.press('v')
      await wait((k) => document.querySelector('#world').dataset.casting === String(k), id, 13000)
      await p.mouse.move(749, 371)
      await p.waitForTimeout(1380)
      await snapshot('pilot-' + id)
      await p.keyboard.press('Control+F9')
      await wait(() => document.body.classList.contains('clean-view'))
      await p.waitForTimeout(430)
      await snapshot('field-' + id)
      await p.mouse.move(564, 466)
      await p.mouse.down()
      await p.mouse.move(913, 611, { steps: 17 })
      await p.mouse.up()
      await p.waitForTimeout(640)
      await snapshot('stern-' + id)
      assert.deepEqual(errors, [])
      console.log('PASS in-world model', id, entity.name, entity.rimM)
    },
    { ...fixture, serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
