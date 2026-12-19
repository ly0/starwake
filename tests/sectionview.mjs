import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, gateKey, gateDest } from '../web/galaxy.js'
import { courseFrame } from '../web/course.js'
import { leg } from '../web/astrometry.js'
import { chartPasses, passLength } from '../web/bodypass.js'
const gpu = !process.argv.includes('--flat')
const samples = gpu
  ? [
      [0, 0, 18, 'moon'],
      [386, 5, 24, 'triple'],
      [3790, 0, 31, 'micro'],
      [0, 0, 34, 'clear'],
    ]
  : [
      [0, 0, 18, 'flat'],
      [291, 13, 22, 'paper'],
    ]
await game(
  async (pilot, errors) => {
    for (const [index, [id, from, to, label]] of samples.entries()) {
      const { p, wait, click, snapshot } = await pilot(1560, 940, index)
      const star = stars[id],
        course = courseFrame(star, from, to)
      const cuts = chartPasses(course, leg(id, from, to))
      const act = (k) => click('.courser [data-ahead="' + k + '"]')
      const key = (k) => p.keyboard.press(k)
      const root = p.locator('.courser')
      const get = (k) => root.getAttribute('data-' + k)
      const hop = gateDest(star, to)
      const link = hop == null ? 'o' + to + '-port' : gateKey(id, hop)
      await p
        .locator('#rows [data-hop="' + link + '"]')
        .first()
        .click({ button: 'right' })
      await click('#context [data-flyto=course]')
      await wait(() => document.querySelector('.courser')?.dataset.sky)
      assert.equal(await get('source'), 'preview')
      assert.equal(await root.locator('[data-ahead=pass]').count(), Number(cuts.length > 0))
      const shot = async (n) => {
        await p.mouse.move(4, 6)
        await p.waitForTimeout(190)
        await snapshot('section-' + label + '-' + n)
      }
      const check = async () => {
        await wait(() => {
          const c = document.querySelector('.cs-chart canvas')
          return (
            c.clientWidth === Number(c.dataset.chartWidth) &&
            c.clientHeight === Number(c.dataset.chartHeight)
          )
        })
        const clipped = await root.evaluate((r) =>
          [
            ...r.querySelectorAll(
              '.cs-title,.cs-head,.cs-field,.cs-chart,.cs-legs,.cs-contact,.cs-numbers,.cs-pad,.cs-clock,.cs-note,.cs-span,button',
            ),
          ]
            .filter((b) => {
              if (!b.clientWidth) return false
              const rect = b.getBoundingClientRect()
              return (
                b.scrollWidth > b.clientWidth + 2 || rect.left < -1 || rect.right > innerWidth + 1
              )
            })
            .map((q) => [q.className, q.getAttribute('data-ahead'), q.clientWidth, q.scrollWidth]),
        )
        assert.deepEqual(clipped, [])
      }
      await shot('whole')
      for (const [n, cut] of cuts.entries()) {
        await act('pass')
        await wait(
          (w) =>
            document.querySelector('.courser')?.dataset.cut === String(w) &&
            document
              .querySelector('.cs-contact [data-ahead=middleCut]')
              .getAttribute('aria-pressed') === 'true',
          cut.way,
        )
        assert.equal(await get('sky'), 'section')
        assert.equal(await root.locator('.cs-span').innerText(), passLength(cut.span))
        await shot(n + '-mid')
        await check()
        for (const [button, goal] of [
          ['firstCut', cut.first],
          ['lastCut', cut.last],
          ['middleCut', cut.x / course.km],
        ]) {
          await act(button)
          await wait(
            (k) => document.querySelector('.cs-contact [aria-pressed=true]')?.dataset.ahead === k,
            button,
          )
          const diff = Math.abs(Number(await get('fraction')) - goal) * course.km
          assert(diff < 0.0002, 'marker error ' + diff)
          if (button !== 'middleCut')
            assert.equal(await root.locator('[data-scale-read=alt]').innerText(), '0 km')
        }
        await key('Home')
        await wait(() => document.querySelector('.courser')?.dataset.contact === 'before')
        await key('End')
        await wait(() => document.querySelector('.courser')?.dataset.contact === 'after')
        await act('middleCut')
        console.log(label, cut.way, await get('fraction'), passLength(cut.span))
      }
      if (cuts.length) {
        await key('b')
        await wait(
          (w) => document.querySelector('.courser')?.dataset.cut === String(w),
          cuts[0].way,
        )
        if (index < 2) {
          for (const [width, height] of [
            [1280, 640],
            [965, 657],
            [744, 540],
            [690, 635],
            [480, 740],
            [390, 846],
            [320, 582],
            [850, 390],
            [1560, 940],
          ]) {
            await p.setViewportSize({ width, height })
            await shot('size' + width)
            await check()
          }
        }
        await act('firstCut')
        await wait(
          () =>
            document.querySelector('.cs-contact [aria-pressed=true]')?.dataset.ahead === 'firstCut',
        )
        const initial = Number(await get('fraction'))
        await act('play')
        await wait((x) => Number(document.querySelector('.courser').dataset.fraction) > x, initial)
        await act('play')
        assert(Number(await get('fraction')) > initial)
        await act('entire')
        assert.equal(await get('part'), 'all')
        assert.equal(await get('cut'), null)
      } else {
        await key('b')
        assert.equal(await get('part'), 'all')
      }
      await key('Escape')
      await wait(() => !document.querySelector('.courser'))
      await click('#rows [data-hop="' + link + '"]')
      await click('#subject .dc-chip')
      await wait(() => document.querySelector('#drive-check').open)
      const pass = p.locator('#drive-check [data-dc=pass]')
      assert.equal(await pass.count(), Number(!!cuts.length))
      if (cuts.length) {
        await shot('charge')
        if (index === 0) await key('b')
        else await pass.click()
        await wait(
          (w) => document.querySelector('.courser')?.dataset.cut === String(w),
          cuts[0].way,
        )
        assert.equal(await get('source'), 'preview')
        await key('Escape')
        await wait(
          () => !document.querySelector('.courser') && document.querySelector('#drive-check').open,
        )
        assert.equal(await p.evaluate(() => document.activeElement?.dataset.dc), 'pass')
        assert.equal(await p.locator('#drive-check').getAttribute('data-way'), String(to))
      }
      await key('Escape')
      await wait(() => !document.querySelector('#drive-check').open)
      assert.deepEqual(
        await p.evaluate(() => [messages.self.action, messages.scene.sector.orbit || 0]),
        ['idle', from],
      )
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS contacts and midpoint on each separate body, full, narrow and short viewports, no command',
      gpu,
    )
  },
  { gpu, states: samples.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
