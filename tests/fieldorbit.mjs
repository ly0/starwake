// Start an isolated server from a real deployment in a disposable world.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import registry from '../internal/sim/territory.json' with { type: 'json' }

const facilities = [5069, 5129, 5346, 5347, 5348, 5349, 6833, 6834, '6834-built']
const towers = registry.articles.filter((a) => a.role === 'tower').map((a) => a.id)
const small = [5006, 5020, 5009, 5048, 5056, 5042]
const rounds = process.argv.includes('--towers')
  ? towers
  : process.argv.includes('--network')
    ? facilities
    : [...small, ...facilities]
for (const form of rounds) {
  const id = parseInt(form, 10)
  const tower = towers.includes(form)
  const permanent = facilities.includes(form) || tower
  const key = permanent ? id : id === 5020 ? 5020 : 5006
  const fixture = await chartworld(permanent ? 'plant' + form : id === 5020 ? 'leap' : 'depot')
  const post = Object.values(fixture.universe.yards).find((x) => x.item === key)
  assert(post)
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
      await wait(
        (k) =>
          messages.scene?.entities.some(
            (e) => e.kind === (k > 5062 ? 'habitat' : 'depot') && e.variant === k,
          ),
        id,
      )
      const entity = await p.evaluate(
        (k) =>
          messages.scene.entities.find(
            (e) => e.kind === (k > 5062 ? 'habitat' : 'depot') && e.variant === k,
          ),
        id,
      )
      if (permanent) {
        const radius = { 5129: 45000, 5346: 11000, 5347: 7000, 5348: 25000, 5349: 7000 }
        assert.equal(entity.rimM, tower ? item.stats.rim : radius[id] || 650)
        const state = form === 6834 ? 'frame' : [5346, 5347, 5349].includes(id) ? 'standby' : 'active'
        assert.equal(entity.machinery, state)
      }
      const row = p.locator('#rows [data-select="' + entity.id + '"]').first()
      await row.click({ timeout: 9000 })
      await p.keyboard.press('v')
      await wait((k) => document.querySelector('#world').dataset.casting === String(k), id, 13000)
      await p.mouse.move(749, 371)
      await p.waitForTimeout(1380)
      await snapshot('pilot-' + form)
      await p.keyboard.press('Control+F9')
      await wait(() => document.body.classList.contains('clean-view'))
      await p.waitForTimeout(430)
      await snapshot('field-' + form)
      await p.mouse.move(564, 466)
      await p.mouse.down()
      await p.mouse.move(913, 611, { steps: 17 })
      await p.mouse.up()
      await p.waitForTimeout(640)
      await snapshot('stern-' + form)
      assert.deepEqual(errors, [])
      console.log('PASS in-world model', id, entity.name, entity.rimM, entity.machinery || '')
    },
    { ...fixture, serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
