import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { leg } from '../web/astrometry.js'
import { stars } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { opticalSite } from '../web/angularsite.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const phone = process.argv.includes('--phone') || process.argv.includes('--small-gate')
const hidden = process.argv.includes('--hidden')
const dawn = process.argv.includes('--dawn') || process.argv.includes('--small-gate')
const id = dawn ? 0 : hidden ? stars.findIndex((s) => s.name === '药师') : 256
const [from, to] = dawn ? [0, 34] : hidden ? [0, 6] : stars[id].companion
const marker = fieldAt(id, from)
const expected = opticalSite(marker, marker.byKey.get('w' + to), catalog)
console.log(id, from, to, expected.km, expected.width, expected.height, expected.dark?.name)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(phone ? [393, 852, 0] : [1740, 990, 0]))
    const name = (phone ? 'phone-' : '') + (hidden ? 'hidden-' : dawn ? 'dawn-' : '')
    p.on('pageerror', (e) => console.error(e.stack))
    p.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text().slice(-1800))
    })
    const op = (k) => click('#way-glass [data-glass=' + k + ']')
    const shot = async (tag) => {
      await p.waitForTimeout(530)
      await snapshot('lens-' + name + tag)
    }
    const frame = async (v, way = to) => {
      await wait(
        ([v, way]) => {
          const root = document.querySelector('#way-glass:not([hidden])')
          return (
            root && !root.dataset.adjusting && +root.dataset.tele === v && +root.dataset.scaleWay === way
          )
        },
        [v, way],
      )
      const a = await p
        .locator('#way-glass')
        .evaluate((e) => [
          e.dataset.resolution,
          e.dataset.angular,
          e.dataset.focal,
          e.querySelector('output').textContent,
        ])
      console.log(v, ...a)
      return a
    }
    try {
      if (await p.locator('#overview.collapsed').count()) await click('[data-act=collapseList]')
      await click('#overview [data-act=wayGlass]')
      await wait(() => document.querySelector('#way-glass:not([hidden])')?.dataset.origin)
      if (!dawn) await op('ports')
      for (let i = 0; i < 10 && +(await p.locator('#way-glass').getAttribute('data-way')) !== to; i++)
        await op('next')
      assert.equal(+(await p.locator('#way-glass').getAttribute('data-way')), to)
      await op('tele')
      if (dawn) {
        await frame(-1)
        await click('#way-glass [data-power="32"]')
      }
      const base = await frame(32)
      if (hidden) assert.match(base[3], /遮挡/)
      if (dawn) assert.equal(base[3], '门体 <0.01 px')
      if (!dawn && !hidden) assert(+base[1] * base[2] > 50)
      await shot('reading')
      for (const z of [1, 8, 96]) {
        await click('#way-glass [data-power="' + z + '"]')
        const read = await frame(z)
        assert(Math.abs(read[2] / base[2] - z / 32) < 1e-6)
        assert(Math.abs(read[1] - base[1]) < 1e-9)
        await shot('power' + z)
      }
      if (dawn) {
        await click('#way-glass [data-power="-1"]')
        await frame(-1)
        await shot('pair')
        console.log('fit', await p.locator('#way-glass').getAttribute('data-host-view'))
      }
      if (!hidden && !dawn) {
        await op('gates')
        const nearest = stars[id].gates.toSorted((a, b) => leg(id, from, a).au - leg(id, from, b).au)[0]
        assert.equal(nearest, 36)
        await frame(96, nearest)
        await shot('gate')
      }
      await p.keyboard.press('Escape')
      await wait(
        () =>
          !document.querySelector('#way-glass').dataset.tele &&
          !document.querySelector('#way-glass').hidden,
      )
      await p.keyboard.press('Escape')
      await wait(() => document.querySelector('#way-glass').hidden)
      assert.equal(errors.length, 0)
      console.log('PASS exterior telephoto', id, from, to, phone)
    } catch (e) {
      console.log('errors', errors.slice(-4))
      await shot('fail')
      throw e
    }
  },
  { states: [{ Sector: id, Orbit: from, Docked: false }] },
)
