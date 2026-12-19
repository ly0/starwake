import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { stars, groups, gateWay } from '../web/galaxy.js'
import { route } from '../web/graph.js'
import { fieldAt } from '../web/parallax.js'
import { skyTable } from '../web/skytable.js'
import { skyEllipse } from '../web/hammer.js'
const phone = process.argv.includes('--phone')
const compact = process.argv.includes('--sizes')
const edge = process.argv.includes('--edge')
const sizes = [
  [320, 568],
  [340, 680],
  [360, 720],
  [390, 844],
  [428, 926],
  [500, 720],
  [538, 920],
  [615, 490],
  [616, 446],
  [623, 872],
  [700, 504],
  [768, 1024],
  [896, 414],
  [900, 715],
  [1024, 768],
  [1120, 725],
  [1366, 768],
  [1470, 956],
  [1728, 1117],
  [1920, 1080],
  [2336, 1024],
]
const cases = edge
  ? [
      [0, 5, 80],
      [606, 12, 222],
      [2465, 12, 2545],
      [0, 34, 16],
    ]
  : [[0, 0, 16]]
await game(
  async (pilot, errors) => {
    for (const [i, [home, way, dest]] of cases.entries()) {
      const { p, wait, click, snapshot } = await pilot(phone ? 390 : 1712, phone ? 844 : 1006, i)
      const key = (k) => p.keyboard.press(k)
      const board = p.locator('#heavens')
      const op = (k) => click('#heavens [data-ht=' + k + ']')
      const choose = (n) => board.locator('select').selectOption(String(n))
      const press = () => click('#finder [data-find=sphere]')
      const tag = (phone ? 'phone-' : '') + home + '-' + way + '-'
      const check = async (name, id = dest, record = true) => {
        await wait(
          (n) => document.querySelector('#heavens[data-zoom]')?.dataset.target === String(n),
          id,
        )
        await p.mouse.move(2, 2)
        if (record) await p.waitForTimeout(800)
        else
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          )
        const report = await board.evaluate((el) => {
          const { x, y, right, bottom } = el.getBoundingClientRect()
          const bad = []
          for (const e of [
            el,
            ...el.querySelectorAll(
              'header,header *, footer,footer *, .ht-keys,.ht-keys button,.ht-images',
            ),
          ]) {
            if (!e.clientWidth || ['svg', 'SELECT', 'OPTION'].includes(e.tagName)) continue
            const b = e.getBoundingClientRect()
            if (
              e.scrollWidth > e.clientWidth + 1 ||
              e.scrollHeight > e.clientHeight + 1 ||
              b.x < x - 1 ||
              b.y < y - 1 ||
              b.right > right + 1 ||
              b.bottom > bottom + 1
            )
              bad.push([
                e.dataset.ht || e.dataset.field || e.className || e.tagName,
                e.clientWidth,
                e.scrollWidth,
                e.clientHeight,
                e.scrollHeight,
              ])
          }
          const lanes = el.querySelector('[data-field=lanes]').innerText
          const value = (k) => el.querySelector('[data-field=' + k + ']').innerText
          return {
            ...el.dataset,
            bad,
            lanes,
            dist: value('distance'),
            leg: value('length'),
            gap: value('light'),
            size: [innerWidth, innerHeight],
          }
        })
        if (record) await snapshot('sky-' + tag + name)
        console.log(
          name,
          report.size,
          report.axis,
          report.lens,
          report.mode,
          report.labels,
          report.zoom,
          report.leg,
          report.dist,
          report.gap,
          JSON.stringify(report.bad),
        )
        assert.equal(report.lens, name === 'outline' ? 'outline' : 'optical')
        const path = route(home, id)
        assert.equal(+report.hops, path.length)
        assert.equal(+report.first, path[0])
        assert.equal(+report.exit, gateWay(home, path[0]))
        assert.match(report.dist, /^[0-9]+\.[0-9]{6} ly$/)
        if (!home && !way && id === 16) assert.equal(report.leg, '11.55 AU')
        if (way === gateWay(home, id)) assert.equal(report.leg, '本地门区')
        if (report.bad.length) issues.push([report.size, name, report.bad])
        assert.deepEqual(errors, [])
        return report
      }
      const issues = []
      await key(',')
      await click('.finder-group [data-star="' + dest + '"]')
      await press()
      await check('home')
      if (compact) {
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height })
          await check('size-' + width, dest, false)
        }
        await op('links')
        await choose(64)
        await op('away')
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height })
          await check('far-' + width, 64, [320, 615, 616, 768, 1366].includes(width))
        }
      } else if (!edge) {
        const tbl = skyTable(fieldAt(home, way))
        const b = await board.locator('.ht-images').boundingBox()
        const frame = skyEllipse(tbl[dest].yaw, phone ? b.height : b.width)
        const q = frame.project(tbl[80].n)
        await p.mouse.click(b.x + (phone ? b.width - q.y : q.x), b.y + (phone ? q.x : q.y))
        await check('morning', 80)
        await choose(112)
        const via = await check('relay', 112)
        assert.ok(+via.hops >= 2)
        await op('links')
        await choose(64)
        await check('links', 64)
        await op('away')
        await check('there', 64)
        await op('plus')
        await check('zoom', 64)
        await key('h')
        await check('clear', 64)
        await key('h')
        await op('reset')
        await op('home')
        await choose(16)
        await check('return')
        const x = b.x + 0.5 * b.width,
          y = b.y + 0.5 * b.height
        await p.mouse.move(x, y)
        await p.mouse.down()
        await p.mouse.move(x + (phone ? 0 : 145), y + (phone ? 100 : 0), { steps: 6 })
        await p.mouse.up()
        await check('turn')
        await op('aim')
        await board
          .locator('canvas')
          .first()
          .evaluate((e) => e.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
        await wait(() => document.querySelector('#heavens[data-lens=outline]'))
        await check('outline')
        await key('Escape')
        assert.equal(await board.count(), 0)
        await press()
        await choose(112)
        await op('door')
        await wait(
          (n) => document.querySelector('#finder')?.dataset.target === String(n),
          route(home, 112)[0],
        )
        await press()
        await op('home')
        await choose(112)
        await op('aimStar')
        await wait(() => document.querySelector('#finder')?.dataset.target === '112')
      }
      if (await board.count()) await key('Escape')
      assert.equal(await board.count(), 0)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      assert.deepEqual(errors, [])
      assert.deepEqual(issues, [])
      await p.close()
    }
    console.log(
      'PASS projected primaries, constellation and direct links, first gate, zoom, resize and camera-only handoff',
    )
  },
  { states: cases.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
