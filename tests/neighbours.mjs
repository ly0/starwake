import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateDest, stationName } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
import { harbourSearch, sharedOrbit, pairObserver } from '../web/twinorbit.js'
import { referenceHost } from './referencehost.mjs'
import { companionWay } from '../web/orbitaddress.js'
import { waypoint } from '../web/orbitalframe.js'
import { indexView } from '../web/skyindex.js'

const near = harbourSearch('邻港', 0, 1000)
assert.equal(near.length, 452)
assert.equal(harbourSearch('同月港', 0, 1000).length, 280)
assert.equal(harbourSearch('同行星港', 0, 1000).length, 172)
assert.equal(harbourSearch('邻港 #0160').length, 1)
assert.equal(harbourSearch('风筝座 邻港')[0].id, 160)
assert.equal(harbourSearch('朝雾洲 邻港')[0].way, 37)
assert.equal(harbourSearch('星门'), null)
let eclipsed = 0,
  short = Infinity
for (const { id, origin, way, km } of near) {
  const a = stars[id]
  for (const [left, right] of [
    [origin, way],
    [way, origin],
  ]) {
    assert.equal(companionWay(a, left), right)
    assert.equal(gateDest(a, right), null)
    const q = sharedOrbit(a, left, right),
      r = referenceHost(a, a.ways[left])
    assert.equal(q.host, r - 5)
    assert.equal(q.host, referenceHost(a, a.ways[right]) - 5)
    assert.equal(q.radius, a.bodies[r - 5][3])
    const frame = pairObserver(q)
    const [u, v] = [left, right].map((i) => frame.project(waypoint(a.ways[i])))
    assert.ok(Math.abs(Math.hypot(u[0] - v[0], u[1] - v[1]) - km) < 0.00001)
    assert.ok(Math.abs(u[2] - v[2]) < 0.00001)
    if (q.clearance < 0) eclipsed++
    if (a.companion) assert(q.clearance >= 300)
    short = Math.min(km, short)
    const view = indexView(id, left)
    assert(view.entries('ports').some((p) => p.id === right))
  }
}
console.log('PASS shared orbit profiles, eclipse tests, address and search', near.length, eclipsed, short)
if (!process.argv.includes('--unit')) {
  const phone = process.argv.includes('--phone')
  const id = 256,
    a = stars[id],
    left = 20,
    right = 37,
    gate = 36
  const dist = (x, y) => separation(leg(id, x, y).au)
  await game(
    async (pilot, errors) => {
      const { p, wait, open, click, close, snapshot } = await pilot(
        ...(phone ? [393, 852, 0] : [1800, 1040, 0]),
      )
      const snap = async (name) => {
        await p.waitForTimeout(800)
        await snapshot('near-' + (phone ? 'touch-' : '') + name)
      }
      async function bay(from, to) {
        await wait(
          (n) =>
            messages.self.docked &&
            messages.scene.sector.orbit === n &&
            document.querySelector('#services [data-act=bay-adjacent]'),
          from,
          33000,
        )
        const button = p.locator('#services [data-act=bay-adjacent]')
        assert.equal(await button.getAttribute('data-way'), String(to))
        assert((await button.innerText()).includes(dist(from, to)))
        assert(
          (await p.locator('#services [data-act=bay-nearest]').innerText()).includes(dist(from, gate)),
        )
        assert(!(await p.evaluate(() => messages.scene.entities.some((e) => e.kind === 'gate'))))
        await snap('dock-' + from)
      }
      async function chart(from, to) {
        await wait((n) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(n), to)
        await snap('chart-' + to)
        const bar = await p.locator('.orbit-separation').innerText()
        assert(bar.includes(dist(from, to)), bar)
        assert(bar.includes(stationName(id, from).split(' · ').at(-1)))
        assert.equal(
          await p.locator('.orbit-target [data-compare-ports]').getAttribute('data-compare-ports'),
          String(from),
        )
        assert.equal(
          await p.locator('.orbit-actions button[data-do=mooring]').count(),
          Number(to !== left),
        )
        const line = await p.locator('.orbit-ruler').innerText()
        assert(
          line.includes('轨道学宫') && line.includes('月面精炼所') && line.includes('最低高度'),
          line,
        )
      }
      try {
        await bay(left, right)
        await click('#services [data-act=bay-adjacent]')
        await chart(left, right)
        await click('[data-compare-ports]')
        await chart(right, left)
        await close()
        await click('[data-act=bay-porthole]')
        await click('[data-act=bay-probe]')
        const glass = p.locator('#port-meter')
        await glass.waitFor()
        const label = await glass.innerText()
        assert(
          label.includes('1,259 km') && label.includes(dist(left, gate)) && label.includes('轨道学宫'),
          label,
        )
        await snap('glass')
        await click('#port-meter [data-pm=neighbour]')
        const scope = p.locator('#observatory[open]')
        await scope.waitFor()
        assert.equal(await scope.getAttribute('data-object'), 'w37')
        assert.equal(await scope.getAttribute('data-way'), '20')
        await p.waitForTimeout(1280)
        await snap('scope')
        await p.keyboard.press('/')
        await scope.waitFor({ state: 'hidden' })
        await click('#port-meter [data-pm=close]')
        if (phone) return
        await open('map')
        const search = p.locator('.route-find input')
        await search.fill('邻港')
        await snap('search')
        await search.fill('朝雾洲 邻港')
        await search.press('Enter')
        await chart(left, right)
        await click('.orbit-actions [data-do=mooring]')
        await wait(() => messages.self.action === 'cross', null, 26000)
        await wait(() => document.querySelector('#world').dataset.orbitalPass === '256/20/37', null, 5500)
        await snap('flight')
        await bay(right, left)
        await click('#services [data-act=bay-nearest]')
        await wait((n) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(n), gate)
        await snap('gate')
        assert((await p.locator('.orbit-separation').innerText()).includes(dist(right, gate)))
        assert.deepEqual(errors, [])
        console.log(
          'PASS two docked ports and distant gate, same moon, real ship and independent addresses',
        )
      } catch (e) {
        await snap('failure')
        console.log(errors.slice(0, 3))
        throw e
      }
    },
    { states: [{ Sector: id, Orbit: left, Docked: true }], touch: phone },
  )
}
