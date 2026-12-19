import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const small = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const name = small ? 'narrow' : flat ? 'sprite' : 'helm'
const mark = 2 ** 25 + 34 * 8192 + 14
await game(
  async (pilot, errors) => {
    const { p, click, snapshot, wait, close, open } = await pilot(
      small ? 390 : 1760,
      small ? 844 : 990,
      0,
    )
    const key = (k) => p.keyboard.press(k)
    const still = async (q, delay = 380) => {
      await p.mouse.move(23, 193)
      await p.waitForTimeout(delay)
      console.log(
        q,
        await p
          .locator('#content')
          .innerText()
          .then((t) => t.slice(0, 85).replaceAll('\n', ' ')),
      )
      if (errors.length) throw new Error(errors[0])
      await snapshot('deep-' + name + '-' + q)
    }
    try {
      await wait((i) => messages.scene?.sector.orbit === i, mark, 3500)
      await still('start')
      await key('.')
      await still('map', 620)
      assert.match(await p.locator('.orbit-target').innerText(), /深空/)
      await click('[data-lens=linear]')
      await click('[data-lens=range]')
      await click('.sky-filter [data-changes*="gates"]')
      await click('.orbital-row[data-way="34"]')
      await still('range', 950)
      await click('[data-scale=near]')
      await still('local', 1100)
      await close()
      await key('m')
      await click('[data-nav=scope][data-id=detail]')
      await wait(() => document.querySelector('.route-sky')?.dataset.atlasSpan, null, 5500)
      const atlas = (op) => click('.atlas-navigation [data-solar="' + op + '"]')
      assert.equal(await p.locator('.route-sky').getAttribute('data-atlas-from'), String(mark))
      await atlas('pair')
      await still('leg', 990)
      await atlas('list')
      await click('[data-solar-choose="' + mark + '"]')
      await atlas('in')
      await still('aim', 1150)
      assert.equal(await p.locator('.route-sky').getAttribute('data-atlas-model'), '')
      await click('[data-nav=ships]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
      await still('ship', 900)
      const near = +(await p.locator('.route-sky').getAttribute('data-watch-range'))
      assert.ok(Math.abs(near - Math.hypot(0.4, 0.6)) < 0.005, near)
      await click('[data-watch-mode=leg]')
      await still('ship-path', 750)
      await click('[data-ship-action=back]')
      await close()
      await key('.')
      await click('.orbit-target [data-observe]')
      await still('optics', 850)
      assert.equal(await p.locator('#observatory .ob-origin select').inputValue(), String(mark))
      await key('Escape')
      await close()
      for (const [shortcut, id] of [
        [';', 'directory'],
        ['Shift+h', 'route'],
        ['Alt+m', 'voyages'],
        ['Alt+n', 'sights'],
        ['Shift+d', 'sweep'],
        ['Shift+F10', 'menu'],
        ['Alt+z', 'height'],
        ['t', 'overlay'],
      ]) {
        await key(shortcut)
        await still(id)
        if (id === 'menu') {
          assert.match(await p.locator('#sky-menu').innerText(), /9.93 AU/)
          await click('#sky-menu [data-sk-anchor="34"]')
          await click('#sky-menu [data-sky-op=reset]')
          await wait(() =>
            document.querySelector('#sky-menu [data-sk-row="34"]')?.innerText.includes('9.93 AU'),
          )
        }
        await key(shortcut === 't' ? 't' : 'Escape')
      }
      console.log('PASS helm')
    } catch (e) {
      console.log([...new Set(errors.map((x) => x.slice(0, 490)))].slice(0, 5))
      await snapshot('deep-' + name + '-fail')
      throw e
    }
  },
  { states: [{ Sector: 0, Orbit: mark, X: -0.4, Y: 0.6 }], gpu: !flat },
)
