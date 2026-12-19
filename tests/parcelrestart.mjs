// Only disposable profiles. The first process can be a previous release.
// The harness upgrades in a separate temporary directory at every restart.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { game } from './harness.mjs'
import { btn, screen } from './parcelpilot.mjs'
import { pack, starter } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const previous = process.env.SW_BEFORE_PARCEL
const generation = Number(process.env.SW_PARCEL_VERSION || 142)
assert.ok([140, 141, 142].includes(generation))
const dir = await mkdtemp(join(tmpdir(), 'quay-legacy-'))
const serverBinary = join(dir, 'first')
const ship = pack(starter({ catalog }))
const initial = 1000000000
const states = [0, 1].map(() => ({
  Docked: true,
  Credits: initial,
  Career: {
    equipment: { order: 1, ships: [ship], loyalty: [320, 0, 0, 0, 0, 0] },
    ranks: catalog.skills.map((_, i) => (i === 13 ? 2 : 0)),
  },
}))
const until = async (fn) => {
  const start = Date.now()
  while (!fn()) {
    assert.ok(Date.now() - start < 9000, 'missing receipt from private server')
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}
try {
  if (previous) await copyFile(resolve(previous), serverBinary)
  else execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  await game(
    async (pilot, errors, companion, restart) => {
      const prior = await companion(0),
        id = prior.self.id
      prior.send('partTrade', { mode: 'buy', item: 77, value: 2, price: 5300, ref: 2, origin: 1 })
      prior.send('brief', { mode: 'parts', item: 77 })
      await until(() => prior.parts?.stock?.[77] === 2)
      let cost = 0
      if (generation >= 141) {
        const press = { action: 'buy', item: 77 }
        prior.send('brief', { mode: 'press', press })
        await until(() => prior.press?.quote?.key)
        const d = prior.press
        cost = d.quote.cost
        prior.send('press', { press, ref: d.ledger.ref + 1, origin: 1, target: d.quote.key })
        await until(() => prior.press?.done === 'buy')
      }
      const afterParts = initial - 5300 - cost
      const rows = await restart()
      assert.ok(rows.some((r) => r.Credits === afterParts && r.Career.equipment.ships[0] === ship))
      let a = await screen(pilot, 0)
      assert.deepEqual(
        await a.p.evaluate(() => [
          messages.self.id,
          messages.self.credits,
          messages.brief.parts[77],
          messages.brief.career.ranks[13],
        ]),
        [id, afterParts, 2, 2],
      )
      await a.enter()
      if (generation >= 141) {
        assert.equal(await a.p.evaluate(() => messages.parcel.sellable[177]), generation === 141 ? 0 : 1)
        await a.hit('.pq-depts [data-kind=plate]')
        await a.hit('.pq-choice[data-id="177"]')
        await a.wait(() => messages.parcel?.key === 177)
        if (generation === 141)
          assert.ok(
            await a.p
              .locator('.pq-actionset ' + btn('pack'))
              .first()
              .isDisabled(),
          )
        await a.hit('.pq-depts [data-kind=hull]')
        await a.wait(() => messages.parcel?.key === 1)
      }
      await a.trade('dealer', 3, 0, '.pq-retail ' + btn('dealer'))
      await a.trade('use')
      await a.trade('offer', 1, 21900)
      await a.hit('.pq-tabs [data-id=book]')
      await a.trade('ask', 1, 19900)
      await a.trade('load')
      assert.equal(await a.stock(1), 0)
      await a.p.close()
      await restart()
      const b = await screen(pilot, 1)
      await b.enter()
      await b.wait(() => messages.parcel.offers?.length === 1 && messages.parcel.book?.length === 1)
      assert.equal(await b.stock(1), 0)
      await b.trade('takeAsk', 1, 0, '.pq-main ' + btn('takeAsk'))
      await b.hit('.pq-tabs [data-id=deeds]')
      await b.trade('accept', 1, 0, '.pq-main ' + btn('accept'))
      await b.p.close()
      await restart()
      a = await screen(pilot, 0)
      await a.enter()
      await a.wait(() => messages.parcel.cargo[1] === 1 && messages.self.freight === 80)
      assert.deepEqual(
        await a.p.evaluate(() => [
          messages.parcel.proceeds,
          messages.parcel.deeds?.length || 0,
          messages.parcel.open?.length || 0,
          messages.brief.parts[77],
        ]),
        [19900 + 21900, 0, 0, 2],
      )
      await a.trade('settle')
      await a.trade('store')
      assert.equal(await a.stock(1), 1)
      assert.equal(await a.p.evaluate(() => messages.parcel.credits), afterParts - 3 * 23800 + 19900 + 21900)
      const z = await screen(pilot, 1)
      await z.enter()
      assert.equal(await z.stock(1), 1)
      assert.equal(await z.p.evaluate(() => messages.parcel.deeds.length), 1)
      assert.equal(await z.p.evaluate(() => messages.parcel.credits), initial - 19900 - 21900)
      assert.deepEqual(errors, [])
      console.log(
        'PASS four boots, old wallet, slots, station, original status, offline escrow fill, preserved contract, cargo, cash',
        generation,
      )
    },
    { gpu: false, states, serverBinary },
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
