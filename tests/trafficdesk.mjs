import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateWay } from '../web/galaxy.js'
const states = [
  {},
  { Sector: 554, Orbit: 20, X: -3.12, Y: 4.16 },
  { Sector: 3377, Orbit: 20, X: -3.12, Y: 4.16 },
  { Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 },
  { Sector: 0, Orbit: 18, X: -3, Y: 1 },
]
const checks = [
  [1, 1760, 978],
  [2, 1250, 788],
  [0, 1620, 948],
  [3, 1180, 800],
  [4, 390, 844],
  [1, 320, 654],
  [2, 768, 1024],
]
await game(
  async (pilot, errors) => {
    for (const [i, width, height] of checks) {
      const { p, wait, click, snapshot } = await pilot(width, height, i)
      const key = (q) => p.keyboard.press(q)
      const tap = (q) => click('#soundings [data-sound=' + q + ']')
      const visible = () => p.locator('#soundings[data-tracking=true]').isVisible()
      const read = (k) => p.locator('#soundings [data-read=' + k + ']').textContent()
      const shot = async (n) => {
        await p.mouse.move(5, 25)
        await p.waitForTimeout(380)
        await snapshot('ramp-' + width + '-' + n)
      }
      if (i === 1 || i === 2) {
        await key('Alt+g')
        await wait(() => document.querySelector('#gateWatch:not([hidden]) [data-gw-path]'))
        await shot('watch')
        await click('[data-gw-path]')
      } else {
        await key('Shift+t')
        await tap('track')
      }
      await wait(() => document.querySelector('#soundings[data-tracking=true]'))
      assert(await visible())
      const ship = await p.locator('#soundings').getAttribute('data-ship')
      const pitch = await read('angle')
      console.log(i, width, ship, pitch, await read('destination'), await read('distance'))
      if (i === 1) {
        assert.equal(ship, 'pcT0361')
        assert.equal(pitch, '−40.05°')
      }
      if (i === 2) {
        assert.equal(ship, 'pcT34AA')
        assert.equal(pitch, '+38.64°')
      }
      await shot('plan')
      await tap('side')
      await shot('side')
      await tap('up')
      await shot('top')
      await tap('orient')
      const blocked = await p.evaluate(() => {
        const root = document.querySelector('#soundings')
        const list = []
        for (const button of root.querySelectorAll('button')) {
          const r = button.getBoundingClientRect()
          if (!r.width) continue
          const p = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
          if (!button.contains(p)) list.push([button.dataset.sound, p?.id || p?.className])
        }
        if (root.scrollWidth > root.clientWidth + 2) list.push('width')
        return list
      })
      assert.deepEqual(blocked, [])
      if (i === 0) {
        await tap('next')
        assert.notEqual(await p.locator('#soundings').getAttribute('data-ship'), ship)
        await tap('previous')
        assert.equal(await p.locator('#soundings').getAttribute('data-ship'), ship)
      }
      await tap('desk')
      await wait(
        (code) => document.querySelector('.packet-desk')?.dataset.focused === code,
        ship.slice(2),
      )
      await click('[data-do=plotLiner]')
      await wait(() => !document.querySelector('dialog').open)
      assert.equal(await p.locator('#soundings').getAttribute('data-ship'), ship)
      await tap('local')
      assert.equal(await visible(), false)
      await tap('exit')
      assert.deepEqual(errors, [])
      await p.close()
    }
  },
  { states },
)
