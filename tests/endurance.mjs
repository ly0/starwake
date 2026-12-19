// Same hull, two independent disposable pilots. Both departures use the
// map's live port selection. No instantaneous move or forced server tick.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stationSurvey } from '../web/stationrange.js'
import { stars, stationName } from '../web/galaxy.js'
import { leg, KM_AU, separation } from '../web/astrometry.js'
const far = process.argv.includes('--far'),
  dir = process.env.SW_MILEAGE_FILM
const name = far ? 'longest' : 'shortest'
const { id, peer, gate, port } = stationSurvey(null, far).ordered[0]
const { au, time } = leg(id, port, gate, 0)
const station = stationName(id, port)
const price = far ? 83 : 9
assert.deepEqual([id, port, gate, peer], far ? [871, 14, 38, 727] : [3000, 16, 22, 3256])
const km = Math.round(au * KM_AU)
await game(
  async (pilot, errors) => {
    const { p, wait, open, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = async (ms, tag) => {
      await p.mouse.move(2, 3)
      await p.waitForTimeout(dir ? ms : Math.min(ms, tag ? 880 : 195))
      if (tag && !dir) await snapshot('mileage-' + name + '-' + tag)
    }
    const local = async (way) => {
      const data = await p.evaluate(() => {
        const { sector, entities } = messages.scene
        const own = entities.find((e) => e.id === messages.self.id)
        const objects = entities.filter((e) => ['gate', 'station'].includes(e.kind))
        return [
          sector.id,
          sector.orbit || 0,
          !!messages.self.docked,
          objects.map((e) => [
            e.kind,
            Math.round(window.testGap(e, own) * 10) / 10,
          ]),
        ]
      })
      assert.deepEqual(data.slice(0, 3), [id, way, way === port])
      assert.deepEqual(
        data[3].map((p) => p[0]),
        [way === port ? 'station' : 'gate'],
      )
      if (way === gate) assert.equal(data[3][0][1], 7.8)
      console.log('local objects', data)
    }
    const run = async (mark) => {
      await local(port)
      mark(station)
      await pause(1900, 'berth')
      await open('map')
      const nav = (op, id) =>
        click('#planner [data-nav="' + op + '"]' + (id == null ? '' : '[data-id="' + id + '"]'))
      await nav('mileage')
      if (far) await nav('rangeStat', 1)
      const first = p.locator('.range-lane').first()
      await first.waitFor()
      assert.equal(await first.getAttribute('data-port'), String(port))
      assert.equal(await first.getAttribute('data-gate'), String(gate))
      assert.equal(await first.getAttribute('data-cost'), String(price))
      assert((await first.innerText()).includes(separation(au)))
      await pause(3150, 'atlas')
      await nav('rangeExtreme')
      const panel = p.locator('.link-inspect')
      await panel.waitFor({ state: 'visible' })
      assert.equal(await panel.getAttribute('data-source'), String(id))
      assert.equal(await panel.locator('[data-place="0"]').inputValue(), String(port))
      assert.equal(await panel.locator('.link-leg strong').first().innerText(), separation(au))
      mark(stars[peer].name + '门 · ' + km.toLocaleString('en-US') + ' km')
      await pause(2610, 'lane')
      await click('.link-inspect [data-link=chart][data-side="0"]')
      const launch = p.locator('.orbit-actions [data-do=setOrbit]')
      await wait(
        (way) =>
          document.querySelector('.orbit-actions [data-do=setOrbit]')?.dataset.way === String(way),
        gate,
      )
      assert((await p.locator('.orbit-target').innerText()).includes(separation(au)))
      await pause(3200, 'plot')
      await local(port)
      mark('离港折航 · ' + separation(au) + ' · ' + time.toFixed(1) + ' s')
      await launch.click()
      await wait(() => messages.self.action === 'spool', null, 30000)
      await wait(() => messages.self.action === 'cross')
      await pause(1200, 'departure')
      if (far) {
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.18)
        mark('航程中的站门距离')
        await pause(2350, 'cruise')
        await key('Shift+d')
        await pause(4200, 'bearing')
        await key('Shift+d')
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.5)
        mark('经过航段中点')
        await pause(2400, 'mid')
        await key('h')
        await pause(3750, 'hull')
        await key('h')
        // Budget for the remaining 41% of this measured route, even in
        // no-film runs where the two camera pauses are under one second.
        await wait(() => messages.self.action === 'cross' && messages.self.phase >= 0.91,
          null, Math.max(15000, Math.ceil(time * 410) + 5000))
        await pause(1000, 'closing')
      }
      await wait(
        (i) =>
          messages.scene.sector.orbit === i &&
          messages.self.action === 'idle' &&
          messages.brief.career.travel?.legs?.length === 1,
        gate,
        34000,
      )
      mark('深空门 · 本舰距门缘 7.8 km')
      await local(gate)
      await pause(3300, 'gate')
      const book = await p.evaluate(() => messages.brief.career.travel)
      const q = book.legs[0]
      assert.deepEqual(
        [book.folds, book.jumps, q.from, q.to, q.hull],
        [1, 0, id + 4096 * port, id + 4096 * gate, 0],
      )
      assert.ok(Math.abs(book.au - au) < 1e-10 && Math.abs(q.au - au) < 1e-10)
      assert.equal(q.charge.spent, price)
      await key('Alt+m')
      await p.locator('.travel-book').waitFor()
      mark('航迹簿 · 电容消耗 ' + price + ' 点')
      await pause(3500, 'log')
      console.log('PASS', station, stars[peer].name, book.au, km, time, price)
    }
    try {
      await p.waitForTimeout(1700)
      if (dir) await record(p, resolve(dir), run)
      else await run(() => {})
    } catch (e) {
      console.log(errors.slice(0, 2))
      await snapshot('mileage-' + name + '-failure')
      throw e
    }
  },
  { prepare: dir ? prepare : undefined, states: [{ Sector: id, Orbit: port, Docked: true }] },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/' + name + '.mp4', '星潮 · ' + station + ' 至 ' + stars[peer].name + '门')
}
