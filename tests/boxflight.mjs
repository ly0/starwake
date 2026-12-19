// Drag through the live view, never inject contacts, countdowns or commands.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const flat = process.argv.includes('--flat')
const scenario = flat ? 3 : 22
const field = await chartworld('operation-' + scenario)
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1580, 990, 0)
    const k = p.keyboard,
      m = p.mouse
    await wait(() => document.querySelector('#incident .op-pins .is-active'))
    if (!flat) await click('#incident [data-op-camera="field"]')
    await p.waitForTimeout(1430)
    const box = p.locator('#lock-box')
    const expected = flat ? 4 : 6
    const active = () =>
      p.evaluate(() => (messages.self.sensors?.tracks || []).map((n) => n?.id).filter(Boolean))
    const orders = () => p.evaluate(() => window.testOrders.map((d) => d.op))
    const selected = () => p.locator('#locks [data-contact].chosen').getAttribute('data-contact')
    const picture = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('#lock-box .proposed:not([hidden])')].map(
          (n) => n.dataset.bracket,
        ),
      )
    const scan = async (from, to, key = 'Control', drop = false) => {
      if (drop) await k.down('Shift')
      await k.down(key)
      await m.move(...from)
      await m.down()
      await m.move(...to, { steps: 6 })
      await box.waitFor()
    }
    const [a, b] = await p.evaluate(() => {
      const bounds = (key) => document.querySelector(key).getBoundingClientRect()
      const rail = document.querySelector('#incident[data-rail]')
      const corners = [
        [Math.ceil(bounds('#mission').right) + 16, 163],
        [
          Math.floor(bounds('#overview').left) - 12,
          Math.floor(bounds(rail ? '.vitals' : '#incident').top) - 20,
        ],
      ]
      if (
        !corners.every((pt) =>
          document.querySelector('#viewport').contains(document.elementFromPoint(...pt)),
        )
      )
        throw Error('selection endpoints must start in space')
      return corners
    })
    const finish = async (key = 'Control', drop = false) => {
      await k.up(key)
      if (drop) await k.up('Shift')
      await m.up()
      await box.waitFor({ state: 'hidden' })
    }
    await p.evaluate(() => {
      window.testOrders = []
      const orig = WebSocket.prototype.send
      WebSocket.prototype.send = function (body) {
        const { op, targets, target, ref, origin, value, item } = JSON.parse(body)
        if (
          [
            'lock',
            'unlock',
            'attack',
            'cycle',
            'cease',
            'move',
            'approach',
            'cruise',
            'orbit',
            'mine',
            'hold',
          ].includes(op)
        )
          window.testOrders.push({ op, targets, target, ref, origin, value, item })
        return orig.call(this, body)
      }
    })
    await scan(a, b)
    await k.press('Escape')
    await finish()
    assert.deepEqual(await orders(), [])
    await scan(b, a, 'Meta')
    await p.evaluate(() => window.dispatchEvent(new Event('blur')))
    await finish('Meta')
    assert.deepEqual(await orders(), [])
    await scan(a, b)
    const roles = await p.evaluate(() => messages.scene.rift.objective.marks.map((m) => m.id))
    const planned = await picture()
    assert.equal(planned.length, expected)
    assert(planned.every((id) => roles.includes(id)))
    assert((await p.locator('#rows [data-pending-lock=lock]').count()) > 0)
    assert((await p.locator('#incident [data-pending-lock=lock]').count()) > 0)
    // A new owner or HUD report in the middle of a gesture used to
    // remove the proposal until the next animation frame.
    const stable = await p.evaluate(async () => {
      const rail = document.querySelector('#incident')
      let patches = 0, missing = false
      const observer = new MutationObserver(() => {
        patches++
        if (!rail.querySelector('[data-pending-lock=lock]')) missing = true
      })
      observer.observe(rail, {childList:true,characterData:true,subtree:true,attributes:true})
      await new Promise(resolve=>setTimeout(resolve,680))
      observer.disconnect()
      return !missing && patches>0
    })
    assert(stable, 'rail preview lost while the button is still down')
    const starting = await p.locator('#incident .op-pins .is-active').getAttribute('data-op-target')
    assert.equal((await active()).length, 0)
    assert.deepEqual(await orders(), [])
    if (!flat) assert.equal(await p.locator('#world').getAttribute('data-encounter'), 'field')
    assert.deepEqual(
      await p.evaluate(() => {
        const result = []
        const badges = [
          ...document.querySelectorAll('#lock-box .proposed:not([hidden]) b:not([hidden])'),
        ]
        const labels = [...document.querySelectorAll('#markers .marker:not([hidden],[data-stow]) .tag')]
        for (const node of [...badges, document.querySelector('#lock-box output')]) {
          const a = node.getBoundingClientRect()
          if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
            result.push('offscreen')
          if (node.tagName === 'OUTPUT') {
            node.style.pointerEvents = 'auto'
            for (const x of [a.left + 7, a.right - 7]) {
              if (!node.contains(document.elementFromPoint(x, a.top + 10))) result.push('under control')
            }
            node.style.removeProperty('pointer-events')
          }
          if (node.tagName !== 'B') continue
          for (const el of [...labels, ...badges]) {
            if (el === node) continue
            const b = el.getBoundingClientRect()
            if (
              b.width &&
              b.height &&
              a.right > b.left &&
              b.right > a.left &&
              a.bottom > b.top &&
              b.bottom > a.top
            )
              result.push('collision')
          }
        }
        return result
      }),
      [],
    )
    await snapshot('acquire-' + scenario)
    await finish()
    await wait((n) => messages.self.sensors?.tracks?.filter((t) => t.id).length === n, expected)
    const command = await p.evaluate(() => window.testOrders[0])
    assert.equal(command.op, 'lock')
    assert(command.ref >= 0 && command.value > 0 && command.origin > 0 && !command.target)
    assert.deepEqual(new Set(command.targets), new Set(planned))
    assert.deepEqual(await active(), command.targets)
    await wait((n) => document.querySelectorAll('#locks [data-acquiring]').length === n, expected)
    await wait((id) => document.querySelector('#locks .chosen')?.dataset.contact === id, starting)
    assert.equal(await p.locator('[data-pending-lock]').count(), 0)
    await snapshot('scan-' + scenario)
    assert.deepEqual(await orders(), ['lock'])
    const tracks = await active()
    await k.press('Shift+1')
    assert.equal(await selected(), tracks[0])
    await k.press('Shift+[')
    assert.equal(await selected(), tracks.at(-1))
    await k.press('Shift+]')
    assert.equal(await selected(), tracks[0])
    await k.press('Shift+' + expected)
    assert.equal(await selected(), tracks.at(-1))
    await scan(b, a)
    assert.deepEqual(await picture(), [])
    await finish()
    assert.deepEqual(await orders(), ['lock'])
    // Reverse direction with a different modifier. Releasing the keys
    // before the pointer must not change the meaning of this gesture.
    await scan(b, a, 'Meta', true)
    assert.equal(await box.getAttribute('data-mode'), 'release')
    assert.equal((await picture()).length, expected)
    assert.equal(await p.locator('#locks [data-pending-lock=release]').count(), expected)
    await snapshot('release-' + scenario)
    await finish('Meta', true)
    await wait(() => !messages.self.sensors?.tracks?.some((t) => t.id))
    assert.equal(await p.locator('[data-pending-lock]').count(), 0)
    assert.deepEqual(await orders(), ['lock', 'unlock'])
    const victim = await p.evaluate(
      () => messages.scene.rift.objective.marks.find((m) => m.role === 'node').id,
    )
    const bracket = p.locator('.marker[data-entity="' + victim + '"]')
    await bracket.waitFor()
    const pt = await bracket.evaluate((n) => [n._bracketX, n._bracketY])
    await m.move(...pt)
    await k.down('Control')
    await m.down()
    await k.up('Control')
    await m.up()
    await wait((id) => messages.self.sensors?.tracks?.some((t) => t.id === id), victim)
    assert.deepEqual(await orders(), ['lock', 'unlock', 'lock'])
    assert.deepEqual(await active(), [victim])
    if (!flat) assert.equal(await p.locator('#world').getAttribute('data-encounter'), 'field')
    console.log(
      'PASS Chrome',
      scenario,
      'independent channels',
      expected,
      'modifier release, cancel, reverse, cycle, single',
    )
  },
  { ...field, gpu: !flat, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
