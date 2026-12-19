import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { stars, gateType, gateWay, gateKey, passages, portalNames } from '../web/galaxy.js'
import { gateSymbol, pathData } from '../web/icons.js'
import { leg, separation } from '../web/astrometry.js'
const names = [16, 64, 1]
await game(async (pilot) => {
  const { p, click, wait, close, snapshot } = await pilot(1704, 988)
  const key = (k) => p.keyboard.press(k)
  const shot = async (tag) => {
    await p.mouse.move(29, 22)
    await p.waitForTimeout(520)
    await snapshot('mark-' + tag)
  }
  const glyph = async (locator, tier) =>
    assert.equal(
      await locator.locator('svg path').first().getAttribute('d'),
      pathData(gateSymbol(tier)),
    )
  await wait(() => document.querySelector('[data-entity=port]'))
  await wait(() => document.querySelector('#rows [data-hop]'))
  assert.equal(await p.locator('#rows [data-select*="gate-"]').count(), 0)
  const paths = new Set()
  for (const [tier, id] of names.entries()) {
    const key = gateKey(0, id),
      row = p.locator('#rows [data-hop="' + key + '"]')
    assert.equal(gateType(stars[0], stars[id]), tier)
    await glyph(row, tier)
    const span = separation(leg(0, 0, gateWay(0, id)).au)
    assert((await row.innerText()).includes(span))
    paths.add(await row.locator('svg path').first().getAttribute('d'))
    console.log(portalNames[tier], stars[id].name, span)
  }
  assert.equal(paths.size, 3)
  await shot('overview')
  await key(';')
  for (const [tier, id] of names.entries()) {
    const row = p.locator('#rows [data-address="' + id + '"]')
    await glyph(row, tier)
    assert((await row.getAttribute('title')).includes(portalNames[tier]))
    await row.click()
    assert((await p.locator('#subject').innerText()).includes(passages[tier]))
    await glyph(p.locator('#subject'), tier)
  }
  await shot('directory')
  await click('#commands [data-flyto=ephemeris]')
  await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '32')
  await shot('chart')
  await close()
  await key('m')
  await wait(() => document.querySelector('#planner [data-nav=filter]'))
  for (const [width, height] of [
    [1704, 988],
    [390, 844],
    [320, 584],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(260)
    for (const [tier] of names.entries()) {
      const b = p.locator('.route-legend [data-nav=filter][data-id="' + tier + '"]')
      await glyph(b, tier)
      assert((await b.getAttribute('title')).includes(portalNames[tier]))
      await b.click()
      assert.equal(await b.getAttribute('aria-pressed'), 'true')
      if (tier === 2) await shot('lanes' + width)
      await b.click()
      assert.equal(await b.getAttribute('aria-pressed'), 'false')
    }
    const bounds = await p
      .locator('.route-legend')
      .evaluate((el) => [el.scrollWidth, el.clientWidth])
    assert(bounds[0] <= bounds[1] + 1, JSON.stringify(bounds))
  }
  assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
  console.log(
    'PASS three class marks, ranges at departure, seven distinct remote gates and accessible legend toggles',
  )
})
