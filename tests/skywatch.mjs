import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { gateKey, gateWay } from '../web/galaxy.js'

await game(async (pilot) => {
  const { p, click, wait, snapshot } = await pilot(1610, 955)
  const frame = p.locator('#skywatch')
  const shot = async (name, ms = 0) => {
    await p.mouse.move(80, 4)
    if (ms) await p.waitForTimeout(ms)
    await snapshot('watch-' + name)
    const readout = (await frame.isHidden()) ? p.locator('#banner') : frame
    console.log(name, (await readout.innerText()).trim().replaceAll('\n', ' '))
  }
  const key = (k) => p.keyboard.press(k)
  const op = (k) => click('[data-watch="' + k + '"]')
  const at = (k) => wait((key) => document.querySelector('#skywatch').dataset.key === key, k)
  const rows = (n) => '#rows [data-hop="' + gateKey(0, n) + '"]'
  const seen = async (k) => {
    await at(k)
    await wait(() => !document.querySelector('.watch-mark').hidden)
  }
  const pos = async () =>
    p.evaluate(() => [
      messages.scene.sector.id,
      messages.scene.sector.orbit || 0,
      messages.self.action,
    ])
  assert.equal(await frame.isHidden(), true)
  await key('Backslash')
  await seen('b7')
  await shot('planet', 1770)
  assert.equal(await frame.getAttribute('data-origin'), 'ship')
  assert.match(await frame.innerText(), /37,772 km/)
  await op('origin')
  await wait(() => document.querySelector('#skywatch').dataset.origin === 'beacon')
  assert.match(await frame.innerText(), /37,765 km/)
  await op('origin')
  await wait(() => document.querySelector('#skywatch').dataset.origin === 'ship')
  await key('h')
  await shot('clean', 370)
  await key('h')
  await op('glass')
  const scope = p.locator('#observatory')
  assert.equal(await scope.getAttribute('data-observer'), 'ship')
  assert.equal(await scope.locator('[data-reading=ship]').textContent(), '37,771.96 km')
  assert.equal(await scope.locator('[data-reading=beacon]').textContent(), '37,765.13 km')
  assert.equal(await scope.locator('[data-reading=change]').textContent(), '+6.83 km')
  assert.equal(await scope.locator('[data-reading=shift]').textContent(), '28.55″')
  await shot('ship', 460)
  await click('[data-opt=ship]')
  assert.equal(await scope.getAttribute('data-observer'), 'beacon')
  assert.match(await scope.locator('.ob-id h3').innerText(), /37,765 km/)
  await click('[data-opt=pilot]')
  await wait(() => document.querySelector('#skywatch').dataset.origin === 'beacon')
  await op('glass')
  assert.equal(await scope.getAttribute('data-observer'), 'beacon')
  await key('p')
  await click('.ob-specimens [data-object="w18"]')
  await click('[data-opt=pilot]')
  await seen('w18')
  await shot('station', 2020)
  assert.equal(await frame.getAttribute('data-mode'), 'veiled')
  await click(rows(16))
  await key('v')
  await seen('w34')
  assert.deepEqual(await pos(), [0, 0, 'idle'])
  await shot('gate', 2000)
  assert.match(await frame.textContent(), /11.55 AU/)
  await key('/')
  await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'w34')
  await key('Escape')
  await p.locator(rows(16)).click({ button: 'right' })
  await click('#context [data-flyto=warp]')
  await wait(() => messages.self.action === 'spool')
  await shot('prepare', 1606)
  await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.17)
  await shot('fold')
  await wait(() => messages.self.phase > 0.51)
  await shot('through')
  await wait(() => {
    const a = document.querySelector('.course-bearing b')?.textContent,
      b = document.querySelector('.approach-readout b').textContent
    return b && a === b
  })
  assert.equal(await frame.isHidden(), true)
  assert.equal(await p.locator('.course-bearing').isVisible(), true)
  await wait(() => messages.self.phase > 0.87)
  await shot('near')
  await wait(() => messages.scene.sector.orbit === 34 && messages.self.action === 'idle')
  await at('b10')
  await shot('inbound', 1550)
  await op('center')
  await seen('b10')
  await shot('high', 2090)
  assert.equal(
    await p.evaluate(() => messages.scene.entities.filter((q) => q.kind === 'gate').length),
    1,
  )
  assert.equal(
    await p.evaluate(() => messages.scene.entities.some((q) => q.kind === 'station')),
    false,
  )
  await click('#rows [data-hop=port]')
  await key('v')
  await seen('w0')
  await shot('reverse', 2130)
  assert.match(await frame.innerText(), /11.55 AU/)
  await p.reload()
  await wait(() => messages.scene?.sector.orbit === 34 && messages.self)
  await at('b10')
  await shot('restored', 1930)
  await click('#rows [data-select="' + gateKey(0, 16) + '"]')
  await key('d')
  await wait(() => messages.scene.sector.id === 16, null, 33000)
  await shot('other', 1920)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
  await key('Backslash')
  await wait(() => document.querySelector('#skywatch').hidden)
  assert.equal(await p.evaluate(() => localStorage.swSkyScale), 'false')
  console.log(
    'PASS helm bearing, phase, obscuration, outbound, gate, reverse, reload and local grid on arrival',
  )
})
