// A live flight, including consent and shared contact identity, on disposable accounts.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const one = await pilot(1518, 888, 0)
    const { p, wait, click, snapshot } = one
    const other = await pilot(1400, 879, 1)
    const b = other.p
    const s = async (pg) =>
      pg.evaluate(() => [
        messages.self.action,
        messages.self.docked,
        messages.self.id,
        messages.self.law,
        messages.self.invite,
        messages.self.rack,
        messages.self.combat,
        messages.scene.entities
          .filter((e) => e.kind === 'player' || e.kind === 'drone')
          .map((e) => [e.id, e.flag, e.kind, e.x, e.y, e.z, e.hp, e.shield]),
      ])
    try {
      await p.keyboard.press('Shift+F1')
      await click('[data-res="4"]')
      await click('[data-mode=license]')
      await click('[data-do=yes]')
      await wait(() => messages.self.rack?.head?.[0] === 4)
      await snapshot('mounted')
      await one.close()
      await p.keyboard.press('d')
      await wait(() => !messages.self.docked)
      await other.wait(() =>
        Array.from(document.querySelectorAll('#rows .player')).some((e) => e.innerText.includes('舟')),
      )
      const pair = p.locator('#rows .player[data-select]').first()
      const id = await p.evaluate(() => messages.self.id)
      const peer = await b.evaluate(() => messages.self.id)
      await wait(() => !messages.self.portClock?.hold)
      for (const who of [one, other]) {
        await who.p.keyboard.press('f')
        await who.p.fill('#fleetName', '晨暮演练')
        await who.p.locator('#fleetName').press('Enter')
        await who.wait((n) => messages.fleet?.members.length === n, who === one ? 1 : 2)
        await who.close()
      }
      await wait(() => document.querySelector('#rows .player[data-seal="舰队"]'))
      await pair.click()
      await p.keyboard.press('F1')
      await wait(() => document.querySelector('#consequences').open)
      assert.match(await p.locator('#consequences').innerText(), /友方/)
      assert.match(await p.locator('#consequences').innerText(), /舰队/)
      await snapshot('friends')
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('#consequences').open)
      assert.ok(
        await p.evaluate(
          () => !messages.self.law?.criminal && !messages.self.fire && !messages.self.sensors?.fire,
        ),
      )
      await pair.click({ button: 'right' })
      await snapshot('player-menu')
      await click('[data-context=offerDuel]')
      await click('[data-verdict=yes]')
      await other.wait(() => messages.self.invite?.until)
      await other.snapshot('incoming')
      await other.click('[data-act=acceptDuel]')
      assert.match(await b.locator('#consequences').innerText(),/接受邀请不解除离港保护/)
      await other.click('[data-verdict=yes]')
      await wait(() => messages.self.law?.rights[0]?.until)
      await wait(() => document.querySelector('#rows .player[data-seal="对练"]'))
      assert.ok(
        await b.evaluate(
          (id) =>
            messages.self.law?.rights?.some((v) => v.peer === id && v.until > messages.scene.sampled / 1000),
          id,
        ),
      )
      assert.ok(
        await p.evaluate(
          (id) =>
            messages.self.law?.rights?.some((v) => v.peer === id && v.until > messages.scene.sampled / 1000),
          peer,
        ),
      )
      await pair.click()
      await p.keyboard.press('Shift+v')
      await p.keyboard.press('F1')
      await wait(() => messages.self.sensors?.fire)
      assert.equal(await p.evaluate(() => messages.self.law?.weapons || 0), 0)
      await snapshot('lock')
      await wait(() => messages.scene.entities.some((e) => e.kind === 'drone'), null, 24000)
      const wing = await p.evaluate(() =>
        messages.scene.entities.filter((x) => x.kind === 'drone').map((x) => [x.id, x.principal]),
      )
      assert.equal(wing.length, 3)
      assert.ok(wing.every((x) => x[1] === id))
      assert.equal(new Set(wing.map((k) => k[0])).size, 3)
      await other.wait(
        (w) => w.every(([n, k]) => messages.scene.entities.some((x) => x.id === n && x.principal === k)),
        wing,
      )
      await snapshot('deployed')
      await other.snapshot('foe')
      await wait(() => messages.self.combat?.last, null, 20000)
      await snapshot('hit')
      await other.wait(() => messages.self.shield < messages.self.maxShield)
      assert.ok(
        await p.evaluate(
          () =>
            messages.self.law.weapons > messages.scene.sampled / 1000 &&
            !messages.self.law.criminal &&
            !messages.self.law.suspect,
        ),
      )
      assert.equal(await b.evaluate(() => messages.self.law.weapons || 0), 0)
      // Looking at a neutral installation must not turn the stop button
      // into an accidental attempt against a new target.
      await click('#rows .station[data-select]')
      await click('#modules [data-act=attack]')
      assert.equal(await p.locator('#consequences').evaluate((d) => d.open), false)
      await wait(() => !messages.self.combat?.flying, null, 14000)
      await other.wait(() => !messages.scene.entities.some((e) => e.kind === 'drone'))
      assert.equal(await p.evaluate(() => messages.self.rack.loaded[0]), 3)
      await snapshot('recovered')
      console.log(
        'PASS fleet risk, bilateral invitation, lock before timer, three shared contacts, damage, recall',
      )
      assert.ok(await b.evaluate(() => !messages.self.law.criminal && !messages.self.law.suspect))
      assert.deepEqual(errors, [])
    } catch (e) {
      console.error('error', errors)
      console.dir(await s(p), { depth: null })
      console.dir(await s(b), { depth: null })
      await snapshot('failure')
      await other.snapshot('peer-error')
      throw e
    }
  },
  {
    gpu: !process.argv.includes('--flat'),
    states: [{ Docked: true, Safety: 2 }, { X: 4, Y: 6 }],
    pilotNames: ['松舟', '暮羽'],
  },
)
