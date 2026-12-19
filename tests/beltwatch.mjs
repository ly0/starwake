// A single mining operation in 0.5 space. Both pilots must see the same
// visiting pirates through their own compressed scope and overview.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const standby = process.argv.includes('--quiet')
const index = standby ? 0 : 949
const states = [
  // The starter fills its hold before this 0.5 encounter. The freighter
  // keeps the belt active long enough for the first visit.
  { Sector: index, Orbit: 2, ...(standby ? {} : { Career: { owned: 32, active: 5 } }) },
  { Sector: index, Orbit: 2, X: 0, Y: -7 },
]
await game(
  async (pilot, errors) => {
    const a = await pilot(1580, 942, 0),
      b = await pilot(1310, 809, 1)
    const { p, wait, snapshot } = a
    const inspect = (pg) =>
      pg.evaluate(() => ({
        sec: messages.scene.sector.security,
        action: messages.self.action,
        cargo: messages.self.cargo + (messages.self.freight || 0),
        capacity: messages.self.capacity,
        ice: messages.self.freight,
        mining: messages.self.sensors?.extracting,
        enemy: messages.scene.entities.filter((e) => e.flag === 'belt'),
        guard: messages.scene.entities.some((e) => e.flag === 'patrol'),
        wrong: messages.scene.entities.some((e) => ['gate', 'station'].includes(e.kind)),
      }))
    try {
      const base = await inspect(p)
      assert.equal(base.sec, standby ? 0.9 : 0.5)
      assert.ok(!base.enemy.length && base.guard && !base.wrong)
      assert.deepEqual(
        await b.p.evaluate(() => messages.scene.entities.filter((e) => e.kind === 'pirate')),
        [],
      )
      const me = await p.evaluate(() => messages.self.id)
      const credits = await p.evaluate(() => messages.self.credits)
      await p.keyboard.press('F2')
      await wait(() => messages.self.sensors?.extracting, null, 45000)
      const active = await p.evaluate(() => messages.scene.frame)
      await snapshot('mining')
      if (standby) {
        await wait((f) => messages.scene.frame >= f + 112, active, 37000)
        const delay = await inspect(p)
        assert.equal(delay.cargo, delay.capacity)
        assert.equal(delay.ice, delay.cargo)
        assert.ok(!delay.enemy.length)
        assert.ok(await p.evaluate(() => !sawRaid))
        await snapshot('quiet')
        console.log('PASS 0.9 quiet during active extraction', delay.cargo)
      } else {
        await wait(() => messages.scene.entities.some((e) => e.flag === 'belt'), null, 45000)
        const at = await p.evaluate(() => messages.scene.frame)
        const raid = await inspect(p)
        assert.ok(raid.cargo > 0 && raid.mining)
        assert.equal(raid.enemy.length, 1)
        assert.equal(raid.enemy[0].target, me)
        const raider = raid.enemy[0].id
        await b.wait(
          (n) =>
            messages.scene.entities.some((e) => e.id === n && e.flag === 'belt') &&
            document.querySelector('#rows [data-select="' + n + '"]')?.dataset.seal === '矿匪',
          raider,
        )
        assert.ok(raid.guard && !raid.wrong)
        assert.ok(at - active >= 95, at - active)
        await b.snapshot('two-observers')
        await p.locator('#rows [data-select="' + raider + '"]').click()
        await snapshot('raider')
        await p.keyboard.press('F1')
        await wait(() => messages.self.sensors?.fire || messages.self.fire)
        assert.ok(!(await p.locator('#consequences').evaluate((d) => d.open)))
        await wait((n) => !messages.scene.entities.some((e) => e.id === n && e.hp > 0), raider, 34000)
        await wait((v) => messages.self.credits > v, credits)
        await b.wait((n) => !messages.scene.entities.some((e) => e.id === n && e.hp > 0), raider)
        await snapshot('clear')
        assert.ok(
          await p.evaluate(
            () => !messages.self.law?.weapons && !messages.self.law?.suspect && !messages.self.law?.criminal,
          ),
        )
        console.log('PASS 0.5 mining, shared encounter in', at - active, 'ticks, defender credited, lawful')
      }
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(errors, await inspect(p))
      await snapshot('failed')
      throw e
    }
  },
  {
    gpu: !process.argv.includes('--flat'),
    states,
    pilotNames: ['采萤', '晚钟'],
    prepare: (p) =>
      p.addInitScript(() => {
        window.sawRaid = false
        window.testOnSnapshot = (q) => {
          if (q.type === 'scene' && q.entities.some((x) => x.kind === 'pirate')) window.sawRaid = true
        }
      }),
  },
)
