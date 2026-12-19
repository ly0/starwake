import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { stars, groups, constellationExtent, edgeLength } from '../web/galaxy.js'
import { makeCourse } from '../web/starcourse.js'
import { KM_LY } from '../web/galaxy.js'
import { KM_AU, leg } from '../web/astrometry.js'
const almost = (actual, expected) =>
  assert.ok(
    Math.abs(+actual - expected) < Math.max(0.0001, Math.abs(expected) * 1e-10),
    String(actual) + ' vs ' + expected,
  )
const pts = (v) => v.spanPoints.split(' ').map((t) => t.split(',').map(Number))
const small = process.argv.includes('--small')
const slim = process.argv.includes('--slim')
const width = small ? 390 : slim ? 320 : 1820
await game(
  async (pilot, errors) => {
    const { p, open, click, wait, snapshot } = await pilot(width, small ? 844 : slim ? 655 : 1040)
    p.on('pageerror', (e) => console.log(e.stack))
    const panel = p.locator('#planner'),
      sky = p.locator('.route-sky')
    const box = () => sky.evaluate((n) => ({ ...n.dataset }))
    const plan = () => panel.evaluate((n) => n._routeState())
    const find = async (i) => {
      const input = p.locator('.route-find input')
      await input.fill('#' + i)
      await input.press('Enter')
      await wait((i) => document.querySelector('#planner')._routeState().destination === i, i)
    }
    const cp = async (k) => {
      await p.mouse.move(7, 88)
      await p.waitForTimeout(390)
      const v = await box()
      const t = await p.locator('.span-panel').innerText()
      const qa = await p.evaluate(() => {
        const q = (k) => document.querySelector(k)
        const overflow = Array.from(
          document.querySelectorAll(
            '#content,.span-panel,.span-panel li,.span-panel button,.span-modes,.span-nav footer,.route-work,.span-head,.span-stat,.span-ports,.span-value,.span-ruler',
          ),
        )
          .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
          .map((n) => [n.className, n.dataset.spanOp, n.scrollWidth - n.clientWidth])
        const z = q('.route-sky').getBoundingClientRect(),
          panel = q('.span-panel').getBoundingClientRect()
        return {
          overflow,
          z: z.toJSON(),
          panel: panel.toJSON(),
          inside: z.top > 0 && z.bottom < innerHeight + 1,
          still:
            !messages.scene.sector.id &&
            !messages.scene.sector.orbit &&
            messages.self.action === 'idle',
        }
      })
      assert.deepEqual(qa.overflow, [], k + ' overflow at ' + width + 'px')
      assert.ok(qa.inside && qa.still && qa.panel.height > 80, k + JSON.stringify(qa))
      almost(Math.hypot(+v.spanFlat, +v.spanDepth), v.spanKm)
      for (const [x, y] of pts(v))
        assert.ok(x > 0 && x < qa.z.width && y > 0 && y < qa.z.height, k + ' ' + [x, y])
      const points = pts(v)
      if (v.spanKind !== 'group') {
        const [x, y] = points.at(-1)
        assert.ok(
          Math.abs(Math.hypot(x - points[0][0], y - points[0][1]) - v.spanFlat * v.spanK) < 0.025,
        )
      }
      const measure = await p.locator('.span-value').innerText()
      console.log(
        k,
        v.spanKind,
        v.spanIndex,
        measure,
        v.spanScale,
        v.spanLabels,
        t.replaceAll('\n', '/').slice(0, 136),
      )
      await snapshot('thread-' + width + '-' + k)
      assert.equal(errors.length, 0, JSON.stringify(errors.slice(0, 2)))
      return v
    }
    const mode = async (k) => {
      await click('[data-span-mode=' + k + ']')
      await wait((k) => document.querySelector('.route-sky')?.dataset.spanKind === k, k)
    }
    const op = (k) => click('[data-span-op=' + k + ']')
    try {
      await open('map')
      await p.locator('.route-controls input[type=checkbox]').uncheck()
      await find(3999)
      const before = await plan()
      await click('[data-nav=rulerRoute]')
      await wait(() => document.querySelector('.route-sky').dataset.spanKind === 'stars')
      const walk = await cp('walk')
      assert.equal(+walk.spanStops, 8)
      assert.equal(pts(walk).length, 9)
      const planRoute = makeCourse({ from: 0, to: 3999, origin: 0, arrival: 0 })
      almost(walk.spanLength, planRoute.alongStars)
      almost(walk.spanGates, planRoute.alongGates)
      almost(walk.spanKm, planRoute.direct * KM_LY)
      await p.locator('[data-span-location=arrival]').selectOption('0')
      const all = await cp('route')
      almost(all.spanAU, planRoute.au)
      assert.ok(all.spanAU * 1 > walk.spanAU * 1)
      almost(all.spanKm, walk.spanKm * 1)
      await op('side')
      const side = await cp('side')
      almost(side.spanFlat, +side.spanKm)
      await op('top')
      const top = await cp('top')
      assert.ok(+top.spanDepth > 1e8)
      almost(top.spanKm, +side.spanKm)
      await mode('group')
      const group = await cp('group')
      const g = groups[stars[0].group]
      almost(group.spanKm, constellationExtent(g).ly * KM_LY)
      assert.equal(pts(group).length, g.members.length)
      const mark = g.members.indexOf(16)
      const [x, y] = pts(group)[mark]
      const rect = await sky.boundingBox()
      await p.mouse.click(rect.x + x, rect.y + y)
      await wait(() => document.querySelector('.route-sky').dataset.spanPeer === '16')
      const linked = await cp('constellation')
      almost(linked.spanKm, edgeLength(stars[0], stars[16]) * KM_LY)
      assert.match(await p.locator('.span-hint').innerText(), /最少 1 跳/)
      assert.equal((await plan()).destination, before.destination)
      await mode('fold')
      const first = await cp('fold')
      almost(first.spanKm, leg(0, 0, 35).au * KM_AU)
      await op('next')
      const next = await cp('step')
      assert.equal(+next.spanStar, 224)
      almost(next.spanKm, leg(224, 36, 39).au * KM_AU)
      await click('[data-span-star="7"]')
      const narrow = await cp('narrow')
      assert.equal(+narrow.spanStar, 3967)
      assert.match(await p.locator('.span-value').innerText(), /20,592 km/)
      almost(narrow.spanFlat, +narrow.spanKm)
      almost(narrow.spanKm, leg(3967, 29, 27).au * KM_AU)
      await p.keyboard.press('ArrowRight')
      await wait(() => document.querySelector('.route-sky').dataset.spanStar === '3999')
      await p.keyboard.press('Backspace')
      await wait(() => document.querySelector('.route-sky').dataset.spanKind === 'stars')
      await op('back')
      await wait(() => !document.querySelector('.route-sky').dataset.spanKind)
      for (const k of ['destination', 'arrival', 'scope', 'theme', 'showPath', 'reference'])
        assert.deepEqual((await plan())[k], before[k], k)
      await find(16)
      await click('.sky-tools [data-nav=measure]')
      await find(48)
      await click('[data-nav=bridge]')
      const cross = await cp('measure')
      almost(cross.spanKm, edgeLength(stars[16], stars[48]) * KM_LY)
      assert.equal(+cross.spanAU, 0)
      await mode('fold')
      const atGate = await cp('same')
      assert.equal(+atGate.spanKm, 0)
      assert.ok(await p.locator('[data-span-op=side]').isDisabled())
      const jump = p.locator('[data-span-link="0"]')
      await jump.locator('summary').click()
      assert.ok((await jump.innerText()).includes('两座门心'))
      await p.keyboard.press('Escape')
      await wait(() => !document.querySelector('.route-sky').dataset.spanKind)
      assert.equal((await plan()).reference, 16)
      assert.equal((await plan()).destination, 48)
      assert.deepEqual(errors, [])
      console.log(
        'PASS course, projection, constellation, individual folds and manual ruler',
        width,
      )
    } catch (e) {
      console.log(
        'diagnostic',
        errors.slice(0, 3),
        await box().catch(() => null),
        await panel
          .innerText()
          .then((t) => t.slice(0, 300))
          .catch(() => null),
      )
      await snapshot('thread-' + width + '-failure')
      throw e
    }
  },
  { gpu: !slim },
)
