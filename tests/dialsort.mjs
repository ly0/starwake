// Rearrange real channels, including a hot weapon, then check every order
// against the wire. A cancelled gesture cannot select, shoot or unlock.
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { measureGroups } from './rosegrid.mjs'
import assert from 'node:assert/strict'

const flat = process.argv.includes('--flat'),
  crew = process.argv.includes('--crew')
const field = await chartworld('operation-3')
const partner = structuredClone(field.states[0])
partner.X += 2
const logs = new Map()
const prepare = (p) => {
  const events = []
  logs.set(p, events)
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      const { op, target, slot } = JSON.parse(payload)
      if (
        [
          'attack',
          'cycle',
          'cease',
          'activate',
          'lock',
          'unlock',
          'orbit',
          'approach',
          'hold',
          'follow',
          'slip',
        ].includes(op)
      )
        events.push([op, target, slot])
    }),
  )
}
await game(
  async (pilot, errors) => {
    const a = await pilot(flat ? 1260 : 1750, flat ? 788 : 1010, 0)
    const b = crew ? await pilot(1382, 876, 1) : null
    const { p, wait, click, snapshot } = a
    const key = p.keyboard,
      mouse = p.mouse,
      log = logs.get(p)
    const row = (id, u = p) => u.locator(`#rows .row[data-select="${id}"]`)
    const tile = (id) => p.locator(`#locks [data-contact="${id}"]`)
    const seat = (id) => tile(id).locator('.subject')
    const bar = p.locator('#locks')
    const handle = bar.locator('.sight-handle:visible')
    const list = () =>
      bar
        .locator('[data-contact]')
        .evaluateAll((ns) => ns.map((n) => [n.dataset.contact, Number(n.dataset.channelSlot)]))
    const assertOrder = async (numbers) => {
      const result = await list()
      assert.deepEqual(
        result.map(([_, slot]) => slot),
        numbers,
      )
      assert.equal(await handle.count(), 1)
      assert.equal(await p.locator('#dial-drop').count(), 0)
    }
    const point = async (id) => {
      const r = await seat(id).boundingBox()
      return [r.x + r.width * 0.5, r.y + r.height * 0.42]
    }
    const start = async (id, to) => {
      await mouse.move(...(await point(id)))
      await mouse.down()
      await mouse.move(...to, { steps: 5 })
    }
    const release = async () => {
      await mouse.up()
      await p.waitForTimeout(95)
    }
    const ready = () => p.locator('#dial-drop').waitFor({ timeout: 1700 })
    const drag = async (id, to) => {
      await start(id, to)
      await ready()
      await release()
    }
    const live = (id, slot) =>
      wait(([id, slot]) => (messages.self.sensors.runs?.[slot] || '') === id, [id, slot])
    const aimed = (id) =>
      wait((id) => document.querySelector('#locks [data-directed]')?.dataset.contact === id, id, 3400)
    const details = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('#locks [data-contact]')].map((n) => {
          const r = n.getBoundingClientRect()
          return [
            n.dataset.channelSlot,
            Math.round(r.x),
            Math.round(r.y),
            Math.round(r.width),
            Math.round(r.height),
          ]
        }),
      )
    try {
      await wait(() => document.querySelector('#incident .op-pins .is-active'))
      const [one, two, med] = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        return [
          ...marks
            .filter((m) => m.role === 'node')
            .map((m) => m.id)
            .sort(),
          marks.find((m) => m.role === 'medic').id,
        ]
      })
      await p.locator('#modules [data-flight="0"]').click({ button: 'right' })
      await click('.fc-menu [data-circuit=split]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      for (const id of [one, two, med]) {
        await row(id).click({ modifiers: ['Control'] })
        await tile(id).waitFor()
      }
      await aimed(one)
      await assertOrder([1, 2, 3])
      const original = await list()
      const stored = await p.evaluate(() => messages.self.sensors.tracks.map((t) => t?.id))
      if (crew) {
        await row(med, b.p).click()
        await b.click('#commands [data-act=attack]:enabled')
        await start(med, await point(one))
        await ready()
        await wait((id) => !messages.scene.entities.some((e) => e.id === id), med, 18000)
        await wait(() => !document.querySelector('#dial-drop'))
        await release()
        await assertOrder([1, 2])
        await aimed(one)
        assert.deepEqual(
          log.map((x) => x[0]),
          ['lock', 'lock', 'lock'],
        )
        assert.deepEqual(errors, [])
        console.log('PASS release after lost channel')
        return
      }
      await start(med, await point(one))
      await ready()
      await p.waitForTimeout(490)
      assert.equal(await p.locator('#helm-rose').isVisible(), false)
      await snapshot('move')
      await release()
      await assertOrder([3, 1, 2])
      await aimed(one)
      await key.press('Shift+]')
      await aimed(two)
      await key.press('Shift+]')
      await aimed(med)
      await key.press('Shift+1')
      await aimed(one)
      assert.deepEqual(await p.evaluate(() => messages.self.sensors.tracks.map((t) => t?.id)), stored)
      const before = await bar.boundingBox()
      await start(one, [before.x + before.width - 32, before.y + before.height + 42])
      await ready()
      await snapshot('new-row')
      await release()
      await assertOrder([3, 2, 1])
      assert.equal(await bar.getAttribute('data-split'), '')
      const stack = await details()
      console.log('two rows', stack)
      assert(stack[2][2] >= stack[0][2] + stack[0][4] + 8)
      assert(Math.abs(stack[2][1] - stack[0][1]) <= 1)
      await wait(() => document.querySelectorAll('#locks [data-locked]').length === 3)
      await aimed(one)
      assert.deepEqual(
        log.map((x) => x[0]),
        ['lock', 'lock', 'lock'],
      )
      await key.press('F1')
      await live(one, 0)
      await snapshot('two-rows')
      await start(two, await point(one))
      await ready()
      await key.press('Escape')
      await release()
      await assertOrder([3, 2, 1])
      await drag(two, [650, p.viewportSize().height - 18])
      await assertOrder([3, 2, 1])
      await drag(one, await point(med))
      await live(one, 0)
      assert.equal(await bar.getAttribute('data-split'), null)
      console.log('after rejoin', await details())
      assert.deepEqual(
        log.map((x) => x[0]),
        ['lock', 'lock', 'lock', 'cycle'],
      )
      await tile(one).locator('[data-stop-group="0"]').click()
      await live('', 0)
      assert.equal(log.at(-1)[0], 'cease')
      await handle.click({ button: 'right' })
      assert.equal(await bar.getAttribute('data-fixed'), '')
      const prior = await list()
      await start(one, await point(two))
      await release()
      assert.deepEqual(await list(), prior)
      assert.deepEqual(
        log.map((x) => x[0]),
        ['lock', 'lock', 'lock', 'cycle', 'cease'],
      )
      await handle.click({ button: 'right' })
      await handle.dblclick()
      await assertOrder([1, 2, 3])
      assert.deepEqual(await list(), original)
      await seat(one).focus()
      await key.press('Shift+ArrowLeft')
      await assertOrder([2, 1, 3])
      await key.press('Shift+ArrowDown')
      await assertOrder([2, 3, 1])
      assert.equal(await bar.getAttribute('data-split'), '')
      await key.press('Shift+ArrowUp')
      await assertOrder([1, 2, 3])
      await handle.focus()
      await key.press('Home')
      await assertOrder([1, 2, 3])
      await snapshot('home')
      await key.press('Shift+F10')
      await p.waitForTimeout(150)
      assert.equal(await bar.getAttribute('data-fixed'), '')
      assert.equal(await p.evaluate(() => localStorage.getItem('sw.sight-fixed.1')), '1')
      await key.press('Shift+F10')
      assert.equal(await bar.getAttribute('data-fixed'), null)
      // Opening the wheel first should leave the whole gesture to it.
      await mouse.move(...(await point(med)))
      await mouse.down()
      const wheel = p.locator('#helm-rose')
      await wheel.waitFor({ state: 'visible', timeout: 1800 })
      assert.equal(await wheel.getAttribute('data-target'), med)
      await mouse.move(...(await point(one)), { steps: 7 })
      assert.equal(await p.locator('#dial-drop').count(), 0)
      await key.press('Escape')
      await release()
      await assertOrder([1, 2, 3])
      // Shortening a window collapses the split, preserving order. Restoring
      // it must recover both rows without a second handle or a stuck drag.
      const size = p.viewportSize()
      await seat(one).focus()
      await key.press('Shift+ArrowDown')
      await start(two, await point(med))
      await ready()
      await p.setViewportSize({ ...size, height: 634 })
      await p.locator('#dial-drop').waitFor({ state: 'hidden', timeout: 1600 })
      await release()
      await assertOrder([2, 3, 1])
      assert.equal(new Set((await details()).map((r) => r[2])).size, 1)
      await p.setViewportSize(size)
      await assertOrder([2, 3, 1])
      assert.equal(new Set((await details()).map((r) => r[2])).size, 2)
      await handle.dblclick()
      await assertOrder([1, 2, 3])
      if (!flat) await measureGroups(p, true)
      assert.deepEqual(
        log.map((x) => x[0]),
        ['lock', 'lock', 'lock', 'cycle', 'cease'],
      )
      assert.deepEqual(errors, [])
      console.log(
        'PASS rearrange, split, drag cancellation, channel/fire identity, freeze, keys and reset',
        flat,
      )
    } catch (e) {
      console.log(
        'commands',
        log.map(([op, _, slot]) => [op, slot]),
        'layout',
        await details(),
        errors,
      )
      await snapshot('error')
      throw e
    }
  },
  {
    ...field,
    states: crew ? [...field.states, partner] : field.states,
    pilotNames: crew ? ['令舟', '寒江'] : ['令舟'],
    prepare,
    gpu: !flat,
    serverBinary: process.env.SW_SYSTEM_SERVER,
  },
)
