// One physical server and two independent browser contexts for each circuit.
// Read only ordinary decoded snapshots. No browser writes into the simulation.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
const compact = process.argv.includes('--flat')
const prepare = (page) =>
  page.addInitScript(() => {
    window.ledger = { hits: {}, pulses: {}, owners: [] }
    window.testOnSnapshot = (q) => {
      if (q.type !== 'scene') return
      const l = window.ledger
      for (const e of q.effects || []) l.hits[e.seq] ??= { first: q.frame, ...e }
      for (const a of q.signals || []) l.pulses[a.seq] ??= { first: q.frame, ...a }
      const m = messages.self
      if (!m || l.owners.at(-1)?.f === q.frame) return
      l.owners.push({
        f: q.frame,
        fire: m.fire,
        lock: m.sensors?.fire,
        cool: m.cooldown,
        shield: m.shield,
        energy: m.energy,
        combat: m.combat,
        loaded: m.rack?.loaded?.[0],
        timer: m.law?.weapons,
      })
    }
  })
const names = ['pulse', 'prism', 'tide', 'shard', 'kite', 'null']
const modes = process.argv
  .find((v) => v.startsWith('--types='))
  ?.slice(8)
  .split(',')
  .map(Number) || [0, 1, 2, 3, 5]
for (const id of modes) {
  const effect = names[id],
    until = Math.floor(Date.now() / 1000) + 295
  const pilotIds = ['u0ccc1340000a0001', 'u0ccc1340000a0002']
  const mag = [0, 0, 8, 12, 3, 0]
  const states = pilotIds.map((_, i) => ({
    X: i ? (id === 2 ? -2 : -13) : -18,
    Y: -18,
    Law: { rights: [{ peer: pilotIds[1 - i], until }] },
    ...(i ? {} : { Rack: { owned: 62, head: [id], loaded: [mag[id]], stock: mag } }),
  }))
  await game(
    async (pilot, errors) => {
      const a = await pilot(1518, 888, 0),
        b = await pilot(1380, 850, 1)
      const { p, wait, snapshot } = a
      const logs = () => Promise.all([p, b.p].map((pg) => pg.evaluate(() => ledger)))
      try {
        await wait(() => document.querySelector('#rows .player[data-seal="对练"]'))
        const launcher = p.locator('#modules [data-act=attack]')
        await launcher.locator('[data-pulse="' + id + '"]').waitFor()
        await p.locator('#rows .player[data-select]').first().click()
        await p.keyboard.press('Shift+v')
        await launcher.click()
        await wait(() => messages.self.sensors?.fire)
        assert.equal(await p.evaluate(() => messages.self.law?.weapons || 0), 0)
        await launcher.focus()
        const button = await launcher.elementHandle()
        await wait(() => messages.self.law?.weapons, null, 20000)
        if (id === 2) {
          await wait(() => messages.self.combat?.queued && messages.scene.signals?.length)
          assert.equal(
            await b.p.evaluate(() => messages.self.shield),
            await b.p.evaluate(() => messages.self.maxShield),
          )
          await snapshot('tide-in-flight')
        }
        if (id === 1) await wait(() => messages.self.combat?.focus >= 2)
        if (id === 5) {
          await b.wait(
            () =>
              messages.self.combat?.jam &&
              document.querySelector('#energy.damped') &&
              document.querySelector('.seal-jam'),
          )
          await b.snapshot('jam-observed')
        }
        if (id !== 2) await wait(() => messages.self.combat?.last > 0)
        assert.ok(
          await button.evaluate((el) => el.isConnected && el === document.activeElement),
          'button replaced while cycling',
        )
        // Press, hold through a scene from the server, and release. Recreating the
        // button during the hold used to prevent the resulting click from firing.
        const box = await launcher.boundingBox()
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await p.mouse.down()
        await wait((f) => messages.scene.frame > f, await p.evaluate(() => messages.scene.frame))
        await p.mouse.up()
        await wait(() => !messages.self.fire && !messages.self.sensors?.fire)
        await wait(() => messages.self.combat?.last > 0 && !messages.self.combat.queued)
        await b.wait(() => messages.self.shield < messages.self.maxShield)
        await snapshot(effect + '-settled')
        if (id === 5)
          await b.wait(
            () => !messages.self.combat?.jam && !document.querySelector('.seal-jam,#energy.damped'),
          )
        assert.ok(await p.evaluate(() => !messages.self.law.criminal && !messages.self.law.suspect))
        const [l, r] = await logs()
        const series = (x) =>
          Object.values(x.hits).filter(
            (y) => y.source === pilotIds[0] && y.victim === pilotIds[1] && y.effect === effect,
          )
        const shots = series(l),
          peer = series(r)
        assert.ok(shots.length && shots.every((e) => e.amount > 0), effect)
        assert.deepEqual(
          peer.map((y) => [y.seq, y.amount]),
          shots.map((y) => [y.seq, y.amount]),
        )
        assert.equal(l.owners.find((v) => v.lock)?.timer, undefined)
        if (id === 1) assert.ok(shots[1].amount > shots[0].amount)
        if (id === 2) {
          const crossing = Object.values(l.pulses)[0]
          assert.ok(crossing.start <= crossing.first && crossing.first < crossing.end)
          assert.ok(shots[0].first >= crossing.end)
          assert.ok(
            l.owners.some((q) => q.f < crossing.end && q.f >= crossing.start && !q.fire && q.combat?.queued),
          )
        }
        if (id === 3) assert.ok(shots.length >= 3 && shots.length % 3 === 0)
        if (id === 5) assert.ok(r.owners.some((v) => v.combat?.jam > 0 && v.energy < 100))
        assert.deepEqual(errors, [])
        console.log(
          'PASS',
          effect,
          'lock, shared events, hold through snapshot, damage',
          shots.map((e) => e.amount),
          Object.keys(l.pulses).length,
          'signals',
        )
      } catch (ex) {
        console.log(effect, errors)
        await snapshot(effect + '-failed')
        console.log((await logs()).map((d) => [d.owners.at(-1), Object.keys(d.hits)]))
        throw ex
      } finally {
        if (process.env.SW_TEST_ARTIFACTS)
          writeFileSync(join(process.env.SW_TEST_ARTIFACTS, effect + '.json'), JSON.stringify(await logs()))
      }
    },
    { gpu: !compact, pilotIds, states, prepare, pilotNames: ['琥珀', '弦月'] },
  )
}
