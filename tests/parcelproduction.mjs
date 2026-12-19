import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const states = [{ Docked: true, Cargo: 80, Level: 10, Credits: 60000, Career: { items: [0, 50, 20] } }]
await game(
  async (pilot, errors) => {
    const { p, open, tab, snapshot, wait, action } = await pilot(1316, 855, 0)
    p.setDefaultTimeout(12000)
    await open('industry')
    await tab('design')
    await p.locator('.production .shelf-item').nth(12).click()
    await p.locator('#content button').filter({ hasText: '打包交付' }).first().click()
    await p.fill('#batch', '2')
    await wait(() => JSON.parse(document.querySelector('[data-do=produce]').dataset.packet).value === 2)
    const offer = p.locator('[data-do=produce]')
    assert.match(await offer.innerText(), /开始制造/)
    await snapshot('packed')
    await action('produce')
    await wait(() => messages.brief.career.jobs?.[0]?.physical && messages.brief.career.jobs[0].count === 2)
    await snapshot('building')
    await tab('jobs')
    await p.locator('[data-do=collect]:enabled').first().click({ timeout: 63000 })
    await wait(() => !messages.brief.career.jobs?.length)
    await open('market')
    await tab('parcel')
    await wait(() => messages.parcel?.stock[1] === 2)
    assert.equal(await p.evaluate(() => messages.self.credits), 60000 - 10400)
    assert.equal(await p.evaluate(() => messages.brief.career.owned & 2), 0)
    await snapshot('dock')
    assert.equal(errors.length, 0)
    console.log(
      'PASS fabrication of two saleable hulls, real server clock, station delivery and no auto-commission',
    )
  },
  { states, gpu: false },
)
