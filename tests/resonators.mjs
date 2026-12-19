import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { readFile } from 'node:fs/promises'
import { unpackCasting } from '../web/partsweep.js'
const flat = process.argv.includes('--flat') || !!process.env.SW_FLAT
for (const [i, d] of catalog.emitters.entries()) {
  const file = await readFile('web/media/resonance/' + i + '.bin')
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const rig = unpackCasting(buffer, 100 + i)
  assert.ok(rig.parts.length >= 4)
  for (const part of rig.parts) {
    assert.ok(part.indices >= 30)
    assert.ok(part.metal.every(Number.isFinite))
    assert.ok(part.paint.every(Number.isFinite))
  }
  new Uint8Array(buffer)[buffer.byteLength - 1] ^= 1
  assert.throws(() => unpackCasting(buffer, 100 + i))
  console.log(
    d.name,
    rig.parts.length,
    rig.parts.reduce((n, p) => n + p.indices / 3, 0),
    'triangles',
  )
}
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot, click, close, open, tab } = await pilot(1560, 924, 0)
    const press = (k) => p.keyboard.press(k)
    const mode = (name) => click('.res-bench [data-mode=' + name + ']')
    const receipt = async (order, cost) => {
      await wait(({ order, cost }) => messages.self.rack?.order === order && messages.self.credits === cost, {
        order,
        cost,
      })
    }
    const part = async (id) => {
      await click('[data-res="' + id + '"]')
      await wait((id) => document.querySelector('.res-canvas')?.dataset.resonator === String(id), id)
      if (!flat) await wait(() => document.querySelector('.res-canvas[data-mounted] canvas'))
      else await wait(() => document.querySelector('.res-canvas > img').naturalWidth > 0)
    }
    try {
      const cash = await p.evaluate(() => messages.self.credits)
      let total = cash,
        order = 0
      await open('ship')
      await tab('battery')
      await wait(() => document.querySelectorAll('.res-items button').length === 6)
      for (const id of [0, 3, 1, 4, 5, 2]) {
        await part(id)
        assert.equal(await p.locator('.res-desc h2').innerText(), catalog.emitters[id].name)
        if (id === 4 && !flat) {
          const r = await p.locator('.res-canvas canvas').boundingBox()
          await p.mouse.move(r.x + r.width * 0.46, r.y + r.height * 0.54)
          await p.mouse.down()
          await p.mouse.move(r.x + r.width * 0.71, r.y + r.height * 0.45, { steps: 7 })
          await p.mouse.up()
          await p.mouse.wheel(0, -65)
          await p.waitForTimeout(150)
          await p.mouse.dblclick(r.x + r.width * 0.66, r.y + r.height * 0.49)
        }
        if ([1, 4, 5].includes(id)) {
          await snapshot('core-' + id)
          await click('.res-split')
          await wait(() => document.querySelector('.res-canvas').dataset.explode === '1')
          if (flat)
            await wait(
              () =>
                document.querySelector('.res-canvas img')?.src.endsWith('-open.webp') &&
                document.querySelector('.res-canvas img').naturalWidth > 0,
            )
          if (!flat) await p.waitForTimeout(680)
          await snapshot('parts-' + id)
          await click('.res-split')
        }
        if (id === 0) continue
        const d = catalog.emitters[id]
        if (id === 3) {
          await mode('license')
          await click('#checkAction [data-do=no]')
          assert.equal(await p.evaluate(() => messages.self.credits), cash)
        }
        await mode('license')
        await click('#checkAction [data-do=yes]')
        total -= d.price
        await receipt(++order, total)
        const state = await p.evaluate(
          (id) => [
            messages.self.rack.head[0],
            messages.self.rack.loaded?.[0] || 0,
            messages.self.rack.stock?.[id] || 0,
          ],
          id,
        )
        assert.deepEqual(state, [id, d.magazine, d.magazine])
      }
      await mode('supply')
      await click('#checkAction [data-do=yes]')
      await receipt(++order, (total -= catalog.emitters[2].pack))
      await part(0)
      await mode('mount')
      await receipt(++order, total)
      assert.equal(await p.evaluate(() => messages.self.rack.stock[2]), 24)
      await part(2)
      await mode('mount')
      await receipt(++order, total)
      await p.locator('.res-band button').nth(1).click()
      await mode('tune')
      await receipt(++order, total)
      assert.deepEqual(
        await p.evaluate(() => [
          messages.self.rack.loaded[0],
          messages.self.rack.stock[2],
          messages.self.reach,
        ]),
        [8, 16, 19.2],
      )
      await close()
      await p.reload()
      await wait(() => messages.self?.rack && messages.brief && document.querySelector('#dossier button'))
      await receipt(order, total)
      await press('d')
      await wait(() => !messages.self.docked)
      await p.locator('#modules [data-act=attack]').click({ button: 'right' })
      await wait(() => document.querySelector('.res-canvas')?.dataset.resonator === '2')
      await p.locator('.res-band button').nth(2).click()
      await mode('tune')
      await wait(() => messages.self.rack.tuning?.[0] > 0)
      await receipt(++order, total)
      await wait(() => !messages.self.rack.tuning?.[0] && messages.self.reach === 36.9)
      assert.ok(await p.locator('.res-bench [data-mode=supply]').isDisabled())
      await close()
      await press('Shift+F1')
      await wait(() => document.querySelector('.res-bench'))
      if (flat) {
        for (const [width, height] of [
          [320, 638],
          [390, 844],
          [667, 375],
          [720, 640],
          [768, 1024],
          [928, 698],
          [1024, 768],
          [1280, 720],
          [1640, 912],
        ]) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(95)
          const issues = await p.evaluate(() => {
            const root = document.querySelector('#content')
            return [
              root,
              ...root.querySelectorAll(
                '.res-items button,.res-operations button,.res-mast button,.res-band button,.res-measure',
              ),
            ]
              .filter((b) => b.clientWidth && b.scrollWidth > b.clientWidth + 2)
              .map((b) => [b.className, b.innerText.slice(0, 24), b.scrollWidth, b.clientWidth])
          })
          assert.deepEqual(issues, [], width + ' wide, ' + JSON.stringify(issues))
          await snapshot('width-' + width)
        }
      }
      await p.locator('.res-docket button').last().click()
      await snapshot('rules')
      assert.deepEqual(errors, [])
      console.log(
        'PASS six original models, cancellation, licenses, mounting and stocks, recharge, saved order, tuning in flight',
        order,
        total,
      )
    } catch (e) {
      await snapshot('error')
      console.error(
        errors,
        await p.evaluate(() => [
          messages.self.rack,
          messages.self.reach,
          messages.self.credits,
          document.querySelector('.res-operations')?.innerText,
        ]),
      )
      throw e
    }
  },
  { gpu: !flat, states: [{ Docked: true, Credits: 100000 }] },
)
