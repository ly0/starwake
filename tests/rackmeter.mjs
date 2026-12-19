// Real PvE sensor reports, controls, keyboard focus and gear menus.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const world = await chartworld('operation-3')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click } = await pilot(1570, 930, 0)
    p.setDefaultTimeout(8000)
    const meter = p.locator('#rack-meter')
    const pin = (id) => p.locator('#incident .op-pins [data-op-target="' + id + '"]:not(.op-cycle)')
    const cell = (slot) => p.locator('#modules .fc-cell[data-flight="' + slot + '"]')
    const hide = () => meter.waitFor({ state: 'hidden' })
    const ready = (slot, id) =>
      wait(
        ([n, id]) => {
          const m = document.querySelector('#rack-meter:not([hidden])')
          return (
            m?.dataset.slot === String(n) &&
            m.querySelector('.rm-draw') &&
            (id
              ? m.querySelector('.rm-aim')?.dataset.subject === id && m.querySelector('.rm-note')
              : !m.querySelector('.rm-aim'))
          )
        },
        [slot, id],
      )
    const options = async (key) => {
      await click('#modules [data-gear=options]')
      await click('.fc-menu [data-circuit=' + key + ']')
    }
    const orders = () => p.evaluate(() => window.rackLog)
    const k = p.keyboard
    try {
      await wait(() => document.querySelector('#incident .op-pins .is-active'))
      const [one, two] = await p.evaluate(() => {
        window.rackLog = []
        const send = WebSocket.prototype.send
        WebSocket.prototype.send = function (body) {
          const { op, target, slot } = JSON.parse(body)
          if (
            [
              'attack',
              'cycle',
              'lock',
              'unlock',
              'approach',
              'orbit',
              'hold',
              'cease',
              'move',
              'cruise',
            ].includes(op)
          )
            rackLog.push([op, slot || 0, target])
          return send.call(this, body)
        }
        return messages.scene.rift.objective.marks
          .filter((m) => m.role === 'node')
          .map((m) => m.id)
          .sort()
      })
      assert(one && two)
      const row = p.locator('#modules .fc-array')
      const holes = p.locator('#modules .fc-hole:visible')
      assert.equal(await holes.count(), 0)
      await options('vacant')
      assert((await holes.count()) > 0)
      assert.equal(await p.evaluate(() => localStorage.swRackVacant), 'show')
      await options('vacantAuto')
      await wait(() => document.querySelector('#modules .fc-occupied'))
      assert.equal(await holes.count(), 0)
      assert.equal(await p.evaluate(() => localStorage.swRackVacant), undefined)
      assert.equal(await row.locator('[data-flight="1"].fc-cell').count(), 0)
      await cell(0).hover()
      await ready(0, null)
      assert.match(await meter.innerText(), /× 3/)
      assert.equal(await cell(0).getAttribute('aria-describedby'), 'rack-meter')
      assert.equal(await cell(0).getAttribute('title'), '')
      const shot = await meter.locator('.rm-draw dd').innerText()
      assert(+shot.split(' ')[0] > 0)
      await p.mouse.move(5, 50)
      await hide()
      assert(await cell(0).getAttribute('title'))
      // Tab to an actual button. A mere pointer focus must not pop it back up.
      await cell(0).focus()
      await k.press('Tab')
      await k.press('Shift+Tab')
      await ready(0, null)
      await k.press('Escape')
      await hide()
      assert.deepEqual(await orders(), [])
      await cell(0).click({ button: 'right' })
      await click('.fc-menu [data-circuit="split"]')
      await wait(() => messages.brief.stats.equipment.group === 1)
      await cell(1).hover()
      await ready(1, null)
      const solo = await meter.locator('.rm-draw dd').innerText()
      assert.equal(+solo.split(' ')[0] * 3, +shot.split(' ')[0])
      await p.evaluate(() => window.dispatchEvent(new Event('blur')))
      await hide()
      await k.press('F1')
      await wait(() => document.querySelector('#modules .primed'))
      await pin(one).click()
      await wait((id) => messages.self.sensors?.runs?.[0] === id, one)
      await pin(two).click({ modifiers: ['Control'] })
      await wait(() => messages.self.sensors.tracks.filter((t) => t.id).length === 2)
      await k.press('Shift+2')
      await wait((id) => document.querySelector('#locks [data-directed]')?.dataset.contact === id, two)
      await cell(0).hover()
      await ready(0, one)
      assert.match(await meter.innerText(), /指派/)
      await snapshot('assigned')
      await cell(1).hover()
      await ready(1, two)
      assert.match(await meter.innerText(), /火控/)
      await k.press('F2')
      await wait((id) => messages.self.sensors?.runs?.[1] === id, two)
      await ready(1, two)
      await wait(() => document.querySelector('#rack-meter .rm-aim')?.innerText.includes('指派'))
      await cell(0).hover()
      await ready(0, one)
      await wait(() => document.querySelector('#locks [data-locked]'), null, 20000)
      await snapshot('linked')
      await k.press('Escape')
      await hide()
      assert.deepEqual(await orders(), [
        ['cycle', 1, one],
        ['lock', 0, two],
        ['cycle', 2, two],
      ])
      assert.deepEqual(errors, [])
      console.log(
        'PASS hover, keyboard, blur, vacancies, linked cost, dual targets and exact command count',
      )
    } catch (e) {
      await snapshot('error-rack')
      console.log(await p.locator('#modules').innerText(), await meter.innerText(), await orders())
      throw e
    }
  },
  { ...world, pilotNames: ['临潮'], gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
