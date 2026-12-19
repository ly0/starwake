import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { gateKey } from '../web/galaxy.js'

await game(async (pilot) => {
  const { p, wait, click, snapshot } = await pilot(1610, 910)
  const key = (k) => p.keyboard.press(k)
  const gate = gateKey(0, 224)
  const view = () =>
    p.evaluate(() => {
      const a = document.querySelector('.orbit-flight')
      return {
        tag: a.innerText,
        f: +a.dataset.fraction,
        step: messages.self.phase,
        id: messages.scene.sector.orbit,
      }
    })
  const plate = async (name) => {
    await p.mouse.move(40, 18)
    await p.waitForTimeout(270)
    await snapshot('planes-' + name)
  }
  const read = async () =>
    p.evaluate(() => {
      const card = document.querySelector('.near-info')
      const target = messages.scene.entities.find((e) => e.id === card.dataset.id)
      const gate = messages.scene.entities.find((e) => e.kind === 'gate')
      const center = Math.hypot(target.x - gate.x, target.y - gate.y, (target.z ?? 0) - (gate.z ?? 0))
      return {
        id: target.id,
        km: Number(card.dataset.km),
        rimM: gate.rimM,
        direct: Math.max(0, center - gate.rimM / 1000),
        label: document.querySelector('.near-baseline').textContent,
      }
    })
  await click('#rows [data-hop="' + gate + '"]')
  await click('#commands [data-flyto=warp]')
  await wait(() => messages.self.action === 'spool')
  await key('.')
  await click('[data-scale=near]')
  await wait(() => !!document.querySelector('.local-sky[data-near]'), null, 3200)
  await wait(
    () =>
      messages.self.action === 'cross' && !!document.querySelector('.orbit-flight:not([hidden])'),
  )
  await wait(() => Number(document.querySelector('.orbit-flight').dataset.fraction) > 0.105)
  const early = await view()
  await plate('leaving')
  assert.equal(early.id || 0, 0)
  assert.ok(early.f > 0 && early.f < 0.5)
  assert.ok(await p.locator('[data-scale=near]').isDisabled())
  await wait(() => Number(document.querySelector('.orbit-flight').dataset.fraction) >= 0.45)
  await plate('flying')
  const middle = await view()
  assert.ok(early.f < middle.f)
  await wait(() => Number(document.querySelector('.orbit-flight').dataset.fraction) > 0.834)
  const late = await view()
  assert.ok(late.f > middle.f && late.f <= 1)
  console.log('transit', early, middle, late)
  await plate('landing')
  await wait(
    (id) =>
      messages.scene.sector.orbit === 35 && document.querySelector('.near-info')?.dataset.id === id,
    gate,
    // Distance fraction is not elapsed time. The final approach is exponential.
    await p.evaluate(()=>Math.ceil((1-messages.self.phase)*messages.scene.owner.inbound.ticks)*200+5000),
  )
  await p.waitForTimeout(1100)
  await plate('through')
  await click('.sky-tools [data-lens=range]')
  await wait(() => !document.querySelector('.near-baseline').hidden)
  await click('.near-info [data-near="1"]')
  await wait(() => document.querySelector('.near-info')?.dataset.id === messages.self.id)
  const own = await read()
  assert.match(own.label, /长夜之冠.*本舰/)
  assert.ok([1333, 2085, 2287].includes(own.rimM))
  assert.ok(Math.abs(own.km - own.direct) < 0.000001, JSON.stringify(own))
  await plate('pin')
  await click('.near-info [data-near="1"]')
  await wait(() => document.querySelector('.near-info').dataset.id !== messages.self.id)
  const contact = await read()
  await p.waitForTimeout(1250)
  await plate('moving')
  const later = await read()
  console.log('ruler', own, contact, later)
  assert.equal(contact.id, later.id)
  assert.ok(Math.abs(later.km - later.direct) < 0.32)
  await click('.near-info [data-zoom-contact]')
  await wait((id) => document.querySelector('.near-info')?.dataset.tracked === id, later.id)
  await p.waitForTimeout(2100)
  await plate('course')
  assert.match(await p.locator('.near-info').getAttribute('data-asset'), /^ship/)
  assert.equal((await read()).id, later.id)
  await click('.near-info [data-zoom-contact]')
  await p.waitForTimeout(1220)
  await click('.near-baseline')
  await wait(() => document.querySelector('.near-baseline').hidden)
  await click('.near-info [data-action=focusTarget]')
  await wait(() => !document.querySelector('#dialog[open]'))
  assert.equal(await p.locator('#rows .active').getAttribute('data-select'), contact.id)
  console.log('PASS cross-scale handoff, measured flight progress, relative ruler and focus link')
})
