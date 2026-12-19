// A released server can be supplied to test the bridge from its own
// signed checkpoint. Without that file both boots use the current build.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { game } from './harness.mjs'
import { bench } from './pressdesk.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const previous = process.env.SW_BEFORE_PRESS
const dir = await mkdtemp(join(tmpdir(), 'relay-press-'))
const serverBinary = previous ? resolve(previous) : join(dir, 'original')
const ship = pack(starter({ catalog }))
const states = [0, 1].map((k) => ({
  Docked: true,
  Credits: 40000,
  Career: {
    equipment: { order: 1, ships: [ship], loyalty: [320, 0, 0, 0, 0, 0] },
    ranks: catalog.skills.map((_, i) => (i === 13 ? 2 : 0)),
  },
}))
try {
  if (!previous) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  await game(
    async (pilot, errors, companion, restart) => {
      const old = await companion(0)
      old.send('partTrade', { mode: 'buy', item: 77, value: 2, price: 5300, ref: 2, origin: 1 })
      old.send('brief', { mode: 'parts', item: 77 })
      const until = Date.now() + 6000
      while (old.parts?.stock?.[77] !== 2) {
        assert.ok(Date.now() < until, 'first server produced no receipt')
        await new Promise((r) => setTimeout(r, 63))
      }
      const oldID = old.self.id
      const saved = await restart()
      const archive = saved.find((r) => r.Credits === 34700)
      assert.ok(archive)
      assert.equal(archive.Career.equipment.ships[0], ship)
      const a = await pilot(1440, 860, 0)
      const first = bench(a)
      assert.deepEqual(
        await a.p.evaluate(() => [
          messages.self.id,
          messages.brief.parts?.[77],
          messages.brief.career.ranks[13],
        ]),
        [oldID, 2, 2],
      )
      await first.open()
      await first.submit('buy')
      await first.state('make')
      await first.act('buyMissing')
      const invoice = await first.enabled('make')
      await first.submit('make')
      const job = (await first.state('deliver')).ledger.jobs[0]
      assert.ok(job.end > job.start)
      const owner = await pilot(1360, 810, 1)
      const other = bench(owner)
      await other.open()
      const blank = await other.desk()
      assert.ok(!blank.ledger.jobs?.length && !blank.ledger.blueprints?.length)
      await other.submit('buy')
      await other.act('activity', 'pack')
      await other.submit('pack')
      await owner.wait(() => messages.brief.printCargo === 1)
      await owner.p.close()
      await a.p.close()
      const restart1 = await restart()
      const retained = restart1.find((r) => r.Credits === 31200 - invoice.quote.cost)
      assert.equal(retained.Career.equipment.loyalty[0], 320)
      const b = await pilot(1222, 774, 0)
      const restored = bench(b)
      await restored.open()
      const again = await restored.state('deliver')
      const live = again.ledger.jobs[0]
      assert.deepEqual(
        [live.id, live.plate, live.start, live.end, live.inputs, live.paid],
        [job.id, job.plate, job.start, job.end, job.inputs, job.paid],
      )
      await restored.finish()
      await b.wait(() => messages.brief.parts?.[77] === 3)
      await b.p.close()
      await restart()
      const c = await pilot(1164, 753, 0)
      const verify = bench(c)
      await verify.open()
      const final = await verify.state('make')
      assert.equal(final.ledger.log.filter((r) => r.mode === 'deliver').length, 1)
      assert.ok(!final.ledger.jobs?.length)
      assert.deepEqual(
        await c.p.evaluate(() => [
          messages.self.id,
          messages.self.credits,
          messages.brief.parts[77],
          messages.brief.career.equipment.ships[0],
        ]),
        [oldID, 31200 - invoice.quote.cost, 3, ship],
      )
      const d = await pilot(921, 640, 1)
      const carried = bench(d)
      await carried.open()
      await carried.state('store')
      assert.deepEqual(await d.p.evaluate(() => [messages.brief.printCargo, messages.self.freight]), [1, 1])
      await carried.submit('store')
      await d.wait(() => !messages.brief.printCargo && !messages.self.freight)
      assert.deepEqual(errors, [])
      console.log(
        'PASS four isolated server boots, two pilots, prior inventory and ship, durable active production, one delivery, one private carried print',
        previous ? 'previous build' : 'same build',
      )
    },
    { states, serverBinary, gpu: false },
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
