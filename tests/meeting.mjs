import { game } from './harness.mjs'
import { readFile } from 'node:fs/promises'
import { gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small')
const flat = process.argv.includes('--flat')
const capital = process.argv.includes('--capitals')
const wing = !flat
const type = capital ? 'titans' : small ? 'narrow' : flat ? 'flat' : 'convoy'
const mark = 2 ** 25 + 34 * 8192 + 14
const twin = () => ({
  Sector: 1,
  Career: { chapter: 3, active: 199, owned: 254, fleet: [0, 0, 0, 0, 0, 2 ** 31] },
})
const point = {
  Sector: 0,
  Orbit: mark,
  ...(capital ? { ...twin(), Orbit: 2 ** 25 + 8192 } : {}),
  X: -0.42,
  Y: 0.59,
  Z: 2.56,
}
const far = capital
  ? { ...twin(), Orbit: 2 ** 25 + 8192 * 2, X: 3, Y: 2, Z: 1 }
  : { Sector: 16, Orbit: gateWay(16, 0), X: -0.6, Y: 0.8 }
const title = '霜海中段 · <试航> & "三号"'
const code = '穹顶'
await game(
  async (pilot, errors) => {
    const [a, b] = await Promise.all([
      pilot(small ? 390 : 1670, small ? 844 : 990, 0),
      pilot(small ? 365 : 1500, small ? 740 : 905, 1),
    ])
    const key = (u, k) => u.p.keyboard.press(k)
    const shot = async (u, name, ms = 450) => {
      await u.p.mouse.move(20, 55)
      await u.p.waitForTimeout(ms)
      if (errors.length) throw new Error(errors[0])
      const flow = await u.p.evaluate(() => {
        const x = document.querySelector('#content')
        return [
          x.scrollWidth,
          x.clientWidth,
          document.querySelector('#banner').innerText.slice(0, 56),
          document.querySelector('#panelNotice').innerText.slice(0, 90),
        ]
      })
      console.log(name, flow)
      await u.snapshot('meeting-' + type + '-' + name)
      if (flow[1]) assert.ok(flow[0] - flow[1] <= 2)
    }
    const join = async (u) => {
      await key(u, 'f')
      await u.p.fill('#fleetName', code)
      await u.p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members.length === n, u === a ? 1 : 2)
    }
    const marks = (u) => u.p.evaluate(() => messages.brief.career.markers || [])
    const seat = async (u) =>
      u.p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
        messages.self.energy,
        messages.brief.career.markers?.length || 0,
      ])
    const submit = async () => {
      await a.click('[data-do=meetOffer]')
      assert.match(await a.p.locator('#checkAction').innerText(), /试航员-2/)
      await a.click('[data-do=yes]')
      await b.wait(() => messages.fleet?.meet?.length === 1, null, 5200)
    }
    try {
      await join(a)
      await join(b)
      await a.wait(() => messages.fleet?.members?.length === 2)
      await a.close()
      await key(a, 'Shift+b')
      await a.p.fill('#markName', title)
      await a.p.locator('#markName').press('Enter')
      await a.wait(() => messages.brief.career.markers?.length === 1)
      if (!(await a.p.locator('.pin-actions [data-go=fleet]').count()))
        await a.click('.markerrow[data-index="0"]')
      await shot(a, 'coord')
      await a.click('.pin-actions [data-go=fleet]')
      await a.wait(
        () => document.querySelector('.meet-book canvas')?.dataset.renderer === 'chord',
        null,
        4900,
      )
      await shot(a, 'select')
      await submit()
      await shot(a, 'sent')
      await b.tab('meeting')
      await shot(b, 'in')
      await b.wait(() => document.querySelector('.meet-chart canvas')?.width > 200)
      const incoming = await b.p.evaluate(() => messages.fleet.meet[0])
      assert.equal(incoming.title, title)
      assert.equal(incoming.sent, false)
      assert.equal(incoming.wing, 2)
      assert.ok(incoming.left > 0 && incoming.left <= 300000)
      assert.deepEqual(Object.keys(incoming).sort(), [
        'left',
        'other',
        'ref',
        'sector',
        'sent',
        'title',
        'wing',
        ...(capital ? ['wingM'] : []),
      ])
      // These two titans share a hull. Their clearance is one and a
      // half diameters, rounded up after expanding the hull to metres.
      const limits = JSON.parse(await readFile(new URL('../tools/ship/pioneer/limits.json', import.meta.url)))
      const radius = Math.ceil(limits[199].radiusMM / 1000)
      const spacing = capital ? Math.ceil(3 * radius / 100) / 10 : 2
      assert.equal((incoming.wingM || 2000) / 1000, spacing)
      assert((await b.p.locator('.meet-offset').first().innerText()).includes(spacing + ' km'))
      assert.equal((await marks(b)).length, 0)
      assert.equal(await b.p.locator('.meet-room try,.meet-room 试航').count(), 0)
      if (flat) {
        await b.click('[data-do=meetReply][data-mode=decline]')
        await a.wait(() => !messages.fleet.meet)
        await a.p.waitForTimeout(950)
        await submit()
        await a.click('[data-do=meetReply][data-mode=cancel]')
        await b.wait(() => !messages.fleet.meet)
        await a.p.waitForTimeout(950)
        await submit()
      }
      const before = await seat(b)
      await b.click('[data-do=meetReply][data-mode=' + (wing ? 'wing' : 'accept') + ']')
      await b.wait(() => messages.brief.career.markers?.length === 1, null, 5400)
      const saved = await marks(b)
      const orig = (await marks(a))[0],
        q = saved[0]
      if (wing) {
        assert.match(q.name, /^编队 02/)
        assert.ok(Math.abs(Math.hypot(orig.x - q.x, orig.y - q.y, orig.z - q.z) - spacing) < 1e-6)
      } else assert.deepEqual(await marks(a), saved)
      assert.deepEqual((await seat(b)).slice(0, 4), before.slice(0, 4))
      await shot(b, 'saved')
      if (capital) {
        await b.p.reload()
        await b.wait(() => messages.self?.class === 199 && messages.brief?.career?.markers?.length === 1)
        assert.deepEqual(await marks(b), saved)
        assert.deepEqual(errors, [])
        console.log('PASS titan invitation, privacy, saved spacing and reconnect', spacing)
        return
      }
      await b.click('.meet-offer.saved [data-go=map]')
      await b.wait(() => document.querySelector('.pin-lens canvas[data-renderer=chord]'))
      await shot(b, 'across')
      await b.click('[data-do=moveMark]')
      await b.wait(() => document.querySelector('.landing-select select')?.value === 'p0')
      await shot(b, 'route')
      await a.close()
      await b.click('.route-summary .btn')
      await b.wait(() => messages.self.action === 'jump', null, 30000)
      await b.wait(() => messages.scene.sector.id === 0 && messages.self.action === 'cross', null, 30000)
      await shot(b, 'pass')
      const warpTime = await b.p.evaluate(() => messages.self.inbound.ticks * 200)
      await b.wait((m) => messages.scene.sector.orbit === m && messages.self.action === 'idle' && !messages.self.speed, mark, warpTime+30000)
      for (const u of [a, b]) {
        await u.wait(() => messages.scene.entities.filter((e) => e.kind === 'player').length === 2)
        const at = await u.p.evaluate(() => messages.scene.entities.map((e) => [e.kind, e.x, e.y, e.z || 0]))
        assert.equal(at.length, 2)
        for (const pos of [orig, q]) {
          assert.ok(
            at.some(
              ([kind, x, y, z]) =>
                kind === 'player' &&
                Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y), Math.abs(z - pos.z)) < 0.0051,
            ),
            JSON.stringify(at),
          )
        }
        const distance = Math.hypot(...at[0].slice(1).map((x, i) => x - at[1][i + 1]))
        console.log('grid', at, distance)
        assert.ok(Math.abs(distance - (wing ? 2 : 0)) < 0.018)
      }
      await shot(b, 'joined')
      await key(b, 'f')
      await shot(b, 'fleet')
      assert.ok((await b.p.locator('.squadron').last().innerText()).includes(wing ? '2.0 km' : '0 m'))
      if (wing) {
        await b.click('.squadron [data-do=fly]')
        await b.wait(() => document.querySelector('#subject [data-act=pair]'))
        if (small) await key(b, 'Shift+v')
        else await b.click('#subject [data-act=pair]')
        await b.wait(() => document.querySelector('#world').dataset.wingEye)
        const observe = async (label) => {
          await shot(b, label, 2240)
          const [x, y, z, u, v, d, fov] = await b.p.evaluate(() =>
            document.querySelector('#world').dataset.wingEye.split(' ').map(Number),
          )
          const { width: w, height: h } = b.p.viewportSize()
          console.log('projection', x, y, z, u, v, d, fov, w, h)
          assert.ok(
            [x, u].every((t) => t > 0.05 * w && t < 0.955 * w) &&
              [y, v].every((t) => t > 0.06 * h && t < 0.94 * h),
          )
          assert.ok(Math.hypot(x - u, y - v) > 0.24 * Math.min(w, h))
          assert.ok(z <= 1 && d <= 1 && fov < 45)
        }
        await observe('pair')
        await key(b, 'h')
        await observe('quiet')
        await key(b, 'h')
        await key(b, 'Shift+v')
        await b.wait(() => !document.querySelector('#world').dataset.wing)
        await key(b, 'f')
      }
      await b.click('[data-do=leave]')
      await b.wait(() => messages.fleet.code === '')
      await b.p.reload()
      await b.wait(
        (m) => messages.scene?.sector.orbit === m && messages.brief?.career?.markers?.length === 1,
        mark,
      )
      assert.deepEqual(saved, await marks(b))
      assert.deepEqual(errors, [])
      console.log('PASS consensual fleet pin transfer, gate crossing, midcourse meeting, leave and reconnect')
    } catch (e) {
      console.log(
        'pilots',
        await seat(a),
        await seat(b),
        errors.slice(0, 3).map((e) => e.slice(0, 320)),
      )
      for (const [i, u] of [a, b].entries()) await u.snapshot('meeting-' + type + '-failed-' + i)
      throw e
    }
  },
  { gpu: !flat, states: [point, far] },
)
