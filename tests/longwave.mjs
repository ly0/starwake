import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay, stars } from '../web/galaxy.js'
import { sampling, radioSites } from '../web/beam.js'
import { KM_AU } from '../web/astrometry.js'
import { crewTotal } from '../web/reception.js'
import { routeEchoes } from '../web/broadcast.js'
const id = 0,
  gate = gateWay(id, 16)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, open, tab } = await pilot(1672, 954, 0)
    const other = await pilot(1160, 768, 1)
    const hidden = await pilot(1120, 733, 2)
    const root = p.locator('#longwave')
    const chart = root.locator('canvas')
    const key = (k) => p.keyboard.press(k)
    const press = (k) => root.locator('[data-wave="' + k + '"]').click()
    const use = (k, n) => root.locator('[data-' + k + '="' + n + '"]').click()
    const fix = (i) => root.locator('[data-fix]').selectOption(String(i))
    const still = async (name) => {
      await p.mouse.move(6, 457)
      await p.waitForTimeout(830)
      await snapshot('wave-' + name)
    }
    let current = 0
    async function heard({ scan = true } = {}) {
      if (scan) await press('fire')
      await wait((n) => +document.querySelector('#longwave').dataset.frame > n, current)
      const { q, lines } = await p.evaluate(() => ({
        q: messages.echoes,
        lines: messages.scene.lines,
      }))
      const b = sampling(q.eye, q.axis, q.rangeKm, q.angle)
      const marks = radioSites(stars[id], 0, b)
      assert.deepEqual(
        marks
          .filter((h) => h.active)
          .map((h) => h.i)
          .sort((a, b) => a - b),
        q.beacons,
      )
      assert.equal(q.system, 0)
      assert.equal(q.way, 0)
      assert(q.frame > current)
      assert.equal(q.wait, 1400)
      assert.deepEqual(
        q.crews
          .flatMap((x) => Object.keys(x))
          .filter((k) => !['class', 'anchored', 'crossing'].includes(k)),
        [],
      )
      assert.equal(routeEchoes(lines, q).length, q.traffic.length)
      assert.deepEqual(errors, [])
      current = q.frame
      console.log(
        'report',
        q.frame,
        q.rangeKm,
        q.angle,
        q.aim,
        q.beacons.length,
        q.traffic.length,
        q.crews,
      )
      return q
    }
    assert.equal(await other.p.evaluate(() => messages.scene.sector.orbit), gate)
    assert.equal(await hidden.p.evaluate(() => messages.scene.sector.id), 16)
    await key('Shift+d')
    const a = await heard({ scan: false })
    assert.equal(a.aim, gate)
    assert.equal(a.rangeKm, Math.round(KM_AU * 12))
    assert(a.beacons.includes(gate))
    assert(!a.beacons.includes(33))
    assert.equal(crewTotal(a), 1)
    await still('volume')
    await press('axial')
    await still('axial')
    await use('distance', 6)
    assert.equal(await root.getAttribute('data-state'), 'preview')
    assert.equal(
      await root.locator('.lw-row[data-site="' + gate + '"]').getAttribute('data-state'),
      '超量程',
    )
    assert.equal(await root.locator('.lw-crew').count(), 0)
    await still('six')
    const b = await heard()
    assert(!b.beacons.includes(gate))
    assert.equal(crewTotal(b), 0)
    await use('type', 2)
    await still('compare')
    assert.match(await root.locator('.lw-list').innerText(), /1 → 0/)
    await use('type', 1)
    await press('volume')
    await use('distance', 24)
    await use('width', 3600)
    const c = await heard()
    assert(c.beacons.includes(33))
    assert(c.beacons.includes(18))
    assert.equal(crewTotal(c), 1)
    assert.equal(await hidden.p.evaluate(() => messages.echoes), undefined)
    await still('wide')
    await fix(-1)
    await still('manual')
    for (const [width, height] of [
      [1045, 600],
      [876, 500],
      [768, 960],
      [420, 864],
      [360, 742],
      [320, 600],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(280)
      await snapshot('wave-' + width)
      const layout = await root.evaluate((e) => {
        const report = (s) => {
          const el = e.querySelector(s)
          return [el.clientWidth, el.scrollWidth, el.clientHeight, el.scrollHeight]
        }
        return {
          self: [e.clientWidth, e.scrollWidth, e.clientHeight, e.scrollHeight],
          diagram: report('canvas'),
          angle: report('.lw-angle'),
          tuner: report('.lw-tuner'),
          list: report('.lw-list'),
        }
      })
      console.log(width, layout)
      for (const v of Object.values(layout)) assert(v[1] <= v[0] + 1)
      assert(layout.diagram[2] >= 196 && layout.diagram[2] < height * 0.65)
      assert(layout.self[3] <= Math.max(layout.self[2] + 4, 844))
      assert(layout.list[2] >= 112)
    }
    await p.setViewportSize({ width: 1580, height: 980 })
    await root.locator('[data-yaw]').fill('900')
    await root.locator('[data-pitch]').fill('900')
    await use('width', 10)
    const polar = await heard()
    assert.equal(polar.aim, -1)
    assert(Math.abs(polar.axis[2] - 1) < 1e-10)
    assert(!polar.beacons.includes(gate))
    await fix(gate)
    await press('unit')
    assert.equal(await root.locator('[data-span]').inputValue(), '3590348897')
    const threshold = sampling(c.eye, c.axis, c.rangeKm, 3600)
    const g = radioSites(stars[0], 0, threshold).find((x) => x.i === gate)
    const assign = async (km) => {
      const input = root.locator('[data-span]')
      await input.fill(String(km))
      await input.press('Tab')
    }
    await assign(Math.floor(g.km))
    const under = await heard()
    assert(!under.beacons.includes(gate))
    await assign(Math.ceil(g.km))
    const over = await heard()
    assert(over.beacons.includes(gate))
    assert.equal(over.beacons.length, under.beacons.length + 1)
    console.log('at 1 km precision', g.km, 'cutoff', under.rangeKm, over.rangeKm)
    await press('axial')
    await still('resolved')
    await press('volume')
    await fix(18)
    await press('fit')
    assert.equal(await root.locator('[data-fix]').inputValue(), '18')
    assert.equal(await root.locator('[data-wave=unit]').innerText(), 'km')
    const moon = await heard()
    assert(moon.beacons.includes(18) && moon.rangeKm === 190000)
    await still('lunar')
    await press('plan')
    await wait(() => document.querySelector('#approach-plan').open)
    assert.match(await p.locator('#approach-plan').innerText(), /精炼所/)
    await key('Escape')
    await click('#tabs [data-filter=system]')
    await p.locator('#rows [data-address="224"]').click({ button: 'right' })
    await click('#context [data-flyto=longwave]')
    const tooFar = await heard({ scan: false })
    assert.equal(tooFar.aim, 35)
    assert.equal(tooFar.rangeKm, 3590348897)
    assert(!tooFar.beacons.includes(35))
    assert.match(await root.locator('.lw-card').innerText(), /超过 24 AU/)
    await still('outer')
    await key('Shift+d')
    assert(!(await root.isVisible()))
    await click('[data-directory="1"]')
    await click('#rows [data-address="18"]')
    await click('#overview [data-act=longwave]')
    const chosen = await heard({ scan: false })
    assert.equal(chosen.aim, 18)
    assert.equal(chosen.rangeKm, 190000)
    await press('close')
    await click('#tabs [data-filter=all]')
    await open('scan')
    await tab('scanner')
    await click('#content [data-do=fly][data-action="longwave"]')
    assert(await root.isVisible())
    await key('Escape')
    assert(!(await root.isVisible()))
    assert.deepEqual(errors, [])
    assert.equal(await chart.count(), 0)
    console.log('PASS foreign gate, range cut, anonymous reports, geometry and fit')
  },
  {
    states: [
      {},
      { Sector: 0, Orbit: gate, X: -3.12, Y: 4.16 },
      { Sector: 16, Orbit: gateWay(16, 0), X: -3.12, Y: 4.16 },
    ],
  },
)
