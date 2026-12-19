import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { gateWay } from '../web/galaxy.js'
await game(async (pilot) => {
  const { p, click, snapshot, wait } = await pilot(1650, 940)
  const tab = (k) => click('.sky-filter [data-changes*="' + k + '"]')
  const choose = (k) => click('.orbital-row[data-way="' + k + '"]')
  const level = (k) => click('[data-scale="' + k + '"]')
  const hold = async (ms) => {
    await p.mouse.move(40, 24)
    await p.waitForTimeout(ms)
  }
  const photograph = async (name) => {
    await hold(290)
    await snapshot('site-' + name)
  }
  const check = async (i, asset, range) => {
    await wait(
      (i) =>
        document.querySelector('.local-sky')?.dataset.plan === String(i) &&
        document.querySelector('.site-info')?.dataset.asset,
      i,
    )
    await hold(810)
    const status = await p.evaluate(() => {
      const info = document.querySelector('.site-info')
      return {
        caption: info.innerText,
        asset: info.dataset.asset,
        active: document.querySelector('[data-scale][aria-pressed=true]')?.dataset.scale,
        near: document.querySelector('.near-info')?.dataset.id,
        way: messages.scene.sector.orbit || 0,
        present: messages.scene.entities.some((e) => e.kind === 'gate'),
      }
    })
    console.log(i, status)
    assert.match(status.asset, asset)
    assert.match(status.caption, /设施图.*静态/)
    assert.match(status.caption, range)
    assert.equal(status.near, undefined)
    assert.equal(status.active, 'site')
    assert.equal(status.way, 0)
    assert.equal(status.present, false)
  }
  await p.keyboard.press('.')
  await tab('ports')
  await choose(18)
  await level('site')
  await check(18, /^port/, /179,311 km/)
  await photograph('refinery')
  await tab('gates')
  await choose(gateWay(0, 224))
  await check(35, /^gate/, /39.71 AU/)
  await photograph('rim')
  await level('family')
  await hold(950)
  assert.equal(await p.locator('[data-scale=family]').textContent(), '近邻')
  await photograph('neighbor')
  await choose(34)
  await level('site')
  await check(34, /^gate/, /11.55 AU/)
  await photograph('door')
  await p.setViewportSize({ width: 390, height: 865 })
  await hold(450)
  await photograph('phone')
  await check(34, /^gate/, /11.55 AU/)
  await p.setViewportSize({ width: 1650, height: 940 })
  await hold(400)
  await level('near')
  await wait(() => document.querySelector('.near-info')?.dataset.id === 'port')
  await hold(830)
  assert.equal(await p.locator('.local-sky').getAttribute('data-plan'), null)
  await photograph('live')
  await tab('survey')
  await choose(1)
  await check(1, /^site1/, /距当前航点/)
  await photograph('lift')
  await level('near')
  await wait(() => document.querySelector('.near-info')?.dataset.id === 'port')
  await hold(670)
  await level('site')
  await wait(() => document.querySelector('.near-info')?.dataset.asset === 'port0')
  await hold(1060)
  assert.equal(await p.locator('.site-info').isVisible(), false)
  assert.equal(await p.locator('.near-info').getAttribute('data-id'), 'port')
  console.log('PASS catalogue previews are static, live hub only after choosing current grid')
})
