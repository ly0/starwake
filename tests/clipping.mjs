import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay, gateKey } from '../web/galaxy.js'
import { range3 } from '../web/spatial.js'
import { flyby, passage, cruiseTime } from '../web/pilotspace.js'
const entry = { Sector: 0, Orbit: gateWay(0, 16) }
const states = [
  { ...entry, X: -3.12, Y: 4.16, Z: 4 },
  { ...entry, X: 6.8, Y: 7.5 },
]
const k = gateKey(0, 16)
const beacon = { x: -7.8, y: 10.4 }
await game(
  async (pilot, errors) => {
    const [ship, observer] = await Promise.all([pilot(1740, 973, 0), pilot(1070, 765, 1)])
    const { p, click, snapshot, wait } = ship
    const id = await p.evaluate(() => messages.self.id)
    const tap = (key) => click('#soundings [data-sound="' + key + '"]')
    const read = (key) => p.locator('#soundings [data-read="' + key + '"]').textContent()
    const locate = (client) =>
      client.p.evaluate((id) => {
        const { sector, entities } = messages.scene
        const e = entities.find((e) => e.id === id)
        return { x: e.x, y: e.y, z: e.z || 0, sector: sector.id, orbit: sector.orbit }
      }, id)
    const start = await locate(ship)
    const [maxSpeed, drive] = await p.evaluate(() => [messages.self.maxSpeed, messages.brief.stats.drive])
    assert.equal(start.z, 4)
    assert.deepEqual(await locate(observer), start)
    await click('#rows [data-select="' + k + '"]')
    await p.keyboard.press('Shift+t')
    await wait(() => document.querySelector('#soundings:not([hidden]) [data-read="step"]')?.textContent)
    for (let i = 0; i < 2; i++) {
      const start = await locate(ship)
      await tap('flyby')
      const aim = { ...flyby(start, beacon), z: i ? 2 : 4 }
      if (i) {
        await tap('down')
        await tap('down')
      }
      const cut = passage(start, aim, beacon, 2.5 + 1.333)
      assert.equal(cut.kind, i ? 'through' : 'outside')
      assert.equal(await read('closest'), '距门缘最近 ' + (cut.closest - 1.333).toFixed(2) + ' km')
      assert.equal(await read('passing'), i ? '穿过范围' : '全程在外')
      assert.equal(await read('time'), '常速 ' + cruiseTime(start, aim, maxSpeed, drive).toFixed(1) + ' s')
      await p.waitForTimeout(310)
      await snapshot('cut-' + i + '-plan')
      assert.deepEqual(await locate(ship), start)
      for (const client of [ship, observer])
        await client.p.evaluate(
          ({ id, beacon }) => {
            clearInterval(window.capture)
            window.ranges = new Map()
            const root = document.querySelector('#soundings')
            window.panels = new Set()
            window.capture = setInterval(() => {
              const { frame, entities, sector } = messages.scene
              const e = entities.find((e) => e.id === id)
              if (e)
                ranges.set(frame, {
                  d: Math.hypot(e.x - beacon.x, e.y - beacon.y, e.z || 0),
                  z: e.z || 0,
                  sector: sector.id,
                })
              if (!root.hidden) panels.add(root.dataset.inside)
            }, 15)
          },
          { id, beacon },
        )
      await tap('go')
      await wait(() => messages.self.action === 'move')
      if (i) {
        await wait(() => document.querySelector('#soundings[data-inside=true]'))
        await snapshot('cut-1-contact')
      } else {
        await p.waitForTimeout(3790)
        await snapshot('cut-0-past')
      }
      await wait(() => messages.self.action === 'idle')
      await p.waitForTimeout(420)
      const end = await locate(ship)
      assert(range3(aim, end) < 0.015)
      assert.deepEqual(end, await locate(observer))
      for (const client of [ship, observer]) {
        const { samples, panels } = await client.p.evaluate(() => {
          clearInterval(window.capture)
          return { samples: [...ranges.values()], panels: [...window.panels] }
        })
        const nearest = Math.min(...samples.map((x) => x.d))
        console.log({
          ship: ship === client,
          cut: cut.closest,
          nearest,
          panels,
          samples: samples.length,
          inside: samples.filter((q) => q.d <= 2.5 + 1.333).length,
        })
        assert(samples.length > 24)
        assert(Math.abs(nearest - cut.closest) < 0.05)
        if (ship === client) assert.equal(panels.includes('true'), Boolean(i))
        assert(samples.every((q) => q.sector === 0))
      }
    }
    await snapshot('cut-1-rest')
    assert.equal((await locate(ship)).z, 2)
    await tap('flyby')
    await p.locator('#soundings input').focus()
    await p.keyboard.press('Shift+t')
    assert(await p.locator('#soundings').isHidden())
    assert.deepEqual(errors, [])
  },
  { states },
)
