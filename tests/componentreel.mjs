// Inspect the moving parts, fit a real set of plates, then compare the
// six-second laboratory run to readings from a normal, isolated pilot.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { record, prepare, encodeMemory, chapters } from './capture.mjs'
import { sweep } from '../web/partguide.js'
import { resolve } from 'node:path'
const folder = process.env.SW_PART_FILM,
  buffers = []
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, close, action, snapshot } = await pilot(1760, 1000, 0)
    const hold = (ms) => p.waitForTimeout(folder ? ms : Math.min(ms, 156))
    const hide = () => p.mouse.move(1734, 971)
    const photo = async (name, ms = 1630) => {
      await hide()
      await hold(ms)
      await snapshot('mechanism-' + name)
      console.log(name, await p.evaluate(() => [messages.self.credits, messages.self.speed, messages.self.action]))
    }
    const change = async (id) => {
      await click('[data-unit="' + id + '"]')
      await wait((n) => document.querySelector('.cutaway')?.dataset.ready === String(n), id)
      await hide()
    }
    const cmd = async (key) => {
      await click('[data-dv="' + key + '"]')
      await hide()
    }
    const trip = async (mark) => {
      mark('船坞 · 俯仰环与横滚环')
      await hold(950)
      await open('ship')
      await tab('bluefit')
      await p.locator('.bf-filters').getByText('动力', { exact: true }).click()
      await click('[data-do=bfPart][data-part="17"]')
      await photo('slot', 1930)
      await action('inspectDrive')
      await wait(() => document.querySelector('.cutaway[data-render="3d"][data-ready="17"]'))
      await photo('gyroscope', 1860)
      await hold(1430)
      await cmd('apart')
      await wait(() => !document.querySelector('.dv-tags').hidden)
      await photo('diagram', 2100)
      await click('.dv-cuts [data-part-no="3"]')
      await hold(680)
      await cmd('solo')
      await photo('bearing', 1460)
      await hold(1060)
      await cmd('solo')
      await cmd('gather')
      await hold(1440)
      mark('巡航 · 桁架与整流翼')
      await change(18)
      await photo('spine', 2090)
      await cmd('apart')
      await photo('shaft', 1780)
      await change(3)
      await photo('rotor', 1830)
      await cmd('gather')
      await photo('runner', 2020)
      await change(20)
      await photo('wings', 1860)
      await hold(1380)
      mark('增压 · 六秒脉冲')
      await change(19)
      await photo('injector', 2070)
      await cmd('apart')
      await photo('coil', 1770)
      await cmd('gather')
      await hold(1210)
      await cmd('play')
      await photo('start', 1840)
      await wait(() => +document.querySelector('.dv-time').value >= 30)
      await photo('pulse', 350)
      await hold(1530)
      await cmd('play')
      mark('装甲 · 制动代价与采购')
      await change(5)
      await photo('plates', 2020)
      await cmd('apart')
      await photo('deck', 2170)
      const atCut = await p.locator('.dv-watch b').allTextContents()
      const stats = await p.locator('[data-prop=coast] span:not(:first-child)').allTextContents()
      assert.deepEqual(atCut, ['1,656 m/s', '6.87 km'])
      assert.deepEqual(stats, ['3.12 km', '3.93 km'])
      await hold(1190)
      await cmd('use')
      assert.deepEqual(await p.locator('.bf-sockets b').allTextContents(), ['分段装甲', '待装配', '待装配'])
      await photo('pending', 1670)
      await action('bfApply')
      await photo('cost', 1530)
      assert.equal(await p.evaluate(() => messages.self.credits), 28500)
      await click('#checkAction [data-do=yes]')
      await wait(() => messages.self.credits === 23000 && messages.brief.stats.draw === 15)
      const drive = await p.evaluate(() => messages.brief.stats.drive)
      assert.equal(drive.mass, 1584000)
      const bench = sweep(drive, false)
      await hold(1060)
      await close()
      mark('岚港 · 加速与惯性实飞')
      await hold(780)
      await p.keyboard.press('5')
      await wait(() => !messages.self.docked && messages.self.speed === 0 && messages.self.action === 'idle')
      await click('#drive-tab')
      await hold(1230)
      await p.evaluate(() => {
        window.flown = []
        function sample() {
          const { self, scene } = messages
          if (self && scene && flown.at(-1)?.f !== scene.frame) {
            const point = scene.entities.find((o) => o.id === self.id)
            if (point) flown.push({ f: scene.frame, s: self.speed, pos: [point.x, point.y, point.z || 0] })
          }
          if (flown.length < 680) requestAnimationFrame(sample)
        }
        sample()
      })
      await wait(() => flown.length > 0)
      await click('[data-thrust="100"]')
      await hide()
      await wait(() => messages.self.speed > 900)
      await photo('launch', 350)
      await wait((v) => messages.self.speed >= v, Math.round(bench.edge))
      await p.keyboard.press('Space')
      await wait(() => messages.self.speed < 1600 && messages.self.speed > 0)
      await photo('coast', 1070)
      await wait(() => messages.self.speed === 0, null, 29000)
      await photo('stop', 1460)
      const data = await p.evaluate(() => flown)
      const i = data.findIndex((row) => row.s > 0)
      assert.ok(i > 0)
      const origin = data[i - 1]
      const peak = data.reduce((a, b) => (a.s >= b.s ? a : b))
      const last = data.find((row) => row.f > peak.f && row.s === 0)
      assert.ok(last)
      const duration = peak.f - origin.f
      // The input is sent when the last accelerating frame becomes visible.
      // Allow one step of input and snapshot latency; report what occurred.
      assert.ok(Math.abs(duration - 30) <= 1, 'unexpected manual burn length ' + duration)
      const span = (a, b) => Math.hypot(...a.pos.map((q, j) => (q - b.pos[j]) * 1000))
      const after = span(peak, last),
        before = span(origin, peak)
      const result = {
        launch: before,
        glide: after,
        limit: drive.cruise,
        peak: peak.s,
        burnTicks: duration,
        coastTicks: last.f - peak.f,
        samples: data.length,
        predicted: { peak: bench.edge, launch: bench.atCut, glide: bench.coast.metres, coast: bench.ticks - 30 },
      }
      console.log('flight', JSON.stringify(result))
      if (duration === 30) {
        let samples = 0,
          maxSpeedError = 0,
          maxRangeError = 0
        for (const row of data) {
          const expected = bench.samples[row.f - origin.f]
          if (!expected) continue
          samples++
          maxSpeedError = Math.max(maxSpeedError, Math.abs(row.s - expected.v))
          maxRangeError = Math.max(maxRangeError, Math.abs(span(origin, row) - expected.metres))
        }
        console.log('samples', JSON.stringify({ samples, maxSpeedError, maxRangeError }))
        assert.ok(samples > 100 && maxSpeedError <= 1 && maxRangeError < 2)
        assert.ok(Math.abs(before - bench.atCut) < 12)
        assert.ok(Math.abs(after - bench.coast.metres) < 12)
        assert.ok(Math.abs(last.f - peak.f - (bench.ticks - 30)) <= 1)
        assert.ok(Math.abs(peak.s - bench.edge) < 1)
      }
      assert.ok(after > 3600 && after < 4210 && peak.s > 1580 && peak.s < 1700)
      assert.equal(await p.evaluate(() => messages.self.credits), 23000)
      assert.deepEqual(errors, [])
      console.log(
        'PASS bearings, whole motor range, trial readouts, plate refit, authorized purchase and measured coast',
      )
    }
    await p.waitForTimeout(1250)
    await hide()
    if (folder) await record(p, resolve(folder), trip, buffers)
    else await trip(console.log)
  },
  { states: [{ Docked: true }], pilotIds: ['u00000000000006c1'], pilotNames: ['双环'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/mechanism.mp4', '星潮 · 双环试车')
}
