// An ordinary pilot makes three site changes. The optical preview must
// not change position. The two folds and one jump must really happen.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stars, gateKey, gateDest, gateWay, edgeLength } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
const dir = process.env.SW_ZENITH_FILM
const a = 2505,
  west = 18,
  b = gateDest(stars[a], west),
  east = gateWay(b, a)
const out = leg(a, 0, west).au,
  inside = leg(b, east, 0).au,
  across = edgeLength(stars[a], stars[b])
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const press = (k) => p.keyboard.press(k)
    const hold = async (ms, label) => {
      await p.mouse.move(6, 6)
      await p.waitForTimeout(dir ? ms : Math.min(ms, label ? 1070 : 350))
      if (!dir && label) await snapshot('zen-run-' + label)
    }
    const position = async (id, i, folds, jumps) => {
      await wait(
        ([id, i]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === i &&
          messages.self.action !== 'cross',
        [id, i],
        39500,
      )
      await wait(
        ([f, j]) => {
          const t = messages.brief.career?.travel
          return f === (t?.folds || 0) && j === (t?.jumps || 0)
        },
        [folds, jumps],
        9000,
      )
      const data = await p.evaluate(() =>
        messages.scene.entities
          .filter((o) => ['gate', 'station'].includes(o.kind))
          .map((o) => o.kind),
      )
      assert.deepEqual(data, [i ? 'gate' : 'station'])
      console.log('in space', id, i, folds, jumps)
    }
    const sight = async (id, i, age = 'live') => {
      await wait(
        ([site, period]) => {
          const modal = document.querySelector('#vista')
          return (
            modal.open &&
            modal.dataset.site === site &&
            modal.dataset.epoch === period &&
            modal.querySelector('[data-aperture]').textContent !== '—'
          )
        },
        [id + '/' + i, age],
        8200,
      )
    }
    const film = async (mark) => {
      mark('玉簪座 · 静水岛 III 晨钟疗养港')
      await hold(2700, 'berth')
      await position(a, 0, 0, 0)
      await click('#services [data-vista-id]')
      await sight(a, 0)
      await hold(2410, 'vista')
      mark('原址 · 距地表 32,100 公里')
      await press('a')
      await sight(a, 0, 'former')
      await hold(3520, 'before')
      mark('现址 · 距地表 4,785 公里')
      await press('a')
      await sight(a, 0)
      await hold(3980, 'after')
      mark('墨玉沙丘门外景 · 静水岛 I 高轨')
      await press('Space')
      await sight(a, west)
      await hold(3590, 'preview')
      await position(a, 0, 0, 0)
      mark('从空间站到门前 · 5.2782 AU')
      await click('[data-eye=plot]')
      await wait(() =>
        document.querySelector('.orbit-separation.measured')?.innerText.includes('5.28 AU'),
      )
      await hold(4160, 'plan')
      mark('折航出港 · 星门外停船')
      await click('.orbit-actions [data-do=setOrbit]')
      await wait(() => messages.self.action === 'cross', null, 27500)
      await position(a, west, 1, 0)
      await hold(3850, 'arrival')
      await click('#rows [data-select="' + gateKey(a, b) + '"]')
      await hold(2830, 'ready')
      mark('穿越星门 · 0.656 光年')
      await press('d')
      await position(b, east, 1, 1)
      await hold(3890, 'receive')
      mark('墨玉沙丘 III · 从接收门回望另一座晨钟疗养港')
      await press('.')
      await click('.orbit-target [data-vista-id="' + b + '"][data-vista-way="' + east + '"]')
      await sight(b, east)
      await hold(3250, 'east')
      await p.locator('[data-site-list=port]').selectOption('0')
      await sight(b, 0)
      await hold(3740, 'east-port')
      await position(b, east, 1, 1)
      await press('Escape')
      await press('Escape')
      mark('折航 3.8228 AU · 停靠墨玉沙丘 II')
      await press('5')
      await wait(() => messages.self.docked, null, 35400)
      await position(b, 0, 2, 1)
      await hold(2900, 'moored')
      mark('航迹簿 · 两次折航和一次过门')
      await press('Alt+m')
      await p.locator('.travel-book').waitFor({ timeout: 8000 })
      await hold(4030, 'log')
      const t = await p.evaluate(() => messages.brief.career.travel)
      assert.ok(Math.abs(t.au - out - inside) < 1e-8 && Math.abs(t.ly - across) < 1e-8)
      assert.equal(t.legs.filter((leg) => leg.currentHub).length, 2)
      console.log('PASS folded', out, inside, 'AU, jumped', across, 'ly')
      assert.deepEqual(errors, [])
    }
    try {
      await p.waitForTimeout(2210)
      if (dir) await record(p, resolve(dir), film)
      else await film(() => {})
    } catch (e) {
      console.log(errors.slice(0, 3))
      await snapshot('zen-run-failure')
      throw e
    }
  },
  { states: [{ Sector: a, Docked: true }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/zenith.mp4', '星潮 · 玉簪座的两座晨钟疗养港')
}
