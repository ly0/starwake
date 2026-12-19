// A pilot with no saved coordinates can preview a public route, not a
// private rendezvous point. Other members do not receive a copy.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, high, gateWay, portAt } from '../web/galaxy.js'
import { route } from '../web/graph.js'

const edge = stars.find((s) => !high(s.id) && route(0, s.id).length > 6).id
const shortest = route(0, edge)
await game(
  async (pilot, errors) => {
    const guests = []
    for (let i = 0; i < 3; i++) {
      const u = await pilot(i === 1 ? 1440 : 1280, 830, i)
      guests.push(u)
      const p = u.p
      await p.keyboard.press('f')
      await p.fill('#fleetName', '穹顶')
      await p.locator('#fleetName').press('Enter')
      await u.wait((n) => messages.fleet?.members?.length === n, i + 1)
    }
    const [a, b, c] = guests
    const badge = (n) =>
      b.wait(
        (n) => Number(document.querySelector('nav [data-page=fleet]')?.dataset.offers || 0) === n,
        n,
      )
    const invite = async (u, title) => {
      await u.close()
      await u.p.keyboard.press('Shift+b')
      await u.p.fill('#markName', title)
      await u.p.locator('#markName').press('Enter')
      await u.wait(() => messages.brief.career.markers?.length === 1)
      if (!(await u.p.locator('.pin-actions [data-go=fleet]').count()))
        await u.click('.markerrow[data-index="0"]')
      await u.click('.pin-actions [data-go=fleet]')
      await u.wait(() => document.querySelector('#meetPilot')?.options.length === 3)
      const partner = await b.p.evaluate(() => messages.self.id)
      await u.p.selectOption('#meetPilot', partner)
      await u.click('[data-do=meetOffer]')
      await u.click('[data-do=yes]')
    }
    await invite(a, '停泊点')
    await badge(1)
    assert.equal(await c.p.evaluate(() => messages.fleet.meet), undefined)
    await b.tab('meeting')
    await b.wait(() => document.querySelector('.meet-chart canvas')?.width > 200)
    assert.match(await b.p.locator('.meet-legend').innerText(), /11\.55 AU/)
    assert.equal(await b.p.locator('[data-mode=wing]').count(), 0)
    await b.snapshot('meeting-same')
    await invite(c, '南方渡口')
    await badge(2)
    await b.wait(() => document.querySelector('#meetHop')?.options.length > 1)
    assert.equal(await b.p.locator('#meetHop option').count(), shortest.length)
    assert.match(await b.p.locator('.meet-source.public').innerText(), /低安/)
    await b.p.selectOption('#meetHop', String(shortest.length - 1))
    const prev = shortest.at(-2)
    const expect = portAt(prev, gateWay(prev, edge)) + '-' + portAt(edge, gateWay(edge, prev))
    await b.wait((n) => document.querySelector('.meet-chart')?.dataset.pair === n, expect)
    await b.p.waitForTimeout(350)
    await b.snapshot('meeting-border')
    await b.p
      .locator('.meet-offer')
      .filter({ hasText: '南方渡口' })
      .locator('[data-mode=decline]')
      .click()
    await badge(1)
    await b.click('[data-mode=accept]')
    await badge(0)
    await b.wait(() => messages.brief.career.markers?.[0].name === '停泊点')
    await b.wait(() => document.querySelector('.meet-book canvas'))
    assert.equal(await b.p.locator('.meet-chart').count(), 0)
    assert.equal((await b.p.evaluate(() => messages.brief.career.markers)).length, 1)
    assert.equal((await c.p.evaluate(() => messages.brief.career.markers)).length, 1)
    assert.deepEqual(errors, [])
    console.log(
      'PASS same-sector public baseline,',
      shortest.length,
      'links, last link',
      prev,
      edge,
      'two previews, one accepted, no third party',
    )
  },
  { gpu: false, states: [{ Sector: 0 }, { Sector: 0 }, { Sector: edge }] },
)
