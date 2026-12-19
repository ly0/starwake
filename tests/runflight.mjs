// Fresh pilot, real public navigation, no edits to a profile or the server.
// Compare the unrounded authoritative book with both the stellar and gate routes.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { reviewState } from '../web/wayledger.js'
import { KM_LY } from '../web/galaxy.js'
const small = process.argv.includes('--tap'),
  flat = process.argv.includes('--flat')
await game(
  async (pilot, errors) => {
    const { p, wait, click, action, close, snapshot } = await pilot(
      ...(small ? [390, 844] : [1790, 1000]),
    )
    p.on('pageerror', (e) => console.error(e.stack))
    const op = async (k) =>
      small
        ? p
            .locator('[data-do=' + k + ']')
            .first()
            .tap()
        : action(k)
    const shot = async (k) => {
      await p.mouse.move(3, 5)
      await p.waitForTimeout(360)
      await snapshot('chronicle-' + (small ? 's-' : '') + k)
    }
    const status = () =>
      p.evaluate(() => {
        const m = messages.self,
          z = messages.scene.sector,
          b = messages.brief.career.travel
        return [
          z.id,
          z.orbit || 0,
          m.action,
          m.docked,
          b?.folds || 0,
          b?.jumps || 0,
          document.querySelector('#itinerary')?.innerText,
        ]
      })
    const log = () => p.evaluate(() => messages.brief.career.travel)
    const row = (i, act = 'Leg') => p.locator('[data-do=tReview' + act + ']').nth(i)
    const book = async () => {
      await p.keyboard.press('Alt+m')
      await p.locator('.travel-book').waitFor()
      await op('tReview')
      await p.locator('.tr-map canvas').waitFor()
    }
    const depart = async () => {
      const fly = p.locator('.route-summary .btn')
      assert.ok(await fly.isEnabled())
      await fly.click()
      await p.waitForTimeout(390)
      console.log('departed', await status())
    }
    const stops = async (list) => {
      for (const [index, [id, way]] of list.entries()) {
        try {
          await wait(
            ([id, way]) =>
              messages.scene.sector.id === id && (messages.scene.sector.orbit || 0) === way,
            [id, way],
            46000,
          )
        } catch (e) {
          console.log('failure', await status())
          await shot('failed')
          throw e
        }
        const state = await status()
        console.log('stop', state.slice(0, 6))
        const hubs = await p.evaluate(() =>
          messages.scene.entities
            .filter((e) => ['station', 'gate'].includes(e.kind))
            .map((e) => e.kind),
        )
        assert.deepEqual(hubs, [way ? 'gate' : 'station'])
        if (index === list.length - 1) await shot('arrival-' + id)
      }
    }
    console.log('fresh', await status())
    if (small) {
      await p.locator('#sky-index').tap()
      await p.locator('[data-sky-op=region]').tap()
    } else await click('#region')
    await click('.territory-nearest')
    await p.waitForTimeout(640)
    const preview = await p.locator('.route-aside').innerText()
    console.log('plan', preview.substring(0, 252))
    assert.match(preview, /0\.69 光年/)
    assert.ok(preview.includes('115.07 AU'))
    assert.ok(preview.includes('5.54 ly') || preview.includes('5.54 光年'))
    await shot('route')
    await depart()
    await stops([
      [0, 33],
      [64, 27],
      [64, 29],
      [32, 32],
      [32, 33],
      [208, 35],
      [208, 34],
      [240, 30],
    ])
    await wait(() => messages.brief.career.travel?.jumps === 4 && messages.self.action === 'idle')
    const t = reviewState(await log()).trip
    console.log('totals', t.au, t.stellar, t.gateKm / KM_LY, t.direct / KM_LY)
    assert.equal(t.au.toFixed(5), '115.07354')
    assert.equal(t.stellar.toFixed(6), '5.540509')
    assert.equal((t.gateKm / KM_LY).toFixed(6), '5.541181')
    assert.deepEqual(t.systems, [0, 64, 32, 208, 240])
    assert.equal(t.folds, 4)
    await book()
    await shot('record')
    const numbers = () => p.locator('.tr-summary b').allInnerTexts()
    assert.deepEqual(await numbers(), ['115.07 AU', '5.5405 光年', '5.5412 光年', '0.6905 光年'])
    await row(2, 'Start').click()
    await row(4, 'End').click()
    await shot('snippet')
    assert.equal(await p.locator('.tr-row.on').count(), 3)
    await row(2).click()
    await op('tReviewDetail')
    await shot('fold')
    await op('tReviewInspect')
    await p.locator('.orbit-separation').waitFor()
    assert.match(await p.locator('.orbit-separation').innerText(), /17\.56 AU/)
    await click('#dialog [data-do=back]')
    assert.equal(await p.locator('.tr-row.on').count(), 3)
    await op('tReviewRecent')
    await op('tReviewSide')
    await shot('side')
    await op('tReviewReturn')
    await p.waitForTimeout(710)
    await shot('reverse')
    console.log('return', await p.locator('.route-chips').first().innerText())
    assert.equal(await p.locator('.route-chips [data-nav=via]').count(), 3)
    const buttons = await p
      .locator('.route-chips [data-nav=via]')
      .evaluateAll((bs) => bs.map((e) => +e.dataset.id))
    assert.deepEqual(buttons, [208, 32, 64])
    await depart()
    await stops([
      [208, 34],
      [208, 35],
      [32, 33],
      [32, 32],
      [64, 29],
      [64, 27],
      [0, 33],
      [0, 0],
    ])
    await wait(
      () =>
        messages.self.docked &&
        messages.brief.career.travel?.jumps === 8 &&
        messages.brief.career.travel?.folds === 8,
      null,
      30000,
    )
    await book()
    await shot('loop')
    const loop = await numbers()
    console.log('loop', loop)
    assert.equal(loop[0], '230.15 AU')
    assert.equal(loop[3], '0 km')
    await close()
    await p.reload()
    await wait(() => messages.self?.docked && messages.brief?.career.travel?.jumps === 8)
    await book()
    assert.deepEqual(await numbers(), loop)
    assert.deepEqual(errors, [])
    console.log(
      'PASS actual voyage, eight outbound and eight inbound transfers, subrange and persisted return',
    )
  },
  { gpu: !flat, touch: small },
)
