import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const flat = process.argv.includes('--flat')
const world = await chartworld('operation-3')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(flat ? 1100 : 1600, flat ? 700 : 980, 0)
    const card = p.locator('#mission-contact')
    const guess = card.locator('.cc-pick')
    const cmd = (op) => p.locator('#commands [data-act="' + op + '"]')
    const menu = p.locator('#course-settings')
    const save = menu.locator('[data-route-key=save]')
    const fly = menu.locator('[data-route-key=fly]')
    const number = menu.locator('input[type=number]')
    const preset = (km) => menu.locator('[data-route-km="' + km + '"]')
    const k = p.keyboard
    const ops = () => p.evaluate(() => window.ccOrders)
    const ready = () => menu.waitFor()
    const hidden = () => menu.waitFor({ state: 'hidden' })
    const steer = (op, km) =>
      wait(([a, d]) => messages.self.action === a && messages.self.orbitKm === d, [op, km])
    p.setDefaultTimeout(6300)
    try {
      await guess.waitFor()
      const [one, two] = await p.evaluate(() => {
        window.ccOrders = []
        const native = WebSocket.prototype.send
        WebSocket.prototype.send = function (data) {
          const { op, target, value } = JSON.parse(data)
          if (
            [
              'attack',
              'cycle',
              'orbit',
              'approach',
              'hold',
              'move',
              'slip',
              'lock',
              'unlock',
              'cease',
            ].includes(op)
          )
            ccOrders.push([op, target, value || 0])
          return native.call(this, data)
        }
        return messages.scene.rift.objective.marks
          .filter((m) => m.role === 'node')
          .map((m) => m.id)
          .sort()
      })
      assert.equal(await guess.getAttribute('data-select'), one)
      assert.equal(await p.locator('#incident .op-pins .is-active').getAttribute('data-op-target'), one)
      assert(!(await p.locator('#commands').isVisible()))
      assert(!(await p.locator('#subject').isVisible()))
      await snapshot('suggest')
      await k.press('F1')
      await wait(() => document.querySelector('#modules .primed'))
      await guess.hover()
      await wait(
        () => document.querySelector('.cc-suggest[data-armed]') && document.querySelector('.gun-range'),
      )
      assert.deepEqual(await ops(), [])
      if (flat) {
        await guess.click()
        await wait((id) => messages.self.sensors?.runs?.[0] === id, one)
        assert.deepEqual(
          (await ops()).map((x) => x.slice(0, 2)),
          [['cycle', one]],
        )
        return
      }
      await card.locator('[data-lock-only]').click()
      await card.locator('[data-scan]').waitFor()
      assert.equal(await p.locator('#modules .primed').count(), 0)
      assert.deepEqual(await ops(), [['lock', one, 0]])
      assert(!(await p.evaluate(() => messages.self.sensors?.runs?.some(Boolean))))
      assert.equal(await cmd('opWatch').count(), 1)
      const orbit = cmd('orbit'),
        hold = cmd('hold')
      await orbit.click({ button: 'right' })
      await ready()
      await preset(12).click()
      assert((await menu.locator('.cc-prediction').innerText()).includes('m/s'))
      await snapshot('orbit')
      await save.click()
      await hidden()
      assert.equal(await p.evaluate(() => localStorage.swOrbit), '12')
      assert.deepEqual(await ops(), [['lock', one, 0]])
      await orbit.click()
      await steer('orbit', 12)
      await wait(() => document.querySelector('#commands [data-act=orbit][data-steering]'))
      await hold.focus()
      await k.press('ArrowDown')
      await ready()
      for (const n of ['', '0', '25', '3.5']) {
        await number.fill(n)
        assert((await fly.isDisabled()) && (await save.isDisabled()))
      }
      await number.fill('16')
      await wait(() => !document.querySelector('#course-settings [data-route-key=fly]').disabled)
      await snapshot('hold')
      await fly.click()
      await hidden()
      await steer('hold', 16)
      assert.equal(await p.evaluate(() => localStorage.swHold), undefined)
      await k.press('e')
      await steer('hold', 8)
      await k.press('w')
      await steer('orbit', 12)
      await wait(() => document.querySelector('#locks [data-locked]'), null, 16500)
      await card.locator('.cc-bands').waitFor()
      await snapshot('locked')
      await orbit.click({ button: 'right' })
      await ready()
      await preset(20).click()
      await k.press('Escape')
      await hidden()
      await hold.click({ button: 'right' })
      await ready()
      await click('#incident .op-pins [data-op-target="' + two + '"]:not(.op-cycle)')
      await hidden()
      assert.deepEqual(await ops(), [
        ['lock', one, 0],
        ['orbit', one, 12],
        ['hold', one, 16],
        ['hold', one, 8],
        ['orbit', one, 12],
      ])
      assert.equal(await p.evaluate(() => messages.self.target), one)
      assert.equal(await card.locator('.cc-move').count(), 0)
      assert.equal(await cmd('orbit').getAttribute('aria-pressed'), 'false')
      console.log(
        'PASS lock only after F1, scan, real defences, one-time and remembered ranges, cancel and retarget',
      )
    } catch (e) {
      await snapshot('contact-failed')
      console.log(await card.innerText(), await menu.innerText(), await ops())
      throw e
    } finally {
      assert.deepEqual(errors, [])
    }
  },
  { ...world, pilotNames: ['弦月'], serverBinary: process.env.SW_SYSTEM_SERVER, gpu: !flat },
)
