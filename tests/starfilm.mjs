// One pilot makes an actual flight from the home station to the outer gate.
// The second measurement is taken on arrival, with the first beacon pinned.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { gateKey } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const folder = process.env.SW_STELLAR
await game(
  async (pilot) => {
    const { p, wait, open, click, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const wide = () => p.mouse.move(3, 2)
    const hold = (t) => p.waitForTimeout(folder ? t : Math.min(t, 360))
    const still = async (name, ms) => {
      await wide()
      await hold(ms)
      if (!folder) await snapshot('meridian-' + name)
    }
    const target = (to) =>
      wait((t) => document.querySelector('#observatory[open]')?.dataset.object === 'r' + t, to)
    const solar = (k) => p.locator('[data-solar="' + k + '"]').innerText()
    const door = () => click('.ob-link button')
    const lens = async (to) => {
      await wait(
        (t) => document.querySelector('#finder:not([hidden])')?.dataset.target === String(t),
        to,
      )
      await still('finder-' + to, 2120)
      await click('[data-find=glass]')
      await target(to)
      await wide()
      await wait(() => document.querySelector('#observatory')?.dataset.observer === 'ship')
    }
    const easterly = async () => {
      await key(',')
      await click('.finder-group [data-star="16"]')
      await lens(16)
    }
    const winter = async () => {
      await open('map')
      const search = p.locator('.route-find input')
      await search.fill('#26')
      await search.press('Enter')
      await wide()
      await hold(1520)
      await click('[data-nav=sight]')
      await lens(26)
    }
    const compare = async (way) => {
      await p.selectOption('.ob-pair select', String(way))
      await p.locator('.ob-film').focus()
      await wait(
        () => document.querySelector('.ob-pair button').getAttribute('aria-pressed') === 'true',
      )
    }
    const zoom = async (stage) => {
      await key('b')
      await wait((v) => {
        const b = document.querySelector('.ob-acquire')
        return b.dataset.focus === 'close' && b.dataset.stage === v
      }, stage)
    }
    const check = async (way) => {
      const local = await p.evaluate(() => {
        const all = messages.scene.entities
        const sites = (k) => all.filter((x) => x.kind === k).length
        return [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          sites('station'),
          sites('gate'),
          messages.self.action,
        ]
      })
      assert.deepEqual(local, [0, way, way === 0 ? 1 : 0, way === 0 ? 0 : 1, 'idle'])
      console.log('local', local)
    }
    await key('h')
    await key('h')
    await wide()
    await p.waitForTimeout(1820)
    const trip = async (mark) => {
      mark('岚港 · 本地空间站与邻星')
      await check(0)
      await key('h')
      await still('port', 2330)
      await key('h')
      await hold(1250)
      await easterly()
      mark('同名的两个目标 · 夹角 41.03°')
      await still('paired', 3270)
      assert.equal(await solar('door'), '11.55 AU')
      assert.equal(await solar('distance'), '0.893905 ly')
      await door()
      await still('local', 2190)
      await zoom('model')
      await still('gate', 2460)
      mark('距信风主星约 0.894 光年')
      await door()
      await target(16)
      await still('sky', 1670)
      await zoom('disc')
      await still('disc', 2400)
      await key('h')
      await still('disc-clean', 2060)
      await key('h')
      await hold(1140)
      await key('Escape')
      mark('岚港 · 凛冬位于曙光 III 背后')
      await winter()
      await still('night', 3150)
      assert.match(await p.locator('.ob-status').innerText(), /完全遮挡/)
      await key('Escape')
      await check(0)
      await hold(1140)
      const code = gateKey(0, 224)
      await click('#rows [data-hop="' + code + '"]')
      await still('route', 2210)
      mark('折航 39.71 AU · 长夜之冠门')
      await click('#commands [data-flyto=warp]')
      await wide()
      await wait(() => messages.self.action === 'spool')
      await wait(() => messages.self.action === 'cross')
      await wait(() => messages.self.phase >= 0.12)
      await still('transit', 140)
      await key('h')
      await wait(
        () => messages.scene.sector.orbit === 35 && messages.self.action === 'idle',
        null,
        24000,
      )
      await check(35)
      mark('曙光外缘 · 当地只有星门')
      await p.waitForTimeout(1890)
      await still('outer', 1720)
      await key('h')
      await still('hud', 2020)
      await easterly()
      await still('second', 2630)
      assert.equal(await solar('gap'), '73.55°')
      mark('以岚港为参照 · 信风方向差 2.41′')
      await compare(0)
      await still('compare', 3460)
      assert.equal(await solar('parallax'), '2.41′')
      assert.equal(await solar('difference'), '+1.3355 AU')
      await key('Escape')
      mark('同一颗凛冬主星 · 这里已能望见')
      await winter()
      await still('out', 2140)
      assert.match(await p.locator('.ob-status').innerText(), /视线通畅/)
      await compare(0)
      await still('both', 2870)
      assert.match(await p.locator('.ob-limb i').innerText(), /遮挡/)
      await zoom('disc')
      await still('blue', 2770)
      mark('烬海 · 黑洞阴影和吸积盘')
      await click('.ob-specimens [data-object=r64]')
      await target(64)
      await still('void', 2260)
      await zoom('disc')
      await still('hole', 2420)
      await key('h')
      await still('hole-clean', 3170)
      await check(35)
      console.log(
        'PASS pilot from station to gate, bearings from both ends, transit in front of Winter and resolved remote primaries',
      )
    }
    if (folder) await record(p, resolve(folder), trip)
    else await trip(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'take.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/meridian.mp4', '星潮 · 相隔 39.71 AU 看同一颗星')
}
