// Run a real six-contact encounter. Switching a panel is a local operation:
// no acquisition, movement, group stop or target substitution on the wire.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const field = await chartworld('operation-22')
const layouts = [
  [1440, 900],
  [1920, 1030],
  [1366, 768],
  [1280, 720],
  [1100, 680],
  [1100, 679],
  [1099, 680],
  [1080, 700],
  [900, 626],
  [899, 703],
  [800, 450],
  [650, 425],
  [430, 932],
  [390, 844],
  [320, 614],
  [1580, 990],
]
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1580, 990, 0)
    const rail = (on) =>
      wait(
        (on) =>
          document.querySelectorAll('#incident').length === 1 &&
          !!document.querySelector('#mission[data-combat] #incident[data-rail]') === on &&
          (on || document.querySelector('#incident').parentElement === document.body),
        on,
      )
    const pins = '#incident .op-pins button:not(.op-cycle)'
    const orient = '#mission .op-dock'
    const select = () => p.locator(pins + '.is-active').getAttribute('data-op-target')
    const loaded = () =>
      wait(() => document.querySelectorAll('#incident .op-pins button:not(.op-cycle)').length === 6)
    const settle = async () => p.waitForTimeout(390)
    const assignments = () =>
      p.evaluate(() => messages.self.sensors.tracks.filter((t) => t.id).map((t) => t.id))
    const state = () =>
      p.evaluate(() => [
        localStorage.swOperationLayout,
        document.querySelector('#world').dataset.encounter,
      ])
    try {
      await loaded()
      await rail(true)
      await wait(
        () =>
          document.querySelector('#underfire:not([hidden]) button') &&
          document.querySelector('#incident .op-incoming'),
      )
      await settle()
      const safety = await p.locator('#mission .op-caution').textContent()
      assert.match(safety, /低安星系/)
      assert(!(await p.locator('#toasts').getByText(safety).count()))
      const sources = await p
        .locator('#underfire button')
        .evaluateAll((buttons) => buttons.map((b) => b.dataset.select))
      for (const id of sources) {
        const name = await p.evaluate((id) => messages.scene.entities.find((e) => e.id === id).name, id)
        assert.equal(
          await p
            .locator('#toasts')
            .getByText(name + ' 正在攻击你的舰船')
            .count(),
          0,
        )
      }
      await click('#radio [data-channel=log]')
      assert((await p.locator('#radio').textContent()).includes(safety))
      await click('#radio [data-channel=chat]')
      const focus = await select()
      await p.locator(pins + '[data-op-target="' + focus + '"]').click()
      await click('#incident [data-op-camera=field]')
      await wait(() => document.querySelector('#world').dataset.encounter === 'field')
      await click('#incident .op-quick [data-op-action=attack]')
      await wait((id) => messages.self.sensors?.fire === id, focus)
      for (const id of await p
        .locator(pins)
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.opTarget))) {
        if (id !== focus)
          await p.locator(pins + '[data-op-target="' + id + '"]').click({ modifiers: ['Control'] })
      }
      await wait(() => messages.self.sensors.tracks.filter((t) => t.id).length === 6)
      const locked = await assignments()
      await p.evaluate(() => {
        const send = WebSocket.prototype.send
        window.layoutOrders = []
        WebSocket.prototype.send = function (data) {
          const { op } = JSON.parse(data)
          if (
            ['lock', 'unlock', 'attack', 'cease', 'cycle', 'approach', 'hold', 'move', 'orbit'].includes(
              op,
            )
          )
            layoutOrders.push(op)
          return send.call(this, data)
        }
      })
      await settle()
      await snapshot('channels')
      await click(orient)
      await rail(false)
      assert.deepEqual(await state(), ['bottom', 'field'])
      assert.equal(await p.locator(pins).count(), 4)
      assert.equal(await select(), focus)
      await settle()
      await snapshot('lower')
      await click(orient)
      await rail(true)
      assert.deepEqual(await state(), ['side', 'field'])
      await click('[data-act=collapseMission]')
      await rail(false)
      assert.equal(await p.locator(orient).count(), 0)
      await click('[data-act=collapseMission]')
      await rail(true)
      assert.deepEqual(await assignments(), locked)
      const issues = []
      for (const [width, height] of layouts) {
        const wide = width >= 1100 && height >= 680
        await p.setViewportSize({ width, height })
        await rail(wide)
        await settle()
        const problem = await p.evaluate((wide) => {
          const bad = []
          const box = (x) => document.querySelector(x)?.getBoundingClientRect()
          const b = box('#incident'),
            chat = box('#radio'),
            incoming = box('#underfire')
          const rail = box('#mission')
          if (wide) {
            if (chat.top - rail.bottom < 6) bad.push('mission under chat')
            if (incoming.height && (incoming.y < rail.bottom || incoming.bottom > chat.top))
              bad.push('incoming overlap')
            if (b.top < rail.top || b.bottom > rail.bottom + 1) bad.push('clipped rail')
            const locks = box('#locks')
            if (locks.left < rail.right && locks.bottom > rail.top)
              bad.push(['locks over mission', locks.left, rail.right])
            for (const n of document.querySelectorAll(
              '#incident button:not(:disabled),#mission .op-dock',
            )) {
              const r = n.getBoundingClientRect()
              if (!r.width || !r.height) continue
              if (!n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
                bad.push(['covered', n.className])
            }
          }
          if (
            !b.height ||
            b.bottom > innerHeight + 1 ||
            b.left < -0.5 ||
            b.right > innerWidth + 1 ||
            b.top < 0
          )
            bad.push('off screen')
          return bad
        }, wide)
        console.log(width, height, JSON.stringify(problem))
        if (problem.length) {
          issues.push({ width, height, problem })
          await snapshot('rail-' + width + '-' + height)
        }
      }
      assert.deepEqual(issues, [])
      assert.deepEqual(await assignments(), locked)
      assert.equal(await select(), focus)
      assert.deepEqual(await state(), ['side', 'field'])
      assert(
        await p.evaluate((id) => messages.self.fire === id || messages.self.sensors.fire === id, focus),
      )
      assert.deepEqual(await p.evaluate(() => layoutOrders), [])
      assert.deepEqual(errors, [])
      console.log(
        'PASS six channels and group unchanged across ' +
          layouts.length +
          ' viewports, bottom, side, collapse',
      )
    } catch (e) {
      await snapshot('error')
      console.error(
        await p.evaluate(() => [
          document.querySelector('#incident')?.parentNode.id,
          document.querySelector('#mission')?.className,
          document.querySelector('#incident')?.innerText,
        ]),
      )
      throw e
    }
  },
  { ...field, pilotNames: ['临潮'], gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
