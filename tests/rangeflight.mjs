import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { KM_AU, leg } from '../web/astrometry.js'
import { stars, gateDest, gateKey, gateWay } from '../web/galaxy.js'

const dir = process.env.SW_RANGE_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const key = (k) => p.keyboard.press(k)
    const resetCursor = () => p.mouse.move(16, 1001)
    const rest = async (t) => {
      await resetCursor()
      await p.waitForTimeout(dir ? t : Math.min(t, 360))
    }
    async function snap(name) {
      if (!dir) await snapshot('journey50-' + name)
      const s = await p.evaluate(() => ({
        system: messages.scene.sector.id,
        way: messages.scene.sector.orbit || 0,
        record: { ...document.querySelector('#radar').dataset },
        screen: document.querySelector('#effects').dataset.view,
        gates: messages.scene.entities.filter((e) => e.kind === 'gate').map((e) => e.variant - 1),
        ports: messages.scene.entities.filter((e) => e.kind === 'station').length,
        action: messages.self.action,
      }))
      console.log(name, JSON.stringify(s))
      return s
    }
    async function verify(id, i) {
      await wait(
        ([id, i]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === i &&
          messages.self.action === 'idle' &&
          !document.querySelector('#radar').dataset.view &&
          +document.querySelector('#radar').dataset.range > 0,
        [id, i],
        30000,
      )
      await rest(670)
      const site = await snap('grid-' + id + '-' + i)
      const out = gateDest(stars[id], i)
      assert.deepEqual(site.gates, out == null ? [] : [out])
      assert.equal(site.ports, out == null ? 1 : 0)
      assert(!site.record.to && !site.screen)
    }
    async function fly(mark, from, to, desc) {
      const dest = gateDest(stars[0], to)
      const code = dest == null ? 'o' + to + '-port' : gateKey(0, dest)
      const row = p.locator('#rows [data-hop="' + code + '"]')
      await row.scrollIntoViewIfNeeded()
      await row.click({ button: 'right' })
      mark(desc)
      await rest(520)
      await click('#context [data-flyto=warp]')
      await rest(1450)
      await wait(() => messages.self.action === 'spool')
      if (to === 18) await key('t')
      await wait(() => document.querySelector('#radar').dataset.view)
      const phase = async (t) =>
        wait((t) => messages.self.action === 'cross' && (messages.self.phase || 0) >= t, t, 19000)
      if (to !== 18) {
        if (to === 35) await phase(0.16)
        await key('t')
      }
      await wait(() => document.querySelector('#effects').dataset.view)
      const dep = await snap('out-' + to)
      assert.equal(+dep.record.from, from)
      assert.equal(+dep.record.to, to)
      assert(!dep.record.range && !dep.record.contact)
      assert(Math.abs(leg(0, from, to).au * KM_AU - dep.record.km) < 0.0001)
      await phase(0.45)
      const half = await snap('mid-' + to)
      assert.equal(half.screen, 'course')
      if (to === 35) {
        await phase(0.7)
        mark('长夜之冠门 · 无母行星的深空门')
        await key('t')
        await phase(0.89)
        await snap('in-' + to)
      } else {
        await phase(0.825)
        mark(to === 18 ? 'III-1 · 月面精炼所' : 'VI · 高轨接收区')
        await snap('in-' + to)
        await key('t')
      }
      await verify(0, to)
      await rest(1790)
    }
    async function journey(mark) {
      mark('曙光 III · 岚港空间站')
      await verify(0, 0)
      await rest(1550)
      await fly(mark, 0, 18, '卫星航线 · 179,311 公里')
      await fly(mark, 18, 34, '从月面精炼所到信风门 · 11.55 AU')
      await fly(mark, 34, 35, '留在曙光换门 · 35.50 AU')
      mark('从 7.8 公里接近到 2.5 公里')
      await key('Shift+h')
      await rest(1200)
      await click('#flightStrip [data-strip=link]')
      await resetCursor()
      await wait(() => messages.self.action === 'jump')
      await wait(() => messages.scene.sector.id === 224, null, 20000)
      mark('长夜之冠 · 主星相隔 0.894 光年')
      await verify(224, gateWay(224, 0))
      await rest(2010)
      await key('Shift+h')
      await rest(1480)
      await snap('end')
      assert.deepEqual(errors, [])
    }
    await key('h')
    await key('h')
    await rest(1420)
    if (dir) await record(p, resolve(dir), journey)
    else await journey(() => {})
    console.log('PASS port, moon, high gate, deep gate and interstellar arrival')
  },
  { states: [{ Sector: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'master.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/transits.mp4', '星潮 · 一个星系，两种门址')
}
