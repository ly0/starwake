import assert from 'node:assert/strict'
import { tracing } from '../web/timetable.js'
import { game } from './harness.mjs'
const phone = process.argv.includes('--touch')
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(phone ? 390 : 1600, phone ? 844 : 984, 0)
    const key = (k) => p.keyboard.press(k)
    p.on('pageerror', (e) => console.log(e.stack))
    await p.emulateMedia({ reducedMotion: 'reduce' })
    const chart = p.locator('.route-sky')
    const mode = (k) => click('[data-watch-mode="' + k + '"]')
    const state = () =>
      chart.evaluate((n) => ({ ...n.dataset, ...n.closest('#planner')._routeState().watch }))
    const capture = async (tag) => {
      await p.mouse.move(14, 699)
      await p.waitForTimeout(120)
      await snapshot((phone ? 'route-touch-' : 'route-live-') + tag)
    }
    await key('Alt+l')
    await wait(() => document.querySelector('.packet-desk'))
    await click('.packet-manifest [data-line=T0003]')
    await p.locator('.packet-tools [data-go=map]').filter({ hasText: '船位' }).click()
    await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'T0003')
    await mode('ship')
    await wait(() =>
      ['mesh', 'outline'].includes(document.querySelector('.route-sky')?.dataset.watchDrawing),
    )
    if (!phone)
      await wait(() => document.querySelector('.route-sky')?.dataset.watchDrawing === 'mesh')
    await capture('far')
    assert.equal((await state()).watchKey, 'T0003')
    await click('[data-ship-action=self]')
    await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
    await wait(() =>
      ['mesh', 'outline'].includes(document.querySelector('.route-sky')?.dataset.watchDrawing),
    )
    const box = await chart.boundingBox()
    const point = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 }
    const prev = await state()
    if (!phone) {
      assert.equal(prev.watchDrawing, 'mesh')
      await p.mouse.move(point.x, point.y)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(point.x - 93, point.y + 132, { steps: 12 })
      await p.mouse.up({ button: 'right' })
      const curr = await state()
      assert(Math.abs(curr.angle - prev.angle) > 0.4 && Math.abs(curr.tilt - prev.tilt) > 0.6)
      await capture('tilted')
      await p.mouse.move(point.x, point.y)
      await p.mouse.wheel(0, -152)
      await p.waitForTimeout(111)
      assert(Number((await state()).watchK) > 1.3 * +prev.watchK)
      const now = await state()
      await p.mouse.down()
      await p.mouse.move(point.x + 133, point.y - 10, { steps: 15 })
      await p.mouse.up()
      const panned = await state()
      assert(Math.abs(panned.watchX - now.watchX - 133) < 2)
      await click('[data-ship-action=center]')
      await wait(
        (k) => Math.abs(+document.querySelector('.route-sky').dataset.watchK - k) < 0.1,
        +prev.watchK,
      )
      const after = await state()
      assert(Math.abs(after.watchK - prev.watchK) < 0.1)
      assert(Math.abs(after.watchX - prev.watchX) < 0.1)
      await click('[data-nav=orient]')
      await wait(() => document.querySelector('#planner')._routeState().watch.angle === 0)
    } else {
      const client = await p.context().newCDPSession(p)
      const touch = (type, steps) =>
        client.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: steps.map((n, i) => ({ x: point.x + n, y: point.y, id: i + 1 })),
        })
      await touch('touchStart', [-35, 35])
      for (const n of [45, 58, 76]) await touch('touchMove', [-n, n])
      await touch('touchEnd', [])
      await p.waitForTimeout(100)
      assert(+prev.watchK * 1.5 < +(await state()).watchK)
      await capture('pinch')
    }
    await mode('auto')
    await wait(() => document.querySelector('.route-sky').dataset.watchKind === 'site')
    const met = await chart.evaluate((n) => {
      const { entities } = messages.scene
      const station = entities.find((e) => e.kind === 'station')
      const pilot = entities.find((e) => e.id === messages.self.id)
      const live = n.dataset
      return {
        expected: Math.hypot(station.x - pilot.x, station.y - pilot.y, (station.z || 0) - pilot.z),
        reported: +live.watchRange,
        label: n.querySelector('.ship-readout strong').textContent,
      }
    })
    console.log('3D', met)
    assert(Math.abs(met.expected - met.reported) < 1e-8)
    assert.equal(met.reported.toFixed(3), Math.hypot(7, 5, 1.84).toFixed(3))
    await capture('pilot')
    await chart.locator('canvas').focus()
    await key('ArrowRight')
    await wait(() => document.querySelector('.route-sky').dataset.watchKey === 'T0001')
    await key('Home')
    await wait(() => document.querySelector('.route-sky').dataset.watchKey === 'me')
    // A ship on the last local tick will have cleared the grid
    // by the time the click reaches the page. Choose a longer contact.
    let boat
    for (let tries = 0; tries < 90 && !boat; tries++) {
      const { sampled, lines, ids } = await p.evaluate(() => ({
        sampled: messages.scene.sampled,
        lines: messages.scene.lines,
        ids: messages.scene.entities.map((e) => e.id),
      }))
      const tick = Math.floor(sampled / 200)
      boat = lines.find(
        (l) =>
          ids.includes('pc' + l.code) &&
          [0, 5, 10, 15].every((t) => tracing(l, tick + t).grid === 0),
      )?.code
      if (!boat) await p.waitForTimeout(207)
    }
    assert(boat, 'no sustained public contact at Dawn III')
    await click('.ship-roster [data-ship-code="' + boat + '"]')
    await wait((code) => document.querySelector('.route-sky').dataset.watchKey === code, boat)
    await wait(
      () => document.querySelector('.route-sky').dataset.watchSource === '本地回报',
      null,
      30000,
    )
    const values = await chart.evaluate((n) => {
      const ticks = []
      const heard = new Set()
      return new Promise((resolve) => {
        const timer = setInterval(() => {
          const tick = Math.floor(messages.scene.sampled / 200),
            live = n.dataset
          const v = messages.scene.entities.find((e) => e.id === 'pc' + live.watchKey)
          if (+live.watchTick === tick && v && !heard.has(tick)) {
            const h = messages.scene.entities.find((e) => e.kind === 'station')
            const d = Math.hypot(v.x - h.x, v.y - h.y, (v.z || 0) - (h.z || 0))
            ticks.push([tick, live.watchSource, d, Number(live.watchRange)])
            heard.add(tick)
          }
          if (ticks.length >= 7 || !v) {
            clearInterval(timer)
            resolve(ticks)
          }
        }, 38)
        setTimeout(() => {
          clearInterval(timer)
          resolve(ticks)
        }, 3300)
      })
    })
    console.log(boat, values)
    assert.ok(values.length >= 3)
    for (const [, source, real, map] of values) {
      assert.equal(source, '本地回报')
      assert(Math.abs(real - map) < 1e-9)
    }
    await capture('local')
    await click('[data-do=back]')
    await wait(() => document.querySelector('.packet-desk')?.dataset.focused === 'T0003')
    assert.deepEqual(errors, [])
    console.log('PASS controls, contact distance and returning to booked line')
  },
  { states: [{ Sector: 0, Orbit: 0, X: 0, Y: 0, Z: 1.84 }], gpu: !phone },
)
