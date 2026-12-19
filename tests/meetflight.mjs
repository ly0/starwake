// Follow just the arriving pilot's real camera and mix. Two live clients
// use stock controls; all flight and invitations pass through the server.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateWay } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'

const film = process.env.SW_MEET_FILM
const origin = 2 ** 25 + 34 * 8192 + 14
const carrier = Number(process.env.SW_CARRIER || 5)
const states = [
  {
    Sector: 0,
    Orbit: origin,
    X: -0.42,
    Y: 0.59,
    Z: 2.56,
    Career: { chapter: 3, owned: 254, active: carrier },
  },
  { Sector: 16, Orbit: gateWay(16, 0), X: -0.6, Y: 0.8 },
]
const waypoint = '暮汐 · 岚港至信风门'
await game(
  async (pilot, errors) => {
    const host = await pilot(1320, 816, 0)
    const guest = await pilot(1920, 1080, 1)
    const { p, wait, click, tab, close, snapshot } = guest
    const key = (k) => p.keyboard.press(k)
    const pause = async (n, title, min = 670) => {
      await p.mouse.move(12, 780)
      await p.waitForTimeout(film ? n : Math.min(n, min))
      if (errors.length) throw new Error(errors[0])
      if (title && !film) await snapshot('wing-' + title)
    }
    const join = async (u, n) => {
      await u.p.keyboard.press('f')
      await u.p.fill('#fleetName', '银帆')
      await u.p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members?.length === n, n)
      await u.close()
    }
    const inspect = async (label) => {
      const data = await p.evaluate(() => [
        ...document.querySelector('#world').dataset.wingEye.split(' ').map(Number),
        document.querySelector('.local-pair strong').innerText,
        messages.self.action,
      ])
      const [x, y, z, u, v, d, fov] = data
      if (label === 'arc')
        assert.equal(
          await p.evaluate(() => {
            const a = document.querySelector('.local-pair').getBoundingClientRect()
            const b = document.querySelector('#locks').getBoundingClientRect()
            return b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
          }),
          false,
        )
      console.log(label, data)
      assert.ok([x, u].every((t) => t > 50 && t < 1870) && [y, v].every((t) => t > 50 && t < 1030))
      assert.ok(Math.hypot(x - u, y - v) > 255 && z <= 1 && d <= 1 && fov < 45)
    }
    await join(host, 1)
    await join(guest, 2)
    await host.p.keyboard.press('Shift+b')
    await host.p.fill('#markName', waypoint)
    await host.p.locator('#markName').press('Enter')
    await host.wait(() => messages.brief.career.markers?.length === 1)
    if (!(await host.p.locator('.pin-actions [data-go=fleet]').count()))
      await host.click('.markerrow[data-index="0"]')
    await host.click('.pin-actions [data-go=fleet]')
    await host.wait(() => document.querySelector('.meet-book canvas')?.dataset.renderer === 'chord')
    await host.p.waitForTimeout(1100)
    if (!film) await host.snapshot('wing-host')
    await host.click('[data-do=meetOffer]')
    await p.bringToFront()
    await key('Shift+v')
    await wait(() => document.querySelector('#world').dataset.pair)
    await pause(1840, null, 1580)
    await key('h')
    await pause(840)
    const route = async (mark) => {
      try {
        mark('信风 IX · 12 km 外的接收门')
        await pause(3300, 'origin')
        await key('h')
        await pause(1490)
        await key('Shift+v')
        await pause(1400)
        mark('银帆舰队 · 一份会合邀请')
        await host.click('[data-do=yes]')
        await wait(() => messages.fleet?.meet?.length === 1)
        await pause(2600)
        await key('f')
        await pause(1750)
        await tab('meeting')
        await wait(() => document.querySelector('.meet-chart canvas')?.width > 350)
        await pause(4250, 'offer')
        mark('编队 02 · 另存相隔 2 km 的落点')
        await click('[data-do=meetReply][data-mode=wing]')
        await wait(() => messages.brief.career.markers?.length === 1)
        await pause(2240)
        await click('.meet-offer.saved [data-go=map]')
        await wait(() => document.querySelector('.pin-lens canvas[data-renderer=chord]'))
        await pause(3920, 'pin')
        await click('[data-do=moveMark]')
        await wait(() => document.querySelector('.landing-select select')?.value === 'p0')
        await pause(3200, 'plan')
        mark('通过曙光门 · 主星相距 0.8939 ly')
        await click('.route-summary .btn')
        await wait(() => messages.self.action === 'jump', null, 28000)
        await wait(() => messages.scene.sector.id === 0, null, 30000)
        mark('离开信风门 · 折航 ' + separation(leg(0, 34, origin).au))
        await wait(() => messages.self.action === 'cross')
        await wait((m) => messages.scene.sector.orbit === m && messages.self.action === 'idle', origin, 30000)
        const both = await p.evaluate(() =>
          messages.scene.entities.map((e) => [e.name, e.x, e.y, e.z, e.class || 0]),
        )
        console.log('arrived', both)
        assert.equal(both.length, 2)
        assert.ok(both.some((t) => t[4] === carrier))
        mark('深空会合 · 岚港与信风门之间')
        await pause(2400, 'arrive')
        await key('f')
        await wait(() => document.querySelector('.squadron [data-do=fly]'))
        await pause(2900, 'fleet')
        await click('.squadron [data-do=fly]')
        await wait(() => document.querySelector('#subject [data-act=pair]'))
        await pause(980)
        await key('Shift+v')
        await wait(() => document.querySelector('#world').dataset.wingEye)
        await pause(3370, 'pair', 2100)
        await inspect('pair')
        await key('h')
        await pause(3450, 'quiet', 1700)
        await inspect('quiet')
        await key('h')
        await key('Shift+v')
        await pause(1640)
        mark('环绕队友 · 5 km 半径')
        await click('#commands [data-act=orbit]')
        await wait(() => messages.self.action === 'orbit')
        await pause(3320, 'orbit', 3300)
        await key('Shift+v')
        await wait(() => document.querySelector('#world').dataset.wingEye)
        await pause(3000, 'arc', 2400)
        await inspect('arc')
        await key('h')
        await pause(2420, 'arc-01', 1830)
        await inspect('arc-01')
        await pause(2670, 'arc-02', 2410)
        await inspect('arc-02')
        await key('h')
        // Measure radius while the orbit order still applies. After cutting
        // thrust the ship follows its tangent, with no more centripetal force.
        const sample = () =>
          p.evaluate(() => {
            const { scene, self, brief } = messages
            const a = scene.entities.find((e) => e.id === self.id)
            const b = scene.entities.find((e) => e.id !== self.id)
            const drive = brief.stats.drive
            return {
              radius: Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)),
              pos: [a.x, a.y, a.z || 0],
              speed: self.speed,
              frame: scene.frame,
              tau: (drive.mass * drive.inertia) / 1e6,
            }
          })
        const ring = await sample()
        assert.ok(Math.abs(ring.radius - 5) < 0.025)
        await key('Space')
        await wait(() => messages.self.action === 'idle')
        const idle = await sample()
        await pause(1640, 'coasting', 1420)
        const after = await sample()
        const elapsed = (after.frame - idle.frame) / 5
        const ratio = Math.exp(-elapsed / idle.tau)
        const moved = Math.hypot(...after.pos.map((x, i) => x - idle.pos[i]))
        const expect = (idle.speed * idle.tau * (1 - ratio)) / 1000
        assert.ok(elapsed > 0 && idle.speed > 0 && idle.speed < ring.speed && after.speed < idle.speed)
        assert.ok(Math.abs(after.speed - idle.speed * ratio) < 1.1)
        assert.ok(Math.abs(moved - expect) < 0.026)
        assert.ok(after.radius > ring.radius + 0.05)
        console.log('idle', idle, 'later', after, 'km', moved, expect)
        const distance = ring.radius
        await key('Shift+v')
        await pause(2120)
        assert.deepEqual(errors, [])
        console.log('PASS meeting and orbit', distance)
      } catch (e) {
        console.log(
          'failed on',
          await p.evaluate(() => [
            messages.scene?.sector.id,
            messages.scene?.sector.orbit,
            messages.self?.action,
          ]),
          errors.slice(0, 2),
        )
        await snapshot('wing-failed')
        throw e
      }
    }
    if (film) await record(p, resolve(film), route)
    else await route(() => {})
  },
  { gpu: true, states, prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/silver-sails.mp4', '星潮 · 银帆')
}
