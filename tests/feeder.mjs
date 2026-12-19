// The same pilot first studies a gate relocation from the dock. The
// journey then uses only ordinary actions, with no teleport or time skip.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateDest, gateKey, stars, companionGate, edgeLength, gateWay } from '../web/galaxy.js'
import { KM_AU, leg } from '../web/astrometry.js'
import { sightline } from '../web/altitudeindex.js'
const dir = process.env.SW_FEEDER_FILM,
  compact = process.argv.includes('--phone')
const from = 3676,
  first = 20,
  star = stars[from],
  via = companionGate(star, first)
const destination = gateDest(star, via),
  other = gateWay(destination, from)
const hop = edgeLength(star, stars[destination])
const interval = leg(from, first, via)
const start = sightline(from, first).other.find((r) => !r.way)
const former = sightline(from, first, 'feeder', 0).other.find((r) => !r.way)
const end = sightline(destination, other).other[0]
const names = [star.name, stars[gateDest(star, first)].name, stars[destination].name]
assert.deepEqual(names, ['墨玉要塞', '北极坞', '绯红城'])
assert.deepEqual([via, destination, other, end.way], [21, 3644, 27, 16])
const km = (v) => Math.round(v).toLocaleString('en-US') + ' km'
const range = (v) => v.toFixed(4) + ' AU'
const out = 'feeder-' + (compact ? 'phone-' : '')
await game(
  async (pilot, errors) => {
    const { p, click, wait, open, snapshot } = await pilot(
      ...(compact ? [390, 844, 0] : [1920, 1080, 0]),
    )
    const key = (k) => p.keyboard.press(k)
    const pause = async (ms, tag) => {
      await p.mouse.move(2, 3)
      await p.waitForTimeout(dir ? ms : Math.min(ms, tag ? 930 : 240))
      if (tag && !dir) await snapshot(out + tag)
    }
    const verify = async (id, way, folds, jumps, docked) => {
      await wait(
        ([id, way, n, m, d]) => {
          const a = messages.scene.sector,
            r = messages.brief.career?.travel
          return (
            a.id === id &&
            (a.orbit || 0) === way &&
            (r?.folds || 0) === n &&
            (r?.jumps || 0) === m &&
            !!messages.self.docked === d
          )
        },
        [id, way, folds, jumps, docked],
        47000,
      )
      const local = await p.evaluate(() => {
        const bodies = messages.scene.entities,
          own = bodies.find((e) => e.id === messages.self.id)
        return bodies
          .filter((e) => ['gate', 'station'].includes(e.kind))
          .map((e) => [
            e.kind,
            Math.round(10 * window.testGap(e, own)) / 10,
          ])
      })
      assert.equal(local.length, 1)
      assert.equal(local[0][0], docked ? 'station' : 'gate')
      console.log('local', id, way, local)
      return local[0][1]
    }
    const view = async (id, i, v, old = false) => {
      await wait(
        ([id, i, v, old]) => {
          const d = document.querySelector('#vista')
          return (
            d.open &&
            d.dataset.site === id + '/' + i &&
            d.dataset.epoch === (old ? 'former' : 'live') &&
            d.querySelector('[data-aperture]')?.textContent !== '—' &&
            d.querySelector('.vista-leg strong').textContent === v
          )
        },
        [id, i, range(v.au), old],
        10500,
      )
      assert.equal(await p.locator('.vista-leg span').textContent(), km(v.km))
      if (id === from)
        assert.equal(
          await p.locator('.vista-tint').textContent(),
          '站门距离　原址 ' + former.au.toFixed(4) + ' → 现址 ' + range(start.au),
        )
      assert.equal(await p.locator('[data-eye=plot]').isVisible(), !old)
      const leak = await p.locator('#vista').evaluate((d) =>
        [...d.querySelectorAll('button,.vista-ruler,.vista-sheet')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return (
              r.width > 0 &&
              (r.left < -0.8 ||
                r.right > innerWidth + 0.8 ||
                r.bottom > innerHeight + 0.8 ||
                el.scrollWidth > el.clientWidth + 2)
            )
          })
          .map((e) => e.className + ' ' + e.innerText),
      )
      assert.deepEqual(leak, [])
    }
    const flight = async (way, row, op, tag) => {
      await key('m')
      await wait(
        (au) => document.querySelector('.orbit-separation.measured')?.innerText.includes(au),
        row.au.toFixed(2) + ' AU',
      )
      const launch = '.orbit-actions [data-do=' + op + ']'
      assert.equal(await p.locator(launch).getAttribute('data-way'), String(way))
      await pause(3050, tag)
      await click(launch)
      await wait(() => messages.self.action === 'cross', null, 23000)
    }
    const run = async (mark) => {
      mark('墨玉要塞 IV · 藻庭生态园')
      await verify(from, 0, 0, 0, true)
      await pause(1980, 'harbour')
      await open('map')
      const find = p.locator('.route-find input')
      await find.fill('墨玉要塞 新旧门址')
      const list = p.locator('.route-results .solar-option')
      await list.first().waitFor()
      assert.equal(await list.count(), 1)
      assert.equal(await list.first().getAttribute('data-solar-way'), String(first))
      await pause(1970, 'search')
      await find.press('Enter')
      const look = (id, i) =>
        click('.orbit-target [data-vista-id="' + id + '"][data-vista-way="' + i + '"]')
      await pause(2080, 'chart')
      await look(from, first)
      await view(from, first, start)
      await key('a')
      await view(from, first, former, true)
      assert.match(await p.locator('.vista-sheet').innerText(), /最近行星球心/)
      mark('北极坞门原址 · 深空，距生态园 ' + range(former.au))
      await pause(3520, 'before')
      await key('m')
      await view(from, first, former, true)
      await key('Space')
      await view(from, 0, former, true)
      await pause(2400, 'same-port')
      await key('Space')
      await view(from, first, former, true)
      mark('北极坞门现址 · 墨玉要塞 III 高轨')
      await click('[data-eye=live]')
      await view(from, first, start)
      assert.match(await p.locator('.vista-sheet').innerText(), /轨道高度/)
      await pause(3560, 'after')
      await key('Space')
      await view(from, 0, start)
      await verify(from, 0, 0, 0, true)
      mark('生态园 · 航标间距 ' + km(start.km))
      await pause(3370, 'origin')
      if (compact) {
        await key('Escape')
        await verify(from, 0, 0, 0, true)
        assert.deepEqual(errors, [])
        console.log('PASS mobile pair selection, reading both epochs, no movement')
        return
      }
      mark('离港折航 · ' + range(start.au))
      await flight(first, start, 'setOrbit', 'plan')
      await pause(1380, 'leaving')
      assert.equal(await verify(from, first, 1, 0, false), 7.8)
      await pause(1960, 'arrival')
      mark('同星换门 · ' + km(interval.au * KM_AU))
      await key('Alt+g')
      const pair = p.locator('.gw-pair')
      await pair.waitFor({ timeout: 8000 })
      assert.equal(await pair.getAttribute('data-other'), String(via))
      await pause(2760, 'pair')
      await click('[data-gw-transfer]')
      await wait(() => messages.self.action === 'cross')
      await wait(() => document.querySelector('#world').dataset.orbitalPass === '3676/20/21')
      if (!dir) await snapshot(out + 'transit')
      await verify(from, via, 2, 0, false)
      assert.equal(await pair.getAttribute('data-other'), String(first))
      await pause(1870, 'other')
      await key('Alt+g')
      await click('#rows [data-select="' + gateKey(from, destination) + '"]')
      await pause(2170, 'jump')
      mark('跨入绯红城 · 主星相距 ' + hop.toFixed(4) + ' 光年')
      await key('d')
      assert.equal(await verify(destination, other, 2, 1, false), 12)
      await pause(2820, 'landing')
      await key('.')
      await look(destination, other)
      await view(destination, other, end)
      mark('绯红城 V · 至 III-1 月面精炼所还有 ' + range(end.au))
      await pause(2880, 'receive')
      await key('Space')
      await view(destination, end.way, end)
      await pause(2330, 'port')
      await flight(end.way, end, 'mooring', 'homeward')
      await verify(destination, end.way, 3, 1, true)
      await pause(1980, 'landed')
      mark('航迹簿 · 三次折航，一次过门')
      await key('Alt+m')
      await p.locator('.travel-book').waitFor()
      const log = await p.evaluate(() => messages.brief.career.travel)
      assert.equal(log.legs.length, 4)
      assert.equal(log.legs[3].currentGate, true)
      assert.equal(log.legs[2].currentGate, true)
      assert.ok(log.first[1] && log.first[3] && log.first[4])
      assert.ok(Math.abs(log.au - (start.au + interval.au + end.au)) < 1e-10)
      assert.ok(Math.abs(log.ly - hop) < 1e-11)
      await pause(2930, 'ledger')
      assert.deepEqual(errors, [])
      console.log(
        'PASS dock, shifted gate, same-planet exchange, arrival, second station',
        start.au,
        interval.au * KM_AU,
        log.ly,
        end.au,
        log.au,
      )
    }
    try {
      await p.waitForTimeout(1750)
      if (dir) await record(p, resolve(dir), run)
      else await run(() => {})
    } catch (e) {
      console.log(errors.slice(0, 2))
      await snapshot(out + 'failure')
      throw e
    }
  },
  { prepare: dir ? prepare : undefined, states: [{ Sector: from, Orbit: 0, Docked: true }] },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/feeder.mp4', '星潮 · 从墨玉要塞到绯红城')
}
