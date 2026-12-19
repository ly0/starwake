import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { portAt, stars } from '../web/galaxy.js'
import { siblingMail } from '../web/mailroute.js'
import { harbourSearch } from '../web/twinorbit.js'
import { leg } from '../web/astrometry.js'
for (const { id, origin, way } of harbourSearch('邻港', 0, 500)) {
  const message = (l, r) => ({
    origin: id,
    dest: id,
    ports: { from: portAt(id, l), to: portAt(id, r) },
  })
  assert(siblingMail(message(origin, way)) && siblingMail(message(way, origin)))
  for (const k of stars[id].gates) assert(!siblingMail(message(origin, k)))
}
const id = 256,
  left = 20,
  right = 37
const src = portAt(id, left),
  dst = portAt(id, right)
const au = leg(id, left, right).au
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, snapshot } = await pilot(1740, 990, 0)
    const shot = async (name) => {
      await p.mouse.move(12, 6)
      await p.waitForTimeout(600)
      await snapshot('mail-near-' + name)
    }
    try {
      const button = p.locator('.slipAgents button').first()
      await wait(() => document.querySelector('#services [data-adjacent-order]'))
      assert.equal(await button.getAttribute('data-adjacent-order'), String(dst))
      assert.match(await button.innerText(), /邻港专递 · 1,259 km/)
      const line = await p.evaluate(
        ([src, dst]) => messages.scene.lines.find((l) => l.a === src && l.b === dst),
        [src, dst],
      )
      assert.match(line.code, /^C[0-9A-F]{4}$/)
      assert.deepEqual(line.span.slice(3, 6), [0, 0, 0])
      await shot('agents')
      await button.click()
      const order = p.locator('.post-order')
      await order.waitFor()
      assert.equal(await order.getAttribute('data-from'), String(src))
      assert.equal(await order.getAttribute('data-to'), String(dst))
      const form = await order.innerText()
      for (const word of ['轨道学宫', '月面精炼所', '1,259 km', '邻港专递'])
        assert(form.includes(word), word)
      await shot('contract')
      await click('[data-do=contract]')
      await wait((n) => messages.brief?.career.task?.ports?.to === n, dst)
      const task = await p.evaluate(() => messages.brief.career.task)
      assert.equal(task.pay, 1085)
      assert.equal(task.units, 12)
      assert.equal(task.cost, 625)
      assert.equal(await p.locator('[data-do=deliver]').count(), 0)
      await click('[data-do=mailSail]')
      await wait(() => messages.self.action === 'cross', null, 19000)
      await wait(() => document.querySelector('#world').dataset.orbitalPass === '256/20/37')
      await shot('flight')
      await wait(() => messages.self.docked && messages.scene.sector.orbit === 37, null, 35000)
      await open('tasks')
      await tab('active')
      await wait(() => document.querySelector('[data-do=deliver]'))
      assert.equal(await order.getAttribute('data-received'), 'true')
      await shot('sign')
      await click('[data-do=deliver]')
      await wait(() => !messages.self.freight && !messages.brief.career.task.event)
      const end = await p.evaluate(() => ({
        cash: messages.self.credits,
        couriers: messages.brief.career.history.couriers,
        route: messages.brief.career.travel,
      }))
      assert.deepEqual([end.cash, end.couriers], [29585, 1])
      assert.deepEqual(
        end.route.legs.map((q) => [q.from, q.to]),
        [[src, dst]],
      )
      assert.equal(end.route.ly, 0)
      assert.ok(Math.abs(end.route.au - au) < 1e-11)
      assert.deepEqual(errors, [])
      console.log(
        'PASS direct shuttle, sibling courier and exclusive delivery',
        line.code,
        end.cash,
        end.route.au,
      )
    } catch (err) {
      console.error(errors.slice(0, 3))
      await shot('fail')
      throw err
    }
  },
  { states: [{ Sector: id, Orbit: left, Docked: true }] },
)
