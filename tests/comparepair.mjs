import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import { cast } from '../web/fitmedia.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const touch = process.argv.includes('--touch')
const gpu = !process.argv.includes('--flat')
const original = pack(starter({ catalog }))
const state = { Docked: true, Career: { equipment: { order: 1, ships: [original] } } }
const sent = []
const prepare = (p) =>
  p.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      const { op } = JSON.parse(payload)
      if (
        [
          'parts',
          'partTrade',
          'equip',
          'fit',
          'outfit',
          'refit',
          'book',
          'study',
          'order',
          'training',
        ].includes(op)
      )
        sent.push(op)
    }),
  )

await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(touch ? 390 : 1620, touch ? 844 : 1000, 0)
    p.on('pageerror', (e) => console.log(String(e)))
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 300))
    })
    const hit = (q) => {
      const el = p.locator(q + ':visible').first()
      return touch ? el.tap() : el.click()
    }
    const use = (k, arg) =>
      hit(`.mc-panel [data-do=pmCompare][data-key="${k}"]` + (arg == null ? '' : `[data-option="${arg}"]`))
    const pair = p.locator('.mc-ports')
    async function verify(base, id) {
      await wait(
        ([left, right]) => {
          const pane = document.querySelector('.mc-ports')
          return pane && pane.dataset.pair === left + ',' + right
        },
        [cast(base).model, cast(id).model],
      )
      assert.deepEqual(
        await p.locator('.mc-identity').evaluateAll((list) => list.map((e) => Number(e.dataset.unit))),
        [base, id],
      )
      if (gpu) {
        await p.locator('.mc-ports[data-mounted] canvas').waitFor({ state: 'visible', timeout: 7000 })
        assert.equal(await p.locator('.mc-fallback').isVisible(), false)
        assert.equal(await p.locator('.mc-panel canvas').count(), 1)
      } else {
        await wait(() => {
          const previews = [...document.querySelectorAll('.mc-fallback img')]
          return previews.length === 2 && previews.every((n) => n.complete && n.naturalWidth)
        })
        assert.equal(await p.locator('.mc-fallback').isVisible(), true)
        assert.equal(await p.locator('.mc-panel canvas').count(), 0)
      }
      assert.deepEqual(errors, [])
    }
    // Measure the *composited* colours, even on systems which clear WebGL
    // after presenting. A canvas by itself does not prove both sides rendered.
    const sample = async () => {
      const image = (await pair.screenshot({ type: 'png' })).toString('base64')
      return p.evaluate(async (src) => {
        const img = new Image()
        img.src = 'data:image/png;base64,' + src
        await img.decode()
        const canvas = document.createElement('canvas')
        canvas.width = 220
        canvas.height = 92
        const c = canvas.getContext('2d')
        c.drawImage(img, 0, 0, 220, 92)
        return [0, 110].map((x) => {
          const pix = c.getImageData(x + 5, 5, 100, 74).data
          const channel = []
          for (let i = 0; i < pix.length; i += 4)
            channel.push(Math.round(0.3 * pix[i] + 0.5 * pix[i + 1] + 0.2 * pix[i + 2]))
          return channel
        })
      }, image)
    }
    const lit = (s) => s.map((v) => v.filter((x) => x > 98).length)
    const delta = (a, b) => a.map((v, k) => v.filter((x, i) => Math.abs(x - b[k][i]) > 18).length)
    const check = (label, fields, min) => {
      console.log(label, fields)
      assert.ok(
        fields.every((k) => k >= min),
        label + ' ' + fields,
      )
    }
    await p.keyboard.press('b')
    await hit('.paneTabs [data-tab=parts]')
    await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
    await hit('.pm-tabs [data-key=compare]')
    await hit('[data-do=pmCompare][data-key=open]')
    await use('pair')
    await verify(32, 77)
    await use('focus', 81)
    await use('pin')
    await use('focus', 80)
    await verify(81, 80)
    await p.waitForTimeout(360)
    await snapshot('twins')
    const together = await sample()
    check('assembled light', lit(together), 54)
    await use('unfold')
    await p.waitForTimeout(780)
    await verify(81, 80)
    await snapshot('apart')
    const apart = await sample()
    check('exploded light', lit(apart), 33)
    check('change on both sides', delta(together, apart), 143)
    if (gpu && !touch) {
      const box = await pair.boundingBox()
      const x = box.x + box.width * 0.24,
        y = box.y + box.height * 0.5
      await p.mouse.move(x, y)
      await p.mouse.down()
      await p.mouse.move(x + 128, y - 35, { steps: 8 })
      await p.mouse.up()
      await p.mouse.wheel(0, -146)
      await p.waitForTimeout(350)
      check('linked drag in both halves', delta(apart, await sample()), 290)
      await snapshot('turn')
      await use('home')
      await p.waitForTimeout(300)
      await snapshot('reset')
    }
    await use('next')
    await verify(81, 82)
    await use('prev')
    await verify(81, 80)
    await use('unfold')
    await use('pin')
    await verify(80, 81)
    await use('tab', 'supply')
    await snapshot('offers')
    await use('remove', 80)
    await verify(32, 81)
    await use('pair')
    await pair.waitFor({ state: 'detached' })
    if (gpu) await p.locator('.mc-art [data-mounted] canvas').waitFor()
    await use('fit')
    await wait(() => document.querySelector('.outfit.simulation'))
    const draft = starter({ catalog })
    draft.slots[8] = 81
    assert.equal(await p.locator('.outfit').getAttribute('data-code'), pack(draft))
    await hit('#window [data-do=back]')
    await use('pair')
    await verify(32, 81)
    await use('ready')
    await pair.waitFor({ state: 'detached' })
    assert.equal(await p.locator('.mc-panel [data-key=pair]').isDisabled(), true)
    assert.equal(await p.locator('.mc-panel tr.reference.chosen').getAttribute('data-part'), '32')
    await use('ready')
    await use('focus', 77)
    await use('pair')
    await verify(32, 77)
    assert.equal(await p.locator('.mc-panel [data-key=ready]').getAttribute('aria-pressed'), 'false')
    assert.deepEqual(
      await p.evaluate(() => {
        const e = messages.brief.career.equipment
        return [e.ships[0], e.order, messages.self.credits]
      }),
      [original, 1, 28500],
    )
    assert.deepEqual(sent, [])
    assert.deepEqual(errors, [])
    console.log('PASS linked casts, reference, variants, purchase target and return from the simulator', {
      gpu,
      touch,
    })
  },
  { states: [state], gpu, touch, prepare },
)
