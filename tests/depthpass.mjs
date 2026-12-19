// Measure a single gate pair on the rotating map. Approach the first
// gate, cross by hand and recover the reverse measurement from the ship.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { gateKey } from '../web/galaxy.js'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
const dir = process.env.SW_DEPTHPASS_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, tag) => {
      await p.mouse.move(2, 2)
      await p.waitForTimeout(dir ? ms : Math.min(830, ms))
      if (tag && !dir) await snapshot('depth-' + tag)
    }
    const read = async (system, orbit, range) => {
      const v = await p.evaluate(() => {
        const { sector, entities } = messages.scene
        const ship = entities.find((s) => s.id === messages.self.id)
        const gates = entities.filter((s) => s.kind === 'gate')
        const g = gates[0]
        const stations = entities.filter((s) => s.kind === 'station')
        const d = g ? window.testGap(g, ship) : 0
        return [
          sector.id,
          sector.orbit || 0,
          messages.self.action,
          stations.length,
          gates.length,
          d,
          messages.self.speed,
          messages.brief.stats.drive,
        ]
      })
      const [distance, speed, drive] = v.slice(5)
      console.log('grid', v.slice(0, 7))
      assert.deepEqual(v.slice(0, 5), [system, orbit, 'idle', orbit ? 0 : 1, orbit ? 1 : 0])
      if (range === 7.8) {
        const first = await checkGateCoast(p, system, gateKey(0, 16), range)
        assert.equal(first.drop.exit, 100)
        // The camera holds on the gate while the hull continues to brake.
        // Recover the drop from the sampled speed, including wire rounding.
        const coast = (first.drop.exit - speed) * drive.mass * drive.inertia * 1e-9
        assert(speed < first.speed && distance < first.distance)
        assert(Math.abs(distance + coast - range) < 0.009)
      } else {
        assert(Math.abs(distance - range) < 0.009)
      }
    }
    const find = async (n) => {
      const field = p.locator('.route-find input')
      await field.fill('#' + n)
      await field.press('Enter')
    }
    const rule = async (a, b) => {
      await find(a)
      await click('.sky-tools [data-nav=measure]')
      await find(b)
      await click('.star-ruler [data-nav=fitStars]')
      await rest(1150)
    }
    const check = async (depth) => {
      const q = await p.locator('[data-axial]').evaluate((e) => ({ ...e.dataset }))
      console.log('ruler', q)
      const d = 0.8938998514375086
      assert(Math.abs(+q.depth - depth) < 1e-9 && Math.abs(+q.length - d) < 1e-10)
      assert(Math.abs(+q.span - Math.sqrt(d * d - depth * depth)) < 1e-10)
    }
    const board = async () => {
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await wait(() => !!document.querySelector('.pg-ops'))
    }
    const close = async () => {
      await key('Escape')
      await rest(420)
    }
    const depth = async () => {
      if (!(await p.locator('#dialog.wide').count())) await click('#dialog [data-do=expand]')
      await p.locator('.route-controls select').selectOption('depth')
    }
    const run = async (mark) => {
      await read(0, 0, 0)
      mark('曙光 III · 岚港空间站')
      await rest(3060, 'port')
      await key('h')
      await rest(1270)
      mark('视线纵深 · 以曙光为零')
      await open('map')
      await depth()
      await rest(3330, 'plane')
      await click('.sky-tools [data-nav=orient]')
      mark('倾斜星图 · 暖色在前，蓝色在后')
      await rest(3670, 'tilt')
      await click('.sky-tools [data-nav=orient]')
      await rest(1090)
      await rule(0, 16)
      await check(-0.38038)
      mark('信风在后方 0.380 光年 · 投影 0.809 光年')
      await rest(2970, 'pair')
      await click('.star-ruler [data-nav=faceStars]')
      mark('正侧 · 主星直距 0.894 光年')
      await wait(
        () =>
          document.querySelector('[data-nav=faceStars]')?.textContent === '俯视' &&
          !document.querySelector('[data-slewing]'),
      )
      await check(0)
      await rest(3410, 'align')
      await click('.star-ruler [data-nav=measure]')
      await close()
      await read(0, 0, 0)
      await board()
      await click('[data-pair="0-34"]')
      assert.match(await p.locator('.pg-info').innerText(), /1,727,292,779 km/)
      mark('同一星系内 · 岚港到信风门 11.55 AU')
      await rest(3750, 'table')
      await click('.pg-actions [data-do=setOrbit]')
      await wait(() => messages.self.action === 'cross')
      mark('折航 · 从曙光 III 到曙光 VI')
      await rest(1700, 'slip')
      await key('h')
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        28000,
      )
      mark('信风门 · 从 7.8 公里处滑行减速')
      await rest(2750, 'gate')
      await read(0, 34, 7.8)
      const log = await p.evaluate(() => messages.brief.career.travel.au)
      assert(Math.abs(log - leg(0, 0, 34).au) < 1e-8)
      await key('h')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await rest(2220, 'near')
      await key('d')
      mark('主动接近 · 跳跃至信风')
      await wait(() => messages.self.action === 'jump')
      await wait(
        () => messages.scene.sector.id === 16 && messages.self.action === 'idle',
        null,
        28000,
      )
      await read(16, 28, 12)
      mark('信风 IX · 距接收门 12 公里')
      await rest(3090, 'arrive')
      await board()
      assert.equal(
        await p.locator('[data-pair][aria-pressed=true]').getAttribute('data-pair'),
        '18-28',
      )
      assert.match(await p.locator('.pg-info').innerText(), /30\.29 AU/)
      mark('接收门到最近的凝霜冰库 · 30.29 AU')
      await rest(3560, 'inbound')
      await close()
      await open('map')
      await depth()
      await rule(16, 0)
      mark('反向测距 · 曙光在前方 0.380 光年')
      await check(0.38038)
      await rest(3340, 'back')
      await close()
      await key('h')
      await rest(3020, 'last')
      await read(16, 28, 12)
      assert.deepEqual(errors, [])
      console.log(
        'PASS projected and direct stellar separation, station transfer, jump, receiving gate, inverse depth',
      )
    }
    await key('h')
    await p.waitForTimeout(2300)
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  {
    prepare: async (page) => {
      await watchGateArrivals(page)
      if (dir) await prepare(page)
    },
  },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/depthpass.mp4', '星潮 · 从曙光到信风，旋转星图再过门')
}
