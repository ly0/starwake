// A real mission, real outfitting and real private sensor reports. Track
// only the order name, mount number and mission contact; never copy a token.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const flat = process.argv.includes('--flat')
const field = await chartworld('operation-3')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(flat ? 1090 : 1550, flat ? 740 : 954, 0)
    const k = p.keyboard
    const plan = (id) => p.locator('#incident .op-pins [data-op-target="' + id + '"]:not(.op-cycle)')
    const overview = (id) => p.locator('#rows [data-select="' + id + '"]')
    const lock = (id) => p.locator('#locks [data-contact="' + id + '"]')
    const pending = () => p.locator('#modules .primed').count()
    const log = () => p.evaluate(() => window.gunsLog)
    const gun = (slot, id) =>
      wait(([i, e]) => (messages.self.sensors?.runs?.[i] || '') === e, [slot, id])
    const directed = async (id) =>
      wait(
        (id) =>
          document.querySelector('#locks [data-directed]')?.dataset.contact === id &&
          document.querySelector('#incident [data-gun-focus]')?.dataset.gunFocus === id,
        id,
      )
    p.setDefaultTimeout(7000)
    try {
      await wait(() => document.querySelector('#incident .op-pins .is-active'))
      const marks = await p.evaluate(() => {
        window.gunsLog = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (body) {
          const { op, target, slot } = JSON.parse(body)
          if (
            [
              'move',
              'cruise',
              'approach',
              'orbit',
              'cycle',
              'attack',
              'lock',
              'unlock',
              'cease',
              'hold',
              'mine',
            ].includes(op)
          )
            window.gunsLog.push([op, slot || 0, target])
          return send.call(this, body)
        }
        return messages.scene.rift.objective.marks.map((m) => ({
          ...m,
          kind: messages.scene.entities.find((e) => e.id === m.id)?.kind,
        }))
      })
      console.log(marks.map((t) => [t.role, t.act, t.kind]))
      const [one, two] = marks
        .filter((t) => t.role === 'node')
        .map((t) => t.id)
        .sort()
      const core = marks.find((t) => t.role === 'core').id
      const escort = marks.find((t) => t.role === 'medic').id
      assert(one && two && core && escort)
      const aim = async (f = 'F1') => {
        await k.press(f)
        await wait(
          () =>
            document.querySelector('body[data-assigning] #incident .gun-pick') &&
            document.querySelector('#modules .primed'),
        )
      }
      await aim()
      assert.equal(await pending(), 1)
      await plan(one).hover()
      await wait(() => document.querySelector('.gun-range')?.innerText.includes('射程'))
      assert.deepEqual(await log(), [])
      await snapshot('standby')
      await k.press('F2')
      assert.equal(await pending(), 0)
      await aim()
      await k.press('Escape')
      assert.equal(await pending(), 0)
      await aim()
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      assert.equal(await pending(), 0)
      await click('#modules [data-flight="0"]')
      assert.equal(await pending(), 1)
      await click('#incident [data-gun-cancel]')
      assert.equal(await pending(), 0)
      // "View" in the rail is a camera control even with F1 armed.
      // Only the actual portrait/row may submit a designation.
      if (!flat) {
        const view = p.locator('#incident[data-rail] .op-who[data-op-action=view]')
        await aim()
        await view.hover()
        assert.equal(await p.locator('#incident .gun-range').count(), 0)
        await view.click()
        assert.equal(await pending(), 0)
        assert.deepEqual(await log(), [])
      }
      await aim()
      await plan(core).click()
      assert.equal(await pending(), 0)
      assert.match(await p.locator('.gun-pick').innerText(), /先摧毁供电节点/)
      assert.deepEqual(await log(), [])
      // Ctrl never means "shoot", even if the weapons were prepared first.
      await aim()
      await plan(escort).click({ modifiers: ['Control'] })
      await lock(escort).waitFor()
      assert.equal(await pending(), 0)
      await lock(escort).locator('[data-unlock]').click()
      await lock(escort).waitFor({ state: 'detached' })
      assert.deepEqual(
        (await log()).map((a) => a[0]),
        ['lock', 'unlock'],
      )
      await p.locator('#modules [data-flight="0"]').click({ button: 'right' })
      await click('.fc-menu [data-circuit="split"]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      await wait(() => !document.querySelector('#toasts > div'))
      await aim()
      await aim('F2')
      assert.equal(await pending(), 2)
      await k.press('F2')
      assert.equal(await pending(), 1)
      await snapshot('split')
      await plan(one).dblclick()
      await gun(0, one)
      await directed(one)
      assert.equal(await pending(), 0)
      assert.deepEqual((await log()).slice(2), [['cycle', 1, one]])
      await overview(two).click()
      await wait((id) => document.querySelector('#incident .op-who')?.dataset.opTarget === id, two)
      await directed(one)
      assert.equal(await lock(one).locator('.chosen').count(), 0)
      await snapshot('inspect')
      await k.press('F2')
      await gun(1, one)
      assert.deepEqual((await log()).slice(3), [['cycle', 2, one]])
      await p.locator('[data-gun-focus]').click()
      await wait((id) => document.querySelector('#locks .chosen')?.dataset.contact === id, one)
      await plan(two).click({ modifiers: ['Control'] })
      await lock(two).waitFor()
      await directed(one)
      await lock(two).locator('.subject').click()
      await directed(two)
      await gun(1, one)
      await k.press('F2')
      await gun(1, '')
      await k.press('F2')
      await gun(1, two)
      await gun(0, one)
      await snapshot('dual')
      await lock(two).locator('[data-unlock]').click()
      await gun(1, '')
      await lock(two).waitFor({ state: 'detached' })
      assert.equal(await p.locator('#locks [data-directed]').count(), 0)
      await aim('F2')
      await overview(escort).click()
      await gun(1, escort)
      await directed(escort)
      assert.equal(await pending(), 0)
      const result = await log()
      assert.deepEqual(
        result.map((x) => x[0]),
        ['lock', 'unlock', 'cycle', 'cycle', 'lock', 'cease', 'cycle', 'unlock', 'cycle'],
      )
      assert.deepEqual(result.at(-1), ['cycle', 2, escort])
      assert.deepEqual(errors, [])
      console.log(
        'PASS prepare, cancel, group identity, protected core, inspect, retarget, stop, channel reuse',
        flat,
      )
    } catch (e) {
      await snapshot('failed')
      console.error(
        await p.evaluate(() => [
          (document.querySelector('#incident')?.innerText || '').slice(0, 210),
          document.querySelector('#toasts')?.innerText,
          window.gunsLog,
          document.querySelector('#modules')?.innerText?.slice(0, 100),
        ]),
      )
      throw e
    }
  },
  { ...field, gpu: !flat, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
