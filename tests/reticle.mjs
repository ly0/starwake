// The selection, the next group and an existing cycle can all be different.
// Observe private sensor reports independently of the DOM and the wire.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const flat = process.argv.includes('--flat')
const field = await chartworld('operation-3')
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(flat ? 1090 : 1728, flat ? 740 : 1012, 0)
    const key = p.keyboard
    const row = (id) => p.locator('#rows [data-select="' + id + '"]')
    const channel = (id) => p.locator('#locks [data-contact="' + id + '"]')
    const cell = (slot) => p.locator('#modules [data-flight="' + slot + '"]')
    const wire = () => p.evaluate(() => window.volleyLog)
    const live = (slot, id) =>
      wait(([slot, id]) => (messages.self.sensors?.runs?.[slot] || '') === id, [slot, id])
    async function check(id, number, inspected) {
      await wait(
        ([id, n, inspected]) => {
          const el = (s) => document.querySelector(s)
          const label = el('#locks [data-directed]')
          const rail = el('#incident [data-gun-focus]')
          const active = el('#rows .row[data-aimed]')
          return (
            label?.dataset.contact === id &&
            label.dataset.channelSlot === n &&
            label.querySelector('[aria-current=true]') &&
            rail?.dataset.gunFocus === id &&
            active?.dataset.select === id &&
            el('#rows .row.active')?.dataset.select === inspected &&
            el('#modules [data-flight="2"] .fc-aim')?.textContent === n &&
            el('#incident .op-channel[data-aimed]')?.closest('[data-op-target]')?.dataset.opTarget === id
          )
        },
        [id, String(number), inspected],
      )
      assert.equal(await p.locator('#locks [data-directed]').count(), 1)
      assert.equal(await p.locator('#rows [data-aimed]').count(), 1)
      if (!flat)
        await wait((id) => document.querySelector('#markers [data-aimed]')?.dataset.entity === id, id)
      assert.equal(await cell(2).locator('.fc-track').count(), 0)
      assert.match(await channel(id).locator('.subject').getAttribute('aria-label'), /火控目标/)
    }
    try {
      await wait(() => document.querySelector('#incident .op-pins button.is-active'))
      if (flat) await p.emulateMedia({ reducedMotion: 'reduce' })
      await cell(0).click({ button: 'right' })
      await click('.fc-menu [data-circuit="split"]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      const [one, two, medic] = await p.evaluate(() => {
        const marks = messages.scene.rift.objective.marks
        window.volleyLog = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (packet) {
          const { op, target, slot } = JSON.parse(packet)
          if (
            ['lock', 'unlock', 'cycle', 'attack', 'cease', 'approach', 'orbit', 'hold', 'move'].includes(
              op,
            )
          )
            window.volleyLog.push([op, target, slot || 0])
          return send.call(this, packet)
        }
        return [
          ...marks.filter((m) => m.role === 'node').sort((a, b) => a.id.localeCompare(b.id)),
          marks.find((m) => m.role === 'medic'),
        ].map((m) => m.id)
      })
      await row(two).click()
      await row(one).click({ modifiers: [flat ? 'Meta' : 'Control'] })
      await check(one, 1, two)
      // Lock the inspected contact without changing the next recipient.
      await row(two).click({ modifiers: ['Control'] })
      await channel(two).waitFor()
      await check(one, 1, two)
      await p.mouse.move(520, 350)
      await snapshot('two-scans')
      assert.deepEqual(await wire(), [
        ['lock', one, 0],
        ['lock', two, 0],
      ])
      assert.equal(
        await channel(one)
          .locator('.sight-firing')
          .evaluate((n) => getComputedStyle(n).animationName),
        flat ? 'none' : 'fire-solution',
      )
      await key.press('F1')
      await live(0, one)
      await check(one, 1, two)
      await channel(two).locator('.subject').click()
      await check(two, 2, two)
      await row(medic).click()
      await check(two, 2, medic)
      await p.mouse.move(530, 350)
      assert.equal(await cell(0).locator('.fc-track').textContent(), '1')
      assert.equal(await cell(0).locator('.fc-aim').count(), 0)
      await snapshot('three-contacts')
      await key.press('Shift+[')
      await check(one, 1, one)
      await row(medic).click()
      // Cycle from the director, not the non-channel inspection.
      await key.press('Shift+]')
      await check(two, 2, two)
      await cell(1).click()
      await live(1, two)
      await live(0, one)
      await row(medic).click()
      await check(two, 2, medic)
      await p.mouse.move(520, 350)
      await wait(() => document.querySelectorAll('#locks [data-locked]').length === 2)
      await snapshot('split-fire')
      await key.press('F1')
      await live(0, '')
      await live(1, two)
      await check(two, 2, medic)
      assert.deepEqual((await wire()).slice(2, 4), [
        ['cycle', one, 1],
        ['cycle', two, 2],
      ])
      assert.deepEqual(
        (await wire()).map((x) => x[0]),
        ['lock', 'lock', 'cycle', 'cycle', 'cease'],
      )
      await channel(two).locator('[data-unlock]').click()
      await channel(two).waitFor({ state: 'detached' })
      await live(1, '')
      await wait(
        () =>
          !document.querySelector(
            '#locks [data-directed],#modules .fc-aim,#rows [data-aimed],#incident [data-gun-focus]',
          ),
      )
      assert.equal(await channel(one).count(), 1)
      assert.deepEqual(errors, [])
      console.log('PASS server-confirmed first lock, inspect, cycle, two recipients, release', flat)
    } catch (e) {
      await snapshot('reticle-failed')
      console.error(
        await p.evaluate(() =>
          ['#incident', '#locks', '#modules', '#toasts'].map((x) =>
            document.querySelector(x)?.innerText.slice(0, 150),
          ),
        ),
        await wire(),
      )
      throw e
    }
  },
  { ...field, gpu: !flat, pilotNames: ['临潮'], serverBinary: process.env.SW_SYSTEM_SERVER },
)
