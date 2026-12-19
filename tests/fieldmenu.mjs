// Coordinate two real clients on a disposable encounter. A release on a
// newly enabled attack button must not issue a command on the observer.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const crew = process.argv.includes('--crew')
const hack = process.argv.includes('--hack')
const gpu = !process.argv.includes('--flat')
const plan = crew ? 3 : hack ? 14 : 22
const field = await chartworld('operation-' + plan)
// A parked starter hull is destroyed before the 60s window closes. Fly
// the analysis hull from sortie 22 on this grid, leaving all timers,
// incoming damage, participants, emitters and objectives intact.
if (hack) {
  const { X, Y, Z, Orbit, Sector } = field.states[0]
  const tank = (await chartworld('operation-22')).states[0]
  field.states[0] = { ...tank, X, Y, Z, Orbit, Sector }
}
const partner = structuredClone(field.states[0])
partner.X += 2.4
await game(
  async (pilot, errors) => {
    const a = await pilot(crew ? 1460 : 1760, crew ? 900 : 990, 0)
    const b = crew ? await pilot(1340, 880, 1) : null
    const { p, wait, snapshot } = a
    p.setDefaultTimeout(6500)
    const menu = p.locator('#context')
    const item = (op) => menu.locator('[data-context="' + op + '"]')
    const row = (id, player = p) => player.locator('#rows .row[data-select="' + id + '"]')
    const right = async (contact) => {
      await contact.click({ button: 'right' })
      await menu.locator('.fm-head').waitFor()
    }
    const record = () => p.evaluate(() => window.mainOrders)
    const selected = (id) =>
      wait((id) => document.querySelector('#rows .row.active')?.dataset.select === id, id)
    const live = () => p.evaluate(() => messages.scene.rift.objective)
    try {
      await wait(() => document.querySelector('#incident .op-who'))
      const marks = (await live()).marks
      const core = marks.find((m) => m.role === 'core').id
      const nodes = marks.filter((m) => m.role === (hack ? 'relay' : 'node')).map((m) => m.id)
      assert.equal(nodes.length, crew || hack ? 2 : 3)
      await p.evaluate(() => {
        window.mainOrders = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (data) {
          const { op, target } = JSON.parse(data)
          if (
            [
              'lock',
              'unlock',
              'attack',
              'cycle',
              'activate',
              'cease',
              'stop',
              'approach',
              'orbit',
              'hold',
            ].includes(op)
          )
            window.mainOrders.push([op, target || ''])
          return send.call(this, data)
        }
      })
      await right(row(core))
      assert(await item('attack').isDisabled())
      assert(await item('cycle').isDisabled())
      assert.doesNotMatch(await menu.innerText(), /可自由交战|不可损坏/)
      assert.equal(await item('fieldStep').count(), nodes.length)
      await snapshot('guard')
      if (!crew && !hack) {
        const [one, two] = nodes
        const pin = (id) =>
          p.locator('#incident .op-pins button:not(.op-cycle)[data-op-target="' + id + '"]')
        const lock = (id) => p.locator('#locks [data-contact="' + id + '"] .subject')
        const track = (id) => wait((id) => messages.self.sensors?.tracks?.some((t) => t.id === id), id)
        const gun = (id) => wait((id) => (messages.self.sensors?.fire || '') === id, id)
        const cancel = () => p.keyboard.press('Escape')
        const fit = async () => {
          const measure = await menu.evaluate((box) => {
            const rect = box.getBoundingClientRect()
            return [
              rect.x >= 0 && rect.y >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
              box.scrollWidth <= box.clientWidth,
              [
                ...box.querySelectorAll(
                  '.fm-pair span,.fm-subject b,button strong,.fm-head ~ button span',
                ),
              ]
                .filter((e) => e.scrollWidth > e.clientWidth + 1)
                .map((e) => e.textContent),
            ]
          })
          assert.deepEqual(measure, [true, true, []])
        }
        await fit()
        await p.keyboard.press('ArrowDown')
        await p.keyboard.press('ArrowRight')
        assert.equal(await menu.locator('button:focus').getAttribute('data-step'), two)
        await p.keyboard.press('Enter')
        assert.equal(await p.locator('#say input:focus').count(), 0)
        await selected(two)
        assert.deepEqual(await record(), [])
        await right(pin(core))
        await selected(core)
        assert.match(await p.locator('#mission-contact .cc-guard').innerText(), /剩余节点 3/)
        assert(await p.locator('#commands [data-act=attack]').isDisabled())
        await snapshot('nodes')
        await cancel()
        await p.keyboard.press('1')
        await p.keyboard.press('F1')
        await wait(() => document.body.hasAttribute('data-assigning'))
        await pin(core).click()
        await wait(() => !document.body.hasAttribute('data-assigning'))
        assert.match(await p.locator('.gun-pick').innerText(), /节点/)
        assert.deepEqual(await record(), [])
        await right(pin(core))
        await p.keyboard.press('Tab')
        for (let j = 0; j < nodes.length; j++) await p.keyboard.press('Tab')
        assert.equal(await menu.locator('button:focus').getAttribute('data-context'), 'lock')
        await p.keyboard.press('Space')
        await track(core)
        await right(lock(core))
        assert.match(await item('lock').innerText(), /(取消|解除)锁定/)
        await snapshot('scan')
        await wait(
          () => document.querySelector('#context .fm-scan')?.innerText.includes('已锁定'),
          null,
          18000,
        )
        assert.match(await item('lock').innerText(), /解除锁定/)
        assert(await item('attack').isDisabled())
        await fit()
        await snapshot('locked')
        await item('lock').click()
        await wait(() => !messages.self.sensors?.tracks?.some((t) => t.id))
        assert.deepEqual(await record(), [
          ['lock', core],
          ['unlock', core],
        ])
        if (gpu) {
          await a.click('#incident [data-op-camera=field]')
          await wait(() => document.querySelector('#world').dataset.encounter === 'field')
          await p.waitForTimeout(1140)
          await right(p.locator('#markers .marker[data-entity="' + one + '"] .symbol'))
          assert(await item('attack').isEnabled())
          await fit()
          await cancel()
        }
        // A selected-object attack (1) is distinct from a slot toggle (F1).
        await row(one).click()
        await p.keyboard.press('1')
        await gun(one)
        await right(row(core))
        await p.keyboard.press('1')
        await p.waitForTimeout(280)
        assert.equal((await record()).length, 3)
        await gun(one)
        await cancel()
        await row(two).click()
        await p.keyboard.press('1')
        await gun(two)
        await right(pin(two))
        assert.match(await item('attack').innerText(), /撤销攻击|主组停火/)
        await snapshot('retarget')
        await cancel()
        await row(core).click()
        await p.keyboard.press('F1')
        await gun('')
        assert.deepEqual(
          (await record()).map(([op]) => op),
          ['lock', 'unlock', 'attack', 'attack', 'cease'],
        )
        for (const [width, height] of [
          [1920, 1080],
          [1366, 768],
          [1152, 720],
          [1024, 676],
          [900, 600],
        ]) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(145)
          await right(row(core))
          await fit()
          await cancel()
        }
      }
      if (crew) {
        // The observer's menu stays open while both nodes are taken out.
        // No test orders or fake state updates bypass the game's input handlers.
        let count = nodes.length
        for (const id of nodes) {
          await row(id, b.p).click()
          await b.click('#commands [data-act=attack]:enabled')
          await b.wait(
            (id) =>
              messages.self.sensors?.fire === id ||
              !messages.scene.rift.objective.marks.some((m) => m.id === id),
            id,
          )
          if (count === 1) {
            await item('attack').hover({ force: true })
            await p.mouse.down()
          }
          await wait((id) => !messages.scene.rift.objective.marks.some((m) => m.id === id), id, 48000)
          count--
          await wait(
            (n) => document.querySelectorAll('#context [data-step]:enabled').length === n,
            count,
          )
          assert.equal(await item('attack').isDisabled(), count > 0)
          if (count) await snapshot('last')
        }
        await snapshot('exposed')
        assert.equal(await item('cycle').isDisabled(), false)
        assert.match(await menu.innerText(), /防护已解除/)
        await p.mouse.up()
        await p.waitForTimeout(400)
        assert.deepEqual(await record(), [])
        assert(!(await p.evaluate(() => messages.self.sensors?.fire)))
        await p.keyboard.press('Escape')
        await right(row(core))
        await item('attack').click()
        await wait((id) => messages.self.sensors?.fire === id, core)
        await right(row(core))
        await item('attack').click()
        await wait(() => !messages.self.sensors?.fire)
        assert.equal((await record()).filter(([op, id]) => op === 'attack' && id === core).length, 1)
        assert.equal((await record()).filter(([op]) => op === 'cease').length, 1)
      }
      if (hack) {
        assert.match(await menu.innerText(), /匹配.*频段/)
        await item('fieldStep').first().click()
        await selected(nodes[0])
        assert.deepEqual(await record(), [])
        await p.keyboard.press('Shift+y')
        await wait(
          () =>
            document.querySelector('.op-local') &&
            messages.operations?.local?.id === messages.scene.rift?.objective?.id,
        )
        let count = 0
        for (const id of nodes) {
          const action = (op) => '.op-local [data-op-action="' + op + '"][data-op-target="' + id + '"]'
          await a.click(action('lock'))
          await wait(
            (id) => messages.self?.sensors?.tracks?.some((t) => t.id === id && !t.left && !t.waiting),
            id,
            19000,
          )
          for (let j = 0; j < 3; j++) {
            const post = (await live()).marks.find((m) => m.id === id)
            const match =
              action('decode') +
              '[data-op-lane="' +
              post.key +
              '"][data-op-pulse="' +
              post.pulse +
              '"]:enabled'
            await wait((sel) => document.querySelector(sel), match)
            await a.click(match)
            await wait((n) => messages.scene.rift.objective.count === n, ++count)
          }
        }
        await p.keyboard.press('Escape')
        await wait(() => !document.querySelector('.op-local'))
        await right(row(core))
        assert.match(await menu.innerText(), /防护解除 · 剩余/)
        assert.equal(await item('attack').isEnabled(), true)
        assert.equal(await menu.locator('[data-step]:enabled').count(), 0)
        await snapshot('window')
        const before = await record()
        await wait(
          () => messages.scene.rift.objective.window < 4 && messages.scene.rift.objective.window > 0,
          null,
          96000,
        )
        await item('attack').hover()
        await p.mouse.down()
        await wait(() => document.querySelector('#context [data-context=attack]:disabled'))
        await p.mouse.up()
        assert(await item('cycle').isDisabled())
        assert.equal(await menu.locator('[data-step]:enabled').count(), 2)
        assert.match(await menu.innerText(), /匹配.*频段/)
        await snapshot('restored')
        assert.deepEqual(await record(), before)
      }
      assert.deepEqual(errors, [])
      console.log('PASS live order sheet', { plan, gpu })
    } catch (e) {
      await snapshot('failed')
      console.error(
        await p.evaluate(() => [
          document.querySelector('#context')?.innerText,
          document.querySelector('#incident')?.innerText,
          document.querySelector('#toasts')?.innerText,
          window.mainOrders,
        ]),
      )
      throw e
    }
  },
  {
    ...field,
    states: crew ? [...field.states, partner] : field.states,
    pilotNames: crew ? ['临潮', '折光'] : ['临潮'],
    gpu,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
