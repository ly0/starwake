// Follow an actual flight with the production service. The Go tests
// fly the full loop on each climate. Here the player can leave the helm,
// pause, reframe the canopy and take over while still under the span.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

const dir = await mkdtemp(join(tmpdir(), 'circuit-'))
const serverBinary = process.env.SW_SYSTEM_SERVER || join(dir, 'world')
try {
  if (!process.env.SW_SYSTEM_SERVER) execFileSync('go', ['build', '-o', serverBinary, './cmd/server'])
  const data = JSON.parse(execFileSync(serverBinary, ['-rehearsal', 'charter']))
  await game(
    async (pilot, errors) => {
      const { p, wait, hit, shortcut, pick, snapshot } = await charter(pilot, 0, 1512, 944)
      const flight = () => p.evaluate(() => messages.self.descent)
      const air = (k) => p.locator('#sw-landing [data-air="' + k + '"]').first()
      const key = (k) => p.keyboard.press(k)
      await p.evaluate(async () => {
        const T = await import('three')
        const previous = T.Scene.prototype.onBeforeRender
        T.Scene.prototype.onBeforeRender = function (...args) {
          if (!window.hasHardware && this.name !== 'background') {
            const deck = this.getObjectByName('Sandpiper instrument retainers')
            if (deck && deck.parent.visible) window.hasHardware = deck.geometry.index.count
          }
          return previous.apply(this, args)
        }
      })
      await shortcut('planet', 'p')
      await pick('chooseBody', data.stops[0].planet)
      await wait((n) => messages.workshop?.pages.planet?.planet === n, data.stops[0].planet)
      await hit('landTab', '军团产线')
      await hit('millVisit')
      await wait(
        () => document.querySelector('#sw-landing.da-ready [data-air=launch]:enabled'),
        null,
        48000,
      )
      await air('launch').click()
      await wait(() => messages.self?.descent?.phase === 'entry', null, 78000)
      assert(await air('circuit').isHidden())
      await wait(() => messages.self?.descent?.phase === 'air', null, 22000)
      const button = air('circuit')
      await button.waitFor({ state: 'visible' })
      assert.match(await button.innerText(), /绕港巡航/)
      await button.click()
      await wait(() => messages.self.descent.circuit === 1 && messages.self.descent.groundSpeed > 21)
      await key('0')
      await wait(() => document.querySelector('[data-air=pilot][aria-pressed=true]'))
      await key('8')
      await wait(() => messages.self.descent.circuit === -1 && messages.self.descent.groundSpeed === 0)
      await wait(() => document.querySelector('[data-air=circuit]').innerText.includes('继续巡航'))
      await wait(() => window.hasHardware > 30000)
      const before = (await flight()).at
      for (const [width, height] of [
        [390, 844],
        [680, 390],
        [1280, 720],
        [1512, 944],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(300)
        assert(
          await button.evaluate((b) => {
            const r = b.getBoundingClientRect()
            return (
              r.x > 0 &&
              r.y > 0 &&
              r.right < innerWidth &&
              r.bottom < innerHeight &&
              b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
          }),
          'resume accessible ' + width,
        )
        await snapshot('paused-' + width)
      }
      assert.deepEqual((await flight()).at, before)
      await button.click()
      await wait(() => messages.self.descent.circuit === 1)
      await key('u')
      await wait(() => messages.self.descent.distance > 1200, null, 31000)
      await snapshot('outbound')
      await wait(() => messages.self.descent.circuit === 2)
      assert((await flight()).skids > 40)
      await p.keyboard.down('a')
      await wait(() => !messages.self.descent.circuit && !messages.self.descent.auto)
      await p.keyboard.up('a')
      await key('x')
      await wait(() => messages.self.descent.groundSpeed < 2)
      await key('8')
      await p.waitForTimeout(1050)
      assert(!(await flight()).circuit)
      await key('v')
      await wait(() => messages.self.descent.phase === 'orbit', null, 31000)
      await key('u')
      await air('return').click()
      await wait(() => !messages.self.descent, null, 53000)
      assert.deepEqual(errors, [])
      console.log('PASS terminal departure, pause, controls, canopy and return')
    },
    { ...data, serverBinary },
  )
} finally {
  await rm(dir, { recursive: true, force: true })
}
