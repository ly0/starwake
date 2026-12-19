import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { gateKey } from '../web/galaxy.js'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const above = process.argv.includes('--above')
const small = process.argv.includes('--phone')
const dir = process.env.SW_ENTRY_FILM
const label = small ? 'handset' : above ? 'zenith' : 'regular'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const place = p.locator('.route-sky')
    const mode = (v) => click('[data-watch-mode="' + v + '"]')
    const still = async (name, ms = 0) => {
      await p.mouse.move(4, 840)
      await p.waitForTimeout(ms)
      await snapshot('entry-' + label + '-' + name)
    }
    const measured = () => place.evaluate((e) => ({ ...e.dataset }))
    await key('h')
    await key('h')
    await p.waitForTimeout(550)
    const film = async (mark) => {
      mark('港外 · 岚港 III')
      await still('home', dir ? 1960 : 120)
      if (above) {
        await click('#tabs [data-filter=system]')
        await click('[data-directory="0"]')
        await click('#rows [data-address="16"]')
        await still('aim', dir ? 1760 : 720)
        await click('#subject [data-flyto=landing]')
        await p.locator('#approach-plan').waitFor()
        mark('接近方向 · 门心正上方')
        await click('[data-fp-side="2"]')
        await click('#approach-plan [data-km="10"]')
        await still('plan', dir ? 3310 : 270)
        await click('#approach-plan [data-begin]')
      } else {
        const row = p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]')
        await row.click({ button: 'right' })
        await click('#context [data-flyto=warp]')
      }
      await wait(() => messages.self.action === 'spool')
      if (small) await p.setViewportSize({ width: 390, height: 844 })
      await key('m')
      await click('[data-nav=ships]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchStage === 'spool')
      if (small) await place.scrollIntoViewIfNeeded()
      await still('departure', 650)
      await wait(() => messages.self.action === 'cross')
      const glide=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
      mark('从泊位起航 · 11.55 AU')
      await still('near', 630)
      await wait(() => +document.querySelector('.route-sky')?.dataset.watchProgress > 0.08)
      await still('travel', 530)
      assert.equal(await p.locator('[data-watch-mode=site]').innerText(), '落点')
      await mode('site')
      mark('进场预览 · 金色十字')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKind === 'entry')
      await wait(() => Number(document.querySelector('.route-sky')?.dataset.watchLanding) > 1)
      if (above) {
        const tilt = await place.evaluate((n) => n.closest('#planner')._routeState().watch.tilt)
        assert.equal(tilt, Math.PI / 2)
      }
      await still('receipt', 1000)
      const prior = await measured()
      console.log(
        'preview',
        label,
        prior.watchLanding,
        prior.watchSpan,
        prior.watchWay,
        prior.watchDrawing,
      )
      assert.equal(prior.watchWay, '-1')
      assert.equal(prior.watchTo, '34')
      assert.equal(prior.watchDrawing, '')
      assert.ok(Math.abs(prior.watchLanding - 1.333 - (above ? 10 : 7.8)) < 0.011)
      assert.match(await p.locator('.ship-main').innerText(), /折航落点距门心.*距门缘/)
      await wait(() => +document.querySelector('.route-sky')?.dataset.watchClock > 0.96)
      await still('arrival', 0)
      mark('进入航区 · 抵达信风门')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchWay === '34')
      await still('landed', 1020)
      const scene = await place.evaluate((el) => {
        const { sector, entities } = messages.scene
        const v = entities.find((e) => e.id === messages.self.id)
        const g = entities.find((e) => e.kind === 'gate')
        return {
          frame: messages.scene.frame, speed:messages.self.speed, range:+el.dataset.watchRange,
          id: sector.id,
          way: sector.orbit,
          rimM: g.rimM,
          gap: window.testGap(v, g),
          x: v.x - g.x,
          y: v.y - g.y,
          z: (v.z || 0) - (g.z || 0),
          total: entities.filter((e) => e.kind === 'station').length,
          action: messages.self.action,
        }
      })
      const coast=glide(scene.frame)
      assert.equal(scene.speed,coast.speed)
      console.log('actual',scene,coast)
      assert.equal(scene.total, 0)
      assert.equal(scene.id, 0)
      assert.equal(scene.way, 34)
      assert.equal(scene.action, 'idle')
      assert.equal(scene.rimM, 1333)
      if (above) assert.deepEqual([scene.x, scene.y], [0, 0])
      if (above) assert.ok(Math.abs(scene.z + coast.km - 11.333) <= 0.00501)
      assert.ok(Math.abs(scene.gap + coast.km - (above ? 10 : 7.8)) < 0.011)
      const range = Math.hypot(scene.x, scene.y, scene.z)
      assert(Math.abs(+prior.watchLanding - range - coast.km) < .011)
      assert(Math.abs(scene.range - range) < 1e-9)
      if (dir) await p.waitForTimeout(1200)
      await click('#dialog [data-do=close]')
      await wait(() => !document.querySelector('#dialog')?.open)
      mark('抵达门区 · 舰外视角')
      await still('committed', dir ? 3750 : 720)
      assert.deepEqual(errors, [])
      console.log('PASS predicted and observed distance at chosen gate exit', label)
    }
    if (dir) await record(p, resolve(dir), film)
    else await film(() => {})
  },
  {
    states: [{ Sector: 0, Orbit: 0, X: 0, Y: 0, Z: 1.64 }],
    gpu: !small,
    prepare: dir ? prepare : undefined,
  },
)
if (dir) {
  const raw = resolve(dir, 'composite.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/approach-arc.mp4', '星潮 · 门心上方十公里')
}
