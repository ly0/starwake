// Measure first, then fly the same 17-leg route using the normal helm.
// This starts an isolated server and requires no saved user profile.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import assert from 'node:assert/strict'
import { stars, portAt } from '../web/galaxy.js'
import { makeCourse } from '../web/starcourse.js'
import { leg } from '../web/astrometry.js'
import { resolve } from 'node:path'
const film = process.env.SW_EIGHT
const course = makeCourse({ from: 0, to: 3999, origin: 0, arrival: 0 })
const expected = course.rows.flatMap((r) => [
  [portAt(r.id, r.entry), portAt(r.id, r.exit), r.span, 0],
  ...(r.next == null
    ? []
    : [[portAt(r.id, r.exit), portAt(r.next, course.rows[r.n + 1].entry), 0, r.ly]]),
])
const almost = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, String(actual) + ' vs ' + expected)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.log('error', e.stack))
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, n) => {
      await p.mouse.move(28, 567)
      await p.waitForTimeout(film ? ms : Math.min(420, ms))
      if (n) await snapshot('crossing-' + n)
    }
    await key('h')
    await key('h')
    const show = async (mark) => {
      mark('岚港 · 八次过门')
      await rest(2300, 'harbor')
      await key('m')
      const input = p.locator('.route-find input')
      await input.fill('#3999')
      await input.press('Enter')
      await p.locator('.landing-select select').selectOption('0')
      const state = () => p.locator('#planner').evaluate((n) => n._routeState())
      const planned = await state()
      assert.equal(planned.destination, 3999)
      assert.equal(planned.arrival, 0)
      await rest(2130, 'plot')
      await click('[data-nav=rulerRoute]')
      await wait(() => document.querySelector('.route-sky')?.dataset.spanKind === 'stars')
      const map = await p.locator('.route-sky').evaluate((n) => ({ ...n.dataset }))
      assert.equal(+map.spanStops, 8)
      almost(+map.spanAU, course.au)
      almost(+map.spanLength, course.alongStars)
      almost(+map.spanGates, course.alongGates)
      mark('星路 · 主星、门心与星系内折航')
      await rest(3930, 'along')
      await click('[data-span-link="0"] summary')
      await rest(2500, 'link')
      await click('[data-span-mode=group]')
      await rest(3100, 'extent')
      await click('[data-span-star="7"]')
      await rest(3450, 'apex')
      await click('[data-span-op=back]')
      assert.deepEqual([(await state()).destination, (await state()).arrival], [3999, 0])
      assert.equal(await p.evaluate(() => !!messages.brief.career.travel), false)
      await rest(1350)
      mark('离港 · 长夜之冠门')
      await click('.route-summary .btn')
      await wait(() => ['spool', 'cross'].includes(messages.self.action), null, 22000)
      for (const r of course.rows) {
        if (r.n) {
          await wait(
            ([id, i]) =>
              messages.scene.sector.id === id && (messages.scene.sector.orbit || 0) === i,
            [r.id, r.entry],
            37000,
          )
          mark(
            stars[r.id].name +
              ' · ' +
              (r.n === 7 ? '高轨换门' : r.n === 8 ? '前往归尘拆解场' : '接收门'),
          )
          await rest(420)
          await snapshot('crossing-in-' + r.n)
        }
        await wait(
          (id) => messages.scene.sector.id === id && messages.self.action === 'cross',
          r.id,
          38000,
        )
        console.log('fold', r.n, stars[r.id].name, r.entry, 'to', r.exit, r.span, 'AU')
        if (r.n === 7) {
          await key('h')
          await p.waitForTimeout(2330)
          await snapshot('crossing-pass')
        }
        const ms = leg(r.id, r.entry, r.exit).time * 1000
        await wait(
          ([id, i]) =>
            messages.scene.sector.id === id &&
            (messages.scene.sector.orbit || 0) === i &&
            messages.self.action !== 'cross',
          [r.id, r.exit],
          ms + 15000,
        )
        if (r.n === 7) await key('h')
        await rest(320)
        await snapshot('crossing-out-' + r.n)
      }
      await wait(() => messages.self.docked && messages.scene.sector.id === 3999, null, 26000)
      await wait(() => messages.brief.career.travel?.legs?.length === 17)
      const book = await p.evaluate(() => messages.brief.career.travel)
      console.log(
        'receipt',
        book.folds,
        book.jumps,
        book.au,
        book.ly,
        book.legs.map((r) => [r.from, r.to]),
      )
      assert.equal(book.folds, 9)
      assert.equal(book.jumps, 8)
      almost(book.au, course.au)
      almost(book.ly, course.alongStars)
      for (const [i, r] of book.legs.reverse().entries()) {
        const [from, to, au, ly] = expected[i]
        assert.deepEqual([r.from, r.to], [from, to])
        almost(r.au || 0, au)
        almost(r.ly || 0, ly)
      }
      mark('进港 · 核对航迹簿')
      await rest(2450, 'docked')
      await key('Alt+m')
      await rest(4150, 'book')
      assert.deepEqual(errors, [])
      console.log('PASS all 17 actual server legs against the chart, 9 folds and 8 gate crossings')
    }
    try {
      if (film) await record(p, resolve(film), show)
      else await show(() => {})
    } catch (e) {
      console.log(
        'stopped',
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit,
          messages.self.action,
          messages.self.docked,
          messages.brief.career.travel?.legs?.length,
        ]),
        errors.slice(0, 2),
      )
      await snapshot('crossing-failed')
      throw e
    }
  },
  { states: [{ Docked: true }], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, resolve(film, 'eightgates.mp4'), '星潮 · 八次过门')
}
