import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { leg, separation } from '../web/astrometry.js'
import { glassIndex } from '../web/glassfield.js'

const cases = [
  { id: 986, aligned: [20, 16, 8], width: 1720, height: 1000 },
  { id: 160, aligned: [19, 20], width: 1720, height: 1000 },
  { id: 986, aligned: [20, 16, 8], width: 390, height: 844 },
  { id: 986, aligned: [20, 16, 8], width: 320, height: 640 },
  { id: 160, aligned: [19, 20], width: 980, height: 680 },
  { id: 160, aligned: [19, 20], width: 740, height: 390 },
]
await game(
  async (pilot, errors) => {
    for (const [i, { id, aligned, width, height }] of cases.entries()) {
      const { p, wait, click, snapshot, close } = await pilot(width, height, i)
      p.on('pageerror', (e) => console.error(e.stack))
      const root = p.locator('#way-glass'),
        anchor = aligned[0]
      const op = (key) => click('[data-glass=' + key + ']')
      const ready = async (way) =>
        wait(
          (n) => document.querySelector('#way-glass:not([hidden])')?.dataset.way === String(n),
          way,
        )
      const settled = async (way) =>
        wait(
          (n) =>
            document.querySelector(
              '#way-glass[data-pin=sky] .wg-active[data-wg-way="' + n + '"] strong:not(:empty)',
            ) && !document.querySelector('#way-glass .wg-link').hidden,
          way,
          5000,
        )
      const shot = async (label) => {
        await p.mouse.move(2, 2)
        await p.waitForTimeout(360)
        await snapshot('align-' + id + '-' + width + '-' + label)
      }
      await p.keyboard.press('Alt+n')
      await ready(anchor)
      await op('all')
      await op('center')
      await p.waitForTimeout(1680)
      await shot('sky')
      console.log(
        'sky',
        id,
        width,
        await root.evaluate((r) => [
          r.dataset.way,
          r.dataset.pin,
          r.querySelector('.wg-link').textContent,
          r.querySelector('.wg-active')?.title,
        ]),
      )
      await settled(anchor)
      const seen = new Set()
      for (let k = 0; k < aligned.length; k++) {
        await p.waitForTimeout(240)
        const n = await root.evaluate((r) => Number(r.dataset.way))
        seen.add(n)
        await click('#way-glass .wg-active i')
        await wait((n) => Number(document.querySelector('#way-glass').dataset.way) !== n, n)
      }
      assert.deepEqual([...seen].sort(), [...aligned].sort())
      await ready(anchor)
      await op('together')
      const comparison = root.locator('.wg-compare')
      assert.equal(await comparison.isVisible(), true)
      await shot('list')
      for (const other of aligned.slice(1)) {
        const span = separation(leg(id, anchor, other).au)
        const value = await comparison
          .locator('[data-glass=pair][data-glass-peer="' + other + '"]')
          .innerText()
        console.log('pair', id, anchor, other, value.replaceAll('\n', ' / '))
        assert(value.includes(span))
      }
      const chosen = aligned[1],
        next = aligned[2] ?? aligned[0]
      await click('[data-glass=switch][data-glass-peer="' + chosen + '"]')
      await ready(chosen)
      await shot('compare')
      const value = separation(leg(id, chosen, next).au)
      const pair = '[data-glass=pair][data-glass-peer="' + next + '"]'
      assert((await comparison.locator(pair).innerText()).includes(value))
      await click(pair)
      await wait((v) => document.querySelector('.orbit-separation')?.innerText.includes(v), value)
      await shot('chart')
      await close()
      await ready(chosen)
      await p.keyboard.press('Escape')
      await wait(() => document.querySelector('.wg-compare').hidden)
      await p.keyboard.press('Escape')
      await wait(() => document.querySelector('#way-glass').hidden)
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          !!messages.brief.career.travel,
        ]),
        [id, 0, false],
      )
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS foreground group rotation, measured separation for co-projected stations and gates, wide and touch screens',
    )
  },
  { states: cases.map(({ id }) => ({ Sector: id })) },
)
