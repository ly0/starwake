// Each contact has its own identity across the overview, lock ribbon,
// action list and scene. Verify the result and the real socket separately.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const flat = process.argv.includes('--flat')
const field = await chartworld('operation-22')
const pins = '#incident .op-pins button:not(.op-cycle)'
const key = (name, id) => '[' + name + '="' + id + '"]'
const pin = (id) => pins + key('data-op-target', id)
const portrait = (id) => '#locks > ' + key('data-contact', id)
const marker = (id) => '#markers .marker' + key('data-entity', id)
const overview = (id) => '#rows .row' + key('data-select', id)
const assigned = '#modules .fc-cell[data-act=attack]'
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1680, 990, 0)
    const settle = (ms = 315) => p.waitForTimeout(ms)
    const none = () => wait(() => !document.querySelector('[data-linked]'), null, 2600)
    const hover = async (q) => {
      await p.locator(q).first().hover({ timeout: 4000 })
      await settle()
    }
    const orders = () => p.evaluate(() => window.lensOrders)
    const channels = () =>
      p.evaluate(() => messages.self.sensors.tracks.filter((t) => t.id).map((t) => t.id))
    async function check(id, lock = true) {
      const selectors = [pin(id), overview(id)]
      if (lock) selectors.push(portrait(id))
      if (!flat) selectors.push(marker(id))
      const bad = await p.evaluate(
        (selectors) => selectors.filter((q) => !document.querySelector(q + '[data-linked]')),
        selectors,
      )
      assert.deepEqual(bad, [])
      assert.equal(await p.locator('#locks > [data-linked]').count(), Number(lock))
      if (!flat) assert.equal(await p.locator('#markers .marker[data-linked]').count(), 1)
    }
    try {
      await wait((q) => document.querySelectorAll(q).length === 6, pins)
      const focus = await p.locator(pins + '.is-active').getAttribute('data-op-target')
      const ids = await p.locator(pins).evaluateAll((ns) => ns.map((n) => n.dataset.opTarget))
      const nodes = await p.evaluate(() =>
        messages.scene.rift.objective.marks.filter((m) => m.role === 'node').map((m) => m.id),
      )
      assert.equal(nodes.length, 3)
      assert(nodes.includes(focus))
      const target = nodes.find((id) => id !== focus)
      await p.evaluate(() => {
        window.lensOrders = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (data) {
          const { op } = JSON.parse(data)
          if (
            [
              'lock',
              'unlock',
              'attack',
              'cease',
              'cycle',
              'approach',
              'orbit',
              'hold',
              'move',
              'wave',
              'engage',
              'mine',
            ].includes(op)
          )
            lensOrders.push(op)
          return send.call(this, data)
        }
      })
      await hover('#mission-contact .cc-pick')
      await check(focus, false)
      await hover(pin(target))
      await check(target, false)
      assert.deepEqual(await orders(), [])
      await click(pin(focus))
      if (!flat) {
        await click('#incident [data-op-camera=field]')
        await wait(() => document.querySelector('#world').dataset.encounter === 'field')
      }
      for (const id of ids) await p.locator(pin(id)).click({ modifiers: ['Control'] })
      await wait(() => messages.self.sensors?.tracks?.filter((t) => t.id).length === 6)
      await settle(500)
      const locked = await channels()
      // The first deliberate lock now establishes the director. Merely
      // scanning the inspected row later must not move it. Set the actual
      // director before checking that six independent hover paths preserve it.
      const first = await p.evaluate(ids => ids.find(id =>
        messages.scene.rift.objective.marks.some(m => m.id === id && m.act === 'attack')),ids)
      assert.equal(await p.locator('#locks [data-directed]').getAttribute('data-contact'), first)
      await click(portrait(focus) + ' .subject')
      await wait(id => document.querySelector('#locks [data-directed]')?.dataset.contact === id, focus)
      assert.deepEqual(
        await orders(),
        ids.map(() => 'lock'),
      )
      await hover(pin(target))
      await snapshot('mission')
      await check(target)
      await hover(overview(focus))
      await check(focus)
      await snapshot('overview')
      await hover(portrait(target) + ' .subject')
      await check(target)
      await snapshot('portrait')
      // Cross at least three fresh owner and timer renders.
      await settle(780)
      await check(target)
      assert.equal(await p.locator('#locks .chosen').getAttribute('data-contact'), focus)
      assert.equal(await p.locator('#locks [data-directed]').getAttribute('data-contact'), focus)
      if (!flat) {
        await p.mouse.move(12, 12)
        await none()
        const label = p.locator(marker(target) + ' .tag')
        const before = await label.boundingBox()
        await p.mouse.move(before.x + 3, before.y + 4)
        await settle()
        await check(target)
        await hover(marker(target) + ' .symbol')
        await check(target)
        await snapshot('bracket')
      }
      await p.mouse.move(4, 2)
      await none()
      await p.keyboard.press('Tab')
      await p.locator(portrait(focus) + ' .subject').focus()
      await settle()
      await check(focus)
      await p.keyboard.press('Escape')
      await none()
      const source = await p
        .locator('#underfire button[data-select]')
        .evaluateAll((ns, ids) => ns.map((n) => n.dataset.select).find((id) => ids.includes(id)), ids)
      assert(source)
      await hover('#underfire button' + key('data-select', source))
      await check(source)
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await none()
      assert.deepEqual(
        await orders(),
        ids.map(() => 'lock'),
      )
      assert.deepEqual(await channels(), locked)
      await click('#incident .op-quick [data-op-action=attack]')
      await wait((id) => messages.self.sensors?.fire === id, focus)
      await click(portrait(target) + ' .subject')
      await wait((id) => document.querySelector('#locks .chosen')?.dataset.contact === id, target)
      const held = await orders()
      await click('#overview-add')
      await click('#overview-menu [data-window-op=open-pirate]')
      const aux = '.aux-rows .row' + key('data-select', focus)
      await hover(aux)
      await check(focus)
      assert.equal(await p.locator(aux + '[data-linked]').count(), 1)
      await snapshot('auxiliary')
      await click('.aux-overview [data-pane-action=close]')
      await none()
      await hover(assigned)
      await check(focus)
      await wait(id=>document.querySelector('#locks [data-coupled]')?.closest('[data-contact]').dataset.contact===id,focus,2200)
      await snapshot('group')
      assert.equal(await p.locator('#order-trace[data-lit]').count(),1)
      assert.equal(await p.locator(assigned + '[data-linked]').count(), 1)
      await hover(overview(target))
      await check(target)
      assert.equal(await p.locator(assigned + '[data-linked]').count(), 0)
      assert.equal(await p.locator('#order-trace[data-lit]').count(),0)
      assert.equal(await p.evaluate(() => messages.self.sensors?.fire), focus)
      assert.equal(await p.locator('#locks .chosen').getAttribute('data-contact'), target)
      assert.deepEqual(await orders(), held)
      assert.deepEqual(await channels(), locked)
      if (!flat) {
        await click('#incident [data-op-camera=duel]')
        await settle(1270)
        await wait(() => document.querySelector('#markers .bearing[data-channel-slot]:not([hidden])'))
        const edge = await p
          .locator('#markers .bearing[data-channel-slot]:not([hidden])')
          .first()
          .getAttribute('data-entity')
        await hover(portrait(edge) + ' .subject')
        await check(edge)
        await snapshot('edge')
        assert.deepEqual(await orders(), held)
      }
      // The main overview can legitimately be shorter than a fleet.
      // Resize with the native grip. The hint must never scroll the list.
      const grip = await p.locator('#overview > [data-resize=s]').boundingBox()
      const x = grip.x + grip.width / 2,
        y = grip.y + grip.height / 2
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x, Math.max(93, y - 630), { steps: 7 })
      await p.mouse.up()
      const scroll = (value) =>
        p.locator('#rows').evaluate((n, t) => {
          n.scrollTop = t
          return n.scrollTop
        }, value)
      const top = () => p.locator('#rows').evaluate((n) => n.scrollTop)
      for (const [where, arrow] of [
        [0, '↓'],
        [99999, '↑'],
      ]) {
        const offset = await scroll(where)
        const clipped = await p.locator('#rows').evaluate((list, ids) => {
          const box = list.getBoundingClientRect()
          return [...list.querySelectorAll('[data-select]')].find((n) => {
            if (!ids.includes(n.dataset.select)) return false
            const b = n.getBoundingClientRect()
            return b.top > box.bottom || b.bottom < box.top
          })?.dataset.select
        }, nodes)
        assert(clipped, 'expected a node outside resized overview')
        await hover(portrait(clipped) + ' .subject')
        await check(clipped)
        assert.equal(await top(), offset)
        const head = '#overview [data-find-side]'
        await wait((q) => document.querySelector(q), head, 1600)
        assert.equal(await p.locator(head).getAttribute('data-find-side'), arrow)
        const title = await p.locator('#overview [data-find-contact]').getAttribute('data-find-contact')
        const entityName = await p.locator(overview(clipped) + ' .name').textContent()
        assert(title.endsWith(entityName.split(' · ').at(-1)))
        await snapshot(where ? 'above' : 'below')
        // A jump past the entire row skips visibility thresholds.
        await scroll(where ? 0 : 99999)
        await settle(430)
        assert.equal(await p.locator(head).getAttribute('data-find-side'), where ? '↓' : '↑')
        await check(clipped)
        await p.locator(overview(clipped)).evaluate((n) => n.scrollIntoView({ block: 'center' }))
        await wait((q) => !document.querySelector(q), head, 1600)
        await p.mouse.move(2, 1)
        await none()
      }
      assert.deepEqual(await orders(), held)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        flat ? 'flat' : 'WebGL',
        'six locks, pointer, keyboard, incoming, assigned weapon, no substituted selection or extra orders',
      )
    } catch (e) {
      await snapshot('trouble')
      throw e
    }
  },
  { ...field, pilotNames: ['临潮'], gpu: !flat, serverBinary: process.env.SW_SYSTEM_SERVER },
)
