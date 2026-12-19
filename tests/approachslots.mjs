// A browser and 23 independent pilots book the same two berths.
// All launches use ordinary public orders on a disposable server.
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { rangeText } from '../web/quayart.js'
import { game } from './harness.mjs'
import { readFileSync } from 'node:fs'
import { manifest } from '../web/astrometry.js'
import { coastFrame } from './coastframe.mjs'
import { endPoint, alongArc, offsetAt } from '../web/endpoints.js'
import assert from 'node:assert/strict'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const film = process.env.SW_QUAY
const optics = process.argv.includes('--optics') || Boolean(film)
const label = optics ? 'panorama' : small ? 'small' : flat ? 'flat' : 'wide'
const states = Array.from({ length: 24 }, (_, i) => ({
  ...(optics ? { Career: { chapter: 3, owned: 254, active: i < 2 ? 6 : (i + 3) % 8 } } : {}),
  X: ((i % 6) - 2.5) * 1.1,
  Y: (Math.floor(i / 6) - 1.5) * 1.14,
  Z: ((i % 2) - 0.5) * 1.45,
}))
const ids = states.map((_, i) => 'u00000000000009' + String(i).padStart(2, '0'))
const diff = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0))
await game(
  async (pilot, errors, companion) => {
    const helm = await pilot(...(small ? [390, 844] : optics ? [1920, 1080] : [1536, 960]), 0)
    const { p, wait, click, snapshot } = helm
    const until = async (fn) => {
      const end = Date.now() + 14000
      while (!fn()) {
        if (Date.now() > end || errors.length) throw Error(errors[0] || String(fn))
        await p.waitForTimeout(27)
      }
    }
    const read = () => p.evaluate(() => ({ self: messages.self, scene: messages.scene }))
    const shot = async (name) => {
      await p.mouse.move(8, 63)
      await p.waitForTimeout(320)
      await snapshot('slots-' + label + '-' + name)
    }
    const crew = []
    const first = '朔风',
      second = '星芒'
    await p.keyboard.press('f')
    await p.fill('#fleetName', second)
    await p.locator('#fleetName').press('Enter')
    await wait(() => messages.fleet?.members.length === 1)
    for (let i = 1; i < 24; i++) {
      // Both captains use the bundled frame. Mix the earlier protocols
      // among their wingmen to verify the same coordinates on all feeds.
      const c = await companion(i, ['s3', '', 's2', 's1'][i === 1 ? 0 : i % 4])
      crew.push(c)
      c.send('brief')
      c.send('fleet', { text: i <= 12 ? first : second })
    }
    await until(() => crew.every((member) => member.brief?.stats?.drive))
    const captain = crew[0]
    await until(() => captain.fleet?.members.length === 12)
    await wait(() => messages.fleet?.members.length === 12)
    await helm.tab('wing')
    await p.locator('.wing-port').filter({ hasText: '信风' }).first().click()
    const leg = { origin: 1, item: 0, value: 34 }
    captain.send('wing', { note: first, mode: 'offer', ...leg })
    await until(() => captain.fleet?.wing?.ref)
    const ref = captain.fleet.wing.ref
    for (const c of crew.slice(1, 12)) c.send('wing', { note: first, mode: 'join', ref, ...leg })
    await click('[data-do=sail][data-mode=offer]')
    await wait(() => messages.fleet.wing?.ref > 0)
    const q = await p.evaluate(() => messages.fleet.wing)
    assert.equal(q.to, 34)
    for (const c of crew.slice(12)) c.send('wing', { note: second, mode: 'join', ref: q.ref, ...leg })
    await until(
      () => captain.fleet?.wing?.members.length === 12 && captain.fleet.wing.members.every((e) => e.ready),
    )
    await wait(
      () => messages.fleet?.wing?.members.length === 12 && messages.fleet.wing.members.every((e) => e.ready),
    )
    const key = (k) => p.keyboard.press(k)
    const pan = async (k, ms = 1300) => {
      if (!optics) return
      if (k) await shot(k)
      if (film) await p.waitForTimeout(ms)
    }
    const quay = p.locator('#quay')
    const value = (k) => quay.locator('[data-rd-text=' + k + ']').innerText()
    const open = async () => {
      await key('Alt+v')
      await quay.waitFor({ state: 'visible', timeout: 4500 })
      await key('Home')
      await wait(() => document.querySelector('#quay .rd-pilot select').value === messages.self.id)
    }
    const mode = async (k) => {
      await click('#quay [data-mode=' + k + ']')
      await wait((k) => document.querySelector('#quay [data-mode=' + k + ']').ariaPressed === 'true', k)
    }
    const range = async (to, exact) => {
      // Compare the same snapshot and rendered frame. At 1650 m/s the
      // previous reading expires before a second browser call can see it.
      const deadline = Date.now() + 3500
      let shown, measured
      do {
        const { self, scene, text } = await p.evaluate(() => ({
          self: messages.self,
          scene: messages.scene,
          text: document.querySelector('#quay [data-rd-text=distance]').innerText,
        }))
        shown = text
        const vessel = scene.entities.find((e) => e.id === self.id)
        const other =
          to === 'nearest'
            ? scene.entities
                .filter((e) => e.kind === 'player' && e.id !== self.id)
                .sort((a, b) => diff(a, vessel) - diff(b, vessel))[0]
            : scene.entities.find((e) => e.kind === to || e.id === to)
        measured = Math.max(0, diff(vessel, other) - (other.rimM || 0) / 1000)
        if (shown === rangeText(measured)) break
        await p.waitForTimeout(16)
      } while (Date.now() < deadline)
      assert.equal(shown, rangeText(measured))
      console.log(to, 'distance', measured, 'shown', shown)
      if (exact) assert.ok(Math.abs(exact - measured) < 0.02)
    }
    const fly = async (mark) => {
      if (optics) {
        await helm.close()
        await open()
        mark('曙光 III · 岚港站外')
        await pan('quay', 1800)
        assert.equal(await value('leg'), '11.55 AU')
        await mode('range')
        await range('station')
        await pan('berth', 1500)
        await key('Escape')
        await key('f')
        await helm.tab('wing')
        await pan('ready', 940)
      }
      mark('两支编队 · 信风门')
      captain.send('wing', {
        note: first,
        mode: 'fire',
        ref,
        slot: captain.fleet.wing.edition,
        ...leg,
      })
      await until(() => captain.fleet?.wing?.countdown > 0)
      await p.waitForTimeout(325)
      await click('[data-do=sail][data-mode=fire]')
      await helm.close()
      const measure = async (from, to, group) => {
        await wait(
          () => messages.self.action === 'cross' && document.querySelector('#passage [data-shift-m]'),
        )
        const { self, scene } = await read()
        const drive = await p.evaluate(() => messages.brief.stats.drive)
        const coast = coastFrame(scene, drive)
        const otherScene = captain.scene
        const leaderSeats = captain.self.wing?.seats
        const leaders = new Set(group ? leaderSeats.map((e) => e.pilot) : [captain.self.id])
        // Alignment and the warp clock are shared within a wing. Mass,
        // inertia and therefore braking time still belong to each hull.
        const drifts = new Map([[self.id, coast]])
        for (const member of group ? crew : [captain]) {
          const id = member.self.id
          const clock = leaders.has(id) ? otherScene : scene
          drifts.set(id, coastFrame(clock, member.brief.stats.drive))
        }
        const seat = group ? self.wing.seats[0] : self.drop
        const id = self.id,
          me = scene.entities.find((e) => e.id === id)
        assert.equal(seat.pilot, id)
        const m = manifest({ id, me, self, scene, catalog })
        assert.equal(m.shiftM, seat.shiftM)
        assert.equal(+(await p.locator('#passage [data-shift-m]').getAttribute('data-shift-m')), seat.shiftM)
        assert.deepEqual(endPoint(0, from, to, id, catalog, self), seat)
        const shift = await p.locator('#passage [data-shift-m]').innerText()
        assert.match(shift, /避让/)
        const last = alongArc(m.path, 1).offset
        let captainPoint
        if (group) {
          assert.equal(self.wing.seats.length, 12)
          assert.equal(captain.self.wing.seats.length, 12)
          assert.ok(!captain.self.wing.seats.some((e) => e.shiftM))
          const prior = captain.self.wing.seats[0]
          assert.equal(Math.round(diff(seat, prior) * 1000), seat.shiftM)
          assert.ok(!self.drop)
        } else {
          assert.ok(!self.wing)
          // A trader or patrol may occupy the nominal pad when even
          // the first pilot commits. Verify the assigned pad, the actual
          // displacement and both pilots' separate arrival tracks.
          const lead = captain.self.id
          const nominal = endPoint(0, from, to, lead, catalog, {})
          const drop = captain.self.drop
          captainPoint = drop || nominal
          if (drop) {
            assert.equal(drop.pilot, lead)
            assert(drop.shiftM > 0)
            assert.equal(drop.shiftM, Math.round(diff(drop, nominal) * 1000))
          }
          assert(diff(captainPoint, seat) > 0.927)
        }
        const conflict = await p.evaluate(() => {
          const banner = document.querySelector('#banner')
          const overlap = (q) => {
            const a = banner.getBoundingClientRect(),
              b = q.getBoundingClientRect()
            return (
              Math.min(a.right, b.right) > Math.max(a.left, b.left) + 0.1 &&
              Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 0.1
            )
          }
          return [
            ...document.querySelectorAll(
              '.system-heading,.location .where,#toasts>div,#mission:not(.collapsed),#overview:not(.collapsed):not(:has(#banner))',
            ),
          ]
            .filter(overlap)
            .map((e) => e.className || e.id)
        })
        assert.deepEqual(conflict, [])
        assert.equal(
          await p.locator('#passage [data-shift-m]:visible,#banner .fold-shift:visible').count(),
          1,
        )
        mark(group ? '岚港 → 信风门 · 11.55 AU' : '返回岚港 · 单舰折航')
        await shot(group ? 'wings' : 'solo')
        if (optics && group) {
          await wait(() => messages.self.phase >= 0.35 && messages.self.action === 'cross')
          await shot('convoy')
        }
        await wait(
          ([to]) => (messages.scene.sector.orbit || 0) === to && messages.self.action === 'idle',
          [to],
          self.inbound.ticks * 200 + 4500,
        )
        const arrived = await read()
        assert.ok(!arrived.self.wing && !arrived.self.drop)
        const all = arrived.scene.entities.filter((e) => e.kind === 'player')
        const point = all.find((e) => e.id === id)
        const hub = arrived.scene.entities.find((e) => e.kind === (group ? 'gate' : 'station'))
        // The two departures are staggered. Undo each squadron's own
        // inward coast, while checking live separation on the raw positions.
        const landed = (e) => {
          const f = drifts.get(e.id)
          const scale = f(arrived.scene.frame).km / diff(e, hub)
          return {
            x: e.x + (e.x - hub.x) * scale,
            y: e.y + (e.y - hub.y) * scale,
            z: (e.z || 0) + ((e.z || 0) - (hub.z || 0)) * scale,
          }
        }
        const drift = coast(arrived.scene.frame)
        assert.ok(drift.km > 0)
        assert.equal(arrived.self.speed, drift.speed)
        assert.ok(diff(landed(point), seat) < 0.01, JSON.stringify({ point, seat, drift, hub }))
        assert.deepEqual(last, offsetAt(seat, hub))
        assert.equal(all.length, group ? 24 : 2)
        if (captainPoint) {
          const actual = all.find((e) => e.id === captain.self.id)
          assert(actual && diff(landed(actual), captainPoint) < 0.01)
        }
        let nearest = Infinity
        for (const [i, e] of all.entries()) {
          assert.ok(Math.abs(diff(landed(e), hub) - diff(landed(point), hub)) < 0.019)
          if (group) {
            const manifest = leaders.has(e.id) ? leaderSeats : self.wing.seats
            const announced = manifest.find((q) => q.pilot === e.id)
            assert.ok(
              announced && diff(landed(e), announced) < 0.01,
              JSON.stringify({ id: e.id, predicted: landed(e), announced, frame: arrived.scene.frame }),
            )
          }
          for (const prior of all.slice(0, i)) nearest = Math.min(nearest, diff(e, prior))
        }
        // Published coordinates have 10 m precision.
        assert.ok(nearest > 0.927)
        console.log(label, from, to, all.length, shift, 'nearest km', nearest, 'range km', diff(point, hub))
        await shot(group ? 'gate' : 'station')
        if (optics) {
          const untilStill = Math.max(...[...drifts.values()].map((f) => f().stopMs))
          await wait(() => !messages.self.speed, null, untilStill + 4500)
        }
        return coast().km
      }
      const gateCoast = await measure(0, 34, true)
      if (optics) {
        mark('曙光 VI 高轨 · 两队会合')
        await open()
        await pan('arrival', 2000)
        assert.equal(await value('leg'), '9.50 AU')
        await range('gate', 7.8 - gateCoast)
        await mode('ships')
        await pan('ships', 1060)
        await range('nearest')
        mark('测量两艘舰船之间的距离')
        await mode('gap')
        await range('nearest')
        await pan('near', 1880)
        await quay.locator('.rd-match select').selectOption(ids[1])
        await wait(() => document.querySelector('#quay [data-rd-text=metric]').textContent === '两舰直距')
        await range(ids[1])
        await pan('captains', 1200)
        await key('h')
        await p.mouse.move(970, 550)
        await p.mouse.down()
        await p.mouse.move(1290, 426, { steps: film ? 50 : 7 })
        await p.mouse.up()
        await p.mouse.wheel(0, 90)
        await pan('profile', 980)
        await key('h')
        await key('r')
        mark('减速后舰心距门缘 ' + rangeText(7.8 - gateCoast))
        await mode('range')
        await range('gate', 7.8 - gateCoast)
        await pan('range', 1820)
        await click('#quay [data-rd=chart]')
        await wait(
          () =>
            document.querySelector('.orbital-row.chosen')?.dataset.way === '20' &&
            document.querySelector('[data-observe="0"]')?.dataset.station === '34',
        )
        mark('最近空间站 · 9.50 AU')
        await pan('chart', 2160)
        await helm.close()
      }
      captain.send('transferOrbit', { origin: 1, item: 34, value: 0 })
      await until(() => captain.self.action === 'spool')
      await p.waitForTimeout(270)
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
      await click('#rows [data-hop=port]')
      await click('#commands [data-flyto=warp]')
      await measure(34, 0, false)
      if (optics) {
        await open()
        mark('曙光 III · 双舰归港')
        await pan('return', 1700)
        await range('station')
        await mode('gap')
        await range('nearest')
        await pan('both', 1650)
        await quay.locator('.rd-match select').selectOption(ids[1])
        await wait(() => document.querySelector('#quay [data-rd-text=metric]').textContent === '两舰直距')
        captain.close()
        await wait(() => document.querySelector('#quay [data-mode=gap]').disabled)
        assert.equal(await quay.locator('[data-mode=all]').getAttribute('aria-pressed'), 'true')
        await click('#quay [data-rd=filter]')
        await wait(() => document.querySelectorAll('#quay .rd-pilot select option').length > 1)
        await pan('service', 1930)
        await key('Escape')
      }
      console.log('PASS two independent twelve-ship manifests, solo return and announced endpoints')
    }
    if (film) await record(p, resolve(film), fly)
    else await fly(() => {})
  },
  { states, pilotIds: ids, gpu: !flat, prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'cross.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/flightpath.mp4', '星潮 · 航区全景')
}
