import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { endPoint } from '../web/endpoints.js'
const small = process.argv.includes('--small')
const quiet = process.argv.includes('--reduced')
const flat = process.argv.includes('--flat')
const pair = !process.argv.includes('--single')
const has = !quiet && !flat
const label = small ? 'phone' : flat ? 'tactical' : quiet ? 'still' : pair ? 'wing' : 'follow'
const pilotIds = ['u0000000000000661', 'u0000000000000662', 'u0000000000000663']
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const point = endPoint(0, 0, 34, pilotIds[0], catalog, {})
const states = [
  { X: -0.23, Y: 1.95, Z: 0.62, Career: { chapter: 3, owned: 254, active: 6 } },
  { X: 0, Y: 0, Z: 0 },
  { Orbit: 34, X: point.x + 1.25, Y: point.y - 1.6, Z: (point.z || 0) - 0.28 },
]
const press = (u, k) => u.p.keyboard.press(k)
const mark = (u) => u.p.evaluate(() => window.lamps)
const expand = async (u) => {
  if (await u.p.locator('#overview.collapsed').count()) await u.click('[data-act=collapseList]')
}
const join = async (u, n) => {
  await press(u, 'f')
  await u.p.fill('#fleetName', '潮汐')
  await u.p.locator('#fleetName').press('Enter')
  await u.wait((n) => messages.fleet?.members.length === n, n)
  await u.close()
}
const target = async (u) => {
  await expand(u)
  await u.click('#tabs [data-filter=system]')
  await u.click('[data-directory="0"]')
  await u.click('#rows [data-address="16"]')
}
const waitForEffect = (u, n) => u.wait((n) => window.lamps.length === n, n, 5000)
const snapshot = async (u, k, ms = 150) => {
  await u.p.mouse.move(12, 270)
  await u.p.waitForTimeout(ms)
  await u.snapshot('wake-' + label + '-' + k)
}
await game(
  async (pilot, errors) => {
    const [a, b, c] = await Promise.all([
      pilot(1260, 780, 0),
      pilot(small ? 390 : 1820, small ? 844 : 1000, 1),
      pilot(small ? 390 : 1560, small ? 844 : 906, 2),
    ])
    for (const u of [a, b, c]) {
      if (quiet) await u.p.emulateMedia({ reducedMotion: 'reduce' })
      await u.p.evaluate(() => {
        const canvas = document.querySelector('#world')
        window.lamps = []
        let previous
        let current = messages.scene.frame
        window.testOnSnapshot = (message) => {
          if (message.type !== 'scene' || message.frame === current) return
          previous = current
          current = message.frame
        }
        new MutationObserver(() => {
          if (canvas.dataset.foldLight)
            window.lamps.push({
              mode: canvas.dataset.foldLight,
              frame: messages.scene.frame,
              previous,
              port: messages.scene.sector.orbit || 0,
              lights: messages.scene.lights || [],
              label: document.querySelector('.local-pair')?.innerText,
            })
        }).observe(canvas, { attributes: true, attributeFilter: ['data-fold-light'] })
      })
    }
    try {
      await join(a, 1)
      await join(b, 2)
      await join(c, 3)
      await b.wait(() => messages.scene.entities.filter((e) => e.kind === 'player').length === 2)
      await target(a)
      await target(b)
      await press(b, 'Shift+w')
      await b.click('#tabs [data-filter=all]')
      const sel = '#rows [data-select="' + pilotIds[0] + '"]'
      await b.click(sel)
      if (!flat) await press(b, pair ? 'Shift+v' : 'v')
      if (!flat && pair) await b.wait(() => document.querySelector('#world').dataset.wingEye)
      await a.click('#commands [data-flyto=standby]')
      await a.wait(() => messages.self.action === 'standby' && messages.self.phase === 1)
      await snapshot(b, 'ready', 1050)
      assert.deepEqual(await mark(b), [])
      await a.click('#banner [data-act=commitFold]')
      await a.wait(() => messages.self.action === 'cross')
      if (has) await waitForEffect(b, 1)
      await snapshot(b, 'exit', 155)
      if (has && pair) {
        assert.ok((await b.p.locator('.local-pair strong').innerText()).includes('已折航离场'))
      }
      await snapshot(b, 'trail', 280)
      assert.equal(await b.p.locator(sel).count(), 0)
      assert.ok(!(await b.p.locator('#subject').innerText()).includes('试航员-1'))
      assert.deepEqual(await mark(a), [])
      assert.deepEqual(await mark(c), [])
      await Promise.all([press(b, 'f'), press(c, 'f')])
      await b.wait(() => document.querySelector('.squadron[data-key="u0000000000000661"]'))
      const contact = b.p.locator('.squadron[data-key="' + pilotIds[0] + '"]')
      assert.ok((await contact.innerText()).includes('折航中'))
      assert.equal(await contact.locator('[data-do=fly]').count(), 0)
      const roster = '.squadron[data-key="' + pilotIds[0] + '"] [data-span="11.55 AU"]'
      await Promise.all([b.p.waitForSelector(roster), c.p.waitForSelector(roster)])
      const signal = await c.p.evaluate(
        (id) => messages.fleet.members.find((q) => q.id === id),
        pilotIds[0],
      )
      assert.deepEqual(
        [signal.sector, signal.orbit, signal.moving, signal.leg.from, signal.leg.to],
        [0, -1, true, 0, 34],
      )
      await snapshot(b, 'fleet')
      await snapshot(c, 'distant', 500)
      console.log('formation', signal, await c.p.locator(roster).innerText())
      await Promise.all([b.close(), c.close()])
      await b.wait(() => !document.querySelector('#world').dataset.foldLight, null, 3500)
      if (has) await c.wait(() => window.lamps.length === 1, null, 25000)
      else
        await c.wait(
          () => messages.scene.entities.some((e) => e.id === 'u0000000000000661'),
          null,
          25000,
        )
      await snapshot(c, 'entry', 70)
      await snapshot(c, 'fade', 290)
      await a.wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle')
      await c.wait(() => !document.querySelector('#world').dataset.foldLight)
      for (const [w, incoming] of [
        [b, false],
        [c, true],
      ]) {
        const rows = await mark(w)
        console.log(label, rows)
        assert.equal(rows.length, +has)
        if (has) {
          assert.equal(rows[0].lights.length, 1)
          const e = rows[0].lights[0]
          assert.equal(e.ship, pilotIds[0])
          // A busy client may first observe the effect after a skipped scene.
          // Its authoritative tick must still be NEW in this exact delivery
          // interval. Never accept a late repeat, a future or an expired event.
          const { previous, frame } = rows[0]
          assert.ok(Number.isSafeInteger(e.frame) && Number.isSafeInteger(previous))
          assert.ok(frame > previous && frame - previous <= 9)
          assert.ok(previous < e.frame && e.frame <= frame)
          if (frame === previous + 1) assert.equal(e.frame, frame)
          assert.equal(!!e.arriving, incoming)
          assert.equal(rows[0].mode, incoming ? '0 1' : '1 0')
          assert.ok(!('target' in e) && !('way' in e) && !('name' in e))
        }
      }
      await a.p.close()
      await c.wait(() => !messages.scene.entities.some((e) => e.id === 'u0000000000000661'))
      await c.p.waitForTimeout(600)
      assert.equal((await mark(c)).length, +has)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        label,
        'one outgoing and incoming, remote target removal, silent disconnect',
      )
    } catch (err) {
      console.log('failed', errors.slice(0, 3))
      for (const u of [a, b, c])
        if (!u.p.isClosed())
          console.log(
            await u.p.evaluate(() => [
              messages.self.action,
              messages.scene.sector.orbit,
              window.lamps,
              document.querySelector('#subject')?.innerText,
            ]),
          )
      throw err
    }
  },
  { gpu: !flat, pilotIds, states },
)
