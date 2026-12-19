import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { portAt, edgeLength, stars } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
const dir = process.env.SW_TRACK_FILM

await game(
  async (pilot, errors) => {
    const other = dir ? null : await pilot(1190, 810, 1)
    const { p, wait, click, snapshot, action, close } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const page = p.locator('.travel-book')
    const openBook = async () => {
      await p.keyboard.press('Alt+m')
      await page.waitFor({ state: 'visible' })
    }
    const first = (k) => click(`[data-do=tFirst][data-k="${k}"]`)
    const check = async (f, j, way, system, firsts) => {
      await wait(
        ([folds, jumps, i, id]) => {
          if (!messages?.scene || !messages?.brief || !messages?.self) return false
          const z = messages.scene.sector
          const t = messages.brief.career.travel
          return (
            z.id === id &&
            (z.orbit || 0) === i &&
            (t?.folds || 0) === folds &&
            (t?.jumps || 0) === jumps
          )
        },
        [f, j, way, system],
        30000,
      )
      const t = await p.evaluate(() => messages.brief.career.travel)
      assert.equal(t?.legs.length || 0, f + j)
      assert.deepEqual(t?.first.flatMap((r, i) => (r ? [i] : [])) || [], firsts)
      console.log('book', f, j, t?.au || 0, t?.ly || 0, system, way)
      return t
    }
    const rest = async (ms, name) => {
      await p.mouse.move(124, 801)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 550))
      if (!dir && name) await snapshot('log-' + name)
    }
    async function sail(mark) {
      mark('航迹簿 · 两处空间站的距离')
      await openBook()
      await rest(2240, 'empty')
      assert.match(await page.innerText(), /179,311 km/)
      await first(1)
      await rest(2060, 'comparison')
      await first(0)
      await action('tTarget')
      await wait(() =>
        document.querySelector('.orbit-separation')?.innerText.includes('179,311 km'),
      )
      await rest(1610)
      await check(0, 0, 0, 0, [])
      mark('折航至卫星精炼所')
      await click('.orbit-target [data-do=mooring]')
      await wait(() => messages.self.action === 'cross')
      await check(0, 0, 0, 0, [])
      await wait(() => messages.self.docked && messages.scene.sector.orbit === 18, null, 28000)
      const m = await check(1, 0, 18, 0, [0])
      assert.equal(m.legs[0].from, 0)
      assert.equal(m.legs[0].to, portAt(0, 18))
      await rest(1320)
      mark('已停靠 · 第一次折航')
      await openBook()
      await rest(2340, 'moon')
      assert.equal(await page.locator('.earned').count(), 1)
      await first(1)
      await rest(2030, 'next')
      assert.equal(
        await page.locator('.tl-focus').getAttribute('data-origin'),
        String(portAt(0, 18)),
      )
      assert.equal(
        await page.locator('.tl-focus').getAttribute('data-arrival'),
        String(portAt(0, 34)),
      )
      await action('tTarget')
      await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('11.55 AU'))
      await rest(1790)
      mark('11.55 AU · 只到信风门')
      await click('.orbit-target [data-do=setOrbit]')
      await wait(() => messages.self.action === 'cross')
      await check(1, 0, 18, 0, [0])
      const h = await check(2, 0, 34, 0, [0, 1])
      await wait(() => messages.self.action === 'idle')
      const au = leg(0, 0, 18).au + leg(0, 18, 34).au
      assert(Math.abs(h.au - au) < 1e-10)
      assert.deepEqual(h.seen, [0])
      assert.equal(h.longFold.from, portAt(0, 18))
      assert.equal(h.ly, 0)
      await rest(1800)
      mark('门前 · 星际里程仍为零')
      await openBook()
      await rest(2460, 'atgate')
      assert.match(await page.innerText(), /过门\s*0 跳/)
      await first(4)
      await rest(2260, 'nextjump')
      assert.equal(
        await page.locator('.tl-focus').getAttribute('data-origin'),
        String(portAt(0, 34)),
      )
      assert.match(await page.innerText(), /0\.894041 ly/)
      await click('.tl-ends [data-side=from]')
      await wait(() =>
        document.querySelector('.orbit-target [data-do=jump]')?.innerText.includes('过门至 信风'),
      )
      await rest(1840)
      mark('跨越两颗主星间的 0.893900 光年')
      await click('.orbit-target [data-do=jump]')
      const b = await check(2, 1, 28, 16, [0, 1, 4])
      assert.deepEqual(b.seen, [0, 16])
      assert(Math.abs(b.au - au) < 1e-10)
      assert(Math.abs(b.ly - edgeLength(stars[0], stars[16])) < 1e-11)
      assert.deepEqual(
        b.legs.map((x) => [x.from, x.to]),
        [
          [portAt(0, 34), portAt(16, 28)],
          [portAt(0, 18), portAt(0, 34)],
          [0, portAt(0, 18)],
        ],
      )
      assert.equal(b.started, b.legs[2].at)
      assert.deepEqual(b.legs[0], b.longJump)
      await wait(() => messages.self.action === 'idle')
      await rest(2070)
      mark('接收门 · 星际里程与星图足迹')
      await openBook()
      await rest(2990, 'flown')
      assert.equal(await page.locator('.earned').count(), 3)
      assert.match(await page.innerText(), /30\.29 AU/)
      await action('tTrail')
      await wait(
        () => document.querySelector('#planner .route-controls select')?.value === 'footprints',
      )
      await rest(2030, 'trail')
      await click('#dialog [data-do=back]')
      await page.waitFor({ state: 'visible' })
      mark('回看最远折航与月港首航')
      await click('[data-record=au]')
      await rest(1940, 'longest')
      assert.equal(
        await page.locator('.tl-focus').getAttribute('data-arrival'),
        String(portAt(0, 34)),
      )
      await first(0)
      await rest(1910, 'first')
      await page.locator('[data-do=tLeg]').first().click()
      await rest(2020, 'return')
      await close()
      await rest(1300)
      if (dir) return
      assert(!(await other.p.evaluate(() => messages.brief.career.travel)))
      await other.p.keyboard.press('Alt+m')
      await other.wait(() => document.querySelector('.tl-focus')?.dataset.mode === 'preview')
      assert.equal(await other.p.locator('[data-do=tLeg]').count(), 0)
      await p.reload()
      const saved = await check(2, 1, 28, 16, [0, 1, 4])
      assert.deepEqual(saved, b)
      await openBook()
      await wait(() => document.querySelectorAll('[data-do=tLeg]').length === 3)
      await p.setViewportSize({ width: 360, height: 810 })
      await rest(550, 'compact')
      await click('[data-record=ly]')
      assert.match(await page.innerText(), /最远过门/)
      assert.deepEqual(errors, [])
    }
    if (dir) {
      await p.keyboard.press('h')
      await p.keyboard.press('h')
    }
    await rest(1460)
    if (dir) await record(p, resolve(dir), sail)
    else await sail(() => {})
    console.log(
      'PASS 2 completed folds and 1 jump. No credit for preview or time in warp.' +
        (dir ? '' : ' Profiles isolated, reload identical.'),
    )
  },
  { states: [{ Sector: 0 }, { Sector: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'master.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/logflight.mp4', '星潮 · 一段航程的两把尺')
}
