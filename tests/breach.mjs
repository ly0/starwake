// A real lock and a deliberately fragile synthetic hull. No injected hits.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const profile = await chartworld('gunner')
const [shooter, target] = profile.pilotIds
const panel = '#damage-desk'
const inspect = (page) =>
  page.evaluate(() => {
    const box = document.querySelector('#damage-desk')
    const chart = box.querySelector('canvas')
    const surface = document.querySelector('#world')
    const ship = messages.self
    return {
      hull: ship.hull,
      shield: ship.shield,
      breach: ship.breach,
      layers: ship.sensors?.tracks?.[0]?.layers,
      fx: surface.dataset.plating,
      others: surface.dataset.brokenHulls,
      self: { ...chart.dataset },
      readout: box.innerText.slice(0, 220),
      last: messages.battle?.rows?.at(-1)?.hp,
    }
  })
await game(async (pilot, errors) => {
  const [a, b] = await Promise.all([pilot(1440, 900, 0), pilot(1520, 922, 1)])
  const fire = (k) => a.p.keyboard.press('F' + k)
  try {
    await b.p.locator('.vitals .stats').click({ button: 'right' })
    await b.wait(() => document.querySelector('#damage-desk:not([hidden]) canvas[data-ship]'))
    const before = await inspect(b.p)
    assert.equal(before.self.observed, '0')
    assert.equal(before.others, undefined)
    assert.equal((await inspect(a.p)).fx, undefined)
    await a.p
      .locator('#rows [data-select="' + target + '"]')
      .first()
      .click()
    await a.p.keyboard.press('l')
    await a.wait(() => document.querySelector('#locks [data-acquiring]'))
    await a.wait(() => messages.self.sensors?.tracks?.some((t) => t.layers), null, 18000)
    await fire(1)
    await a.wait(() => messages.battle?.rows?.some((r) => r.fire?.group === 1), null, 8200)
    await b.wait(() => messages.battle?.rows?.some((r) => r.way === -1))
    const contact = await inspect(b.p)
    if (!contact.last.slice(1).some(Boolean)) assert.equal(contact.self.observed, '0')
    await b.wait(
      () => messages.battle?.rows?.some((r) => r.way === -1 && r.hp?.slice(1).some((n) => n > 0)),
      null,
      9800,
    )
    await fire(1)
    await b.wait(() => +document.querySelector('#damage-desk canvas').dataset.observed > 0, null, 4000)
    const after = await inspect(b.p)
    assert(+after.fx.split('/')[2] > 0)
    assert.equal(+after.self.observed, +after.fx.split('/')[2])
    assert.equal((await inspect(a.p)).fx, undefined)
    assert(after.hull < before.hull)
    await b.snapshot('first-contact')
    await b.click('[data-dc=top]')
    await b.wait(() => document.querySelector('#damage-desk canvas').dataset.projection === 'top')
    const top = await inspect(b.p)
    assert.equal(top.self.observed, after.self.observed)
    await b.p.waitForTimeout(4030)
    assert.equal((await inspect(b.p)).self.observed, top.self.observed)
    await b.snapshot('held-contact')
    if (!top.breach) {
      // The gunner has 40 frame points. With no shield the delayed F2
      // gets a bonus and can destroy that hull in one shot. Wait for
      // real recharge so this case opens the frame and leaves it alive.
      // The loss and capsule transition are exercised by rupturepod.
      await b.wait(() => messages.self.shield >= 16, null, 12000)
      await fire(2)
      await a.wait(() => messages.battle?.rows?.some((r) => r.fire?.group === 2), null, 12000)
      await fire(2)
    }
    await b.wait(() => messages.self.breach > 0)
    await b.wait(() => +document.querySelector('#world').dataset.plating?.split('/')[1] > 0)
    await b.snapshot('opened')
    const damage = await inspect(b.p)
    assert.equal(damage.self.ship, before.self.ship)
    assert(damage.hull > 0 && damage.hull < before.hull && damage.breach > 0)
    assert.ok(damage.self.observed > 0)
    assert.equal(damage.others, undefined)
    assert.equal((await inspect(a.p)).fx, undefined)
    await b.click('[data-dc=log]')
    await b.wait(() => document.querySelector('#battle:not([hidden])'))
    assert(!(await b.p.locator(panel).isVisible()))
    assert.equal(
      await b.p.evaluate(() => messages.battle.rows.filter((r) => r.peer).every((r) => !r.fire)),
      true,
    )
    assert.equal(
      await b.p.evaluate((id) => messages.battle.rows.some((r) => r.way === -1 && r.peer === id), shooter),
      true,
    )
    console.log(
      'PASS observed skin contacts',
      before.fx,
      after.fx,
      damage.fx,
      'retained after impulse, other pilot HUD private',
    )
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log('damage diagnostic', await inspect(b.p), await inspect(a.p), errors.slice(0, 2))
    await Promise.all([b.snapshot('defender'), a.snapshot('attacker')])
    throw e
  }
}, profile)
