// Each pilot starts beside the same ore body in a separate, empty ship.
// Tenders and other players can change the body between frames. Check
// the owner's order and the corresponding dedicated bay in one snapshot.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { plates } from '../web/collectorplates.js'
import { shipModel } from '../web/shipkeys.js'
import { fromSeam } from './fieldseat.mjs'
import { game } from './harness.mjs'

const { hulls } = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const jobs = hulls.flatMap((h, i) => (['MB', 'EX'].includes(h.line) ? [i] : []))
assert.equal(jobs.length, 6)
const states = jobs.map((i) => {
  const fleet = Array(7).fill(0)
  fleet[(i - 8) >> 5] = 2 ** ((i - 8) % 32)
  return {
    Sector: 0,
    ...fromSeam(1.41, -0.98, 0.18),
    Docked: false,
    Hull: hulls[i].armor,
    Shield: hulls[i].shield,
    Career: { chapter: 3, owned: 254, active: i, fleet },
  }
})
await game(
  async (pilot, errors) => {
    for (const [index, id] of jobs.entries()) {
      const { p, wait, click, snapshot } = await pilot(1710, 1000, index)
      const model = shipModel(id)
      const [left, right] = plates[model]
      assert.ok(left[2] > 0 && right[2] < 0)
      assert.equal(await p.evaluate(() => messages.self.class), id)
      await wait(
        (m) =>
          performance
            .getEntriesByType('resource')
            .some((r) => r.name.endsWith('/media/hulls/' + m + '.bin')),
        model,
        25000,
      )
      await wait(async () => !(await import('/hulls.js')).modelUsage().pending)
      const [before, general] = await p.evaluate(() => [
        messages.self.oreBay.litres,
        messages.self.cargo,
      ])
      assert.equal(before, 0)
      await click('#tabs [data-filter=asteroid]')
      await click('#rows [data-select=o14-a3]')
      await p.keyboard.press('F2')
      await wait(
        () =>
          messages.self.mining?.target === 'o14-a3' &&
          messages.self.mining.taken > 0 &&
          messages.self.oreBay.litres > 0 &&
          messages.scene.cuts?.some((c) => c.ship === messages.self.id && c.rock === 'o14-a3'),
        null,
        25000,
      )
      const { mining: job, oreBay: bay, cargo } = await p.evaluate(() => messages.self)
      assert.equal(bay.capacity, hulls[id].miningHold)
      assert.equal(bay.ore[job.item], job.taken)
      assert.equal(bay.litres, 1000 * job.taken)
      assert.equal(cargo, general)
      await p.keyboard.press('Control+F9')
      await p.waitForTimeout(365)
      await snapshot('gather-' + hulls[id].code)
      await p.close()
      console.log('Collected', hulls[id].code, job.taken, bay.litres)
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS six working mining hulls, live mounts, public beam events and dedicated ore storage',
    )
  },
  { states },
)
