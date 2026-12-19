import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { gateWay, portAt, systemOf, gridOf } from '../web/galaxy.js'
import { tracing, shipCode } from '../web/timetable.js'
const locations = [0, portAt(0, gateWay(0, 16)), portAt(16, gateWay(16, 0)), 16]
const states = locations.map((id) => ({ Sector: systemOf(id), Orbit: gridOf(id) }))
await game(
  async (pilot) => {
    const pages = await Promise.all(states.map((_, i) => pilot(1250, 780, i)))
    const get = async (p) =>
      p.evaluate(() => ({
        time: messages.scene.sampled,
        id: messages.scene.sector.id,
        way: messages.scene.sector.orbit || 0,
        ships: messages.scene.entities.filter((e) => e.id.startsWith('pc')),
      }))
    const line = await pages[0].p.evaluate(() =>
      messages.scene.lines.find((l) => l.a === 0 && l.b === 16),
    )
    console.log('line', line.code, line.span, line.duration)
    const id = shipCode(line)
    const i0 = (await get(pages[0].p)).time
    const seen = new Set(),
      captured = new Set()
    const shipAt = []
    const stop = Date.now() + (1000 * line.duration) / 2.5 + 20000
    while ((seen.size < 7 || captured.size < 4) && Date.now() < stop) {
      const snapshots = await Promise.all(pages.map(({ p }) => get(p)))
      for (const [i, s] of snapshots.entries()) {
        const expected = tracing(line, Math.floor(s.time / 200)),
          has = s.ships.find((e) => e.id === id)
        assert.equal(portAt(s.id, s.way), locations[i])
        assert.equal(
          !!has,
          expected.grid === locations[i],
          JSON.stringify([i, s.time, expected.stage, s.ships.map((e) => e.id)]),
        )
        if (!has && expected.grid !== null) continue
        if (!seen.has(expected.stage)) {
          console.log(
            ((s.time - i0) / 1000).toFixed(1),
            expected.from,
            expected.stage,
            expected.status,
            expected.range,
          )
          seen.add(expected.stage)
        }
        if (!has) continue
        shipAt.push([s.time, i])
        if (captured.has(i) || expected.left < 19) continue
        const { p, click, snapshot } = pages[i]
        const sel = '#rows [data-select="' + id + '"]'
        if (!(await p.locator(sel).count())) continue
        await click(sel)
        await p.keyboard.press('v')
        await p.waitForTimeout(1140)
        if (!(await p.locator(sel).count())) continue
        await p.mouse.move(32, 21)
        await snapshot('liner-' + i)
        await click('#commands [data-act=packets]')
        await p.waitForSelector('.packet-desk[data-focused="' + line.code + '"]')
        await snapshot('aboard-' + i)
        await p.keyboard.press('Escape')
        captured.add(i)
        console.log('seen on approach', i, s.time)
      }
      await pages[0].p.waitForTimeout(110)
    }
    assert.equal(seen.size, 7)
    assert.equal(captured.size, 4)
    const visits = new Map()
    for (const [t, k] of shipAt) {
      if (visits.has(t)) assert.equal(visits.get(t), k)
      visits.set(t, k)
    }
    console.log(
      'PASS one scheduled hull observed in four browser sessions, both gates and ports, all stages',
      visits.size,
    )
  },
  { states },
)
