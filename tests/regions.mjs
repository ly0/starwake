import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { environment, scenery } from '../web/regions.js'
import { regions } from '../web/galaxy.js'
const sample =
  process.env.SW_REGIONS?.split(',').map(Number) ||
  (process.env.SW_HULL ? regions.map((r) => r.capital) : Array.from({ length: 16 }, (_, i) => i))
const vessel = (id) => (process.env.SW_HULL ? Number(process.env.SW_HULL) : id % 8)
assert.equal(new Set(scenery.map((r) => r.sky)).size, 16)
const states = sample.map((id) => ({ Sector: id, Career: { owned: 255, active: vessel(id) } }))
const presets = new Set()
for (let i = 0; i < 4096; i++) {
  const r = environment(i)
  assert.ok(r.radius < 0.5 && r.radius > 0.1 && r.ring <= 1 && r.ring >= 0)
  presets.add(r.group + ' ' + r.world.name)
}
assert.equal(presets.size, 64)
await game(
  async (pilot) => {
    for (const [i, id] of sample.entries()) {
      const { p, wait, snapshot } = await pilot(1536, 900, i)
      const r = environment(id)
      await wait(
        ([id, sky, map, ship]) =>
          document.querySelector('#world').dataset.hull === String(ship) &&
          messages.scene.sector.id === id &&
          [sky, map].every((key) =>
            performance
              .getEntriesByType('resource')
              .some((e) => e.name.endsWith('/media/' + key + '.webp')),
          ),
        [id, r.sky, r.world.map, vessel(id)],
      )
      await p.waitForTimeout(1150)
      await snapshot('region-' + id)
      await p.keyboard.press('h')
      await p.waitForTimeout(340)
      await snapshot('stars-' + id)
      console.log('Rendered', id, r.world.name, r.sky)
      await p.close()
    }
  },
  { states },
)
