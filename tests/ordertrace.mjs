import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const reduced = process.argv.includes('--reduced')
const stacked = process.argv.includes('--stacked')
const grouped = process.argv.includes('--grouped')
const field = await chartworld('operation-3')
await game(
  async (pilot, errors) => {
    const { p, click, snapshot, wait } = await pilot(reduced ? 1120 : 1740, reduced ? 726 : 992, 0)
    const module = (slot) => p.locator('#modules .fc-cell[data-flight="' + slot + '"]')
    const icon = (id, slot) =>
      p.locator('#locks [data-contact="' + id + '"] [data-stop-group="' + slot + '"]')
    const row = (id) => p.locator('#rows .row[data-select="' + id + '"]')
    const key = p.keyboard
    const clear = () =>
      wait(() => !document.querySelector('#order-trace[data-lit],[data-coupled]'), null, 1200)
    const verify = async (slot, id, state, fromMeter) => {
      if (fromMeter)
        await wait(
          (slot) => document.querySelector('#rack-meter:not([hidden])')?.dataset.slot === String(slot),
          slot,
          2200,
        )
      await wait(
        ([n, id, state]) => {
          const trace = document.querySelector('#order-trace[data-lit]')
          const dst = document.querySelector('#locks [data-coupled]')
          const src = document.querySelector('#modules [data-coupled]')
          return (
            trace?.dataset.lit === state &&
            dst?.closest('[data-contact]').dataset.contact === id &&
            src?.dataset.flight === n &&
            dst.dataset.stopGroup === n
          )
        },
        [String(slot), id, state],
        2100,
      )
      const result = await p.evaluate(() => {
        const trace = document.getElementById('order-trace')
        const line = trace.querySelector('.trace-stroke')
        const length = line.getTotalLength()
        const linked = [
          document.querySelector('#modules [data-coupled]'),
          document.querySelector('#locks [data-coupled]'),
        ]
        const errors = []
        if (trace.nextElementSibling.id !== 'markers') errors.push('flying labels')
        if (document.querySelectorAll('[data-coupled]').length !== 2) errors.push('ambiguous group')
        if (getComputedStyle(trace).display === 'none' || !length) errors.push('hidden')
        for (const el of [trace, ...trace.children])
          if (getComputedStyle(el).pointerEvents !== 'none') errors.push('interception')
        const occupied = [
          ...document.querySelectorAll(
            '#banner,#overview,#rack-meter,#incident,#locks .sight-orders button,#modules .fc-cell',
          ),
        ]
          .map((e) => [e, e.getBoundingClientRect()])
          .filter(([, r]) => r.width && r.height)
        for (let d = 0; d <= length; d += 1) {
          const { x, y } = line.getPointAtLength(d)
          const hit = occupied.find(
            ([, r]) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
          )
          if (hit) {
            errors.push('crosses ' + (hit[0].id || hit[0].className))
            break
          }
        }
        for (const [i, e] of linked.entries()) {
          const r = e.getBoundingClientRect()
          const { x, y } = line.getPointAtLength(i ? length : 0)
          if (
            Math.hypot(Math.max(0, r.left - x, x - r.right), Math.max(0, r.top - y, y - r.bottom)) > 5.5
          )
            errors.push('missed endpoint')
          if (e.dataset.coupled !== trace.dataset.lit) errors.push('stale state')
        }
        return {
          errors,
          pulse: getComputedStyle(trace.querySelector('.trace-pulse')).animationName,
          dashed: getComputedStyle(line).strokeDasharray !== 'none',
        }
      })
      assert.deepEqual(result.errors, [])
      assert.equal(result.dashed, state === 'pending')
      assert.equal(result.pulse, state === 'active' && !reduced ? 'trace-order' : 'none')
    }
    try {
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
      if (!grouped) {
        await module(0).click({ button: 'right' })
        await click('.fc-menu [data-circuit="split"]')
        await wait(() => messages.brief.stats.equipment.group === 1)
      }
      const [one, two, medic] = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        const send = WebSocket.prototype.send
        window.traceLog = []
        WebSocket.prototype.send = function (body) {
          const { op, slot, target } = JSON.parse(body)
          if (
            ['cycle', 'attack', 'lock', 'cease', 'unlock', 'orbit', 'approach', 'hold', 'move'].includes(
              op,
            )
          )
            window.traceLog.push([op, slot || 0, target])
          return send.call(this, body)
        }
        return [
          ...marks.filter((m) => m.role === 'node').sort((a, b) => a.id.localeCompare(b.id)),
          marks.find((m) => m.role === 'medic'),
        ].map((x) => x.id)
      })
      await module(0).hover()
      await clear()
      await key.press('F1')
      await wait(() => document.querySelector('#modules .primed'))
      await row(one).click()
      await icon(one, 0).waitFor()
      await module(0).hover()
      await verify(0, one, 'pending', true)
      await snapshot('acquisition')
      if (stacked) {
        for (const n of [1, 2]) {
          await key.press('F' + (n + 1))
          await icon(one, n).waitFor()
        }
        for (const n of [2, 0, 1]) {
          await icon(one, n).hover()
          await verify(n, one, 'pending', false)
        }
        await snapshot('one-recipient')
        assert.deepEqual(
          await p.evaluate(() => window.traceLog),
          [1, 2, 3].map((n) => ['cycle', n, one]),
        )
        await icon(one, 1).click()
        await wait((id) => {
          const runs = messages.self.sensors?.runs
          return runs?.[0] === id && !runs[1] && runs[2] === id
        }, one)
        await clear()
        await icon(one, 2).hover()
        await verify(2, one, 'pending', false)
        assert.equal(await icon(one, 1).count(), 0)
        assert.deepEqual(errors, [])
        console.log('PASS three separate orders on one contact, stop middle only')
        return
      }
      if (grouped) {
        await icon(one, 0).hover()
        await verify(0, one, 'pending', false)
        await module(0).hover()
        await wait(() => document.querySelector('#locks [data-locked]'))
        await verify(0, one, 'active', true)
        await snapshot('grouped')
        await wait(() => !messages.self.sensors?.runs?.[0])
        await clear()
        assert.equal(await icon(one, 0).count(), 0)
        assert.deepEqual(await p.evaluate(() => window.traceLog), [['cycle', 1, one]])
        assert.deepEqual(errors, [])
        console.log('PASS grouped order, release automatically on destruction')
        return
      }
      await row(two).click({ modifiers: ['Control'] })
      await wait(() => messages.self.sensors.tracks.filter((t) => t.id).length === 2)
      await key.press('Shift+2')
      await wait((id) => document.querySelector('#locks [data-directed]')?.dataset.contact === id, two)
      await key.press('F2')
      await icon(two, 1).waitFor()
      await row(medic).click()
      await wait(() => document.querySelectorAll('#locks [data-locked]').length === 2, null, 20000)
      await module(0).hover()
      await verify(0, one, 'active', true)
      await p.waitForTimeout(420)
      await verify(0, one, 'active', true)
      await snapshot('assigned')
      await key.press('Escape')
      await clear()
      const other = two,
        slot = 1
      await icon(other, slot).hover()
      await verify(slot, other, 'active', false)
      await snapshot('reverse')
      await icon(other, slot).focus()
      await key.press('Tab')
      await key.press('Shift+Tab')
      await verify(slot, other, 'active', false)
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await clear()
      await module(2).hover()
      await clear()
      assert.deepEqual(await p.evaluate(() => window.traceLog), [
        ['cycle', 1, one],
        ['lock', 0, two],
        ['cycle', 2, two],
      ])
      await icon(one, 0).hover()
      await verify(0, one, 'active', false)
      await icon(one, 0).click()
      await wait(() => !messages.self.sensors?.runs?.[0])
      await clear()
      await wait((id) => messages.self.sensors?.runs?.[1] === id, two)
      await module(1).hover()
      await verify(1, two, 'active', true)
      await key.press('F2')
      await clear()
      assert.deepEqual(errors, [])
      console.log('PASS order trace, reverse, grouped=' + grouped + ', reduced=' + reduced)
    } catch (e) {
      await snapshot('trace-failed')
      console.error(
        await p.evaluate(() => [
          document.getElementById('order-trace')?.outerHTML.slice(0, 260),
          ...[...document.querySelectorAll('[data-linked]')].map((n) => n.className),
          window.traceLog,
        ]),
      )
      throw e
    }
  },
  { ...field, gpu: !reduced, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
