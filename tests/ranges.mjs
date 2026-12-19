import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { gateKey } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const home = gateKey(0, 16)
await game(async (pilot) => {
  const { p, wait, click, snapshot } = await pilot(1610, 955)
  const group = (k) => p.locator('#rows [data-scope="' + k + '"]')
  const row = (key) => p.locator('#rows [data-hop="' + key + '"]')
  const local = (key) => p.locator('#rows [data-select="' + key + '"]')
  const stats = async () =>
    p.evaluate(() => {
      const near = Array.from(document.querySelectorAll('#rows [data-select]'))
      const remote = Array.from(document.querySelectorAll('#rows [data-hop]'))
      return [
        near.length,
        remote.length,
        near.some((n) => n.classList.contains('gate')),
        remote.filter((n) => n.classList.contains('gate')).length,
      ]
    })
  const photo = async (key) => {
    await p.mouse.move(90, 20)
    await p.waitForTimeout(300)
    await snapshot('ranges-' + key)
  }
  await wait(() => document.querySelector('#rows [data-scope=local]'))
  await p.waitForTimeout(1400)
  await photo('port')
  assert.match(await group('local').innerText(), /岚港/)
  assert.equal(await p.locator('#motion-column').textContent(), '速度/用时')
  assert.match(await group('far').innerText(), /用时/)
  const counts = await stats()
  // Ferries come and go. Match the local grid instead of assuming a fixed population.
  // The default overview folds port workers separately. Include them
  // when comparing the complete set, then restore the initial view.
  assert.equal(await group('port').getAttribute('aria-expanded'),'false')
  await group('port').click()
  await wait(()=>document.querySelector('#rows [data-select^=hv]'))
  const { contacts, visible } = await p.evaluate(() => ({
    contacts: messages.scene.entities
      .filter((e) => e.id !== messages.self.id && e.action !== 'cross')
      .map(({ id, kind }) => ({ id, kind })),
    visible: Array.from(document.querySelectorAll('#rows [data-select]'), (n) => n.dataset.select),
  }))
  assert.deepEqual(visible.sort(), contacts.map((e) => e.id).sort())
  await group('port').click()
  const kinds = new Set(contacts.map((e) => e.kind))
  for (const kind of ['station', 'guard', 'trader', 'beacon']) assert(kinds.has(kind), kind)
  for (const kind of ['gate', 'asteroid', 'pirate', 'raider', 'warden']) assert(!kinds.has(kind), kind)
  assert.deepEqual(counts.slice(1), [12, false, 7])
  assert.match(await group('far').innerText(), /5 站 · 7 门/)
  assert.equal(await row(home).locator('.range').textContent(), '11.55 AU')
  assert.equal(await row(home).locator('.velocity').textContent(), '21.2 s')
  await group('local').click()
  await photo('outbound')
  assert.deepEqual(await stats(), [0, 12, false, 7])
  await row(home).click()
  await photo('picked')
  assert.equal(await p.locator('#commands [data-act=lock]').count(), 0)
  await click('#overview [data-act=sort]')
  assert.equal(
    await p.locator('#rows [data-hop]').last().locator('.range').textContent(),
    '179,311 km',
  )
  await group('local').click()
  assert.equal(await p.locator('#rows>button').first().getAttribute('data-scope'), 'local')
  await click('#overview [data-act=sort]')
  await group('far').click()
  assert.equal((await stats())[1], 0)
  await p.reload()
  await wait(() => document.querySelector('#rows [data-scope=far]'))
  assert.equal(await group('far').getAttribute('aria-expanded'), 'false')
  assert.equal((await stats())[1], 0)
  await click('[data-filter=system]')
  assert.equal(await p.locator('#rows [data-address]').count(), 7)
  await click('[data-filter=all]')
  await group('far').click()
  await click('[data-filter=base]')
  await row(home).click()
  await photo('sites')
  await click('#commands [data-flyto=warp]')
  await wait(()=>messages.self.action==='cross')
  const landed=await gateArrival(p)
  await wait(
    () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
    null,
    21000,
  )
  await photo('door')
  assert.deepEqual((await stats()).slice(1), [12, true, 6])
  assert.match(await group('local').innerText(), /信风/)
  const gap=(await landed()).gap
  const range=await local(home).locator('.range').textContent()
  assert.match(range,/ km$/)
  assert.ok(Math.abs(parseFloat(range)-gap)<=.055,JSON.stringify({range,gap}))
  assert.equal(await row('port').locator('.range').textContent(), '11.55 AU')
  assert.equal(await row('port').locator('.velocity').textContent(), '21.2 s')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('#overview [data-act=collapseList]')
  await row('port').click()
  await photo('narrow')
  console.log(
    'PASS separate local and off-grid rows, schedule and range units, reload, remote commands, actual relocation, phone',
  )
})
