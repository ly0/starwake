// Two optical harbours, two high gates around the fourth planet. A
// measurement changes the view, never the grid. Only the pilot jumps.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stars, gateKey, gateWay, edgeLength } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
const dir = process.env.SW_RING_FILM
const a = 52,
  b = 20
const west = gateWay(a, b),
  east = gateWay(b, a)
const first = leg(a, 0, west).au,
  last = leg(b, east, 0).au
const gap = edgeLength(stars[a], stars[b])
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const glass = p.locator('#way-glass')
    const hold = async (ms, tag) => {
      await p.mouse.move(7, 10)
      await p.waitForTimeout(dir ? ms : Math.min(ms, tag ? 1400 : 490))
      if (tag && !dir) await snapshot('rings-' + tag)
    }
    const check = async (id, i, folds, jumps) => {
      await wait(
        ([id, i]) => messages.scene.sector.id === id && (messages.scene.sector.orbit || 0) === i,
        [id, i],
        39000,
      )
      await wait(
        ([f, j]) => {
          const ledger = messages.brief.career?.travel
          return (ledger?.folds || 0) >= f && (ledger?.jumps || 0) >= j
        },
        [folds, jumps],
        4500,
      )
      const data = await p.evaluate(() => {
        const log = messages.brief.career?.travel
        return [
          messages.scene.entities
            .filter((e) => ['gate', 'station'].includes(e.kind))
            .map((e) => e.kind),
          log?.folds || 0,
          log?.jumps || 0,
        ]
      })
      console.log('local', id, i, data)
      assert.deepEqual(data, [[i ? 'gate' : 'station'], folds, jumps])
    }
    const photo = async (i, tag, distance) => {
      await click('#sky-index')
      await click('#sky-menu [data-sk-row="' + i + '"]')
      await hold(1960, tag + '-chart')
      await click('#sky-menu [data-sky-op=tele]')
      await wait((i) => {
        const el = document.querySelector('#way-glass:not([hidden])')
        return (
          +el?.dataset.tele === -1 && !el.dataset.adjusting && Number(el.dataset.scaleWay) === i
        )
      }, i)
      const row = await p.locator('#way-glass [data-glass=list]').innerText()
      console.log('ruler', i, row.replaceAll('\n', ' '))
      assert.ok(row.includes(distance.toFixed(2) + ' AU'))
      await hold(4600, tag + '-lens')
    }
    const fly = async (action) => {
      await click('#way-glass [data-glass=warp]')
      await wait(() => messages.self.action === 'cross', null, 25000)
      await glass.waitFor({ state: 'hidden' })
      await wait((action) => messages.self.action === action, action, 41000)
      if (await glass.isVisible()) await key('Alt+n')
    }
    const run = async (mark) => {
      mark('狮心渡口 · 潮镜光学城')
      await hold(3350, 'port')
      await check(a, 0, 0, 0)
      mark('6.43 AU 之外 · IV 号行星和白沙桥门')
      await photo(west, 'west', first)
      await check(a, 0, 0, 0)
      mark('折航出港 · 停在门前')
      await fly('idle')
      await check(a, west, 1, 0)
      mark('白沙桥门 · 行星高轨')
      await hold(3960, 'west')
      await key('.')
      const current = '.orbit-target [data-sunview="52"][data-station="19"]'
      await p.locator(current).waitFor()
      await hold(2650, 'orbit')
      mark('从门前看主星 · 透光率 43%')
      await click(current)
      await wait(() => document.querySelector('#observatory[open] [data-through]'))
      await hold(4930, 'star')
      mark('距行星环七万公里')
      await click('[data-filter-body="b8"]')
      await wait(() => document.querySelector('[data-plane-distance]'))
      await hold(5400, 'meridian')
      assert.equal(
        Math.round(
          Number(await p.locator('[data-plane-distance]').getAttribute('data-plane-distance')),
        ),
        70728,
      )
      await key('Escape')
      await key('Escape')
      await check(a, west, 1, 0)
      await click('#rows [data-select="' + gateKey(a, b) + '"]')
      await hold(2700, 'crossing')
      mark('通过星门 · 两颗主星相隔 0.502 光年')
      await key('d')
      await wait(() => messages.scene.sector.id === 20, null, 26000)
      await hold(3650, 'east')
      await check(b, east, 1, 1)
      mark('白沙桥 IV · 望向另一座潮镜光学城')
      await photo(0, 'east', last)
      mark('6.12 AU · 折航至空间站')
      await fly('docked')
      await hold(3200, 'berth')
      await check(b, 0, 2, 1)
      mark('航迹簿 · 两次星系内折航和一次过门')
      await key('Alt+m')
      await p.locator('.travel-book').waitFor()
      await hold(4080, 'book')
      const log = await p.evaluate(() => messages.brief.career.travel)
      console.log(log.au, log.ly)
      assert.ok(Math.abs(log.au - (first + last)) < 1e-6)
      assert.ok(Math.abs(log.ly - gap) < 1e-6)
      assert.deepEqual(errors, [])
    }
    try {
      await p.waitForTimeout(2430)
      if (dir) await record(p, resolve(dir), run)
      else await run(() => {})
    } catch (err) {
      await snapshot('rings-error')
      console.log(errors.slice(0, 2))
      throw err
    }
    console.log(
      'PASS two city ports around distant planets, ring shadow at first gate and a real jump',
    )
  },
  { states: [{ Sector: a }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/annuli.mp4', '星潮 · 两座潮镜光学城')
}
