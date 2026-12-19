// An ordinary pilot makes three site changes. The optical preview must
// not change position. The two folds and one jump must really happen.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stars, gateKey, gateDest, gateWay, edgeLength } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
const dir = process.env.SW_SUNDIAL_FILM
const a = 2996,
  dock = 13,
  west = 36,
  land = 19,
  b = gateDest(stars[a], west),
  east = gateWay(b, a)
const out = leg(a, dock, west).au,
  inside = leg(b, east, land).au,
  across = edgeLength(stars[a], stars[b])
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const press = (k) => p.keyboard.press(k)
    const hold = async (ms, label) => {
      await p.mouse.move(6, 6)
      await p.waitForTimeout(dir ? ms : Math.min(ms, label ? 1070 : 350))
      if (!dir && label) await snapshot('yard-run-' + label)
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
      assert.deepEqual(data, [i === west || i === east ? 'gate' : 'station'])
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
    const sweep = async (ms) => {
      await p.mouse.move(790, 500)
      await p.mouse.down()
      const start = performance.now()
      for (let f = 0; f < 1;) {
        f = Math.min(1, (performance.now() - start) / ms)
        const u = f * f * (3 - 2 * f)
        await p.mouse.move(790 + 310 * u, 500 - 100 * u)
        if (f < 1) await p.waitForTimeout(11)
      }
      await p.mouse.up()
    }
    const film = async (mark) => {
      mark('观星盘 · 云雀渡口 IX 远洋船坞')
      await position(a, dock, 0, 0)
      await hold(2470, 'berth')
      await click('#services [data-vista-id]')
      await sight(a, dock)
      await hold(3220, 'port')
      mark('船坞影界 · 半影宽约 6.74 厘米')
      await press('l')
      // The new dock extends beyond both sides of the shadow. Its
      // geometric centre is sunlit. Start this pan on the planet side.
      await p.mouse.move(945,500)
      await p.mouse.down()
      await p.mouse.move(790,500,{steps:9})
      await p.mouse.up()
      const read = () => p.locator('[data-eye-light]').innerText()
      await hold(3760, 'line')
      assert.equal(await read(), '0%')
      mark('相机从行星阴影进入日照区')
      await sweep(dir ? 4140 : 450)
      await hold(2350, 'sun')
      assert.equal(await read(), '100%')
      await press('h')
      await hold(2830, 'unfiltered')
      await press('h')
      mark('止水桥门外景 · 云雀渡口 VII 高轨')
      await press('Space')
      await sight(a, west)
      await hold(3150, 'preview')
      await position(a, dock, 0, 0)
      mark('从 IX 到 VII · 37.1140 AU')
      await press('m')
      await wait(() =>
        document.querySelector('.orbit-separation.measured')?.innerText.includes('37.11 AU'),
      )
      assert.equal(
        await p.locator('.orbit-actions [data-do=setOrbit]').getAttribute('data-way'),
        String(west),
      )
      await hold(3540, 'plan')
      mark('离港折航 · 星门外停船')
      await click('.orbit-actions [data-do=setOrbit]')
      await wait(() => messages.self.action === 'cross', null, 25200)
      await hold(2340, 'fold')
      await position(a, west, 1, 0)
      await hold(3670, 'arrival')
      await click('#rows [data-select="' + gateKey(a, b) + '"]')
      await hold(2260, 'ready')
      mark('过门 · 主星间距 1.1264 光年')
      await press('d')
      await position(b, east, 1, 1)
      await hold(3950, 'receive')
      mark('止水桥 · 接收门距最近空间站 5.1964 AU')
      await press('.')
      await click('.orbit-target [data-vista-id="' + b + '"][data-vista-way="' + east + '"]')
      await sight(b, east)
      await hold(2430, 'distant')
      await press('Space')
      await sight(b, land)
      await hold(3400, 'moon')
      await position(b, east, 1, 1)
      await press('m')
      await wait(() =>
        document.querySelector('.orbit-separation.measured')?.innerText.includes('5.20 AU'),
      )
      assert.equal(
        await p.locator('.orbit-actions [data-do=mooring]').getAttribute('data-way'),
        String(land),
      )
      await hold(2730, 'near')
      mark('折航并停靠 · 止水桥 IV-1 月面精炼所')
      await click('.orbit-actions [data-do=mooring]')
      await wait(() => messages.self.docked, null, 45000)
      await position(b, land, 2, 1)
      await hold(3050, 'landed')
      mark('航迹簿 · 两段折航和一次星际跳跃')
      await press('Alt+m')
      await p.locator('.travel-book').waitFor({ timeout: 8000 })
      await hold(4230, 'log')
      const t = await p.evaluate(() => messages.brief.career.travel)
      assert.ok(Math.abs(t.au - out - inside) < 1e-8 && Math.abs(t.ly - across) < 1e-8)
      console.log('PASS folded', out, inside, 'AU, jumped', across, 'ly')
      assert.deepEqual(errors, [])
    }
    try {
      await p.waitForTimeout(2210)
      if (dir) await record(p, resolve(dir), film)
      else await film(() => {})
    } catch (e) {
      console.log(errors.slice(0, 3))
      await snapshot('sundial-failure')
      throw e
    }
  },
  { states: [{ Sector: a, Orbit: dock, Docked: true }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/sundial.mp4', '星潮 · 云雀渡口的船坞影界')
}
