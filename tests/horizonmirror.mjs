import { game } from './harness.mjs'
import { fieldAt } from '../web/parallax.js'
import { fromObserver } from '../web/rayprobe.js'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    for (let i = 0; i < 2; i++) {
      const { p, wait, click, snapshot } = await pilot(1640, 986, i)
      const key = (k) => p.keyboard.press(k)
      const lens = p.locator('#lens-desk')
      const scope = p.locator('#observatory')
      const button = 'button[data-opt=horizon]'
      if (!i) {
        await key(',')
        await click('.finder-group [data-star="64"]')
        await click('[data-find=glass]')
        await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'r64')
        await key('b')
        await wait(() => document.querySelector('.ob-acquire').dataset.focus === 'close')
      } else {
        await key('.')
        await click('.orbit-target [data-sunview="64"][data-station="0"]')
        await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'sun')
      }
      const mode = await scope.getAttribute('data-object')
      await p.waitForTimeout(950)
      await snapshot('aperture-' + i)
      await click(button)
      await lens.waitFor()
      assert.match(await lens.locator('.bh-target span').innerText(), /镜中星位/)
      assert.equal(await lens.locator('.bh-target strong').innerText(), '烬海')
      if (i) {
        const { latitude } = fromObserver(64, fieldAt(64, 0).light.n)
        assert(
          Math.abs(parseFloat(await lens.locator('.bh-inc output').innerText()) - (latitude * 180) / Math.PI) <
            0.01,
        )
      }
      await key('h')
      await key('Escape')
      assert(await lens.isVisible())
      await key('Escape')
      await lens.waitFor({ state: 'hidden' })
      assert(await scope.isVisible())
      assert.equal(await scope.getAttribute('data-object'), mode)
      if (!i) assert.equal(await scope.locator('.ob-acquire').getAttribute('data-focus'), 'close')
      await click(button)
      await lens.waitFor()
      await click('#lens-desk [data-bh=reset]')
      assert.match(await lens.locator('.bh-target span').innerText(), /本舰星位/)
      await click('#lens-desk [data-bh=measure]')
      assert(!(await scope.isVisible()) && !(await lens.isVisible()))
      if (i) await wait(() => document.querySelector('#dialog[open]')?.dataset.tab === 'planner')
      else await wait(() => document.querySelector('.ps-office')?.dataset.star === '64')
      console.log('PASS', mode, 'mirror, return, retained zoom, plan')
      await p.close()
    }
  },
  {
    states: [
      { Sector: 0, Orbit: 0 },
      { Sector: 64, Orbit: 0 },
    ],
  },
)
