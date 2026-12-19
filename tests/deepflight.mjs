// An uninterrupted flight. Observe the live server and use pilot controls
// exclusively. Capture the test browser's own video and audio on demand.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { leg, separation } from '../web/astrometry.js'
const film = process.env.SW_MID_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = async (ms) => {
      await p.mouse.move(17, 825)
      await p.waitForTimeout(film ? ms : Math.min(ms, 790))
    }
    const here = (way) =>
      wait(
        (t) => (messages.scene.sector.orbit || 0) === t && messages.self.action === 'idle',
        way,
        31000,
      )
    const sight = async (title, take = 3200) => {
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.pair)
      await hold(1120)
      await key('h')
      await hold(take)
      if (!film) await snapshot('deep-reel-' + title)
      await key('h')
      await hold(730)
      await key('Shift+v')
    }
    await key('h')
    await key('h')
    await hold(1640)
    const voyage = async (chapter) => {
      try {
        chapter('曙光 III · 岚港外')
        await sight('port', 2950)
        await click('#tabs [data-filter=system]')
        await click('[data-directory="0"]')
        await click('#rows [data-address="16"]')
        await hold(2000)
        chapter('启程 · 11.55 AU 外的信风门')
        await click('#commands [data-flyto=warp]')
        await wait(() => messages.self.action === 'spool')
        await click('#tabs [data-filter=all]')
        await hold(460)
        await wait(() => messages.self.action === 'cross')
        await wait(() => messages.self.phase >= 0.375)
        chapter('记录穿越的坐标')
        await key('Shift+b')
        await wait(() => messages.brief?.career?.markers?.length === 1)
        const [pin] = await p.evaluate(() => messages.brief.career.markers)
        const d1 = leg(0, 0, pin.orbit).au,
          d2 = leg(0, pin.orbit, 34).au,
          total = leg(0, 0, 34).au
        console.log('mark', pin, d1, d2, total, d1 + d2 - total)
        assert.ok(Math.abs(d1 + d2 - total) < 2e-6)
        await here(34)
        chapter('曙光 VI · 高轨星门')
        await hold(1550)
        await sight('gate', 3100)
        chapter('航标 · 航段两端的实距')
        await key('Shift+b')
        await wait(() => document.querySelector('.pin-lens canvas[data-renderer=chord]'))
        await hold(4100)
        if (!film) await snapshot('deep-reel-path')
        chapter('折返 · ' + separation(d2))
        await click('[data-do=moveMark]')
        await hold(400)
        await wait(() => messages.self.action === 'cross')
        await here(pin.orbit)
        chapter('深空 · 独自停船')
        await hold(1220)
        assert.equal(await p.evaluate(() => messages.scene.entities.length), 1)
        await key('h')
        await hold(3800)
        if (!film) await snapshot('deep-reel-calm')
        await key('h')
        await hold(1150)
        chapter('实测 · 航迹与当前坐标')
        await key('Alt+m')
        await wait(() => document.querySelector('.tl-focus[data-mode=flown] .tl-plate canvas'))
        await hold(2900)
        await click('[data-do=tInspect]')
        await wait(() => document.querySelector('.orbit-target .measured'))
        await hold(3900)
        if (!film) await snapshot('deep-reel-log')
        await close()
        await hold(850)
        chapter('返港 · ' + separation(d1))
        await key('5')
        await hold(270)
        await wait(() => messages.self.docked && !messages.scene.sector.orbit, null, 36000)
        await hold(2850)
        const t = await p.evaluate(() => messages.brief.career.travel)
        assert.equal(t.folds, 3)
        assert.ok(Math.abs(t.au - (d1 + d2 + total)) < 1e-5)
        assert.deepEqual(errors, [])
        console.log('PASS flight', t.folds, t.au)
      } catch (e) {
        console.log(errors.slice(0, 3).map((q) => q.slice(0, 360)))
        await snapshot('deep-reel-failed')
        throw e
      }
    }
    if (film) await record(p, resolve(film), voyage)
    else await voyage(() => {})
  },
  { gpu: true, states: [{ Sector: 0 }], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/lantern.mp4', '星潮 · 归航灯')
}
