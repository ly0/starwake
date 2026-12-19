import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1580, 940, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#way-glass'),
      watch = p.locator('#skywatch')
    await key('Backslash')
    await wait(() => document.querySelector('#skywatch').dataset.key === 'b7')
    for (const [j, origin] of ['ship', 'beacon'].entries()) {
      if (j === 1) await click('[data-watch=origin]')
      await wait((o) => document.querySelector('#skywatch').dataset.origin === o, origin)
      for (const [i, kind] of [
        [34, 'gates'],
        [18, 'ports'],
      ]) {
        await key('Alt+n')
        await root.waitFor({ state: 'visible' })
        await click('[data-glass=' + kind + ']')
        await wait((i) => document.querySelector('#way-glass').dataset.way === String(i), i)
        await key('ArrowDown')
        await wait((i) => document.querySelector('#skywatch').dataset.key === 'w' + i, i)
        await wait(
          () =>
            !document.querySelector('.watch-mark').hidden &&
            document.querySelector('#way-glass').dataset.pin === 'sky',
        )
        await p.mouse.move(2, 2)
        await p.waitForTimeout(1460)
        const info = await p.evaluate(() => {
          const site = document.querySelector('.wg-site.wg-active')
          const t = (e) => {
            const m = new DOMMatrix(e.style.transform)
            return [m.m41, m.m42]
          }
          return {
            projected: t(site),
            optical: t(document.querySelector('.watch-mark')),
            label: site.title,
            cover: site.classList.contains('wg-hidden'),
            delta: !document.querySelector('.wg-delta').hidden,
            readout: document.querySelector('.wg-range').innerText,
          }
        })
        console.log(origin, i, info)
        const diff = Math.hypot(...info.projected.map((v, i) => v - info.optical[i]))
        assert(diff <= 0.02, 'apparent position in pixels ' + diff)
        assert.equal(info.cover, i === 18)
        assert.equal(info.delta, i === 18 && origin === 'ship')
        assert(info.readout.includes(i === 18 ? (j ? '179,311 km' : '179,316 km') : '11.55 AU'))
        await snapshot('optical-' + origin + '-' + i)
        await key('Escape')
        await watch.waitFor({ state: 'visible' })
        assert.equal(await watch.getAttribute('data-mode'), i === 18 ? 'veiled' : 'visible')
      }
    }
    await key('Backslash')
    assert.deepEqual(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
        !!messages.brief.career.travel,
      ]),
      [0, 0, 'idle', false],
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS ship and bookmark origin, visible gate, occulted moon port, true sky projection',
    )
  },
  { states: [{ Sector: 0 }] },
)
