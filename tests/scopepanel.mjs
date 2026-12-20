// Exercise the actual buttons and inspect the commands on the wire. Both
// rendering paths have the same sensor channels, even in a busy formation.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const flat = process.argv.includes('--flat')
const crew = process.argv.includes('--crew')
const touch = process.argv.includes('--touch')
const field = await chartworld(crew ? 'operation-22' : 'operation-3')
const orders = []
const prepare = (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target } = JSON.parse(payload)
      if (
        [
          'lock',
          'unlock',
          'move',
          'slip',
          'hold',
          'approach',
          'orbit',
          'stop',
          'attack',
          'cycle',
          'cease',
        ].includes(op)
      )
        orders.push([op, target])
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1540, 895, 0)
    const use = async (q) => (touch ? p.locator(q).tap() : p.locator(q).click())
    const list = (id) => '#ls-list [data-select="' + id + '"]'
    const pin = (id) => '#ls-targets [data-select="' + id + '"]'
    const read = () => p.locator('#radar').evaluate((n) => ({ ...n.dataset }))
    const aim = (id) => wait((id) => document.querySelector('#radar').dataset.contact === id, id, 2100)
    const visible = async (width, height) => {
      await p.setViewportSize({ width, height })
      if (width < 900 || height <= 672) {
        await wait(
          () =>
            !document.querySelector('#ls-panel').offsetWidth &&
            !document.querySelector('#ls-detail').offsetWidth,
        )
        return
      }
      await wait(() => document.querySelector('#ls-panel').offsetWidth > 100)
      await p.waitForTimeout(140)
      const geometry = await p.evaluate(() => {
        const box = (q) => document.querySelector(q).getBoundingClientRect()
        const rect = box('#radar')
        const hits = [...document.querySelectorAll('#ls-targets button')].map((n) => {
          const r = n.getBoundingClientRect()
          return n.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5))
        })
        return {
          clear: rect.top >= box('#overview').bottom - 1 && rect.bottom <= box('.network').top + 1,
          hits,
        }
      })
      assert(
        geometry.clear && geometry.hits.every(Boolean) && geometry.hits.length >= 4,
        JSON.stringify({ width, height, ...geometry }),
      )
    }
    await wait((n) => document.querySelectorAll('#ls-targets button').length >= n, crew ? 6 : 4)
    const [one, other] = await p.evaluate(() =>
      messages.scene.rift.objective.marks.filter((m) => m.role === 'node').map((m) => m.id),
    )
    const start = await read()
    assert.equal(start.rangeMode, 'auto')
    assert(+start.outside > 0 && +start.range < 25)
    await use('#ls-out')
    await wait(() => document.querySelector('#radar').dataset.outside === '0')
    const all = await read()
    assert.equal(all.rangeMode, 'all')
    assert(+all.range >= 60)
    await use('#ls-size')
    await wait(() => document.querySelectorAll('#ls-list button').length >= 6)
    assert.equal(
      await p.locator('#ls-list button').count(),
      await p.evaluate(
        () =>
          messages.scene.entities.filter(
            (e) => e.id !== messages.self.id && !e.docked && !e.remote && e.action !== 'cross',
          ).length,
      ),
    )
    await use('[data-span=auto]')
    await wait(() => document.querySelector('#radar').dataset.rangeMode === 'auto')
    await use(list(one))
    await aim(one)
    assert.equal(await p.locator(pin(one)).getAttribute('aria-pressed'), 'true')
    await p.keyboard.press('Escape')
    assert(await p.locator('#ls-detail').isHidden())
    await use('#tabs [data-filter=base]')
    await use(pin(other))
    await aim(other)
    assert(await p.locator('#tabs [data-filter=base].active').isVisible())
    if (!touch) {
      await p.locator(pin(one)).hover()
      await wait(
        (q) => document.querySelector('#incident [data-op-target="' + q + '"][data-linked]'),
        one,
        2200,
      )
      assert.equal((await read()).contact, other)
      await p.locator(pin(one)).click({ button: 'right' })
      assert.equal(await p.locator('#context').getAttribute('data-id'), one)
      assert.equal(await p.locator('#context').getAttribute('data-preserve'), 'true')
      await p.keyboard.press('Escape')
      await p.locator('#ls-size').focus()
      await p.keyboard.press('Enter')
      await p.locator(list(other)).focus()
      await p.keyboard.press('Enter')
      await aim(other)
      await p.keyboard.press('Escape')
      // A drag across two pins cannot become a scan of either contact.
      await p.keyboard.down('Control')
      await p.locator(pin(one)).hover()
      await p.mouse.down()
      const dest = await p.locator(pin(other)).boundingBox()
      await p.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 4 })
      await p.mouse.up()
      await p.keyboard.up('Control')
      await p.waitForTimeout(270)
      assert.deepEqual(orders, [])
      await p.locator('#radar').hover({ position: { x: 9, y: 33 } })
      await p.mouse.wheel(0, -90)
      await wait(() => document.querySelector('#radar').dataset.rangeMode === 'fixed')
      await use('#ls-mode')
      await wait(() => document.querySelector('#radar').dataset.rangeMode === 'auto')
    }
    assert.deepEqual(orders, [])
    await p.locator(pin(one)).click({ modifiers: ['Control'] })
    await wait((q) => document.querySelector(q)?.hasAttribute('data-scanning'), pin(one))
    await use('#ls-size')
    await wait((q) => document.querySelector(q)?.hasAttribute('data-scanning'), list(one))
    const slot = await p.locator(pin(one)).getAttribute('data-slot')
    assert.equal(slot, await p.locator(list(one)).getAttribute('data-slot'))
    assert.equal(slot, await p.locator(list(one) + ' b').innerText())
    await p.locator(list(other)).click({ modifiers: ['Meta'] })
    await wait((q) => document.querySelector(q)?.hasAttribute('data-scanning'), pin(other))
    assert.notEqual(slot, await p.locator(pin(other)).getAttribute('data-slot'))
    await snapshot('contacts')
    for (let i = 0; i < 6; i++) {
      await use('#ls-detail [data-span=in]')
      await p.waitForTimeout(75)
    }
    await wait(() => Number(document.querySelector('#radar').dataset.range) <= 2)
    await wait(() => document.querySelector('#ls-out[data-urgent]'))
    assert((await p.locator(pin(other)).count()) === 0)
    assert(await p.locator(list(other) + '[data-beyond]').isVisible())
    await snapshot('near')
    await use('#ls-out')
    await wait(() => document.querySelector('#radar').dataset.outside === '0')
    assert.equal(await p.locator(pin(one)).getAttribute('data-slot'), slot)
    await p.locator(list(one)).click({ modifiers: ['Control', 'Shift'] })
    await wait((q) => !document.querySelector(q)?.hasAttribute('data-slot'), pin(one))
    await use('[data-span=auto]')
    await wait(() => document.querySelector('#radar').dataset.rangeMode === 'auto')
    await use('#ls-size')
    await p.mouse.move(260, 600)
    for (const [w, h] of [
      [1920, 1080],
      [1440, 854],
      [1366, 722],
      [1152, 674],
      [1024, 722],
      [1024, 650],
      [815, 820],
      [1540, 895],
    ])
      await visible(w, h)
    await snapshot('scan')
    assert(await p.locator('#tabs [data-filter=base].active').isVisible())
    assert.deepEqual(orders, [
      ['lock', one],
      ['lock', other],
      ['unlock', one],
    ])
    assert.deepEqual(errors, [])
    console.log('PASS current identity, focus, scan and release, range, pressure, layouts', {
      crew,
      flat,
      touch,
    })
  },
  { ...field, pilotNames: ['冬雾'], serverBinary: process.env.SW_SYSTEM_SERVER, gpu: !flat, touch, prepare },
)
