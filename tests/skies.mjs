import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { stars } from '../web/galaxy.js'
import { worlds } from '../web/regions.js'
const views = (
  process.env.SW_VIEWS || '64.4,64.0,0.18,0.20,0.10,0.11,0.6,0.9,0.5,0.7,0.2,9.0,10.4,0.0'
).split(',')
const states = views.map((pair) => {
  const [Sector, Orbit] = pair.split('.').map(Number)
  return { Sector, Orbit }
})
await game(
  async (pilot, errors) => {
    for (const [index, { Sector, Orbit }] of states.entries()) {
      const { p, wait, snapshot } = await pilot(1536, 900, index)
      const a = stars[Sector],
        w = a.ways[Orbit]
      const maps = new Set([worlds[w[4]].map])
      if (w[3]) maps.add(worlds[a.ways[w[2] + 4][4]].map)
      if (a.star === 5 || Orbit === 4) maps.add('helium')
      await wait(
        ([id, way, maps]) =>
          messages.scene?.sector.id === id &&
          (messages.scene.sector.orbit || 0) === way &&
          maps.every((key) =>
            performance
              .getEntriesByType('resource')
              .some((e) => e.name.endsWith('/media/' + key + '.webp')),
          ),
        [Sector, Orbit, [...maps]],
      )
      await p.waitForTimeout(1320)
      assert.deepEqual(errors, [])
      const key = 'sky-' + Sector + '-' + Orbit
      await snapshot(key)
      await p.keyboard.press('h')
      await p.waitForTimeout(280)
      await snapshot(key + '-bare')
      console.log(key, [...maps].join(' '), a.name)
      await p.close()
    }
  },
  { states },
)
