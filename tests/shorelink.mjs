// Two separate Chrome contexts with a normal WebSocket and no game hooks.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { berthDistance } from '../web/tether.js'

const mine = { id: 'observer' }
const harbor = { id: 'yard-11', kind: 'habitat' }
const estimate = (gap, fallback, owner = mine, site = harbor) =>
  berthDistance({ ...owner, tether: { source: harbor.id, gap } }, mine, site, fallback)
assert.equal(estimate(667, 0.672), 0.667)
assert.equal(estimate(1000, 1.005), 1)
assert.equal(estimate(1001, 0.996), 1.001)
assert.equal(estimate(undefined, 0.006), 0)
assert.equal(estimate(667, 0.672, { id: 'other' }), 0.672)
assert.equal(estimate(667, 0.672, { ...mine, docked: true }), 0.672)
assert.equal(estimate(667, 0.672, mine, { ...harbor, id: 'yard-12' }), 0.672)
assert.equal(estimate(667, 0.672, mine, { ...harbor, kind: 'station' }), 0.672)
assert.equal(berthDistance(null, mine, harbor, 0.672), 0.672)
for (const bad of [undefined, null, 12, -1, '667', 666.5, Infinity, NaN])
  assert.equal(estimate(bad, 0.672), 0.672)
const seed = await chartworld('shore')
const [a, b] = seed.pilotIds
const row = (id) => '#rows [data-select="' + id + '"]'
const lock = '#commands [data-act=lock]'
const menu = '#context:not([hidden]) [data-context=lock]'
const read = (u) =>
  u.p.evaluate(() => ({
    own: messages.self?.tether,
    beams: messages.scene?.tethers,
    action: messages.self?.action,
    selected: document.querySelector('#subject')?.innerText,
    drawing: document.querySelector('#world')?.dataset.shore,
    indication: document.querySelector('#shore-link')?.dataset.state,
    rows: [...document.querySelectorAll('#rows [data-select]')].map((n) => n.dataset.select),
  }))
const ready = (u) =>
  u.wait(
    () =>
      messages.self?.tether?.active &&
      document.querySelector('#shore-link:not([hidden]) button') &&
      Object.keys(messages.scene?.tethers || {}).length === 2 &&
      document.querySelector('#world')?.dataset.shore === '2',
  )
const right = (u, sel) => u.p.locator(sel).first().click({ button: 'right' })

await game(async (pilot, errors) => {
  const [leader, wing] = await Promise.all([pilot(1600, 1000, 0), pilot(1280, 760, 1)])
  try {
    await Promise.all([ready(leader), ready(wing)])
    const first = await read(leader),
      second = await read(wing)
    const port = first.own.source
    assert.equal(port, second.own.source)
    for (const d of [first, second]) {
      for (const id of [a, b]) {
        assert.equal(d.beams[id].source, port)
        assert.deepEqual(
          Object.keys(d.beams[id]).filter((k) => k !== 'source' && k !== 'repair'),
          [],
        )
      }
    }
    assert.equal(second.indication, 'edge')
    assert.equal(second.own.gap, 8750)
    assert.equal(first.own.gap, 1750)
    for (const [observer, expected] of [[leader, '1.8 km'], [wing, '8.8 km']]) {
      await observer.wait(
        ([id, distance]) => document.querySelector('#rows [data-select="' + id + '"]')?.textContent.includes(distance),
        [port, expected],
      )
    }
    await wing.snapshot('amber')
    await leader.p.keyboard.press('t')
    await leader.wait(() => document.body.classList.contains('tactical'))
    await leader.snapshot('section')
    await leader.p.keyboard.press('t')
    await leader.wait(() => !document.body.classList.contains('tactical'))
    await right(wing, row(a))
    assert(await wing.p.locator(menu).isDisabled())
    assert(await wing.p.locator(lock).isDisabled())
    assert.match(await wing.p.locator('#subject').innerText(), /城塞系留/)
    await leader.click('#shore-link button')
    await leader.wait(() => document.querySelector('#subject')?.innerText.includes('鹭岛'))
    await leader.p.keyboard.press('v')
    await leader.p.mouse.move(517, 398)
    assert.match(await leader.p.locator(lock).getAttribute('title'), /解除本舰系留/)
    await leader.p.waitForTimeout(1560)
    assert(!(await leader.p.locator('#shore-link aside').isVisible()))
    await leader.snapshot('berths')
    await leader.click(lock)
    await leader.wait(() => messages.self?.tether?.block === 'lock')
    await wing.wait(
      (id) =>
        !messages.scene.tethers?.[id] &&
        document.querySelector('#context:not([hidden]) [data-context=lock]:enabled') &&
        document.querySelector('#commands [data-act=lock]:enabled') &&
        document.querySelector('#world')?.dataset.shore === '1',
      a,
    )
    await wing.click(menu)
    await wing.wait(
      (id) =>
        messages.self?.tether?.block === 'lock' &&
        document.querySelector('#locks [data-contact="' + id + '"]') &&
        !document.querySelector('#world')?.dataset.shore,
      a,
    )
    await wing.snapshot('tracking')
    await leader.click(lock)
    await leader.wait(() => messages.self.tether?.active)
    // Reattachment cancels the second pilot's pending or completed lock
    // and lets that pilot regain protection as well.
    await Promise.all([ready(leader), ready(wing)])
    assert.equal(await wing.p.locator('#locks [data-contact]').count(), 0)
    assert(await wing.p.locator(lock).isDisabled())
    await right(leader, row(port))
    await leader.click('#context:not([hidden]) [data-context=citadelDock]')
    await leader.wait(
      () =>
        messages.self?.docked &&
        !messages.self?.tether &&
        document.querySelector('#shore-link').hidden &&
        !document.querySelector('#world')?.dataset.shore,
      null,
      40000,
    )
    await wing.wait(
      (id) => !messages.scene.tethers?.[id] && document.querySelector('#world')?.dataset.shore === '1',
      a,
    )
    assert.deepEqual(errors, [])
    console.log('PASS both clients, berth link, edge, tactical cut, deny, acquire, revoke, reattach and dock')
  } catch (err) {
    console.error('leader', await read(leader), 'wing', await read(wing), errors.slice(0, 3))
    await leader.snapshot('leader-failure')
    await wing.snapshot('wing-failure')
    throw err
  }
}, seed)
