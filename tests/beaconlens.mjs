// Open the same optical address through the button and the ordinary
// telescope shortcut. Keep the camera origin and never send travel input.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { fieldAt, framing } from '../web/parallax.js'
import { localFix } from '../web/shipview.js'
import { gateKey } from '../web/galaxy.js'

await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1780, 1020, 0)
    p.on('pageerror', (e) => console.log(e.message))
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#way-glass'),
      scope = p.locator('#observatory')
    const base = fieldAt(0, 0)
    const point = async (i) =>
      wait((i) => document.querySelector('#way-glass:not([hidden])')?.dataset.way === String(i), i)
    const close = async (i) => {
      await key('Escape')
      await scope.waitFor({ state: 'hidden' })
      await point(i)
    }
    const settle = async (focus) => {
      await wait(
        (focus) =>
          document.querySelector(
            '#observatory[open]:not([data-focusing]) .ob-acquire:not([hidden])',
          )?.dataset.focus === focus,
        focus,
      )
      await p.mouse.move(5, 12)
      await p.waitForTimeout(340)
    }
    const visit = async (i, mode, title, action) => {
      await point(i)
      const label = await root.locator('.wg-range b').innerText()
      await action()
      await wait((i) => document.querySelector('#observatory[open]')?.dataset.object === 'w' + i, i)
      const field =
        mode === 'ship'
          ? await p
              .evaluate(() => {
                const me = messages.scene.entities.find((e) => e.id === messages.self.id),
                  port = messages.scene.entities.find((e) => e.kind === 'station')
                return [me.x - port.x, port.y - me.y, (me.z || 0) - (port.z || 0)]
              })
              .then(([x, y, z]) => localFix(base, x, y, z).eye)
          : base
      const q = field.byKey.get('w' + i)
      await settle(i === 35 ? 'close' : 'normal')
      const reading = await scope.evaluate((r) => {
        const el = (x) => r.querySelector(x)
        const { dataset } = el('.ob-acquire')
        return {
          ...r.dataset,
          label: el('.ob-id h3').textContent,
          status: el('.ob-status').textContent,
          angular: +dataset.angle,
          pixels: +dataset.pixels,
          stage: dataset.stage,
          scale: el('.ob-range').textContent,
        }
      })
      console.log(title, reading)
      assert.equal(reading.observer, mode)
      assert.equal(reading.label, label)
      assert.equal(reading.way, '0')
      assert.equal(reading.system, '0')
      await snapshot('beacon-' + title)
      if (i === 35) {
        assert.equal(reading.stage, 'model')
        assert(reading.pixels > 140)
      } else {
        const expected = framing(field, q)
        assert(
          Math.abs(1 - reading.angular / expected.cone) < 1e-6,
          'field of view ' + reading.angular + ' vs ' + expected.cone,
        )
        assert.equal(reading.status, q.shadow?.full ? '完全遮挡' : '视线通畅')
      }
      return reading
    }
    const lens = () => click('[data-glass=lens]')
    await key('Alt+n')
    await point(34)
    await click('[data-glass=center]')
    await p.waitForTimeout(1420)
    await p.mouse.move(25, 400)
    await snapshot('beacon-open')
    await visit(34, 'ship', 'outer', lens)
    await key('b')
    await settle('close')
    await wait(() => document.querySelector('.ob-acquire').dataset.stage === 'model')
    await snapshot('beacon-detail')
    await close(34)
    await click('[data-glass=ports]')
    const moon = await visit(18, 'ship', 'moon', () => key('/'))
    assert.equal(moon.label, '179,316 km')
    assert.equal(moon.status, '完全遮挡')
    await close(18)
    await click('#rows [data-hop="' + gateKey(0, 224) + '"]')
    await visit(35, 'ship', 'deep', lens)
    await key('b')
    await settle('normal')
    await close(35)
    await key('Escape')
    await key('Backslash')
    await click('[data-watch=origin]')
    await wait(() => document.querySelector('#skywatch').dataset.origin === 'beacon')
    await key('Alt+n')
    await point(35)
    await click('[data-glass=ports]')
    await point(18)
    await p.setViewportSize({ width: 390, height: 844 })
    await p.waitForTimeout(400)
    const fixed = await visit(18, 'beacon', 'mobile', lens)
    assert.equal(fixed.label, '179,311 km')
    await close(18)
    await key('Escape')
    await key('Backslash')
    await key('/')
    await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'b7')
    await key('Escape')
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
      'PASS matched aperture and origin at high orbit, deep space, occulted moon, mobile, standard shortcut restored',
    )
  },
  { states: [{ Sector: 0 }] },
)
