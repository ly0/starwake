import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const wide = !small && !flat
const tag = small ? 'phone' : flat ? 'flat' : 'wide'
const gate = gateWay(0, 16),
  back = gateWay(16, 0)
const states = [
  { Docked: true },
  { Orbit: gate, X: -6.2, Y: 8.4 },
  { Sector: 16, Orbit: back, X: -6.3, Y: 5.4 },
  { Sector: 16, Orbit: 18 },
]
const ids = states.map((_, i) => 'u000000000000071' + i)
await game(
  async (pilot, errors, companion) => {
    const u = await pilot(small ? 390 : wide ? 1836 : 1320, small ? 844 : wide ? 1030 : 780, 0)
    const p = u.p
    p.setDefaultTimeout(6700)
    const click = (op) => u.click('#launch-window [data-lt=' + op + ']')
    const shot = async (k, ms = 250) => {
      await p.mouse.move(5, 81)
      await p.waitForTimeout(ms)
      await u.snapshot('pilotage-' + tag + '-' + k)
      const r = await p.evaluate(() => {
        const m = messages.self,
          s = messages.scene,
          h = s.entities.find((e) => e.kind === 'gate' || e.kind === 'station'),
          me = s.entities.find((e) => e.id === m.id),
          a = m.pilotage,
          b = s.entities.find((x) => x.id === a?.boat)
        const d = (e) => (!e || !h ? -1 : window.testGap(e, h))
        const panel = document.querySelector('#launch-window')
        return {
          sys: s.sector.id,
          way: s.sector.orbit || 0,
          mode: m.action,
          f: m.phase,
          g: a?.phase,
          id: a?.boat,
          me: d(me),
          speed: m.speed,
          boat: d(b),
          k: b?.kind,
          issue:
            !panel.hidden &&
            !document.body.classList.contains('cinema') &&
            panel.scrollHeight > panel.clientHeight + 1,
          cinema: document.body.classList.contains('cinema'),
        }
      })
      console.log(k, JSON.stringify(r))
      assert.equal(errors.length, 0, errors[0])
      assert.ok(!r.issue)
      return r
    }
    const watch = wide ? await Promise.all([1, 2, 3].map((i) => companion(i))) : null
    const assertWitness = async (n, id) => {
      if (!watch) return
      for (const [i, w] of watch.entries()) {
        const e = w.scene.entities.filter((e) => e.id === id && e.action !== 'cross')
        assert.equal(e.length, n === i ? 1 : 0, 'receiver ' + i)
      }
    }
    await u.wait(() => messages.self.docked)
    await u.click('#call-launch')
    await shot('chart', 470)
    assert.match(await p.innerText('.lt-course'), /11\.55 AU/)
    await click('ports')
    await shot('moon')
    assert.match(await p.innerText('.lt-course'), /179,311 km/)
    await p.keyboard.press('Escape')
    assert.ok(await p.locator('#launch-window').isHidden())
    await p.keyboard.press('Alt+p')
    await click('go')
    await u.wait(() => messages.self.pilotage?.phase === 'rally')
    const launch = await shot('assist', 700)
    assert.equal(launch.k, 'trader')
    if (wide) {
      await p.keyboard.press('Space')
      await u.wait(() => !messages.self.pilotage && messages.self.action === 'idle')
      assert.equal(await p.evaluate(() => messages.self.energy), 100)
      await u.click('#call-launch')
      await click('go')
      await u.wait(() => messages.self.pilotage?.phase === 'rally')
    }
    await u.wait(() => messages.self.action === 'cross' && messages.self.phase > 0.37, null, 23000)
    const f = await shot('inflight', 100)
    assert.equal(f.g, 'cross')
    if (!flat) {
      assert.equal(f.cinema, true)
      assert.equal(
        await p.evaluate(
          () => document.querySelector('#world').dataset.formation?.split(' ').length,
        ),
        2,
      )
    }
    await u.wait(() => messages.self.pilotage?.phase === 'lead')
    if (!flat) {
      await u.wait(() =>
        document.querySelector('#flightStrip [data-label=sub]').textContent.includes('领航艇距门'),
      )
      assert.equal(await p.textContent('#flightStrip [data-label=main]'), '11.55 AU')
      await u.wait(() => {
        const me = messages.scene.entities.find(e => e.id === messages.self.id)
        const gate = messages.scene.entities.find(e => e.kind === 'gate')
        const seen = document.querySelector('#flightStrip [data-label=rightRange]').textContent
        return seen === '本舰距门　' + window.testGap(gate, me).toFixed(2) + ' km'
      })
    }
    const initial = await shot('enter')
    // Compare the exit radius independently of the time taken for
    // cameras and the launch's own approach. The idle hull coasts.
    const tau = await p.evaluate(() => {
      const {mass, inertia} = messages.brief.stats.drive
      return mass * inertia / 1e6
    })
    const drop = q => q.me + (100 - q.speed) * tau / 1000
    assert.ok(initial.me < 7.8 && Math.abs(drop(initial) - 7.8) < 0.012 && initial.boat > 5)
    const wingtip = async (tag) => {
      if (flat) return
      await u.wait(
        () =>
          document.querySelector('#world').dataset.lead === messages.self.pilotage?.boat &&
          messages.self.pilotage?.ticks > 0,
      )
      await shot(tag, 520)
      const stamp = await p.evaluate(() => document.querySelector('#world').dataset.reelEye)
      assert.ok(stamp && !stamp.includes('NaN'))
      console.log('tug', stamp)
    }
    await wingtip('ahead')
    await u.wait(() => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks)
    const d = await shot('confirm', 550)
    assert.equal(d.cinema, false)
    assert.ok(d.speed < initial.speed && d.me < initial.me && Math.abs(drop(d) - 7.8) < 0.012)
    assert.ok(d.sys === 0 && d.way === gate && Math.abs(d.boat - 2.12) < 0.012)
    assert.match(await p.innerText('.lt-link'), /0\.894041 光年/)
    assert.match(await p.innerText('.lt-link'), /0\.893900 光年/)
    await assertWitness(0, d.id)
    await click('jump')
    await u.wait(() => messages.self.action === 'jump')
    await shot('approach', 710)
    await u.wait(() => messages.self.pilotage?.phase === 'entry')
    if (!flat) {
      const landing = await shot('reverse', 600)
      assert.ok(landing.cinema)
      await p.locator('#launch-window').waitFor({ state: 'visible' })
      assert.ok(await p.locator('.lt-course canvas').evaluate((e) => e.width > 400))
    }
    const q = await shot('reception', 400)
    assert.ok(
      q.sys === 16 &&
        q.way === back &&
        Math.abs(q.me - 12) < 0.012 &&
        Math.abs(q.boat - 12) < 0.012,
    )
    assert.equal(q.id, d.id)
    await assertWitness(1, d.id)
    await u.click('[data-lt=choose][data-way="18"]')
    await shot('ice')
    assert.match(await p.innerText('.lt-course'), /30\.29 AU/)
    await click('go')
    // The public launch now has its own receiver. Its rendezvous can last
    // 12.6 s here, before the separate 30.29 AU transit has even begun.
    await u.wait(() => messages.self.pilotage?.phase === 'rally' && messages.self.action === 'standby')
    await u.wait(() => messages.self.pilotage?.phase === 'cross' && messages.self.action === 'cross', null, 19000)
    await u.wait(() => messages.self.action === 'cross' && messages.self.phase > 0.45)
    await shot('transit')
    if (!flat) {
      await u.wait(() =>
        document.querySelector('#flightStrip [data-label=sub]').textContent.includes('领航艇距站'),
      )
      assert.equal(await p.textContent('#flightStrip [data-label=main]'), '30.29 AU')
      await shot('enter-ice')
      await wingtip('skiff')
    }
    await u.wait(() => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks, null, 26000)
    const finish = await shot('berth', 470)
    assert.ok(
      finish.sys === 16 &&
        finish.way === 18 &&
        finish.me < 7.8 && Math.abs(drop(finish) - 7.8) < 0.012 &&
        Math.abs(finish.boat - 1.48) < 0.012,
    )
    assert.equal(finish.id, d.id)
    await assertWitness(2, d.id)
    await click('dock')
    await u.wait(() => messages.self.docked)
    await shot('docked', 510)
    assert.equal(await p.evaluate(() => !!messages.self.pilotage), false)
    await assertWitness(-1, d.id)
    console.log('PASS pilotage through two real orbital handovers and one manual gate')
  },
  { states, pilotIds: ids, gpu: !flat },
)
