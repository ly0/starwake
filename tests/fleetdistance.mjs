// Different ranges and reference points in the same squad. The browser
// must never silently turn a public system id into a local distance.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
const mid = 33832974
const states = [
  {},
  { X: 1.6, Y: -0.3, Z: 0.4 },
  { Orbit: 18 },
  { Orbit: 34 },
  { Sector: 16, Orbit: gateWay(16, 0) },
  { Sector: 64 },
  { Sector: 1 },
  { Orbit: mid, X: -0.42, Y: 0.59, Z: 2.56 },
]
const dimensions = [
  [1740, 1010],
  [390, 844],
  [760, 360],
  [320, 650],
  [1024, 768],
]
const check = [
  '',
  '1.7 km',
  '179,311 km',
  '11.55 AU',
  '0.8939 光年',
  '2.0454 光年',
  '12.4270 光年',
  '位置未公开',
]
await game(
  async (pilot, errors) => {
    const guests = []
    for (const [i, state] of states.entries()) {
      const u = await pilot(i ? 815 : 1740, i ? 611 : 1010, i)
      guests.push(u)
      await u.p.keyboard.press('f')
      await u.p.fill('#fleetName', '远潮')
      await u.p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members?.length === n, i + 1)
    }
    const [a, b, c, d, e, , , deep] = guests
    const watch = async (u, k, expected) => {
      await u.wait((n) => messages.fleet?.members?.length === n, states.length)
      const q = await u.p.evaluate(() => {
        const content = document.querySelector('#content')
        return {
          out: content.scrollWidth - content.clientWidth,
          clipped: [
            ...content.querySelectorAll(
              '.squadron .identity small,.squadron .crew-range > *, .crew-actions .btn',
            ),
          ]
            .filter((e) => e.scrollWidth - e.clientWidth > 2 || e.scrollHeight - e.clientHeight > 2)
            .map((e) => e.innerText),
          lines: [...content.querySelectorAll('.squadron')].map((row) =>
            row.innerText.replaceAll('\n', ' '),
          ),
          leak: JSON.stringify(messages.fleet).includes('33832974'),
        }
      })
      assert.ok(!q.leak && q.lines.length === states.length)
      assert.ok(q.out <= 2, JSON.stringify(q))
      assert.deepEqual(q.clipped, [])
      for (const line of q.lines) assert.doesNotMatch(line, /(曙光星系|白鹿径|烬海) · \1/)
      if (expected) {
        for (const [i, s] of check.entries()) {
          const r = q.lines.find((x) => x.includes('试航员-' + (i + 1)))
          assert.ok(r?.includes(s), [i, s, r])
        }
        for (const word of ['航点间距', '同星座', '跨星座', '跨星域'])
          assert.ok(q.lines.some((row) => row.includes(word)))
      }
      console.log(k, q)
      await u.snapshot('crew-distance-' + k)
    }
    for (const [width, height] of dimensions) {
      await a.p.setViewportSize({ width, height })
      await a.p.waitForTimeout(420)
      await watch(a, 'port-' + width, true)
    }
    await e.p.setViewportSize({ width: 1470, height: 950 })
    await e.p.waitForTimeout(400)
    await watch(e, 'other', false)
    await deep.p.setViewportSize({ width: 1520, height: 960 })
    await deep.p.waitForTimeout(400)
    await watch(deep, 'remote', false)
    // A return from an unlisted point must not reveal the site or
    // timing through the formation feed, even on repeated refresh.
    await deep.close()
    await deep.click('#tabs [data-filter=system]')
    await deep.click('[data-directory="1"]')
    await deep.click('#rows [data-address="0"]')
    await deep.click('#commands [data-flyto=warp]')
    await deep.wait(() => messages.self.action === 'cross')
    await a.p.setViewportSize({ width: 1680, height: 985 })
    await a.wait(
      () => messages.fleet.members.some((m) => m.name === '试航员-8' && m.moving),
      null,
      4700,
    )
    const report = await a.p.evaluate(() =>
      messages.fleet.members.find((m) => m.name === '试航员-8'),
    )
    assert.equal(report.orbit, -1)
    assert.ok(!report.leg && !report.target && !report.elapsed)
    await a.p.waitForTimeout(320)
    const card = a.p.locator('.squadron').filter({ hasText: '试航员-8' })
    assert.ok((await card.innerText()).includes('折航中'))
    assert.equal(await card.locator('[data-span]').count(), 0)
    await watch(a, 'hidden', false)
    const travel = await deep.p.evaluate(() => messages.self.inbound.ticks * 200)
    await deep.wait(
      () => messages.self.action === 'idle' && !messages.scene.sector.orbit,
      null,
      travel + 4500,
    )
    await a.wait(() => document.querySelectorAll('.squadron [data-do=fly]').length === 2)
    await watch(a, 'home', false)
    assert.deepEqual(errors, [])
    console.log('PASS one fleet, 8 pilots, all reference distances and private crossing')
  },
  { gpu: false, states },
)
