import { game } from './harness.mjs'
import { prepare, record } from './capture.mjs'
import assert from 'node:assert/strict'
import { intersystemLines } from './gatecalls.mjs'
import { gateWay, stars } from '../web/galaxy.js'
import { phase, shipCode } from '../web/timetable.js'
import { freightLane, expected } from '../web/fairway.js'
import { range3 } from '../web/spatial.js'
import { resolve } from 'node:path'
import { writeFileSync } from 'node:fs'

const folder = process.env.SW_TWIN
const gate = { x: -7.8, y: 10.4 }
const clock = Math.floor(Date.now() / 200)
const choose = () => {
  const pool = []
  for (const line of intersystemLines()) {
    if (folder && line.code !== 'T0361') continue
    const { a, b, epoch, duration, span } = line
    const t = epoch + span[0] + span[1] + span[2] + span[3]
    const tick = t + Math.ceil((clock + 116 - t) / (duration * 2)) * (duration * 2)
    if (!folder && tick > clock + 139) continue
    const end = (id, peer) => {
      const orbit = gateWay(id, peer)
      return { id, orbit, name: stars[id].name, lane: freightLane(id, orbit, line, gate) }
    }
    const ports = [end(a, b), end(b, a)]
    const score = ports[0].lane.pitch - ports[1].lane.pitch
    pool.push({ line, tick, ports, score })
  }
  return pool.sort((a, b) => b.score - a.score)[0]
}
const { line, tick, ports } = choose()
const hull = shipCode(line)
console.log(
  hull,
  'at',
  tick,
  (tick - clock) / 5,
  ports.map((p) => [p.id, p.orbit, p.name, p.lane.pitch]),
)
const states = ports.map((p) => ({ Sector: p.id, Orbit: p.orbit, X: -3.12, Y: 4.16 }))

await game(
  async (pilot, errors) => {
    const pages = await Promise.all(ports.map((_, i) => pilot(1400, 896, i)))
    const time = (p, offset) =>
      p.waitForFunction((t) => Math.floor(messages.scene.sampled / 200) >= t, tick + offset, {
        timeout: 148000,
      })
    const station = async (q, i) => {
      const { p, wait, click, snapshot } = q
      const tap = (k) => click('#soundings [data-sound=' + k + ']')
      const clear = () => p.mouse.move(17, 521)
      const observed = await p.evaluate(
        (key) => messages.scene.lines.find((l) => l.code === key),
        line.code,
      )
      assert.equal(observed.duration, line.duration)
      assert.deepEqual(observed.span, line.span)
      assert.equal(observed.epoch, line.epoch)
      await p.keyboard.press('Alt+g')
      await click('[data-gw-path="' + line.code + '"]')
      await tap('side')
      await clear()
      await wait((id) => document.getElementById('soundings')?.dataset.ship === id, hull)
      await time(p, -60)
      await p.evaluate((id) => {
        const log = new Map()
        const notes = new Map()
        window.trafficLog = log
        window.gateNotes = notes
        window.fairTimer = setInterval(() => {
          const { scene } = messages
          const hull = scene.entities.find((e) => e.id === id)
          const tick = Math.floor(scene.sampled / 200)
          const site = scene.sector.id
          if (!log.has(tick))
            log.set(tick, {
              wall: (performance.timeOrigin + performance.now()) / 1000,
              tick,
              site,
              p: hull ? { x: hull.x, y: hull.y, z: hull.z || 0 } : null,
            })
          for (const n of scene.pulses || [])
            if (n.ship === id && !notes.has(n.at)) notes.set(n.at, n)
        }, 12)
      }, hull)
      const shot = async (mark) => {
        mark('碧涛坞与雷鸣场  ·  同一班轮的两个门区')
        await time(p, -44)
        await snapshot('twin-' + i + '-ready')
        await time(p, -25)
        mark('进门  ·  距信标从 7.80 km 降至 2.50 km')
        await time(p, -18)
        const active = async () => !(await p.locator('[data-sound=escort]').isDisabled())
        assert.equal(await active(), !i)
        await snapshot('twin-' + i + '-in')
        await time(p, 0)
        mark('交接  ·  距接收端星门 12.00 km')
        await time(p, 6)
        assert.equal(await active(), !!i)
        await snapshot('twin-' + i + '-out')
        await time(p, 13)
        mark('跟随镜头  ·  班轮下降并校准')
        if (i) {
          await tap('escort')
          await clear()
        } else {
          await p.keyboard.press('Alt+g')
          await click('[data-gw-angle=liner]')
          await clear()
        }
        await time(p, 26)
        await snapshot('twin-' + i + '-look')
        await time(p, 41)
        mark('通行记录  ·  核对船号与时间')
        if (i) await p.keyboard.press('Alt+g')
        await p.keyboard.press('r')
        await wait(() => document.querySelector('.gw-event[data-kind=packet]'))
        await time(p, 52)
        await snapshot('twin-' + i + '-record')
        await time(p, 65)
      }
      if (folder) await record(p, resolve(folder, String(i)), shot)
      else await shot(() => {})
      const data = await p.evaluate(() => {
        clearInterval(window.fairTimer)
        return { log: [...window.trafficLog.values()], pulses: [...window.gateNotes.values()] }
      })
      const { id, orbit, name, lane } = ports[i]
      const { log, pulses } = data
      assert.equal(pulses.length, 1)
      const signal = pulses[0]
      assert.equal(signal.at, tick * 200)
      assert.equal(signal.km, i ? 12 : 2.5)
      assert.equal(signal.ship, hull)
      assert.equal(!!signal.arriving, !!i)
      assert(signal.packet)
      assert.ok(range3(signal, expected(lane, phase(line, tick + (i ? 0 : -1)))) < 0.009)
      let total = 0,
        max = 0,
        min = Infinity
      for (const scan of log) {
        assert.equal(scan.site, id)
        const plan = phase(line, scan.tick)
        const present = plan.stage === (i ? 4 : 3) && plan.from === line.a
        if (!present) {
          assert.equal(scan.p, null)
          continue
        }
        assert(scan.p)
        const candidate = expected(lane, plan)
        const d = range3(scan.p, candidate)
        total++
        min = Math.min(min, range3(scan.p, gate))
        max = Math.max(max, d)
      }
      console.log('receiver', i, total, 'closest', min, 'residual', max, signal)
      assert(max < 0.009 && total > 18)
      if (folder)
        writeFileSync(
          resolve(folder, String(i), 'trace.json'),
          JSON.stringify({ tick, log, signal, line, id, orbit, name, gate, lane }),
        )
      return data
    }
    const reports = await Promise.all(pages.map(station))
    const [west, east] = reports
    assert.equal(west.pulses[0].frame, east.pulses[0].frame)
    for (const q of west.log) if (q.p) assert(!east.log.find((t) => t.tick === q.tick)?.p)
    assert.deepEqual(errors, [])
  },
  { states, prepare: folder ? prepare : undefined },
)
