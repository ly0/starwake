import assert from 'node:assert/strict'
import { coastFrame } from './coastframe.mjs'
import { game } from './harness.mjs'
import { gateKey } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'

await game(async (pilot, errors) => {
  const { p, wait, click, snapshot } = await pilot(1760, 990)
  p.on('pageerror', (e) => console.warn(e.message))
  const card = p.locator('#approach-plan')
  const set = async (n) => card.locator('[data-km="' + n + '"]').click()
  const check = async (n, tag) => {
    await wait(
      (k) =>
        document.querySelector('#approach-plan[open] canvas')?.dataset.range === String(k) &&
        document.querySelector('#approach-plan canvas').dataset.plate,
      n,
    )
    await p.waitForTimeout(220)
    const r = await card.evaluate((el) => [
      el.clientWidth,
      el.scrollWidth,
      el.querySelector('canvas').dataset.plate,
      el.querySelector('.fp-remaining').innerText,
    ])
    console.log(tag, ...r)
    assert(r[1] <= r[0] + 1)
    await snapshot('range-' + tag)
  }
  const row = (n) => p.locator('#rows [data-address="' + n + '"]')
  const right = { button: 'right' }
  const done = async (to, km, target) => {
    let glide
    if (km) {
      await wait((k) => messages.self.action === 'spool' && messages.self.orbitKm === k, km)
      await wait((k) => messages.self.action === 'cross' && messages.self.orbitKm === k, km)
      glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await snapshot('range-cross-' + to)
    }
    await wait(
      (i) =>
        messages.scene.sector.id === 0 &&
        (messages.scene.sector.orbit || 0) === i &&
        messages.self.action === 'idle',
      to,
      27000,
    )
    const { range, dx, dy, id, docked, after, frame, speed } = await p.evaluate((key) => {
      const e = messages.scene.entities
      const me = e.find((a) => a.id === messages.self.id),
        hub = e.find((a) => a.id === key)
      return {
        frame: messages.scene.frame,
        speed: messages.self.speed,
        range: Math.hypot(me.x - hub.x, me.y - hub.y,(me.z||0)-(hub.z||0))-(hub.rimM||0)/1000,
        dx: me.x - hub.x,
        dy: me.y - hub.y,
        id: me.id,
        docked: messages.self.docked,
        after: messages.self.orbitKm || 0,
      }
    }, target)
    console.log('landing', to, range, dx, dy)
    const spec = finalApproach(0, to, id, { sectors: [{ portClass: 0 }] })
    const drift = glide ? glide(frame) : { km: 0, speed: 0 }
    assert.equal(speed, drift.speed)
    const q = spec.point((km || 7.8) - drift.km)
    assert(Math.abs(range + drift.km - (km || 7.8)) < 0.015)
    assert(Math.abs(dx - (q.x - spec.hub.x)) < 0.011 && Math.abs(dy - (q.y - spec.hub.y)) < 0.011)
    assert(!docked && !after)
    await p.waitForTimeout(1650)
    await snapshot('range-end-' + to)
  }
  await p.waitForTimeout(1740)
  await p.mouse.click(1210, 216, right)
  await click('#body-menu [data-choice="18"]')
  await click('#body-menu [data-limb=landing]')
  await check(10, 'moon')
  await set(1)
  await check(1, 'moon-near')
  await p.keyboard.press('Escape')
  await card.waitFor({ state: 'hidden' })
  assert.equal(await card.evaluate((el) => el.contains(document.activeElement)), false)
  await p.keyboard.press(';')
  await row(16).click()
  await snapshot('range-selected')
  await click('#subject [data-flyto=landing]')
  await check(10, 'gate')
  for (const [width, height, n] of [
    [320, 570, 2],
    [365, 672, 5],
    [390, 844, 10],
    [768, 490, 20],
    [960, 620, 40],
  ]) {
    await p.setViewportSize({ width, height })
    await set(n)
    await check(n, 'width-' + width)
  }
  await p.setViewportSize({ width: 1760, height: 990 })
  await card.locator('[data-dismiss]').first().click()
  await p.locator('#commands [data-flyto=warp]').click(right)
  await set(2)
  await check(2, 'door')
  await click('#approach-plan [data-begin]')
  await wait(() => messages.self.action === 'spool')
  await p.keyboard.press('Space')
  await wait(
    () => messages.self.action === 'idle' && !messages.self.orbitKm && !messages.scene.sector.orbit,
  )
  await click('[data-channel=log]')
  assert.equal(await p.locator('#messages [data-arrival-log]').count(), 0)
  await row(16).click(right)
  await click('#context [data-flyto=landing]')
  await set(20)
  await check(20, 'distant')
  await click('#approach-plan [data-begin]')
  await done(34, 20, gateKey(0, 16))
  await click('[data-channel=log]')
  await wait(() => document.querySelector('#messages').textContent.includes('实测'))
  assert.equal(await p.locator('#messages [data-arrival-log]').count(), 1)
  await snapshot('range-gate-log')
  await click('#tabs [data-filter=system]')
  await click('[data-directory="1"]')
  await row(0).click(right)
  await click('#context [data-flyto=landing]')
  await set(5)
  await card.locator('[data-less]').click()
  await check(4, 'port')
  await card.locator('input').press('ArrowLeft')
  await check(3, 'port3')
  await click('#approach-plan [data-begin]')
  await done(0, 3, 'port')
  await p.keyboard.press('d')
  await wait(() => messages.self.docked)
  assert.deepEqual(errors, [])
  console.log(
    'PASS land at 20 km from gate and 3 km from station, explicit docking, range controls and abort',
  )
})
