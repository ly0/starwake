import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { strict as assert } from 'node:assert'
import { gateKey, gateWay } from '../web/galaxy.js'
await game(async (pilot) => {
  const { p, click, wait, snapshot } = await pilot(1700, 950)
  const key = (k) => p.keyboard.press(k)
  const dial = (k) => click('[data-scale="' + k + '"]')
  const enter = async () => {
    await key('.')
    await wait(() => document.querySelector('[data-scale=near]:enabled'))
    await dial('near')
    await wait(() => document.querySelector('.local-sky[data-near] .near-info[data-id]'))
    await p.waitForTimeout(520)
  }
  const photo = async (tag) => {
    await p.mouse.move(34, 18)
    await p.waitForTimeout(430)
    await snapshot('near-' + tag)
  }
  const zoom = async (name, prefix) => {
    await click('[data-lens=center]')
    await wait(
      (key) => document.querySelector('.near-info')?.dataset.asset?.startsWith(key),
      prefix,
    )
    await p.waitForTimeout(700)
    await photo(name)
    await dial('near')
    await p.waitForTimeout(1080)
  }
  const selected = async () =>
    p.evaluate(() => {
      const el = document.querySelector('.near-info')
      const e = messages.scene.entities.find((e) => e.id === el.dataset.id)
      const me = messages.scene.entities.find((e) => e.id === messages.self.id)
      return {
        name: e?.name,
        km: +el.dataset.km,
        actual: e && me ? Math.hypot(e.x - me.x, e.y - me.y, (e.z || 0) - (me.z || 0)) - (e.rimM || 0) / 1000 : null,
        tag: document.querySelector('.sky-note').innerText,
      }
    })
  await enter()
  await photo('port')
  let focus = await selected()
  console.log('port', focus)
  assert.match(focus.name, /岚港/)
  assert.ok(Math.abs(focus.km - Math.sqrt(74)) < 1e-5)
  await zoom('port-zoom', 'port')
  await click('.near-info [data-near="1"]')
  await photo('own')
  await zoom('own-zoom', 'ship0')
  await click('.near-info [data-near="1"]')
  await photo('first')
  await dial('family')
  await p.waitForTimeout(470)
  await photo('family')
  await dial('system')
  await photo('system')
  await dial('near')
  await p.waitForTimeout(1100)
  await photo('restore')
  await key('Escape')
  const id = gateKey(0, 16)
  await click('#rows [data-hop="' + id + '"]')
  await click('#commands [data-flyto=warp]')
  await wait(()=>messages.self.action==='cross')
  const landed=await gateArrival(p)
  await wait(
    () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
    null,
    24000,
  )
  await enter()
  await photo('gate')
  focus = await selected()
  console.log('gate', focus)
  assert.match(focus.name, /信风/)
  // Each of the three pilot coordinates is rounded to the nearest 0.01 km in S3.
  assert.ok(Math.abs(focus.km - focus.actual) < 0.000001)
  const coast=await landed()
  assert.ok(Math.abs(focus.km - coast.gap) < .025, JSON.stringify({focus,coast}))
  await zoom('gate-zoom', 'gate')
  for (const width of [1280, 1024, 900, 820, 768, 520, 390, 320]) {
    await p.setViewportSize({ width, height: width < 800 ? 810 : 750 })
    await p.waitForTimeout(260)
    if ([1024, 820, 390, 320].includes(width)) await photo('gate-' + width)
  }
  await p.setViewportSize({ width: 1700, height: 950 })
  await p.waitForTimeout(500)
  await key('Escape')
  await click('#rows [data-select="' + id + '"]')
  await key('d')
  await wait(() => messages.scene.sector.id === 16, null, 20000)
  assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
  await enter()
  await photo('arrival')
  await zoom('arrival-zoom', 'gate')
  focus = await selected()
  console.log('arrival', focus)
  assert.ok(Math.abs(focus.km - focus.actual) < 0.000001)
  assert.ok(Math.abs(focus.km - 12) < Math.sqrt(3) / 200 + 0.000001)
  console.log('PASS live kilometre view at both gates, station and actual movement')
})
