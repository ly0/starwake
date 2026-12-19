import { game } from './harness.mjs'
import { portAt } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const outer = process.argv.includes('--outer')
const to = portAt(outer ? 16 : 0, 18)
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, snapshot, close } = await pilot(1712, 998, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const name = outer ? 'express' : 'parcel'
    const shot = async (n) => {
      await p.mouse.move(33, 604)
      await p.waitForTimeout(430)
      await snapshot(name + '-' + n)
    }
    const mail = p.locator('.post-order')
    await open('tasks')
    await tab('offers')
    await mail.waitFor({ state: 'visible' })
    assert.equal(await p.locator('[data-mail-row]').count(), 12)
    const read = async () => (await mail.innerText()).split('\n').join(' ')
    console.log('initial', await read())
    await shot('board')
    const select = async () => {
      await p
        .locator('.post-switch')
        .getByText(outer ? '跨星系' : '站间', { exact: true })
        .click()
      assert.equal(await p.locator('[data-mail-row]').count(), outer ? 3 : 5)
      await click('[data-mail-row="' + (outer ? 11 : 6) + '"]')
      await wait((to) => document.querySelector('.post-order')?.dataset.to === String(to), to)
    }
    await select()
    console.log('selected', await read())
    assert.match(await read(), outer ? /30\.29 AU/ : /179,311 km/)
    const checkProfile = async () => {
      assert.equal(await mail.locator('.post-leg').count(), outer ? 3 : 1)
      if (!outer) {
        const line = mail.locator('[data-ruler]')
        assert.equal(await line.getAttribute('d'), 'M40 47 H560')
        assert.match(await mail.locator('.post-strip').innerText(), /岚港空间站[^]*月面精炼所/)
      } else {
        assert.match(await read(), /11\.55 AU[^]*0\.894 光年[^]*30\.29 AU/)
      }
    }
    await checkProfile()
    await shot('offer')
    if (outer) {
      await click('.post-door')
      await wait(() => document.querySelector('.pair-address:not([hidden])'))
      await shot('corridor')
      await click('[data-do=back]')
      await mail.waitFor({ state: 'visible' })
      assert.equal(await mail.getAttribute('data-to'), String(to))
    }
    await p.locator('.post-leg').last().click()
    await wait(
      (r) => document.querySelector('.orbit-separation')?.textContent.includes(r),
      outer ? '30.29 AU' : '179,311 km',
    )
    await shot('landing')
    await click('[data-do=back]')
    await wait((to) => document.querySelector('.post-order')?.dataset.to === String(to), to)
    await click('[data-do=contract]')
    await wait(
      (to) =>
        messages.brief.career.task.ports?.to === to &&
        document.querySelector('#dialog').dataset.tab === 'active',
      to,
    )
    const initial = await p.evaluate(() => ({
      job: messages.brief.career.task,
      money: messages.self.credits,
      freight: messages.self.freight,
    }))
    console.log('accepted', initial)
    assert.equal(initial.money, 28500 - initial.job.cost)
    assert.equal(initial.freight, initial.job.units)
    assert.equal(initial.job.ports.from, 0)
    assert(initial.job.ports.ticket > 0)
    await shot('active')
    await click('[data-do=mailSail]')
    await wait(() => messages.self.action === 'cross', null, 18000)
    await shot('out')
    if (outer) {
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.scene.sector.id === 0,
        null,
        32000,
      )
      await shot('gate')
      await wait(
        () => messages.scene.sector.orbit === 28 && messages.scene.sector.id === 16,
        null,
        17000,
      )
      await shot('receiver')
      await wait(() => messages.self.action === 'cross', null, 18000)
      await shot('last')
    }
    await wait(
      () =>
        messages.self.docked &&
        messages.scene.sector.orbit === 18 &&
        messages.brief.offers[0].ports?.from === messages.brief.career.task.ports?.to,
      null,
      36000,
    )
    const dest = await p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit,
      messages.self.docked,
    ])
    assert.deepEqual(dest, [outer ? 16 : 0, 18, true])
    await open('tasks')
    await tab('active')
    await wait(() => document.querySelector('[data-do=deliver]'))
    await checkProfile()
    assert.match(await read(), /合同参考航程/)
    await shot('receipt')
    console.log('arrived', await read())
    await click('[data-do=deliver]')
    await wait(() => !messages.brief.career.task.event)
    await wait(() => !messages.self.freight)
    await shot('paid')
    const end = await p.evaluate(() => [
      messages.self.credits,
      messages.self.freight || 0,
      messages.brief.career.history.couriers,
      messages.brief.career.travel,
    ])
    console.log(
      'paid',
      end.slice(0, 3),
      end[3]?.legs?.map((r) => [r.from, r.to]),
    )
    assert.deepEqual(end.slice(0, 3), [28500 + initial.job.pay, 0, 1])
    assert.deepEqual(
      end[3].legs.map((r) => [r.from, r.to]).reverse(),
      outer
        ? [
            [0, portAt(0, 34)],
            [portAt(0, 34), portAt(16, 28)],
            [portAt(16, 28), to],
          ]
        : [[0, to]],
    )
    assert.deepEqual(errors, [])
    console.log('PASS', name, 'station-specific delivery from home')
  },
  { states: [{ Docked: true }] },
)
