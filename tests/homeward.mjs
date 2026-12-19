import { gatherAtReceiver } from './hidden-arrivals.mjs'
// A real receiving pilot welcomes eleven other clients, then everyone
// consents to a single 11.55 AU flight to the station. No debug inputs.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { range3 } from '../web/spatial.js'
import { gateWay } from '../web/galaxy.js'
const film = process.env.SW_HOMEWARD
const team = '潮汐观测队'
const entry = gateWay(0, 16),
  other = gateWay(16, 0)
const hulls = [4, 7, 0, 3, 6, 2, 5, 1, 6, 7, 5, 4]
const states = hulls.map((active, i) => ({
  Sector: i ? 16 : 0,
  Orbit: i ? other : entry,
  X: i ? -7.8 + 1.92 * Math.sin(i) : -16,
  Y: i ? 10.4 + 1.92 * Math.cos(i) : 13,
  Z: i ? 0 : 5,
  Career: { chapter: 3, owned: 254, active },
}))
const pilotIds = states.map((_, i) => 'u00000000000007' + (20 + i))
await game(
  async (pilot, errors, companion) => {
    const u = await pilot(1920, 1080, 0)
    const { p, click, wait, tab, snapshot } = u
    const key = (k) => p.keyboard.press(k)
    const snap = async (title, delay = 600) => {
      await p.mouse.move(23, 8)
      await p.waitForTimeout(delay)
      assert.deepEqual(errors, [])
      if (title) await snapshot('homeward-' + title)
    }
    const others = []
    await key('f')
    await p.fill('#fleetName', team)
    await p.locator('#fleetName').press('Enter')
    await wait(() => messages.fleet?.members.length === 1)
    for (let j = 1; j < 12; j++) {
      const q = await companion(j, ['s3', '', 's1', 's2'][j % 4])
      q.send('fleet', { text: team })
      others.push(q)
    }
    await wait(() => messages.fleet?.members.length === 12)
    await u.close()
    await key('Alt+g')
    await click('[data-gw-angle=arrival]')
    await snap(null, 1100)
    const stills = async (kind, expected, range, n, seats) => {
      const { objects, addr, elapsed } = await p.evaluate(() => ({
        objects: messages.scene.entities,
        elapsed: messages.scene.frame - window.lastWingFrame,
        addr: [messages.scene.sector.id, messages.scene.sector.orbit || 0],
      }))
      const hubs = objects.filter((e) => e.kind === 'gate' || e.kind === 'station')
      const arrivals = objects.filter(
        (e) => e.kind === 'player' && (n === 12 || e.id !== pilotIds[0]),
      )
      assert.deepEqual(addr, [0, expected])
      assert.deepEqual(
        hubs.map((e) => e.kind),
        [kind],
      )
      assert.equal(arrivals.length, n)
      // Exiting warp now preserves velocity. Check the assigned 3D
      // positions at handoff, then bound the movement in the actual
      // snapshots by the 100 m/s cap and elapsed simulation time.
      if (seats) assert.ok(Number.isInteger(elapsed) && elapsed > 0)
      for (const e of arrivals) {
        const exit = seats ? seats.find((q) => q.pilot === e.id) : e
        assert.ok(exit)
        assert.ok(Math.abs(range3(hubs[0], exit) - range) < 0.014)
        if (seats) {
          const hub = hubs[0]
          const scale = range3(hub, e) / range3(hub, exit)
          assert.ok(scale < 1 && scale > 0)
          assert.ok(range3(e, exit) <= elapsed * 0.02 + 0.014)
          const along = (k) => (hub[k] || 0) + scale * ((exit[k] || 0) - (hub[k] || 0))
          assert.ok(range3(e, { x: along('x'), y: along('y'), z: along('z') }) < 0.014)
        }
      }
      const gap = Math.min(
        ...arrivals.flatMap((a, i) => arrivals.slice(0, i).map((b) => range3(a, b))),
      )
      console.log(kind, expected, n, range, 'km, nearest', gap)
      if (!seats) return assert.ok(gap > 0.92)
      const assigned = Math.min(
        ...seats.flatMap((a, i) => seats.slice(0, i).map((b) => range3(a, b))),
      )
      assert.ok(assigned > 1.59)
      // Inward travel shortens the chord. Bound it with the closest
      // radius and allow one position quantisation error per endpoint.
      const nearest = Math.min(...arrivals.map((e) => range3(hubs[0], e)))
      assert.ok(gap >= assigned * (nearest / range) - 2 * 0.014)
      return range3(hubs[0], arrivals.find((e) => e.id === pilotIds[0]))
    }
    const fly = async (mark) => {
      mark('曙光 VI · 等候信风来船')
      await snap('watch', 2140)
      mark('来自信风 IX · 接收面 12 km')
      await gatherAtReceiver(u,others,snap)
      await stills('gate', entry, 12, 11)
      await snap('arrival', 2210)
      mark('正视接收面 · 量两舰间距')
      await click('[data-gw-angle=berths]')
      await snap('surface', 3010)
      assert.equal(await p.locator('.gb-pin').count(), 11)
      mark('近看焚星 · 694 m')
      await click('[data-gw-lens]')
      await snap('magnify', 3190)
      mark('从门缘量起 · 2.5 km 通行与 12 km 接收')
      await click('[data-gw-ruler]')
      await snap('measure', 3270)
      assert.equal(await p.getAttribute('[data-gw-ruler]', 'aria-pressed'), 'true')
      assert.match(await p.innerText('[data-gb=info]'), /距门 1[12]\.\d\d km/)
      await click('[data-gw-fit]')
      await snap(null, 1400)
      await key('Alt+g')
      await key('r')
      await snap('local', 1300)
      mark('选择曙光 III 岚港 · 11.55 AU')
      await key('f')
      await tab('wing')
      await p.locator('.wing-tabs button').filter({ hasText: '空间站' }).click()
      await p.locator('.wing-port').filter({ hasText: '岚港' }).first().click()
      assert.match(await p.innerText('.wing-measures b'), /11\.55 AU/)
      await snap('choose', 2100)
      mark('出发确认 · 十二舰定向')
      await click('[data-do=sail][data-mode=offer]')
      await wait(() => messages.fleet.wing?.ref > 0)
      const q = await p.evaluate(() => messages.fleet.wing)
      for (const [i, c] of others.entries()) {
        c.send('wing', { mode: 'join', ref: q.ref, note: team, origin: 1, item: entry, value: 0 })
        await wait((n) => messages.fleet.wing.members.length === n, i + 2)
      }
      await wait(() => messages.fleet.wing.members.every((a) => a.ready))
      await snap('twelve', 1120)
      await click('[data-do=sail][data-mode=fire]')
      await wait(() => messages.fleet.wing?.countdown > 0)
      await u.close()
      await key('Shift+h')
      await key('Alt+h')
      mark('从门区出发')
      await snap('gate', 950)
      await wait(() => messages.self.action === 'cross')
      await snap('out', 720)
      assert.equal(await p.innerText('#flightStrip [data-label=main]'), '11.55 AU')
      await wait(() => messages.self.phase > 0.28 && document.querySelector('[data-formation-eye]'))
      mark('飞往第三颗行星')
      await snap('fleet', 320)
      const seats = await p.evaluate(() => {
        window.lastWingFrame = messages.scene.frame
        window.testOnSnapshot = (m) => {
          if (m.type === 'scene' && m.owner?.action === 'cross') window.lastWingFrame = m.frame
        }
        return messages.self.wing.seats
      })
      assert.equal(seats.length, 12)
      await wait(() => messages.self.phase > 0.6)
      await snap('convoy', 120)
      await wait(() => messages.self.action === 'idle' && !messages.scene.sector.orbit)
      mark('岚港外 · 距停靠信标 7.8 km 退出折航，继续滑行')
      await snap('pier', 1710)
      const atPier = await stills('station', 0, 7.8, 12, seats)
      const label = (k) => p.locator('#flightStrip [data-label=' + k + ']').textContent()
      assert.equal(await label('status'), '编队抵达')
      assert.equal(await label('left'), '信风门')
      assert.equal(await label('right'), '岚港空间站')
      assert.equal(await label('main'), '11.55 AU')
      const measured = /距停靠信标\s+(\d+\.\d+) km/.exec(await label('rightRange'))
      assert.ok(measured && Math.abs(Number(measured[1]) - atPier) < 0.03)
      assert.equal(await p.locator('[data-strip=next]').count(), 0)
      if (!film) {
        await click('[data-strip=browse]')
        await wait(() => document.querySelector('#flightStrip [data-strip=next]'))
        assert.equal(await label('left'), '岚港空间站')
        assert.match(await label('rightSite'), /^预览/)
      }
      for (const q of others) {
        assert.equal(q.self.action, 'idle')
        assert.ok(!q.scene.sector.orbit)
        assert.equal(q.scene.sector.id, 0)
      }
      await key('h')
      await snap('berth', 2780)
    }
    if (film) await record(p, resolve(film), fly)
    else await fly(console.log)
    assert.deepEqual(errors, [])
  },
  { states, pilotIds, prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'homeward.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/homeward.mp4', '星潮 · 归阵')
}
console.log(
  'PASS eleven ships through the gate, rendezvous with a twelfth pilot and a real transfer to Dawn III',
)
